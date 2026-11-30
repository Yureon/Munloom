#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataService, METADATA_COMPOSITION_SAFETY_PASS } = require('../../server/services/metadata-service');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');

function waitFor(check, timeoutMs = 6000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); }
      catch (error) { return reject(error); }
      if (Date.now() - started > timeoutMs) return reject(new Error('v720 composition safety timeout'));
      setTimeout(tick, 15);
    };
    tick();
  });
}

async function runApply(service, novels) {
  const queued = await service.applyPending(novels, 'owner');
  if (!queued.job) return queued;
  const done = await waitFor(() => {
    const job = service.getJob(queued.job.id);
    return job && ['completed','failed'].includes(job.status) ? job : null;
  });
  assert.equal(done.status, 'completed', done.lastError);
  return { ...queued, done };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v720-compose-safety-'));
  let service;
  try {
    const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
    for (const id of ['builtin-kakaopage','builtin-joara','builtin-novelpia','builtin-munpia']) store.setProviderSettings(id, { enabled:false });
    store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:true, priority:1, autoApplyThreshold:0.95 });
    store.setProviderSettings('builtin-ssn', { enabled:true, autoApply:true, priority:2, autoApplyThreshold:0.95 });
    const naver = getMetadataProvider('builtin-naver-series');
    const ssn = getMetadataProvider('builtin-ssn');
    assert(naver && ssn);

    let virtualNow = 0;
    service = createMetadataService({
      store,
      transport:{ async fetchProvider() { throw new Error('network must not be used'); } },
      coverService:{ async cacheRemoteCover() { return null; } },
      queuePath:path.join(root, 'queue.json'), bulkDir:path.join(root, 'batches'), enabled:true,
      concurrency:1, maxJobs:16, maxAttempts:1, pollMs:10, requestIntervalMs:3000,
      now:() => virtualNow, delay:async ms => { virtualNow += ms; }, random:() => 0
    });

    // 1) Same exact title with conflicting authors must remain manual review when the library has no author.
    const ambiguous = { id:'ambiguous', title:'동명의 작품', progressAliases:['ambiguous'] };
    store.saveCandidate(ambiguous, naver, {
      remoteId:'n-amb', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=101', title:ambiguous.title, author:'작가A', synopsis:'A 작품'
    }, { matchScore:0.95 });
    store.saveCandidate(ambiguous, ssn, {
      remoteId:'s-amb', sourceUrl:'https://ssn.so/series/102/', title:ambiguous.title, author:'작가B', synopsis:'B 작품'
    }, { matchScore:0.95 });
    await store.flush();
    const ambiguousApply = await runApply(service, [ambiguous]);
    assert.equal(ambiguousApply.count, 0, 'conflicting same-title works must not auto-apply');
    assert.equal(ambiguousApply.manualReview, 1);
    assert.equal(service.getNovelMetadata(ambiguous).applied, null);

    // 2) Candidates below a provider-declared parser safety floor stay visible but cannot auto-apply.
    const stale = { id:'stale', title:'구버전 후보', author:'정상작가', progressAliases:['stale'] };
    const staleNaver = { ...naver, adapter:{ ...naver.adapter, revision:7 } };
    const staleCandidate = store.saveCandidate(stale, staleNaver, {
      remoteId:'n-stale', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=103', title:stale.title, author:stale.author, synopsis:'오래된 parser 후보'
    }, { matchScore:1 });
    assert.equal(staleCandidate.adapterRevision, 7);
    await store.flush();
    const staleApply = await runApply(service, [stale]);
    assert.equal(staleApply.count, 0, 'stale adapter candidate must not auto-apply');
    assert.equal(service.getNovelMetadata(stale).applied, null);
    assert.equal(service.getNovelMetadata(stale).candidates.length, 1, 'stale candidate should remain available for inspection/manual review');

    // 3) Recomposition must not bypass autoApply=false for an already-applied primary.
    const disabled = { id:'disabled', title:'자동적용 비활성', author:'작가', progressAliases:['disabled'] };
    const disabledPrimary = store.saveCandidate(disabled, naver, {
      remoteId:'n-dis', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=104', title:disabled.title, author:disabled.author, synopsis:'기존 소개'
    }, { matchScore:1 });
    store.applyCandidate(disabled, disabledPrimary.id, ['title','author','synopsis']);
    const enrich = store.saveCandidate(disabled, ssn, {
      remoteId:'s-dis', sourceUrl:'https://ssn.so/series/104/', title:disabled.title, author:disabled.author,
      synopsis:'새 후보의 더 긴 소개입니다. '.repeat(8), tags:['합성되면안됨']
    }, { matchScore:0.99 });
    assert(enrich.id);
    store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:false, priority:1, autoApplyThreshold:0.95 });
    await store.flush();
    const disabledApply = await runApply(service, [disabled]);
    assert.equal(disabledApply.count, 0, 'disabled primary must not be silently recomposed');
    const disabledApplied = service.getNovelMetadata(disabled).applied;
    assert.equal(disabledApplied.data.synopsis, '기존 소개');
    assert(!Array.isArray(disabledApplied.data.tags) || !disabledApplied.data.tags.includes('합성되면안됨'));

    // Restore auto-apply for the stale-field refresh scenario.
    store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:true, priority:1, autoApplyThreshold:0.95 });

    // 4) If the same current candidate is refreshed and a web field disappears, remove the stale applied field.
    const refresh = { id:'refresh', title:'필드 정리 작품', author:'작가', progressAliases:['refresh'] };
    const first = store.saveCandidate(refresh, naver, {
      remoteId:'n-refresh', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=105',
      title:refresh.title, author:refresh.author, synopsis:'초기 소개', tags:['오래된태그'], genres:['오래된장르']
    }, { matchScore:1 });
    await store.flush();
    const firstApply = await runApply(service, [refresh]);
    assert.equal(firstApply.count, 1);
    let applied = service.getNovelMetadata(refresh).applied;
    assert.deepEqual(applied.data.tags, ['오래된태그']);
    assert.deepEqual(applied.data.genres, ['오래된장르']);

    const refreshed = store.saveCandidate(refresh, naver, {
      remoteId:'n-refresh', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=105',
      title:refresh.title, author:refresh.author, synopsis:'수정된 소개'
    }, { matchScore:1 });
    assert.equal(refreshed.id, first.id, 'same provider identity should update the existing candidate');
    await store.flush();
    const reapply = await runApply(service, [refresh]);
    assert.equal(reapply.count, 1);
    applied = service.getNovelMetadata(refresh).applied;
    assert.equal(applied.data.synopsis, '수정된 소개');
    assert.equal(Object.prototype.hasOwnProperty.call(applied.data, 'tags'), false, 'stale tags must be cleared when the same source no longer provides them');
    assert.equal(Object.prototype.hasOwnProperty.call(applied.data, 'genres'), false, 'stale genres must be cleared when the same source no longer provides them');
    assert(!applied.fields.includes('tags'));
    assert(!applied.fields.includes('genres'));

    assert.equal(METADATA_COMPOSITION_SAFETY_PASS, 'v720-metadata-composition-safety-pass');
    console.log(JSON.stringify({
      pass:METADATA_COMPOSITION_SAFETY_PASS,
      ambiguousManualReview:ambiguousApply.manualReview,
      staleRevisionCandidate:staleCandidate.adapterRevision,
      disabledRecomposeBlocked:true,
      staleFieldsCleared:true
    }));
  } finally {
    if (service) await service.stop();
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
