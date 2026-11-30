#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { createFileopsService } = require('../../server/services/fileops-service');
const { createStateWriteService } = require('../../server/services/state-write-service');
const stateNormalizer = require('../../server/services/state-normalizer');
const { createUserStateServiceManager } = require('../../server/services/user-state-service');
const { applyRecoveryPayload } = await import('../../public/scripts/rebuild/features/recovery/import-actions.mjs');
const { validateRecoveryPayload, RECOVERY_FORMAT, RECOVERY_TRANSACTION_PASS } = await import('../../public/scripts/rebuild/features/recovery/recovery-format.mjs');
const { hasLibraryTrashPermission, LIBRARY_TRASH_UI_PASS } = await import('../../public/scripts/rebuild/features/library-trash-runtime.mjs');

const PASS = 'v709-security-recovery-trash-smoke-pass';
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function cloneJson(value) { return JSON.parse(JSON.stringify(value)); }
function inside(rootPath, targetPath) {
  const rel = path.relative(path.resolve(rootPath), path.resolve(targetPath));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

async function testRecoveryClientTransaction() {
  assert.equal(validateRecoveryPayload({ recoveryFormat:RECOVERY_FORMAT }).ok, true);
  assert.throws(() => validateRecoveryPayload({ recoveryFormat:'unsupported-format' }), /지원하지 않는 복구 파일 형식/);
  assert.throws(() => validateRecoveryPayload({ recoveryFormat:RECOVERY_FORMAT, favorites:Array(2001).fill('x') }), /favorites/);

  const initialState = {
    prefs:{ fontSize:16, preprocess:{ trim:true } },
    bookmarks:[], recents:[], favorites:new Set(), collapsedFolders:new Set(),
    progress:{ n1:{ block:3 } }, shared:{ syncPolicy:{ mode:'safe' } },
    sharedVersion:4, deviceVersion:5, deviceId:'dev-a', deviceName:'Desktop'
  };
  const payload = {
    recoveryFormat:RECOVERY_FORMAT,
    prefs:{ fontSize:30 },
    favorites:['n2'], bookmarks:[{ novelId:'n2' }], recents:[{ novelId:'n2' }],
    progress:{ n2:{ block:9 } },
    shared:{ ...stateNormalizer.createEmptyUserState().shared, favorites:['n2'] },
    device:{ ...stateNormalizer.createEmptyDeviceProfile(), deviceId:'old-device', collapsedFolders:['A'] }
  };
  const scopes = { prefs:true, library:true, progress:true, syncPolicy:false, sharedState:true, deviceState:true };
  const failedApp = { state:{ ...initialState, favorites:new Set(), collapsedFolders:new Set(), progress:cloneJson(initialState.progress), prefs:cloneJson(initialState.prefs), shared:cloneJson(initialState.shared) }, api:{ putRecoveryImportState:async () => { throw new Error('fixture persistence failure'); } } };
  const before = {
    prefs:cloneJson(failedApp.state.prefs), progress:cloneJson(failedApp.state.progress),
    bookmarks:cloneJson(failedApp.state.bookmarks), recents:cloneJson(failedApp.state.recents),
    favorites:[...failedApp.state.favorites], collapsedFolders:[...failedApp.state.collapsedFolders], shared:cloneJson(failedApp.state.shared)
  };
  await assert.rejects(() => applyRecoveryPayload(failedApp, payload, scopes), /fixture persistence failure/);
  assert.deepEqual(cloneJson(failedApp.state.prefs), before.prefs);
  assert.deepEqual(cloneJson(failedApp.state.progress), before.progress);
  assert.deepEqual(cloneJson(failedApp.state.bookmarks), before.bookmarks);
  assert.deepEqual(cloneJson(failedApp.state.recents), before.recents);
  assert.deepEqual([...failedApp.state.favorites], before.favorites);
  assert.deepEqual([...failedApp.state.collapsedFolders], before.collapsedFolders);
  assert.deepEqual(cloneJson(failedApp.state.shared), before.shared);

  const successApp = { state:{ ...initialState, favorites:new Set(), collapsedFolders:new Set(), progress:cloneJson(initialState.progress), prefs:cloneJson(initialState.prefs), shared:cloneJson(initialState.shared) }, api:{ putRecoveryImportState:async body => ({ success:true, shared:body.shared, sharedVersion:6, device:body.device, deviceVersion:7, syncPolicySummary:{ mode:'fixture' } }) } };
  const result = await applyRecoveryPayload(successApp, payload, scopes);
  assert.equal(result.pass, RECOVERY_TRANSACTION_PASS);
  assert.equal(successApp.state.prefs.fontSize, 30);
  assert.equal(successApp.state.favorites.has('n2'), true);
  assert.deepEqual(successApp.state.progress, payload.progress);
  assert.equal(successApp.state.sharedVersion, 6);
  assert.equal(successApp.state.deviceVersion, 7);
  return { formatRejected:true, failureLeavesLocalStateUntouched:true, successCommits:true };
}

async function testRecoveryServerRollback() {
  let current = stateNormalizer.normalizeUserState(stateNormalizer.createEmptyUserState());
  current.shared.viewerPrefs = { fontSize:17 };
  const original = cloneJson(current);
  let failNextFlush = true;
  let saveSoonCalls = 0;
  const syncStateService = {
    get:() => current,
    set:value => { current = value; return current; },
    saveSoon:() => { saveSoonCalls += 1; return true; },
    flushAndWait:async () => { if (failNextFlush) { failNextFlush = false; throw new Error('disk fail'); } return true; }
  };
  const service = createStateWriteService({ syncStateService });
  const nextShared = cloneJson(current.shared);
  nextShared.viewerPrefs = { fontSize:44 };
  await assert.rejects(() => service.saveRecoveryImportStateAsync({ get:() => 'dev-a' }, { shared:nextShared }), error => error?.code === 'STATE_PERSISTENCE_FAILED');
  assert.deepEqual(cloneJson(current), original, 'failed durable recovery import must restore previous in-memory state');
  assert(saveSoonCalls >= 2, 'mutation and rollback should both schedule persistence');
  return { durableFailureRollsBack:true, rollbackSaveScheduled:true };
}

async function testTrashRoundTrip() {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'txt-reader-v709-trash-'));
  const libraryRoot = path.join(tmp, 'library');
  const sourceDir = path.join(libraryRoot, 'A');
  const sourceFile = path.join(sourceDir, 'one.txt');
  await fs.promises.mkdir(sourceDir, { recursive:true });
  await fs.promises.writeFile(sourceFile, 'hello-v709', 'utf8');
  const novels = [{ id:'n1', title:'one', categoryPath:'A', path:'A/one.txt', episodes:[] }];
  let journal = 0;
  const libraryService = {
    libraryPath:libraryRoot,
    getLibraryCached:() => novels,
    getLibraryCachedAsync:async () => novels,
    getLibraryCachedForRequestAsync:async () => novels,
    getNovelByIdCached:(id, list) => list.find(item => item.id === id),
    invalidateLibraryCache:() => ({ statePersisted:true }),
    beginLibraryMutation:async () => ({ id:`m${++journal}` }),
    commitLibraryMutation:async token => ({ ...token, statePersisted:true }),
    abortLibraryMutation:async () => true,
    sanitizeNodeName:value => String(value || '').trim(),
    normalizeTxtBaseName:value => String(value || '').trim().replace(/\.txt$/i, ''),
    safeJoinUnderLibrary:rel => { const target = path.resolve(libraryRoot, String(rel || '')); if (!inside(libraryRoot, target)) throw new Error('Invalid path'); return target; },
    categoryPathToRelDir:value => String(value || '').replace(/\s*>\s*/g, path.sep).replace(/[\\/]+/g, path.sep),
    sendFsError:() => {}, clearFileCachePath:() => {}, clearAllFileCache:() => {}, isSubPath:(base,target) => inside(base,target),
    getNovelStorageInfo:novel => ({ type:'file', absPath:path.join(libraryRoot, novel.path), name:path.basename(novel.path), relPath:novel.path }),
    getEpisodeStorageInfo:() => null, clearNovelCachesByInfo:() => {}
  };
  const service = createFileopsService({ libraryService, logger:{ warn(){}, error(){} }, directoryFsync:async () => true });
  const trashed = await service.deleteNovel({ novelId:'n1' });
  assert.equal(trashed.trashed, true);
  assert.equal(await fs.promises.stat(sourceFile).then(() => true, () => false), false);
  let entries = (await service.listTrashEntries()).items;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].originalRelativePath, 'A/one.txt');
  const marker = path.join(libraryRoot, '.txt-reader-trash', '.txt-reader-trash.json');
  assert.equal((await fs.promises.lstat(marker)).isFile(), true);

  await fs.promises.mkdir(sourceDir, { recursive:true });
  await fs.promises.writeFile(sourceFile, 'collision', 'utf8');
  await assert.rejects(() => service.restoreTrashEntry({ trashId:trashed.trashId }), error => error?.code === 'LIBRARY_TRASH_RESTORE_CONFLICT' && Number(error?.statusCode) === 409);
  entries = (await service.listTrashEntries()).items;
  assert.equal(entries.length, 1, 'conflicting restore must keep trash item');
  assert.equal(await fs.promises.readFile(sourceFile, 'utf8'), 'collision', 'restore must never overwrite occupied original path');

  await fs.promises.rm(sourceDir, { recursive:true, force:true });
  const restored = await service.restoreTrashEntry({ trashId:trashed.trashId });
  assert.equal(restored.restored, true);
  assert.equal(restored.originalRelativePath, 'A/one.txt');
  assert.equal(await fs.promises.readFile(sourceFile, 'utf8'), 'hello-v709');
  assert.equal((await service.listTrashEntries()).items.length, 0);

  const conflictRoot = path.join(tmp, 'conflict-library');
  await fs.promises.mkdir(path.join(conflictRoot, '.txt-reader-trash'), { recursive:true });
  const conflictLibrary = { ...libraryService, libraryPath:conflictRoot, safeJoinUnderLibrary:rel => { const target=path.resolve(conflictRoot,String(rel||'')); if(!inside(conflictRoot,target)) throw new Error('Invalid path'); return target; }, getLibraryCached:() => [], getLibraryCachedAsync:async()=>[], getLibraryCachedForRequestAsync:async()=>[] };
  const conflictService = createFileopsService({ libraryService:conflictLibrary, logger:{ warn(){}, error(){} }, directoryFsync:async()=>true });
  // Direct trash listing detects that a user-owned reserved-name directory has no management marker.
  await assert.rejects(() => conflictService.listTrashEntries(), error => error?.code === 'LIBRARY_TRASH_ROOT_CONFLICT' && Number(error?.statusCode) === 409);

  await fs.promises.rm(tmp, { recursive:true, force:true });
  return { roundTrip:true, conflict409:true, noOverwrite:true, missingParentsRecreated:true, reservedNameProtected:true };
}

async function testSnapshotNoFollow() {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'txt-reader-v709-snapshot-'));
  const manager = createUserStateServiceManager({ userDataDir:tmp, logger:{ error(){}, warn(){} } });
  const userId = 'alice';
  const snapshotDir = path.join(tmp, userId, 'snapshots');
  const outside = path.join(tmp, 'outside.json');
  await fs.promises.mkdir(snapshotDir, { recursive:true });
  await fs.promises.writeFile(outside, JSON.stringify({ state:stateNormalizer.createEmptyUserState() }), 'utf8');
  const linkName = 'admin-state-evil.json';
  const linkPath = path.join(snapshotDir, linkName);
  try { await fs.promises.symlink(outside, linkPath); }
  catch (error) {
    if (['EPERM','EACCES','ENOTSUP'].includes(error?.code)) { await manager.closeAll?.(); await fs.promises.rm(tmp,{recursive:true,force:true}); return { symlinkSupported:false }; }
    throw error;
  }
  const list = await manager.listSnapshotsForUserId(userId);
  assert.equal(list.snapshots.some(item => item.id === linkName), false);
  await assert.rejects(() => manager.readSnapshotForUserId(userId, linkName), error => error?.code === 'SNAPSHOT_PATH_INVALID');
  await manager.closeAll?.();
  await fs.promises.rm(tmp, { recursive:true, force:true });
  return { symlinkSupported:true, hiddenFromList:true, readBlocked:true };
}

async function testPermissionAndStaticContracts() {
  assert.equal(hasLibraryTrashPermission({ userId:'u1', folderMutationAccess:{ moveFolders:[], deleteFolders:[] } }), false);
  assert.equal(hasLibraryTrashPermission({ userId:'u1', folderMutationAccess:{ moveFolders:[], deleteFolders:['A'] } }), true);
  assert.equal(hasLibraryTrashPermission({ userId:'u1', folderMutationAccess:{ moveFolders:['A'], deleteFolders:[] } }), true);
  const routes = read('server/routes/fileops-routes.js');
  assert(routes.includes("router.get('/trash', requireTrashAccessSession"));
  assert(routes.includes("router.patch('/trash/:trashId/restore', requireTrashAccessSession, requireSameOrigin, requireCsrf"));
  assert(routes.includes('canAccessTrashItem(req.trashAuthorization, item)'));
  const library = read('server/services/library-service.js');
  assert(library.includes('isManagedTrashRootAsync'));
  assert(library.includes('isVisibleLibraryDirectoryEntry'));
  const shell = read('public/fragments/app-shell.html');
  assert(!/\sstyle\s*=/.test(shell), 'app shell must not contain CSP-blocked inline style attributes');
  const security = read('server/middleware/security.js');
  assert(security.includes("style-src-attr 'none'"));
  return { uiPermissionPass:LIBRARY_TRASH_UI_PASS, serverAclRecheck:true, managedTrashHiddenOnly:true, cspInlineStyleFree:true };
}

const result = {
  pass:PASS,
  recoveryClient:await testRecoveryClientTransaction(),
  recoveryServer:await testRecoveryServerRollback(),
  trash:await testTrashRoundTrip(),
  snapshot:await testSnapshotNoFollow(),
  contracts:await testPermissionAndStaticContracts()
};
console.log(JSON.stringify(result));
