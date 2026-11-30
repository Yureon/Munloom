#!/usr/bin/env node
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const originalModuleLoad = Module._load;
Module._load = function patchedModuleLoad(request, parent, isMain) {
  if (request === 'iconv-lite') {
    return {
      encodingExists(){ return true; },
      decode(buffer){ return Buffer.isBuffer(buffer) ? buffer.toString('utf8') : String(buffer || ''); }
    };
  }
  return originalModuleLoad.call(this, request, parent, isMain);
};
const { createContentService, CONTENT_STAT_INFLIGHT_DEDUPE_PASS } = require('../../server/services/content-service');
Module._load = originalModuleLoad;
const {
  createStaticMetadataCache,
  getFileStatCachedAsync,
  PRECOMPRESSED_STATIC_POSITIVE_TTL_PASS
} = require('../../server/middleware/precompressed-static');
const {
  AUTH_CACHE_SCOPE_MEMO_PASS,
  buildAuthCacheScopeMemoized,
  getAuthCacheScopeMemoStatus
} = require('../../server/utils/auth-cache-scope');
const {
  LIBRARY_SHELF_REVISION_MEMO_PASS,
  createShelfStateRevisionBuilder
} = require('../../server/utils/shelf-state-revision-cache');
const {
  LIBRARY_TREE_BODY_HASH_FAST_PATH_PASS,
  hashTreePageItems
} = require('../../server/utils/tree-page-hash');

const ROOT = path.resolve(__dirname, '..', '..');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function stableClone(value) {
  if (Array.isArray(value)) return value.map(stableClone);
  if (!value || typeof value !== 'object') return value;
  const out = {};
  for (const key of Object.keys(value).sort()) out[key] = stableClone(value[key]);
  return out;
}
function stableHash(value) {
  return crypto.createHash('sha256').update(JSON.stringify(stableClone(value))).digest('hex');
}

async function testContentStatInflightDedupe() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v708-stat-'));
  const file = path.join(root, 'sample.txt');
  fs.writeFileSync(file, '첫 줄\n둘째 줄\n', 'utf8');
  const service = createContentService({
    chunkIndexDir:path.join(root, 'chunk-index'),
    chunkPayloadDir:path.join(root, 'chunks'),
    normalizedContentDir:path.join(root, 'normalized'),
    workerThreadsEnabled:false,
    diskCacheMinBytes:Number.MAX_SAFE_INTEGER,
    mainThreadFallbackMaxBytes:Number.MAX_SAFE_INTEGER
  });
  const originalStat = fs.promises.stat;
  let targetStatCalls = 0;
  fs.promises.stat = async function patchedStat(target, ...args) {
    if (path.resolve(String(target)) === path.resolve(file)) {
      targetStatCalls += 1;
      await sleep(25);
    }
    return originalStat.call(fs.promises, target, ...args);
  };
  try {
    const [a, b, c] = await Promise.all([
      service.getContentChunkAsync(file, {}, 1),
      service.getContentChunkAsync(file, {}, 1),
      service.getContentChunkAsync(file, {}, 1)
    ]);
    assert.equal(a.content, b.content);
    assert.equal(b.content, c.content);
    assert.equal(targetStatCalls, 1, 'concurrent requests for one TXT must share one filesystem stat');
    const firstSig = a.statSig;
    const status = service.getCacheStatus();
    assert.equal(status.statSignatureInflightDedupePass, CONTENT_STAT_INFLIGHT_DEDUPE_PASS);
    assert.equal(status.metrics.asyncStatSignatureCalls, 3);
    assert.equal(status.metrics.asyncStatSignatureFsCalls, 1);
    assert.equal(status.metrics.asyncStatSignatureInflightJoins, 2);

    fs.appendFileSync(file, '변경\n', 'utf8');
    const future = new Date(Date.now() + 2000);
    fs.utimesSync(file, future, future);
    const changed = await service.getContentChunkAsync(file, {}, 1);
    assert.equal(targetStatCalls, 2, 'completed stat results must not be TTL cached');
    assert.notEqual(changed.statSig, firstSig, 'source change must be visible on the next request');
    return { calls:targetStatCalls, joins:status.metrics.asyncStatSignatureInflightJoins };
  } finally {
    fs.promises.stat = originalStat;
    await service.closeWorkerPool();
    fs.rmSync(root, { recursive:true, force:true });
  }
}

async function testStaticPositiveNegativeTtl() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v708-static-'));
  const existing = path.join(root, 'asset.js');
  const missing = path.join(root, 'missing.js');
  fs.writeFileSync(existing, 'export const ok = true;\n', 'utf8');
  const cache = createStaticMetadataCache({ positiveTtlMs:80, negativeTtlMs:5, maxEntries:32 });
  try {
    assert.ok(await getFileStatCachedAsync(existing, cache));
    assert.equal(await getFileStatCachedAsync(missing, cache), null);
    const afterCold = cache.status();
    assert.equal(afterCold.positiveTtlPass, PRECOMPRESSED_STATIC_POSITIVE_TTL_PASS);
    assert.equal(afterCold.positiveTtlMs, 80);
    assert.equal(afterCold.negativeTtlMs, 5);
    assert.equal(afterCold.metrics.asyncStatCalls, 2);
    await sleep(15);
    assert.ok(await getFileStatCachedAsync(existing, cache), 'positive stat should remain cached longer');
    assert.equal(await getFileStatCachedAsync(missing, cache), null, 'negative stat should be refreshed after its shorter TTL');
    const afterRefresh = cache.status();
    assert.equal(afterRefresh.metrics.asyncStatCalls, 3, 'only the expired negative entry should restat');

    const defaults = createStaticMetadataCache().status();
    assert.equal(defaults.positiveTtlMs, 60000);
    assert.equal(defaults.negativeTtlMs, 5000);
    return { positiveTtlMs:defaults.positiveTtlMs, negativeTtlMs:defaults.negativeTtlMs };
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
}

function testAuthScopeMemo() {
  let version = 11;
  const accountService = {
    getUserAccessSnapshot(userId) {
      return { userId, accessVersion:version, libraryAccess:{ mode:'all', folders:[] } };
    }
  };
  const auth = { session:{ userId:'u1' }, access:{ mode:'all', folders:[] } };
  const first = buildAuthCacheScopeMemoized(auth, accountService);
  const second = buildAuthCacheScopeMemoized({ session:{ userId:'u1' }, access:{ folders:[], mode:'all' } }, accountService);
  assert.strictEqual(second, first, 'same user/accessVersion must reuse the memoized scope');
  assert.equal(first.accessVersion, 11);
  let status = getAuthCacheScopeMemoStatus(accountService);
  assert.equal(status.pass, AUTH_CACHE_SCOPE_MEMO_PASS);
  assert.equal(status.hits, 1);
  version = 12;
  const changed = buildAuthCacheScopeMemoized({ session:{ userId:'u1' }, access:{ mode:'folders', folders:['A'] } }, accountService);
  assert.notStrictEqual(changed, first);
  assert.equal(changed.accessVersion, 12);
  assert.notEqual(changed.accessSig, first.accessSig);
  status = getAuthCacheScopeMemoStatus(accountService);
  assert.equal(status.entries, 2);
  return { hits:status.hits, misses:status.misses, entries:status.entries };
}

function testShelfRevisionMemo() {
  let hashCalls = 0;
  const countedStableHash = value => { hashCalls += 1; return stableHash(value); };
  const builder = createShelfStateRevisionBuilder({
    stableHash:countedStableHash,
    stateRevisionPass:'v677-library-state-revision-split-pass',
    hashCachePass:'v683-library-shelf-state-hash-cache-pass',
    revisionMemoPass:LIBRARY_SHELF_REVISION_MEMO_PASS
  });
  const favorites = Object.freeze(['n1']);
  const recents = Object.freeze([Object.freeze({ novelId:'n1', at:1 })]);
  const userTags = Object.freeze(['tag']);
  const novelUserTags = Object.freeze({ n1:Object.freeze(['tag']) });
  const shared = { favorites, recents, userTags, novelUserTags };
  const first = builder.build(shared);
  const callsAfterFirst = hashCalls;
  const second = builder.build({ favorites, recents, userTags, novelUserTags });
  assert.strictEqual(second, first, 'same frozen shelf snapshot components must reuse revision bundle');
  assert.equal(hashCalls, callsAfterFirst, 'revision bundle hit must avoid all hashing');
  const status = builder.status();
  assert.equal(status.pass, LIBRARY_SHELF_REVISION_MEMO_PASS);
  assert.equal(status.bundleHits, 1);
  return { hashCalls:callsAfterFirst, bundleHits:status.bundleHits };
}

function testTreeBodyHashFastPath() {
  const items = Array.from({ length:1000 }, (_, index) => ({
    id:`novel-${index}`,
    title:`작품 ${index}`,
    categoryPath:`Folder/${index % 40}`,
    isMultiFile:index % 7 === 0,
    episodeCount:index % 7 === 0 ? 12 : 0,
    progressAliases:[`novel-${index}`]
  }));
  const expected = crypto.createHash('sha256').update(JSON.stringify(items)).digest('hex');
  assert.equal(hashTreePageItems(items), expected);
  assert.equal(LIBRARY_TREE_BODY_HASH_FAST_PATH_PASS, 'v708-library-tree-body-hash-fast-path-pass');
  const routeSource = fs.readFileSync(path.join(ROOT, 'server/routes/novels-routes.js'), 'utf8');
  assert.ok(routeSource.includes('bodyHash:hashTreePageItems(items)'), 'tree page must use direct deterministic page hash');
  assert.ok(!routeSource.includes('bodyHash:stableHash(items)'), 'tree page must not recursively stable-clone/hash every row');

  const rounds = 40;
  let start = process.hrtime.bigint();
  for (let i = 0; i < rounds; i += 1) stableHash(items);
  const stableMs = Number(process.hrtime.bigint() - start) / 1e6;
  start = process.hrtime.bigint();
  for (let i = 0; i < rounds; i += 1) hashTreePageItems(items);
  const directMs = Number(process.hrtime.bigint() - start) / 1e6;
  return { rounds, stableMs:Number(stableMs.toFixed(2)), directMs:Number(directMs.toFixed(2)) };
}

(async () => {
  const contentStat = await testContentStatInflightDedupe();
  const staticTtl = await testStaticPositiveNegativeTtl();
  const authMemo = testAuthScopeMemo();
  const shelfRevisionMemo = testShelfRevisionMemo();
  const treeHash = testTreeBodyHashFastPath();
  console.log(JSON.stringify({
    pass:'v708-server-io-cache-optimization-smoke-pass',
    contentStat,
    staticTtl,
    authMemo,
    shelfRevisionMemo,
    treeHash
  }));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
