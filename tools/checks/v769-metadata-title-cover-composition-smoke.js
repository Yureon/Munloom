#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataService } = require('../../server/services/metadata-service');
const { metadataTitleSimilarity } = require('../../server/services/metadata-site-adapters');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');

function waitFor(check, timeoutMs = 5000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try {
        const value = check();
        if (value) return resolve(value);
      } catch (error) { return reject(error); }
      if (Date.now() - started > timeoutMs) return reject(new Error('v769 metadata smoke timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

function configure(store) {
  for (const id of ['builtin-kakaopage','builtin-novelpia','builtin-munpia','builtin-joara']) store.setProviderSettings(id, { enabled:false });
  store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:true, priority:1, autoApplyThreshold:0.95 });
  store.setProviderSettings('builtin-ssn', { enabled:true, autoApply:true, priority:2, autoApplyThreshold:0.95 });
}

function harness(root, coverService) {
  const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
  configure(store);
  const service = createMetadataService({
    store,
    transport:{ async fetchProvider() { throw new Error('network must not be used'); } },
    coverService,
    queuePath:path.join(root, 'queue.json'),
    bulkDir:path.join(root, 'batches'),
    enabled:true,
    concurrency:1,
    maxJobs:16,
    maxAttempts:1,
    pollMs:10
  });
  return { store, service };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v769-metadata-'));
  try {
    const naver = getMetadataProvider('builtin-naver-series');
    const ssn = { id:'builtin-ssn', name:'소설넷', adapterKey:'ssn-series-v1', revision:1 };

    let coverCacheCalls = 0;
    const remote = harness(path.join(root, 'remote-cover'), {
      async cacheRemoteCover(provider, remoteUrl) {
        coverCacheCalls += 1;
        assert.equal(provider.id, 'builtin-ssn');
        assert.equal(remoteUrl, 'https://example.com/cover.jpg');
        return { assetId:'a'.repeat(64), url:`/api/metadata/covers/${'a'.repeat(64)}`, mime:'image/jpeg' };
      }
    });
    const novel = { id:'badge-cover', title:'사월의 상애', author:'한서연', progressAliases:['badge-cover'] };
    const primary = remote.store.saveCandidate(novel, naver, {
      title:'[독점] 사월의 상애 (이용권)', author:'한서연',
      sourceUrl:'https://series.naver.com/novel/detail.series?productNo=769001', remoteId:'769001'
    }, { matchScore:1 });
    const secondary = remote.store.saveCandidate(novel, ssn, {
      title:'사월의 상애 [단행본]', author:'한서연',
      sourceUrl:'https://ssn.so/series/769002/', remoteId:'769002', coverUrl:'https://example.com/cover.jpg'
    }, { matchScore:0.96 });
    assert.equal(primary.data.title, '사월의 상애', 'leading/trailing provider badges must not persist in candidate title');
    assert.equal(secondary.data.title, '사월의 상애', 'trailing single-volume badge must not persist in candidate title');
    assert.equal(secondary.data.coverUrl, null, 'fixture must begin with remote-only cover');

    const queued = await remote.service.applyPending([novel], 'owner');
    const done = await waitFor(() => {
      const current = remote.service.getJob(queued.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(done.status, 'completed', done.lastError);
    const applied = remote.service.getNovelMetadata(novel).applied;
    assert.equal(coverCacheCalls, 1, 'compatible remote-only cover should be hydrated exactly once');
    assert.equal(applied.candidateId, primary.id, 'primary metadata provider must stay unchanged');
    assert.equal(applied.coverCandidateId, secondary.id, 'hydrated secondary cover must be composed');
    assert.equal(applied.coverProviderId, 'builtin-ssn');
    assert.equal(applied.data.coverAssetId, 'a'.repeat(64));

    // Manual titles are user-owned data and must not be rewritten by provider badge cleanup.
    remote.store.saveManualMetadata(novel, { title:'[독점] 사용자가 정한 제목 (이용권)', fields:['title'] });
    assert.equal(remote.store.getAppliedForNovel(novel).data.title, '[독점] 사용자가 정한 제목 (이용권)');
    await remote.service.stop();

    // Regression for high-confidence cover composition: title compatibility slightly below
    // the old 0.985 hard gate may still be safe when provider match score is >= 0.95 and
    // explicit authors agree.
    const relaxed = harness(path.join(root, 'relaxed-title'), { async cacheRemoteCover() { return null; } });
    const longTitle = '가'.repeat(25);
    const nearTitle = `${'가'.repeat(24)}나`;
    const nearScore = metadataTitleSimilarity(longTitle, nearTitle);
    assert(nearScore >= 0.95 && nearScore < 0.985, `fixture score must exercise relaxed cover gate: ${nearScore}`);
    const relaxedNovel = { id:'relaxed-cover', title:longTitle, author:'같은작가', progressAliases:['relaxed-cover'] };
    const relaxedPrimary = relaxed.store.saveCandidate(relaxedNovel, naver, {
      title:longTitle, author:'같은작가', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=769003', remoteId:'769003'
    }, { matchScore:1 });
    const relaxedCover = relaxed.store.saveCandidate(relaxedNovel, ssn, {
      title:nearTitle, author:'같은작가', sourceUrl:'https://ssn.so/series/769004/', remoteId:'769004'
    }, { matchScore:0.96 });
    relaxed.store.updateCandidateCover(relaxedCover.id, { assetId:'b'.repeat(64), url:`/api/metadata/covers/${'b'.repeat(64)}`, mime:'image/jpeg' });
    const relaxedQueued = await relaxed.service.applyPending([relaxedNovel], 'owner');
    const relaxedDone = await waitFor(() => {
      const current = relaxed.service.getJob(relaxedQueued.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(relaxedDone.status, 'completed', relaxedDone.lastError);
    const relaxedApplied = relaxed.service.getNovelMetadata(relaxedNovel).applied;
    assert.equal(relaxedApplied.candidateId, relaxedPrimary.id);
    assert.equal(relaxedApplied.coverCandidateId, relaxedCover.id, '>=95% compatible cover with matching author should compose');
    assert.equal(relaxedApplied.data.coverAssetId, 'b'.repeat(64));
    await relaxed.service.stop();

    console.log(JSON.stringify({
      pass:'v769-metadata-title-cover-composition-pass',
      providerTitleBadgesRemoved:true,
      manualTitlePreserved:true,
      remoteCoverHydrated:true,
      highConfidenceCoverComposed:true,
      relaxedTitleScore:nearScore
    }));
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
