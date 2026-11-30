#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService, V687_METADATA_FIELD_COMPOSITION_PASS } = require('../../server/services/metadata-store-service');
const { createMetadataService, METADATA_CROSS_PROVIDER_FIELD_COMPOSITION_PASS } = require('../../server/services/metadata-service');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');

function waitFor(check, timeoutMs = 7000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); }
      catch (error) { return reject(error); }
      if (Date.now() - started > timeoutMs) return reject(new Error('v687 metadata field composition timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v687-field-compose-'));
  let service;
  try {
    const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
    for (const id of ['builtin-kakaopage','builtin-joara']) store.setProviderSettings(id, { enabled:false });
    store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:true, priority:1, autoApplyThreshold:0.95 });
    store.setProviderSettings('builtin-ssn', { enabled:true, autoApply:true, priority:2, autoApplyThreshold:0.95 });
    store.setProviderSettings('builtin-novelpia', { enabled:true, autoApply:true, priority:3, autoApplyThreshold:0.95 });
    store.setProviderSettings('builtin-munpia', { enabled:true, autoApply:true, priority:4, autoApplyThreshold:0.95 });

    let virtualNow = 0;
    service = createMetadataService({
      store,
      transport:{ async fetchProvider() { throw new Error('network must not be used'); } },
      coverService:{ async cacheRemoteCover() { return null; } },
      queuePath:path.join(root, 'queue.json'),
      bulkDir:path.join(root, 'batches'),
      enabled:true,
      concurrency:1,
      maxJobs:16,
      maxAttempts:1,
      pollMs:10,
      requestIntervalMs:3000,
      now:() => virtualNow,
      delay:async ms => { virtualNow += ms; },
      random:() => 0
    });

    const novel = { id:'compose', title:'합성 메타데이터 작품', author:'검증작가', progressAliases:['compose'] };
    const naver = getMetadataProvider('builtin-naver-series');
    const ssn = { id:'builtin-ssn', name:'소설넷', adapterKey:'ssn-series-v1', revision:2 };
    const novelpia = { id:'builtin-novelpia', name:'노벨피아', adapterKey:'novelpia-webnovel-v1', revision:1 };
    const munpia = { id:'builtin-munpia', name:'문피아', adapterKey:'munpia-webnovel-v1', revision:1 };

    const primary = store.saveCandidate(novel, naver, {
      remoteId:'n1', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=1',
      title:novel.title, author:novel.author,
      synopsis:'짧은 소개입니다.',
      publicationStatus:'연재중'
    }, { matchScore:1 });

    const secondary = store.saveCandidate(novel, ssn, {
      remoteId:'s1', sourceUrl:'https://ssn.so/series/1/',
      title:novel.title, author:novel.author,
      synopsis:'이 작품은 여러 세계를 오가며 성장하는 주인공의 여정을 자세히 설명하는 충분히 긴 작품 소개입니다. 인물 관계와 세계관의 특징도 함께 담겨 있습니다.',
      genres:['판타지'], tags:['성장','헌터','현대판타지'],
      coverUrl:'https://cdn1.munpia.com/v2/files/cover/compose'
    }, { matchScore:0.94 });
    store.updateCandidateCover(secondary.id, { assetId:'cover_asset_v687', url:'/api/metadata/covers/cover_asset_v687', mime:'image/jpeg' });

    const tertiary = store.saveCandidate(novel, novelpia, {
      remoteId:'p1', sourceUrl:'https://novelpia.com/novel/1',
      title:novel.title, author:novel.author,
      genres:['현대판타지','판타지'], tags:['성장','아카데미','먼치킨'],
      publicationYear:2026, sourceLanguage:'ko'
    }, { matchScore:0.96 });

    store.saveCandidate(novel, munpia, {
      remoteId:'m1', sourceUrl:'https://novel.munpia.com/1',
      title:novel.title, author:'전혀다른작가',
      synopsis:'잘못된 작품에서 들어오면 안 되는 소개입니다.',
      genres:['오염장르'], tags:['오염태그']
    }, { matchScore:1 });

    await store.flush();
    const queued = await service.applyPending([novel], 'owner');
    const completed = await waitFor(() => {
      const current = service.getJob(queued.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(completed.status, 'completed', completed.lastError);

    const applied = service.getNovelMetadata(novel).applied;
    assert(applied, 'metadata must be auto-applied');
    assert.equal(applied.providerId, 'builtin-naver-series', 'primary provider identity must remain score/priority winner');
    assert.equal(applied.candidateId, primary.id);
    assert.equal(applied.data.title, novel.title);
    assert.equal(applied.data.author, novel.author);
    assert.equal(applied.data.publicationStatus, '연재중', 'primary status must remain authoritative when present');
    assert.equal(applied.data.publicationYear, 2026, 'missing scalar field must be enriched from compatible provider');
    assert.equal(applied.data.sourceLanguage, 'ko');
    assert.equal(applied.data.synopsis, secondary.data.synopsis, 'richer compatible synopsis must win');
    assert.equal(applied.data.coverAssetId, 'cover_asset_v687');
    assert.deepEqual(applied.data.genres, ['현대판타지','판타지']);
    assert.deepEqual(applied.data.tags, ['성장','아카데미','먼치킨','헌터','현대판타지']);
    assert(!applied.data.tags.includes('오염태그'), 'author-incompatible candidate must not enrich tags');
    assert(!applied.data.genres.includes('오염장르'), 'author-incompatible candidate must not enrich genres');
    assert.equal(applied.coverProviderId, 'builtin-ssn');
    assert.equal(applied.composed, true);
    assert.deepEqual(new Set(applied.compositionProviderIds), new Set(['builtin-naver-series','builtin-ssn','builtin-novelpia']));
    assert.equal(applied.compositionPass, V687_METADATA_FIELD_COMPOSITION_PASS);
    assert.equal(applied.fieldSources.synopsis.providerId, 'builtin-ssn');
    assert.equal(applied.fieldSources.publicationYear.providerId, 'builtin-novelpia');
    assert.equal(applied.fieldSources.cover.providerId, 'builtin-ssn');
    assert.deepEqual(applied.fieldSources.tags.map(item => item.providerId), ['builtin-novelpia','builtin-ssn']);
    assert.equal(METADATA_CROSS_PROVIDER_FIELD_COMPOSITION_PASS, 'v687-metadata-cross-provider-field-composition-pass');

    // Existing provider-applied metadata must be recomposable from newly retained
    // candidates without changing the already selected primary candidate.
    const existingNovel = { id:'existing-compose', title:'기존 적용 합성 작품', author:'검증작가', progressAliases:['existing-compose'] };
    const existingPrimary = store.saveCandidate(existingNovel, naver, {
      remoteId:'n-existing', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=2',
      title:existingNovel.title, author:existingNovel.author, synopsis:'기존 짧은 소개', publicationStatus:'연재중'
    }, { matchScore:1 });
    await store.flush();
    const firstApply = await service.applyPending([existingNovel], 'owner');
    const firstDone = await waitFor(() => {
      const current = firstApply.job && service.getJob(firstApply.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert(firstDone && firstDone.status === 'completed');
    let existingApplied = service.getNovelMetadata(existingNovel).applied;
    assert.equal(existingApplied.candidateId, existingPrimary.id);
    assert.equal(existingApplied.composed, false);

    const laterCandidate = store.saveCandidate(existingNovel, ssn, {
      remoteId:'s-existing', sourceUrl:'https://ssn.so/series/2/', title:existingNovel.title, author:existingNovel.author,
      synopsis:'나중에 수집된 더 풍부한 작품 소개입니다. '.repeat(8), genres:['판타지'], tags:['성장','회귀','헌터'],
      coverUrl:'https://cdn1.munpia.com/v2/files/cover/existing-compose'
    }, { matchScore:0.97 });
    store.updateCandidateCover(laterCandidate.id, { assetId:'cover_asset_existing', url:'/api/metadata/covers/cover_asset_existing', mime:'image/jpeg' });
    await store.flush();
    const recompose = await service.applyPending([existingNovel], 'owner');
    const recomposeDone = await waitFor(() => {
      const current = recompose.job && service.getJob(recompose.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert(recomposeDone && recomposeDone.status === 'completed');
    existingApplied = service.getNovelMetadata(existingNovel).applied;
    assert.equal(existingApplied.candidateId, existingPrimary.id, 'recomposition must preserve existing primary selection');
    assert.equal(existingApplied.composed, true);
    assert.equal(existingApplied.data.coverAssetId, 'cover_asset_existing');
    assert.deepEqual(existingApplied.data.tags, ['성장','회귀','헌터']);

    // Manual edits remain authoritative and are never silently recomposed by the
    // bulk auto-composition path.
    await store.saveManualMetadataDurably(existingNovel, { synopsis:'사용자가 직접 작성한 소개', fields:['synopsis'] });
    const manualBefore = service.getNovelMetadata(existingNovel).applied;
    assert.equal(manualBefore.providerId, 'manual');
    const manualAttempt = await service.applyPending([existingNovel], 'owner');
    assert.equal(manualAttempt.count, 0, 'manual metadata must be excluded from automatic recomposition');
    const manualAfter = service.getNovelMetadata(existingNovel).applied;
    assert.equal(manualAfter.data.synopsis, '사용자가 직접 작성한 소개');
    assert.equal(manualAfter.fieldSources.synopsis.providerId, 'manual');

    console.log(JSON.stringify({
      pass:'v687-metadata-field-composition-smoke-pass',
      primaryProvider:applied.providerId,
      providers:applied.compositionProviderIds,
      tags:applied.data.tags,
      genres:applied.data.genres,
      coverProvider:applied.coverProviderId
    }));
  } finally {
    if (service) await service.stop();
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
