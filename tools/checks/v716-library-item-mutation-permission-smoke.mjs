#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const require = createRequire(import.meta.url);
const actions = await import(pathToFileURL(path.join(root, 'public/scripts/rebuild/features/library-list-actions.mjs')).href + `?v=${Date.now()}`);
const drag = await import(pathToFileURL(path.join(root, 'public/scripts/rebuild/features/library-drag-drop-contract.mjs')).href + `?v=${Date.now()}`);
const { requireWithMockedExpressRouter } = require('./server-smoke-fixtures.js');
const { createFileopsService } = require('../../server/services/fileops-service.js');
const { requireItemMutationSession } = requireWithMockedExpressRouter(path.join(root, 'server/routes/fileops-routes.js'));

const PASS = 'v716-library-item-mutation-permission-smoke-pass';

const novel = { id:'n1', title:'Book', singlePath:'A/Book.txt', categoryPath:'A', isMultiFile:false };
const series = { id:'n2', title:'Series', categoryPath:'A', isMultiFile:true, episodes:[{ id:'e1', title:'001', path:'A/Series/001.txt' }] };
const rootSeries = { id:'n3', title:'RootSeries', categoryPath:'', isMultiFile:true, episodes:[{ id:'e2', title:'001', path:'RootSeries/001.txt' }] };
const app = { state:{ userAccessSnapshot:{ userId:'u1', libraryAccess:{ mode:'all', folders:[] }, folderMutationAccess:{ moveFolders:['A','RootSeries'], deleteFolders:['A','RootSeries'] } }, novelById:new Map([[novel.id,novel],[series.id,series],[rootSeries.id,rootSeries]]) } };

assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel }, 'move'), true, 'single-file novel move must inherit parent folder permission');
assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel }, 'delete'), true, 'single-file novel delete must inherit parent folder permission');
assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel:series }, 'move'), true, 'multi-file novel move must inherit storage folder permission');
assert.equal(actions.canUseLibraryAction(app, { type:'episode', novel:series, episode:series.episodes[0] }, 'delete'), true, 'episode delete must inherit containing folder permission');
assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel:rootSeries }, 'delete'), true, 'root-level multi-file novel folder permission must match its own folder');
assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel:{ ...novel, id:'n4', singlePath:'B/Book.txt', categoryPath:'B' } }, 'delete'), false, 'novel outside mutation folders must stay hidden');
assert.equal(actions.canUseLibraryAction(app, { type:'novel', novel:{ ...series, isVirtualEpisodeGroup:true } }, 'delete'), false, 'derived virtual groups remain non-mutable');
assert.equal(drag.canDragLibraryItem(app, 'novel', { novelId:'n1' }), true, 'authorized novel drag must follow move permission');
assert.equal(drag.canDragLibraryItem(app, 'episode', { novelId:'n2', episodeId:'e1' }), true, 'authorized episode drag must follow move permission');

// Shelf/tree payloads intentionally do not expose raw storage paths. The server-provided
// mutationPermissionPath must therefore be authoritative even when applied metadata changes
// the visible title away from the physical directory name.
const metadataRenamedSeries = {
  id:'n-meta', title:'표시 제목', categoryPath:'A', isMultiFile:true, episodes:[],
  mutationPermissionPath:'A/PhysicalFolder'
};
const metadataScopedApp = { state:{
  userAccessSnapshot:{ userId:'u2', libraryAccess:{ mode:'all', folders:[] }, folderMutationAccess:{ moveFolders:['A/PhysicalFolder'], deleteFolders:['A/PhysicalFolder'] } },
  novelById:new Map([[metadataRenamedSeries.id, metadataRenamedSeries]])
} };
assert.equal(actions.canUseLibraryAction(metadataScopedApp, { type:'novel', novel:metadataRenamedSeries }, 'move'), true, 'metadata display title must not replace the physical permission folder');
const lazyEpisode = { id:'e-meta', title:'001', fileName:'001.txt', mutationPermissionPath:'A/PhysicalFolder' };
assert.equal(actions.canUseLibraryAction(metadataScopedApp, { type:'episode', novel:metadataRenamedSeries, episode:lazyEpisode }, 'delete'), true, 'lazy episode summary must carry an explicit mutation permission path');

const novelsRouteSource = fs.readFileSync(path.join(root, 'server/routes/novels-routes.js'), 'utf8');
assert.match(novelsRouteSource, /function novelMutationPermissionPath\(novel\)/, 'novels API must derive mutation permission path from actual storage fields');
assert.match(novelsRouteSource, /mutationPermissionPath:\s*shelfText\(novelMutationPermissionPath\(novel\), 720\)/, 'novel payloads must expose the actual mutation permission folder');
assert.match(novelsRouteSource, /mutationPermissionPath:\s*shelfText\(mutationPermissionPathForFilePath\(e\.path\), 720\)/, 'lazy episode payload must expose its containing permission folder');

const storageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v716-fileops-path-'));
try {
  const storageNovels = new Map([
    ['n1', novel],
    ['n2', series],
    ['n3', rootSeries]
  ]);
  const storageInfo = new Map([
    ['n1', { type:'file', name:'Book.txt', absPath:path.join(storageRoot, 'A', 'Book.txt') }],
    ['n2', { type:'folder', name:'Series', absPath:path.join(storageRoot, 'A', 'Series') }],
    ['n3', { type:'folder', name:'RootSeries', absPath:path.join(storageRoot, 'RootSeries') }]
  ]);
  const fakeLibraryService = {
    libraryPath:storageRoot,
    getLibraryCached:() => [...storageNovels.values()],
    getNovelByIdCached:(id) => storageNovels.get(id),
    getNovelStorageInfo:(item) => storageInfo.get(item.id),
    getEpisodeStorageInfo:(item, episodeId) => {
      const ep=(item.episodes || []).find(x => x.id === episodeId);
      if (!ep) throw new Error('Path not found');
      return { type:'file', name:path.basename(ep.path), absPath:path.join(storageRoot, ...ep.path.split('/')) };
    },
    safeJoinUnderLibrary:(rel='') => path.join(storageRoot, ...String(rel).split('/').filter(Boolean)),
    categoryPathToRelDir:(value='') => String(value).replace(/\s*>\s*/g, '/'),
    invalidateLibraryCache() {}, beginLibraryMutation(){}, commitLibraryMutation(){}, abortLibraryMutation(){},
    sanitizeNodeName:(x) => String(x || ''), normalizeTxtBaseName:(x) => String(x || ''), sendFsError(){},
    clearFileCachePath(){}, clearAllFileCache(){}, isSubPath:() => false, clearNovelCachesByInfo(){}
  };
  const realFileops = createFileopsService({ libraryService:fakeLibraryService, logger:{warn(){},error(){}} });
  assert.equal(await realFileops.getMutationPermissionPath({ type:'novel', novelId:'n1' }), 'A');
  assert.equal(await realFileops.getMutationPermissionPath({ type:'novel', novelId:'n2' }), 'A/Series');
  assert.equal(await realFileops.getMutationPermissionPath({ type:'episode', novelId:'n2', episodeId:'e1' }), 'A/Series');
  assert.equal(await realFileops.getMutationPermissionPath({ type:'novel', novelId:'n3' }), 'RootSeries');
} finally {
  fs.rmSync(storageRoot, { recursive:true, force:true });
}

function fakeRes() {
  return {
    statusCode:200,
    body:null,
    status(code){ this.statusCode=code; return this; },
    json(body){ this.body=body; return this; }
  };
}
function invoke(middleware, req) {
  return new Promise((resolve, reject) => {
    const res = fakeRes();
    let settled = false;
    const finish = value => { if (!settled) { settled = true; resolve({ ...value, req, res }); } };
    const next = err => err ? reject(err) : finish({ next:true });
    middleware(req, res, next);
    const poll = () => {
      if (settled) return;
      if (res.body) return finish({ next:false });
      setTimeout(poll, 0);
    };
    poll();
  });
}

const sessionStore = { getSession:() => ({ kind:'user', userId:'u1', username:'reader' }) };
const accountService = {
  getUserFolderMutationAccess:() => ({ moveFolders:['A'], deleteFolders:['A'] }),
  getUserLibraryAccess:() => ({ mode:'all', folders:[] })
};
const fileopsService = { getMutationPermissionPath:async () => 'A/Series' };
const ownerFallback = (_req,res) => res.status(403).json({ error:'owner_session_required' });

const moveGuard = requireItemMutationSession('move', 'novel', { sessionStore, accountService, requireOwnerSession:ownerFallback, fileopsService });
const allowed = await invoke(moveGuard, { params:{ novelId:'n1' }, body:{ targetCategoryPath:'B' }, headers:{ cookie:'session_token=test' } });
assert.equal(allowed.next, true, 'server must allow authorized novel move');
assert.equal(allowed.req.folderMutationAuthorization.sourcePermissionPath, 'A/Series');
assert.equal(allowed.req.userSession.userId, 'u1');

const deleteGuard = requireItemMutationSession('delete', 'episode', { sessionStore, accountService, requireOwnerSession:ownerFallback, fileopsService });
const deleteAllowed = await invoke(deleteGuard, { params:{ novelId:'n2', episodeId:'e1' }, body:{}, headers:{ cookie:'session_token=test' } });
assert.equal(deleteAllowed.next, true, 'server must allow authorized episode delete');

const deniedSource = requireItemMutationSession('delete', 'novel', { sessionStore, accountService, requireOwnerSession:ownerFallback, fileopsService:{ getMutationPermissionPath:async () => 'B' } });
const denied = await invoke(deniedSource, { params:{ novelId:'n9' }, body:{}, headers:{ cookie:'session_token=test' } });
assert.equal(denied.res.statusCode, 403);
assert.equal(denied.res.body.reason, 'delete_item_not_allowed');

const rootItem = requireItemMutationSession('delete', 'novel', { sessionStore, accountService, requireOwnerSession:ownerFallback, fileopsService:{ getMutationPermissionPath:async () => '' } });
const rootDenied = await invoke(rootItem, { params:{ novelId:'root-file' }, body:{}, headers:{ cookie:'session_token=test' } });
assert.equal(rootDenied.res.statusCode, 403);
assert.equal(rootDenied.res.body.reason, 'delete_root_item_not_allowed');

console.log(JSON.stringify({
  pass:PASS,
  ui:{ novelMove:true, novelDelete:true, episodeDelete:true, rootSeries:true, metadataTitleSafe:true, lazyEpisodePath:true, deniedOutsideScope:true },
  server:{ sourcePermissionResolvedServerSide:true, storagePathMapping:true, moveAllowed:true, deleteAllowed:true, rootLooseFileDenied:true }
}));
