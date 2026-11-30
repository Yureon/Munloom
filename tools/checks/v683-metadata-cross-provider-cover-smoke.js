#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const {
  createMetadataService,
  METADATA_CROSS_PROVIDER_COVER_COMPOSITION_PASS
} = require('../../server/services/metadata-service');
const { metadataTitleSimilarity } = require('../../server/services/metadata-site-adapters');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');

function waitFor(check, timeoutMs = 7000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try {
        const value = check();
        if (value) return resolve(value);
      } catch (error) { return reject(error); }
      if (Date.now() - started > timeoutMs) return reject(new Error('cross-provider cover smoke timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

function configureProviders(store) {
  for (const id of ['builtin-kakaopage','builtin-novelpia','builtin-munpia','builtin-joara']) {
    store.setProviderSettings(id, { enabled:false });
  }
  store.setProviderSettings('builtin-naver-series', { enabled:true, autoApply:true, priority:1, autoApplyThreshold:0.95 });
  store.setProviderSettings('builtin-ssn', { enabled:true, autoApply:true, priority:2, autoApplyThreshold:0.95 });
}

function serviceHarness(root, options = {}) {
  const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
  configureProviders(store);
  let virtualNow = 0;
  const service = createMetadataService({
    store,
    transport:options.transport || { async fetchProvider() { throw new Error('network must not be used'); } },
    coverService:options.coverService || { async cacheRemoteCover() { return null; } },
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
  return { store, service };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v683-cover-compose-'));
  try {
    const persisted = serviceHarness(path.join(root, 'persisted'));
    const persistedNovel = { id:'persisted-cover', title:'표지 합성 작품', author:'검증작가', progressAliases:['persisted-cover'] };
    const naverProvider = getMetadataProvider('builtin-naver-series');
    const ssnProvider = { id:'builtin-ssn', name:'소설넷', adapterKey:'ssn-series-v1', revision:1 };
    const primary = persisted.store.saveCandidate(persistedNovel, naverProvider, {
      remoteId:'100001', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=100001',
      title:persistedNovel.title, author:persistedNovel.author, synopsis:'네이버 시리즈 기준 정보'
    }, { matchScore:1 });
    const cover = persisted.store.saveCandidate(persistedNovel, ssnProvider, {
      remoteId:'200001', sourceUrl:'https://ssn.so/series/200001/',
      title:persistedNovel.title, author:persistedNovel.author, synopsis:'소설넷 보조 정보',
      coverUrl:'https://cdn1.munpia.com/v2/files/cover/test'
    }, { matchScore:1 });
    persisted.store.updateCandidateCover(cover.id, { assetId:'cover_asset_persisted', url:'/api/metadata/covers/cover_asset_persisted', mime:'image/jpeg' });
    await persisted.store.flush();

    const queued = await persisted.service.applyPending([persistedNovel], 'owner');
    const completed = await waitFor(() => {
      const current = persisted.service.getJob(queued.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(completed.status, 'completed', completed.lastError);
    const persistedApplied = persisted.service.getNovelMetadata(persistedNovel).applied;
    assert.equal(persistedApplied.candidateId, primary.id, 'higher-priority provider must remain the primary metadata source');
    assert.equal(persistedApplied.providerId, 'builtin-naver-series');
    assert.equal(persistedApplied.coverCandidateId, cover.id, 'lower-priority cover candidate must be composed');
    assert.equal(persistedApplied.coverProviderId, 'builtin-ssn');
    assert.equal(persistedApplied.data.coverAssetId, 'cover_asset_persisted');
    await persisted.service.stop();

    // Regression: cover composition must not inherit the secondary provider's
    // full-metadata auto-apply threshold. A near-identical title can be safe for
    // cover composition even when its candidate matchScore is below 95%.
    const threshold = serviceHarness(path.join(root, 'threshold-decoupling'));
    const thresholdTitle = '가'.repeat(180);
    const thresholdCoverTitle = `${'가'.repeat(179)}나`;
    const thresholdNovel = { id:'threshold-cover', title:thresholdTitle, author:'검증작가', progressAliases:['threshold-cover'] };
    const thresholdPrimary = threshold.store.saveCandidate(thresholdNovel, naverProvider, {
      remoteId:'100002', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=100002',
      title:thresholdTitle, author:thresholdNovel.author, synopsis:'네이버 시리즈 기준 정보'
    }, { matchScore:1 });
    const thresholdCover = threshold.store.saveCandidate(thresholdNovel, ssnProvider, {
      remoteId:'200002', sourceUrl:'https://ssn.so/series/200002/',
      title:thresholdCoverTitle, author:thresholdNovel.author, synopsis:'소설넷 보조 정보',
      coverUrl:'https://cdn1.munpia.com/v2/files/cover/threshold-test'
    }, { matchScore:0.94 });
    threshold.store.updateCandidateCover(thresholdCover.id, { assetId:'cover_asset_threshold', url:'/api/metadata/covers/cover_asset_threshold', mime:'image/jpeg' });
    await threshold.store.flush();
    assert(metadataTitleSimilarity(thresholdTitle, thresholdCoverTitle) >= 0.985, 'fixture must satisfy cover title compatibility');
    assert(metadataTitleSimilarity(thresholdTitle, thresholdCoverTitle) < 0.999, 'fixture must not trigger exact-title auto-apply eligibility');
    const thresholdQueued = await threshold.service.applyPending([thresholdNovel], 'owner');
    const thresholdDone = await waitFor(() => {
      const current = threshold.service.getJob(thresholdQueued.job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(thresholdDone.status, 'completed', thresholdDone.lastError);
    const thresholdApplied = threshold.service.getNovelMetadata(thresholdNovel).applied;
    assert.equal(thresholdApplied.candidateId, thresholdPrimary.id, 'primary metadata source must stay unchanged');
    assert.equal(thresholdApplied.coverCandidateId, thresholdCover.id, 'compatible cover below secondary auto-apply threshold must still compose');
    assert.equal(thresholdApplied.coverProviderId, 'builtin-ssn');
    assert.equal(thresholdApplied.data.coverAssetId, 'cover_asset_threshold');
    await threshold.service.stop();

    const calls = [];
    const title = '실시간 표지 합성 작품';
    const author = '검증작가';
    const naverSearch = `<!doctype html><html><body><ul class="lst_list"><li><h3><a href="/novel/detail.series?productNo=300001">${title}</a></h3><span class="author">글 ${author}</span></li></ul></body></html>`;
    const naverDetail = `<!doctype html><html><head><link rel="canonical" href="https://series.naver.com/novel/detail.series?productNo=300001"><meta property="og:title" content="${title}"><meta property="og:description" content="#NOVEL, 줄거리: 네이버 기준 소개"></head><body><ul class="end_info"><li class="info_lst"><ul><li><span>글</span><a>${author}</a></li><li><span>연재중</span></li></ul></li></ul></body></html>`;
    const ssnSearch = `<!doctype html><html><body><article><a href="/profile/author/1/series/">${author}</a><h3><a href="/series/400001/">${title}</a></h3></article></body></html>`;
    const ssnDetail = `<!doctype html><html><head><link rel="canonical" href="https://ssn.so/series/400001/"><meta property="og:title" content="${title}"><meta property="og:description" content="소설넷 보조 소개"><meta property="og:image" content="https://cdn1.munpia.com/v2/files/cover/live-test"></head><body><a href="/profile/author/1/series/">${author}</a><h1>${title}</h1></body></html>`;
    const live = serviceHarness(path.join(root, 'live'), {
      transport:{
        async fetchProvider(provider, url, request = {}) {
          calls.push({ providerId:provider.id, url, variant:request.variant || '' });
          const parsed = new URL(url);
          let body = '';
          if (provider.id === 'builtin-naver-series') body = parsed.pathname.includes('/search/') ? naverSearch : naverDetail;
          else if (provider.id === 'builtin-ssn') body = parsed.pathname === '/series/' ? ssnSearch : ssnDetail;
          else throw new Error(`unexpected provider ${provider.id}`);
          return { statusCode:200, body, finalUrl:url, headers:{ 'content-type':'text/html' } };
        }
      },
      coverService:{
        async cacheRemoteCover(provider, remoteUrl) {
          assert.equal(provider.id, 'builtin-ssn');
          assert.match(remoteUrl, /cdn1\.munpia\.com/);
          return { assetId:'cover_asset_live', url:'/api/metadata/covers/cover_asset_live', mime:'image/jpeg' };
        }
      }
    });
    const liveNovel = { id:'live-cover', title, author, progressAliases:['live-cover'] };
    const job = await live.service.collect(liveNovel, { providerIds:['builtin-naver-series','builtin-ssn'] }, 'owner');
    const liveDone = await waitFor(() => {
      const current = live.service.getJob(job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(liveDone.status, 'completed', liveDone.lastError);
    assert(calls.some(call => call.providerId === 'builtin-ssn'), 'a perfect primary candidate without cover must not stop lower-priority provider collection');
    const liveApplied = live.service.getNovelMetadata(liveNovel).applied;
    assert.equal(liveApplied.providerId, 'builtin-naver-series');
    assert.equal(liveApplied.coverProviderId, 'builtin-ssn');
    assert.equal(liveApplied.data.coverAssetId, 'cover_asset_live');
    assert.equal(liveDone.result.coverCompositionPass, undefined, 'job result should remain backward-compatible');
    await live.service.stop();

    assert.equal(METADATA_CROSS_PROVIDER_COVER_COMPOSITION_PASS, 'v683-metadata-cross-provider-cover-composition-pass');
    console.log(JSON.stringify({
      pass:'v683-metadata-cross-provider-cover-pass',
      primaryProvider:liveApplied.providerId,
      coverProvider:liveApplied.coverProviderId,
      lowerProviderCollected:true,
      belowThresholdCoverComposed:true
    }));
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
