#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const stateNormalizer = require('../../server/services/state-normalizer');
const { createSyncStateService } = require('../../server/services/sync-state-service');
const { createStateWriteService } = require('../../server/services/state-write-service');
const { createSyncPolicyService } = require('../../server/services/sync-policy-service');
const { atomicWriteJson } = require('../../server/repositories/json-file-store');

function createBundle(syncPath, snapshotDir, writeCounter = null) {
  const service = createSyncStateService({
    syncPath,
    snapshotDir,
    createEmptyState:stateNormalizer.createEmptyUserState,
    normalizeState:stateNormalizer.normalizeUserState,
    applyProgressJournalEntry:stateNormalizer.applyProgressJournalEntry,
    applyStateJournalEntry:stateNormalizer.applyStateJournalEntry,
    progressJournalCompactEntries:10000,
    progressJournalCompactBytes:16 * 1024 * 1024,
    writeJson(file, value, callback) {
      if (writeCounter) writeCounter.count += 1;
      return atomicWriteJson(file, value, callback);
    }
  });
  const writer = createStateWriteService({
    syncStateService:service,
    normalizer:stateNormalizer,
    syncPolicyService:createSyncPolicyService({ normalizer:stateNormalizer })
  });
  return { service, writer };
}

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v759-state-journal-'));
  try {
    const syncPath = path.join(dir, 'hot-state.json');
    const writes = { count:0 };
    const hot = createBundle(syncPath, path.join(dir, 'hot-snaps'), writes);
    for (let i = 1; i <= 40; i += 1) {
      const result = await hot.writer.saveSharedStateAsync({ viewerPrefs:{ brightness:40 + (i % 50), animationsMs:100 + i } });
      assert.equal(result.persistence, 'state-journal');
      assert.equal(result.persisted, true);
    }
    const req = { get(name) { return String(name).toLowerCase() === 'x-device-id' ? 'device-12345678' : ''; } };
    const deviceResult = await hot.writer.saveDeviceStateAsync(req, { deviceId:'device-12345678', prefs:{ settingsMainTab:'viewer' } });
    assert.equal(deviceResult.persistence, 'state-journal');
    assert.equal(writes.count, 0, 'sub-threshold shared/device writes must not rewrite the full state.json');
    const journalPath = `${syncPath}.progress.ndjson`;
    const hotLines = fs.readFileSync(journalPath, 'utf8').trim().split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
    assert.equal(hotLines.filter(entry => entry.op === 'shared-state').length, 40);
    assert.equal(hotLines.filter(entry => entry.op === 'device-state').length, 1);

    // Crash-replay simulation with interleaved shared/progress/device operations in one ordered journal.
    const crashPath = path.join(dir, 'crash-state.json');
    const first = createBundle(crashPath, path.join(dir, 'crash-snaps'));
    await first.writer.saveSharedStateAsync({ viewerPrefs:{ brightness:73 }, syncVersion:0, updatedAt:1700000000001 });
    await first.writer.saveProgressDeltaAsync({
      snapshot:{ novelId:'novel-v759', episodeId:'ep-1', chunk:7, totalChunks:10, ratio:0.7, ts:1700000000002, sourceDeviceId:'device-12345678' },
      updatedAt:1700000000002,
      syncVersion:2
    }, 'novel-v759');
    await first.writer.saveSharedStateAsync({ viewerPrefs:{ fontSize:22 }, syncVersion:2, updatedAt:1700000000003 });
    await first.writer.saveDeviceStateAsync(req, { deviceId:'device-12345678', prefs:{ settingsMainTab:'reader' }, syncVersion:1, updatedAt:1700000000004 });

    const replayed = createBundle(crashPath, path.join(dir, 'replay-snaps'));
    const restored = replayed.service.get();
    assert.equal(restored.shared.viewerPrefs.brightness, 73, 'shared preference must survive journal-only crash replay');
    assert.equal(restored.shared.viewerPrefs.fontSize, 22, 'later shared preference must replay in order');
    assert.equal(restored.shared.progress.byNovel['novel-v759'].chunk, 7, 'interleaved progress delta must survive unified journal replay');
    assert.equal(restored.deviceProfiles['device-12345678'].prefs.settingsMainTab, 'reader', 'device profile must survive journal-only crash replay');
    const status = replayed.service.getPersistenceStatus();
    assert.equal(status.stateJournal.replayErrors, 0);
    assert(status.stateJournal.replayApplied >= 4, 'all interleaved journal mutations should replay');

    await replayed.service.close();
    await first.service.close();
    await hot.service.close();
    assert(writes.count >= 1, 'shutdown compaction must eventually write a full canonical state snapshot');

    console.log(JSON.stringify({
      pass:'v759-user-state-mutation-journal-pass',
      hotMutations:41,
      fullWritesBeforeClose:0,
      replayApplied:status.stateJournal.replayApplied,
      interleavedReplay:true
    }));
  } finally {
    fs.rmSync(dir, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
