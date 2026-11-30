#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { createLibraryService } = require('../../server/services/library-service');
const { createMetadataQueueService } = require('../../server/services/metadata-queue-service');

const ROOT = path.resolve(__dirname, '..', '..');
const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');

async function testLibraryIndexedLookup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v707-library-'));
  try {
    fs.writeFileSync(path.join(root, 'Alpha.txt'), 'alpha', 'utf8');
    fs.mkdirSync(path.join(root, 'Series'));
    fs.writeFileSync(path.join(root, 'Series', '1화.txt'), 'one', 'utf8');
    fs.writeFileSync(path.join(root, 'Series', '2화.txt'), 'two', 'utf8');
    const service = createLibraryService({
      libraryPath: root,
      encodeStableId: value => 'id-' + Buffer.from(String(value)).toString('hex')
    });
    const library = await service.getLibraryCachedForRequestAsync({ waitMs: 5000 });
    assert.ok(Array.isArray(library) && library.length >= 2);
    for (const novel of library) assert.strictEqual(service.getNovelByIdCached(novel.id, library), novel);
    const foreign = [{ id:'foreign', title:'Foreign' }];
    assert.strictEqual(service.getNovelByIdCached('foreign', foreign), foreign[0], 'foreign fixture arrays must retain fallback lookup semantics');
    assert.equal(service.getNovelByIdCached('missing', library), null);
    assert.equal(service.getCacheStatus().libraryCache.indexedLookupPass, 'v707-library-indexed-lookup-pass');
    await service.closeDurableCatalogCache?.();
    return library.length;
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
}

async function testMetadataQueueIndex() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v707-queue-'));
  try {
    const queue = createMetadataQueueService({
      storePath:path.join(root, 'queue.json'),
      handler:async () => ({ ok:true }),
      pollMs:10000,
      maxJobs:2000,
      writeJsonSync:() => {},
      writeJsonAsync:async () => {}
    });
    const inputs = Array.from({ length:1000 }, (_, index) => ({
      type:'collect', mode:'search', novel:{ id:`novel-${index}` }, providerIds:['builtin-test'], requestedBy:'tester'
    }));
    const jobs = queue.enqueueMany(inputs, { deferSchedule:true });
    assert.equal(jobs.length, 1000);
    const target = jobs[837];
    assert.strictEqual(queue.get(target.id), target, 'job index must return the live job object');
    const status = queue.status();
    assert.equal(status.jobIndexPass, 'v707-metadata-queue-job-index-pass');
    assert.equal(status.statusSinglePass, 'v707-metadata-queue-status-single-pass');
    assert.equal(status.queued, 1000);
    assert.equal(status.running, 0);
    queue.cancel(target.id);
    assert.equal(queue.get(target.id).status, 'cancelled');
    await queue.stop();
    return jobs.length;
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
}

async function testServiceWorkerCacheAccounting() {
  const source = read('public/sw.js');
  let keysCalls = 0;
  const entries = new Map();
  const keyOf = req => String(req && req.url || req || '');
  const cache = {
    async match(req) { return entries.get(keyOf(req)) || null; },
    async put(req, response) { entries.set(keyOf(req), response); },
    async keys() { keysCalls += 1; return Array.from(entries.keys()).map(url => new FakeRequest(url)); },
    async delete(req) { return entries.delete(keyOf(req)); }
  };
  class FakeRequest {
    constructor(input, options = {}) {
      this.url = typeof input === 'string' ? input : String(input && input.url || '');
      this.method = options.method || (input && input.method) || 'GET';
      this.credentials = options.credentials || (input && input.credentials) || 'same-origin';
      this.mode = options.mode || (input && input.mode) || 'cors';
    }
  }
  const context = vm.createContext({
    console,
    URL,
    Request:FakeRequest,
    Response:class FakeResponse {},
    DOMException,
    setTimeout,
    clearTimeout,
    Promise,
    Map,
    Set,
    Date,
    JSON,
    Math,
    Number,
    String,
    Array,
    Object,
    RegExp,
    self:{
      location:{ origin:'https://reader.test' },
      addEventListener() {},
      clients:{ get:async () => null, matchAll:async () => [] },
      skipWaiting:async () => {},
      registration:{}
    },
    caches:{
      open:async () => cache,
      keys:async () => [],
      delete:async () => true,
      match:async req => cache.match(req)
    },
    fetch:async request => ({
      ok:true,
      type:'basic',
      redirected:false,
      url:request.url,
      clone() { return this; }
    })
  });
  vm.runInContext(source, context, { filename:'public/sw.js' });
  assert.equal(vm.runInContext('STATIC_CACHE_TRIM_ACCOUNTING_PASS', context), 'v707-service-worker-static-cache-trim-accounting-pass');
  for (let index = 0; index < 200; index += 1) {
    const request = new FakeRequest(`https://reader.test/styles/test-${index}.css`);
    await vm.runInContext('cacheFirstStatic', context)(request, '');
  }
  assert.equal(entries.size, 200);
  assert.equal(keysCalls, 1, 'cold static population below the limit must enumerate cache keys only once per worker lifetime');
  for (let index = 200; index < 520; index += 1) {
    const request = new FakeRequest(`https://reader.test/styles/test-${index}.css`);
    await vm.runInContext('cacheFirstStatic', context)(request, '');
  }
  assert.ok(entries.size <= 512, 'static cache must remain bounded at 512 entries');
  assert.ok(keysCalls < 20, `cache key enumeration should occur only for initialization/overflow trims, got ${keysCalls}`);
  return { keysCalls, entries:entries.size };
}

(async () => {
  const novels = await testLibraryIndexedLookup();
  const jobs = await testMetadataQueueIndex();
  const sw = await testServiceWorkerCacheAccounting();

  const novelsRoutes = read('server/routes/novels-routes.js');
  const blockRoutes = read('server/routes/block-manifest-routes.js');
  const blockService = read('server/services/block-manifest-service.js');
  const fileops = read('server/services/fileops-service.js');
  for (const [name, source] of [['novels routes', novelsRoutes], ['block routes', blockRoutes], ['block service', blockService], ['fileops', fileops]]) {
    assert.ok(source.includes('getNovelByIdCached'), `${name} must use indexed novel lookup`);
  }

  const metadataPage = read('public/scripts/rebuild/metadata-page.mjs');
  const jobsOnlyStart = metadataPage.indexOf('async function refreshJobsOnly()');
  const jobsOnlyEnd = metadataPage.indexOf('\nfunction schedulePoll()', jobsOnlyStart);
  assert.ok(jobsOnlyStart >= 0 && jobsOnlyEnd > jobsOnlyStart);
  const jobsOnly = metadataPage.slice(jobsOnlyStart, jobsOnlyEnd);
  assert.ok(jobsOnly.includes('api.metadataJobs(100)') || jobsOnly.includes("api.metadataJobs(50, metadataJobRequestOptions(''))"), 'recurring job poll must use the jobs-only endpoint');
  assert.ok(!jobsOnly.includes('api.metadataProviders()'), 'recurring job poll must not refetch provider descriptors');
  const scheduleStart = metadataPage.indexOf('function schedulePoll()');
  const scheduleEnd = metadataPage.indexOf('\n}', scheduleStart) + 2;
  assert.ok(metadataPage.slice(scheduleStart, scheduleEnd).includes('refreshJobsOnly()'));

  const metadataRoutes = read('server/routes/metadata-routes.js');
  assert.ok(metadataRoutes.includes('getNovelMetadata(ctx.novel, { includeProviders:false })'), 'novel metadata route must avoid building a provider list that it immediately replaces');
  assert.ok(metadataRoutes.includes('queue:queueStatusForContext(ctx, jobs)'), 'metadata jobs route must reuse its scoped job list for status');

  console.log(JSON.stringify({
    pass:'v707-server-background-io-optimization-smoke-pass',
    indexedLibraryNovels:novels,
    metadataJobs:jobs,
    serviceWorker:sw,
    jobsOnlyPolling:true,
    duplicateProviderBuildRemoved:true,
    scopedJobListReused:true
  }));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
