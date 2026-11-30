#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataService } = require('../../server/services/metadata-service');

function waitFor(check, timeoutMs = 5000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); } catch (error) { return reject(error); }
      if (Date.now() - start > timeoutMs) return reject(new Error('v718 NovelPia auto-search smoke timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}
function disableOtherProviders(store) {
  for (const id of ['builtin-ssn','builtin-naver-series','builtin-kakaopage','builtin-munpia','builtin-joara']) {
    store.setProviderSettings(id, { enabled:false });
  }
  store.setProviderSettings('builtin-novelpia', { enabled:true, autoApply:true, priority:1 });
}
async function runScenario(root, mode) {
  const calls = [];
  const adultDetail = fs.readFileSync(path.join(__dirname, '../fixtures/metadata/novelpia-adult-detail.html'), 'utf8');
  const mobileSearch = fs.readFileSync(path.join(__dirname, '../fixtures/metadata/novelpia-webnovel-v1/r10/search-mobile.html'), 'utf8');
  const standardJson = JSON.stringify({ status:200, result:{ novels:[] } });
  const adultJson = JSON.stringify({ status:200, result:{ novels:[{ novel_no:'294489', novel_name:'재벌집 망나니가 되었다', writer_nick:'물랑말랑' }] } });
  const publicAgeGate = fs.readFileSync(path.join(__dirname, '../fixtures/metadata/novelpia-webnovel-v1/r2/age-gate.json'), 'utf8');
  const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
  disableOtherProviders(store);

  const transport = {
    async fetchProvider(_provider, url, options = {}) {
      const parsed = new URL(url);
      calls.push({ via:'transport', path:parsed.pathname, age:parsed.searchParams.get('novel_age'), variant:options.variant || '', profile:options.profile || '' });
      if (parsed.pathname === '/proc/novel') {
        if (mode === 'public-age-gate') return { statusCode:200, body:publicAgeGate, finalUrl:url, headers:{ 'content-type':'application/json' } };
        return { statusCode:200, body:standardJson, finalUrl:url, headers:{ 'content-type':'application/json' } };
      }
      if (parsed.pathname === '/novel/294489') return { statusCode:200, body:adultDetail, finalUrl:url, headers:{ 'content-type':'text/html' } };
      throw new Error(`unexpected public URL ${url}`);
    }
  };
  const playwrightService = {
    describe:() => ({ supported:true, configured:true, status:'ready', enabled:true }),
    canFetch:() => true,
    async fetchProvider(_provider, url, options = {}) {
      const parsed = new URL(url);
      calls.push({ via:'playwright', path:parsed.pathname, age:parsed.searchParams.get('novel_age'), variant:options.variant || '', profile:options.profile || '', sameOrigin:options.browserSameOriginRequired === true });
      if (parsed.pathname === '/proc/novel') {
        assert.equal(parsed.searchParams.get('novel_age'), '19', 'authenticated NovelPia search must be the mature variant');
        assert.equal(options.browserSameOriginRequired, true, 'adult NovelPia search must use same-origin page fetch so restored web storage is visible');
        if (mode === 'adult-block-mobile-recovery') {
          throw Object.assign(new Error('adult API variant blocked'), { code:'METADATA_PROVIDER_ACCESS_BLOCKED' });
        }
        return { statusCode:200, body:adultJson, finalUrl:url, headers:{ 'content-type':'application/json' } };
      }
      if (parsed.pathname === '/search') {
        assert.equal(options.renderRequired, true, 'mobile recovery must be rendered');
        return { statusCode:200, body:mobileSearch, finalUrl:url, headers:{ 'content-type':'text/html' } };
      }
      if (parsed.pathname === '/novel/294489') return { statusCode:200, body:adultDetail, finalUrl:url, headers:{ 'content-type':'text/html' } };
      throw new Error(`unexpected Playwright URL ${url}`);
    }
  };

  let virtualNow = 0;
  const service = createMetadataService({
    store,
    transport,
    playwrightService,
    coverService:{ cacheRemoteCover:async() => null },
    queuePath:path.join(root, 'queue.json'),
    bulkDir:path.join(root, 'batches'),
    enabled:true,
    requestIntervalMs:3000,
    now:() => virtualNow,
    delay:async ms => { virtualNow += ms; },
    random:() => 0,
    concurrency:1,
    maxJobs:8,
    maxAttempts:1,
    pollMs:10
  });
  const novel = { id:`np-${mode}`, title:'재벌집 망나니가 되었다', author:'물랑말랑', progressAliases:[`np-${mode}`] };
  try {
    const job = await service.collect(novel, { providerIds:['builtin-novelpia'] }, 'owner');
    const completed = await waitFor(() => {
      const current = service.getJob(job.id);
      return current && ['completed','failed'].includes(current.status) ? current : null;
    });
    assert.equal(completed.status, 'completed', completed.lastError);
    const metadata = service.getNovelMetadata(novel);
    assert(metadata.applied, 'NovelPia auto-search candidate should be applied');
    assert.equal(metadata.applied.data.title, novel.title);
    return { calls, appliedProvider:metadata.applied.providerId };
  } finally {
    await service.stop();
  }
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v718-novelpia-auto-search-'));
  try {
    const ageGateRecovery = await runScenario(path.join(root, 'age-gate'), 'public-age-gate');
    assert(ageGateRecovery.calls.some(call => call.via === 'playwright' && call.path === '/proc/novel' && call.sameOrigin), 'public age gate must continue into authenticated adult search');

    const mobileRecovery = await runScenario(path.join(root, 'mobile-recovery'), 'adult-block-mobile-recovery');
    const adultIndex = mobileRecovery.calls.findIndex(call => call.via === 'playwright' && call.path === '/proc/novel');
    const mobileIndex = mobileRecovery.calls.findIndex(call => call.via === 'playwright' && call.path === '/search');
    assert(adultIndex >= 0 && mobileIndex > adultIndex, 'blocked authenticated API variant must fall through to rendered search');

    console.log(JSON.stringify({
      pass:'v718-metadata-novelpia-auto-search-pass',
      publicAgeGateRecovered:true,
      sameOriginAdultSearch:true,
      blockedAdultVariantRecoveredByRenderedSearch:true
    }));
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
