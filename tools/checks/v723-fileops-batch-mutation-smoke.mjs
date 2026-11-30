#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(import.meta.url);
const { requireWithMockedExpressRouter } = require('./server-smoke-fixtures.js');
const routesPath = path.join(root, 'server/routes/fileops-routes.js');
const routes = requireWithMockedExpressRouter(routesPath);
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

assert.equal(routes.FILEOPS_BATCH_MAX_ITEMS, 100);
const normalized = routes.normalizeBatchItems({ items:[
  { novelId:'n1', targetCategoryPath:'Dest' },
  { novelId:'n1', targetCategoryPath:'Other' },
  { novelId:'n2', targetCategoryPath:'Dest' }
]}, 'move');
assert.deepEqual(normalized, [
  { novelId:'n1', targetCategoryPath:'Dest' },
  { novelId:'n2', targetCategoryPath:'Dest' }
], 'duplicate novel ids must be de-duplicated so one request cannot mutate the same item twice');
assert.throws(() => routes.normalizeBatchItems({ items:[] }, 'delete'), /batch items are required/);
assert.throws(() => routes.normalizeBatchItems({ items:Array.from({length:101}, (_,i) => ({novelId:`n${i}`})) }, 'delete'), /batch item limit exceeded/);

function fakeRes() {
  return {
    statusCode:200, body:null,
    status(code){ this.statusCode = code; return this; },
    json(body){ this.body = body; return this; }
  };
}
function invoke(middleware, req) {
  return new Promise((resolve, reject) => {
    const res = fakeRes();
    middleware(req, res, error => error ? reject(error) : resolve({ req, res, next:true }));
    queueMicrotask(() => { if (res.body) resolve({ req, res, next:false }); });
  });
}

const sessionStore = { getSession:() => ({ kind:'user', userId:'u1', username:'reader' }) };
const accountService = {
  getUserFolderMutationAccess:() => ({ moveFolders:['A'], deleteFolders:['A'] }),
  getUserLibraryAccess:() => ({ mode:'folders', folders:['A','Dest'] })
};
const fileopsService = {
  async getMutationPermissionPath({ novelId }) {
    if (novelId === 'root') return '';
    if (novelId === 'outside') return 'B';
    return 'A/Series';
  }
};
const ownerFallback = (_req, res) => res.status(403).json({ error:'owner_session_required' });
const guard = routes.requireBatchMutationSession('move', { sessionStore, accountService, requireOwnerSession:ownerFallback, fileopsService });
const guarded = await invoke(guard, { headers:{ cookie:'session_token=test' }, body:{} });
assert.equal(guarded.next, true);
assert.equal(guarded.req.batchMutationAuthorization.owner, false);
assert.equal(guarded.req.batchMutationAuthorization.action, 'move');

const allowed = await routes.authorizeBatchNovelItem(guarded.req, { novelId:'n1', targetCategoryPath:'Dest' }, { fileopsService });
assert.equal(allowed.ok, true);
assert.equal(allowed.authorizedPermissionPath, 'A/Series');
const rootDenied = await routes.authorizeBatchNovelItem(guarded.req, { novelId:'root', targetCategoryPath:'Dest' }, { fileopsService });
assert.equal(rootDenied.ok, false);
assert.equal(rootDenied.reason, 'move_root_item_not_allowed');
const sourceDenied = await routes.authorizeBatchNovelItem(guarded.req, { novelId:'outside', targetCategoryPath:'Dest' }, { fileopsService });
assert.equal(sourceDenied.ok, false);
assert.equal(sourceDenied.reason, 'move_item_not_allowed');
const targetDenied = await routes.authorizeBatchNovelItem(guarded.req, { novelId:'n1', targetCategoryPath:'Nope' }, { fileopsService });
assert.equal(targetDenied.ok, false);
assert.equal(targetDenied.reason, 'move_target_not_allowed');


const routedMoves = [];
const routedFileopsService = {
  async getMutationPermissionPath({ novelId }) {
    if (novelId === 'outside') return 'B';
    return 'A/Series';
  },
  async moveNovel(input) {
    routedMoves.push({ ...input, signal:!!input.signal });
    return { success:true, novelId:input.novelId, movedTo:input.targetCategoryPath };
  },
  async deleteNovel(input) { return { success:true, novelId:input.novelId, trashed:true }; },
  sendFsError(res, error) { return res.status(Number(error?.statusCode)||500).json({ ok:false, error:error?.code || 'FILE_OPERATION_FAILED' }); },
  listTrash:async () => ({ items:[] })
};
const routed = routes.createFileopsRouter({
  fileopsService:routedFileopsService,
  requireSameOrigin:(_req,_res,next) => next(),
  requireCsrf:(_req,_res,next) => next(),
  requireOwnerSession:ownerFallback,
  sessionStore,
  accountService,
  auditLogService:{ appendEvent(){} }
});
const moveRoute = routed.stack.find(layer => layer.route?.path === '/novels/batch/move' && layer.route?.methods?.post);
assert(moveRoute, 'batch move route must be registered');
async function invokeRoute(route, req) {
  let responseBody = null;
  let statusCode = 200;
  const res = {
    writableEnded:false,
    once(){}, removeListener(){},
    status(code){ statusCode=code; return this; },
    json(body){ responseBody=body; this.writableEnded=true; return this; }
  };
  req.once=()=>{}; req.removeListener=()=>{};
  req.get = name => req.headers?.[String(name).toLowerCase()] || '';
  for (const layer of route.route.stack) {
    const handler = layer.handle;
    let nextCalled = false;
    let nextError = null;
    const returned = handler(req, res, error => { nextCalled=true; nextError=error || null; });
    if (returned && typeof returned.then === 'function') await returned;
    if (nextError) throw nextError;
    if (responseBody !== null) break;
    assert(nextCalled, `middleware did not continue for ${route.route.path}`);
  }
  return { statusCode, body:responseBody };
}
const routedResult = await invokeRoute(moveRoute, {
  headers:{ cookie:'session_token=test', 'x-confirm-action':'fileops-move' },
  body:{ items:[
    { novelId:'n1', targetCategoryPath:'Dest' },
    { novelId:'outside', targetCategoryPath:'Dest' },
    { novelId:'n2', targetCategoryPath:'Dest' }
  ] }
});
assert.equal(routedResult.statusCode, 200);
assert.equal(routedResult.body.successCount, 2);
assert.equal(routedResult.body.failureCount, 1);
assert.equal(routedResult.body.results.length, 3);
assert.deepEqual(routedMoves.map(item => [item.novelId,item.authorizedPermissionPath,item.targetCategoryPath,item.signal]), [
  ['n1','A/Series','Dest',true],
  ['n2','A/Series','Dest',true]
], 'batch route must mutate only authorized items and pass the storage-derived authorization path into the commit');
assert.equal(routedResult.body.results.find(item => item.novelId === 'outside')?.reason, 'move_item_not_allowed');

const routeSource = read('server/routes/fileops-routes.js');
for (const token of [
  "router.post('/novels/batch/move'",
  "router.post('/novels/batch/delete'",
  'authorizedPermissionPath:authorization.authorizedPermissionPath',
  'appendFileMutationAudit',
  'FILEOPS_BATCH_MUTATION_PASS'
]) assert(routeSource.includes(token), `missing batch route contract token: ${token}`);
const apiSource = read('public/scripts/rebuild/core/api.mjs');
assert(apiSource.includes("batchMoveNovels(items = [], options)"));
assert(apiSource.includes("batchDeleteNovels(items = [], options)"));
const bulkSource = read('public/scripts/rebuild/features/library-bulk-selection.mjs');
assert(bulkSource.includes('app.api.batchMoveNovels(chunk)'));
assert(bulkSource.includes('app.api.batchDeleteNovels(chunk)'));
assert(!bulkSource.includes('await app.api.moveNovel(targets[i].novel.id'), 'v723 bulk move must not fall back to one HTTP request per item');
assert(!bulkSource.includes('await app.api.deleteNovel(target.novel.id'), 'v723 bulk delete must not fall back to one HTTP request per item');

console.log(JSON.stringify({
  pass:'v723-fileops-batch-mutation-smoke-pass',
  maxItems:routes.FILEOPS_BATCH_MAX_ITEMS,
  perItemAcl:true,
  sourcePermissionRevalidation:true,
  partialResultContract:true,
  routedPartialSuccess:true,
  clientBatchEndpoints:true
}));
