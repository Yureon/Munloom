#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const registryPath = require.resolve('../../server/services/metadata-provider-registry');
const metadataPath = require.resolve('../../server/services/metadata-service');
const originalRegistry = require(registryPath);
const calls = [];

function fakeProvider(id, name, priority, score, data) {
  const host = `${id}.example`;
  return {
    id, name, priority, autoApplyThreshold:0.95, adapterKey:`${id}-adapter`, revision:1, description:'fixture', enabled:true,
    supportsSearch:true, supportsDirect:false, browserProfileSupported:false,
    searchHosts:[host], detailHosts:[host], allowedPathPrefixes:['/search','/detail'], coverHosts:[host],
    adapter:{
      revision:1,
      requestProfile:'default',
      buildSearchRequests(terms) { return [{ url:`https://${host}/search?q=${encodeURIComponent(terms.title)}`, method:'GET' }]; },
      parseSearchResults(_body, _finalUrl, expected) {
        calls.push(id);
        const sourceUrl = `https://${host}/detail/1`;
        return [{
          sourceUrl, remoteId:'1', title:expected.title, author:'검증작가', matchScore:score,
          inlineMetadata:{ title:expected.title, author:'검증작가', sourceUrl, remoteId:'1', ...data }
        }];
      }
    }
  };
}

const providers = [
  fakeProvider('p-primary','기준 공급자',1,1,{ synopsis:'짧은 소개', publicationStatus:'연재중' }),
  fakeProvider('p-enrich','보강 공급자',2,0.99,{
    synopsis:'충분히 긴 소개글입니다. '.repeat(12),
    genres:['판타지'], tags:['성장','헌터','먼치킨'],
    coverUrl:'https://p-enrich.example/cover/1.jpg'
  }),
  fakeProvider('p-unused','불필요 공급자',3,0.98,{ genres:['미호출'], tags:['미호출'] })
];

require.cache[registryPath].exports = {
  ...originalRegistry,
  listMetadataProviders:() => providers.map(({ adapter, ...item }) => item),
  getMetadataProvider:id => providers.find(item => item.id === id) || null,
  resolveDirectMetadataTarget:() => null
};
delete require.cache[metadataPath];
const { createMetadataService, METADATA_CROSS_PROVIDER_FIELD_COMPOSITION_PASS } = require(metadataPath);
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');

function waitFor(check, timeoutMs = 7000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); }
      catch (error) { return reject(error); }
      if (Date.now() - started > timeoutMs) return reject(new Error('v687 composition saturation timeout'));
      setTimeout(tick, 10);
    };
    tick();
  });
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v687-compose-saturation-'));
  let service;
  try {
    const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
    service = createMetadataService({
      store,
      transport:{ async fetchProvider(_provider, url) { return { statusCode:200, headers:{}, body:'ok', finalUrl:url, contentType:'text/html' }; } },
      coverService:{ async cacheRemoteCover(provider) { return provider.id === 'p-enrich' ? { assetId:'v687_sat_cover', url:'/api/metadata/covers/v687_sat_cover', mime:'image/jpeg' } : null; } },
      queuePath:path.join(root, 'queue.json'), bulkDir:path.join(root, 'bulk'), enabled:true, concurrency:1, maxJobs:8,
      requestIntervalMs:3000, delay:async () => {}, now:(() => { let n=0; return () => n += 5000; })(), random:() => 0
    });
    const novel = { id:'novel', title:'자동 합성 포화 작품', author:'검증작가', progressAliases:['novel'] };
    const queued = await service.collect(novel, { providerIds:['p-primary','p-enrich','p-unused'] }, 'owner');
    const done = await waitFor(() => { const job=service.getJob(queued.id); return job && ['completed','failed'].includes(job.status) ? job : null; });
    assert.equal(done.status, 'completed', done.lastError);
    assert.deepEqual(calls, ['p-primary','p-enrich'], 'collection should continue past perfect primary until rich composition is saturated, then stop');
    const applied = service.getNovelMetadata(novel).applied;
    assert(applied && applied.composed);
    assert.equal(applied.providerId, 'p-primary');
    assert.equal(applied.data.coverAssetId, 'v687_sat_cover');
    assert.deepEqual(applied.data.tags, ['성장','헌터','먼치킨']);
    assert.equal(done.result.fieldCompositionPass, METADATA_CROSS_PROVIDER_FIELD_COMPOSITION_PASS);
    assert.deepEqual(done.result.compositionProviderIds, ['p-primary','p-enrich']);
    console.log(JSON.stringify({ pass:'v687-metadata-composition-saturation-smoke-pass', calls, providers:applied.compositionProviderIds }));
  } finally {
    if (service) await service.stop();
    fs.rmSync(root, { recursive:true, force:true });
    require.cache[registryPath].exports = originalRegistry;
    delete require.cache[metadataPath];
  }
})().catch(error => { console.error(error && error.stack || error); process.exit(1); });
