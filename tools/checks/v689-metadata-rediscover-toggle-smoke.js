#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');
const { createMetadataService, METADATA_BULK_REDISCOVER_ALL_PASS } = require('../../server/services/metadata-service');

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v689-rediscover-'));
  let service;
  try {
    const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
    const provider = getMetadataProvider('builtin-naver-series');
    const webNovel = { id:'web-refresh', title:'웹 갱신 작품', author:'검증작가', progressAliases:['web-refresh'] };
    const manualNovel = { id:'manual-refresh', title:'수동 재탐색 작품', author:'검증작가', progressAliases:['manual-refresh'] };
    const candidate = store.saveCandidate(webNovel, provider, {
      remoteId:'n1', sourceUrl:'https://series.naver.com/novel/detail.series?productNo=1',
      title:webNovel.title, author:webNovel.author, synopsis:'기존 웹 메타데이터'
    }, { matchScore:1 });
    store.applyCandidate(webNovel, candidate.id, ['title','author','synopsis']);
    store.saveManualMetadata(manualNovel, { title:manualNovel.title, author:manualNovel.author, synopsis:'사용자 수동 메타데이터', fields:['title','author','synopsis'] });
    await store.flush();

    service = createMetadataService({
      store,
      transport:{ async fetchProvider() { throw Object.assign(new Error('synthetic network block'), { code:'SYNTHETIC_NETWORK_BLOCK' }); } },
      coverService:{ async cacheRemoteCover() { return null; } },
      queuePath:path.join(root, 'queue.json'), bulkDir:path.join(root, 'batches'),
      enabled:true, concurrency:1, maxJobs:16, maxAttempts:1, pollMs:60000, requestIntervalMs:3000
    });

    const protectedRefresh = await service.refreshAll([webNovel, manualNovel], { providerIds:['builtin-naver-series'], rediscoverAll:false }, 'owner');
    assert.equal(protectedRefresh.count, 1, 'normal refresh must keep manual metadata outside the provider search batch');
    assert.equal(protectedRefresh.job.rediscoverAll, false);

    const forcedRefresh = await service.refreshAll([webNovel, manualNovel], { providerIds:['builtin-naver-series'], rediscoverAll:true }, 'owner');
    assert.equal(forcedRefresh.count, 2, 'full rediscovery must include manual metadata works in the provider search batch');
    assert(forcedRefresh.job, 'full rediscovery must enqueue a durable bulk job');
    assert.equal(forcedRefresh.job.mode, 'refresh');
    assert.equal(forcedRefresh.job.bulkScope, 'refresh-all');
    assert.equal(forcedRefresh.job.rediscoverAll, true);
    assert.notEqual(forcedRefresh.job.id, protectedRefresh.job.id, 'normal refresh and full rediscovery must not dedupe into the same active job');
    assert.equal(protectedRefresh.job.dedupeKey, JSON.stringify({ type:'collect-bulk', mode:'refresh', novelId:'', targetUrl:'', providerIds:['builtin-naver-series'] }), 'ordinary refresh key must preserve the pre-v689 format for restart/dedupe compatibility');
    assert.equal(forcedRefresh.job.dedupeKey, JSON.stringify({ type:'collect-bulk', mode:'refresh', novelId:'', targetUrl:'', providerIds:['builtin-naver-series'], rediscoverAll:true }), 'full rediscovery must add an explicit dedupe discriminator');
    assert.equal(forcedRefresh.pass, METADATA_BULK_REDISCOVER_ALL_PASS);
    assert.equal(METADATA_BULK_REDISCOVER_ALL_PASS, 'v689-metadata-bulk-rediscover-all-pass');

    const manualBefore = store.getAppliedForNovel(manualNovel);
    assert.equal(manualBefore.providerId, 'manual');
    assert.equal(manualBefore.data.synopsis, '사용자 수동 메타데이터');

    await service.cancelJob(protectedRefresh.job.id);
    await service.cancelJob(forcedRefresh.job.id);

    const route = fs.readFileSync(path.join(__dirname, '../../server/routes/metadata-routes.js'), 'utf8');
    const page = fs.readFileSync(path.join(__dirname, '../../public/scripts/rebuild/metadata-page.mjs'), 'utf8');
    const html = fs.readFileSync(path.join(__dirname, '../../public/metadata.html'), 'utf8');
    const css = fs.readFileSync(path.join(__dirname, '../../public/styles/metadata-page.css'), 'utf8');
    const svc = fs.readFileSync(path.join(__dirname, '../../server/services/metadata-service.js'), 'utf8');
    assert(html.includes('id="metadata-rediscover-all-toggle"') && html.includes('전체 재탐색'), 'metadata page rediscovery toggle missing');
    assert(page.includes("document.getElementById('metadata-rediscover-all-toggle')?.checked === true"), 'metadata page does not read rediscovery toggle state');
    assert(page.includes('api.refreshAllMetadata({ providerIds:enabledProviders, rediscoverAll })'), 'rediscovery state is not sent to refresh API');
    assert(route.includes('rediscoverAll:req.body && req.body.rediscoverAll === true'), 'refresh route does not validate/forward rediscovery flag');
    assert(svc.includes("if (!rediscoverAll && String(existingApplied && existingApplied.providerId || '') === 'manual') continue;"), 'batch writer manual protection must be conditional on rediscovery flag');
    assert(svc.includes("if (!rediscoverAll && String(existingApplied && existingApplied.providerId || '') === 'manual') skipped += 1;"), 'bulk processor manual protection must be conditional on rediscovery flag');
    assert(css.includes('.metadata-rediscover-toggle') && css.includes('.metadata-rediscover-track'), 'rediscovery toggle styling missing');

    console.log(JSON.stringify({ pass:'v689-metadata-rediscover-toggle-smoke-pass', protectedCount:protectedRefresh.count, rediscoverCount:forcedRefresh.count, manualProvider:manualBefore.providerId }));
  } finally {
    if (service) await service.stop();
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
