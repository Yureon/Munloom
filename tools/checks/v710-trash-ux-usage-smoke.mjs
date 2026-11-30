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
const { formatTrashBytes, formatTrashStoredDuration, LIBRARY_TRASH_UI_PASS } = await import('../../public/scripts/rebuild/features/library-trash-runtime.mjs');

const PASS = 'v710-trash-ux-usage-smoke-pass';
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function inside(rootPath, targetPath) {
  const rel = path.relative(path.resolve(rootPath), path.resolve(targetPath));
  return rel === '' || (!rel.startsWith(`..${path.sep}`) && rel !== '..' && !path.isAbsolute(rel));
}

function buildLibraryService(libraryRoot, novels) {
  let journal = 0;
  return {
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
    getNovelStorageInfo:novel => ({ type:'folder', absPath:path.join(libraryRoot, novel.path), name:path.basename(novel.path), relPath:novel.path }),
    getEpisodeStorageInfo:() => null, clearNovelCachesByInfo:() => {}
  };
}

async function testUsageAndConflictDetails() {
  const tmp = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'txt-reader-v710-trash-'));
  const libraryRoot = path.join(tmp, 'library');
  const novelDir = path.join(libraryRoot, 'A', 'Novel');
  await fs.promises.mkdir(path.join(novelDir, 'nested'), { recursive:true });
  await fs.promises.writeFile(path.join(novelDir, 'one.txt'), '12345');
  await fs.promises.writeFile(path.join(novelDir, 'two.txt'), '1234567');
  await fs.promises.writeFile(path.join(novelDir, 'nested', 'three.txt'), '123');
  const novels = [{ id:'n-folder', title:'Novel', categoryPath:'A', path:'A/Novel', episodes:[] }];
  const service = createFileopsService({ libraryService:buildLibraryService(libraryRoot, novels), logger:{ warn(){}, error(){} }, directoryFsync:async()=>true });

  const trashed = await service.deleteNovel({ novelId:'n-folder' });
  const firstUsage = await service.getTrashUsage([trashed.trashId]);
  assert.equal(firstUsage.automaticDeletion, false);
  assert.equal(firstUsage.totalBytes, 15);
  assert.equal(firstUsage.totalFiles, 3);
  assert.equal(firstUsage.items.length, 1);
  assert.equal(firstUsage.items[0].sizeBytes, 15);
  assert.equal(firstUsage.items[0].sizeExact, true);
  assert.equal(firstUsage.items[0].cached, false);
  const secondUsage = await service.getTrashUsage([trashed.trashId]);
  assert.equal(secondUsage.items[0].cached, true, 'unchanged trash folder usage should reuse in-memory scan result');

  await fs.promises.mkdir(path.join(libraryRoot, 'A'), { recursive:true });
  await fs.promises.writeFile(path.join(libraryRoot, 'A', 'Novel'), 'occupied');
  await assert.rejects(
    () => service.restoreTrashEntry({ trashId:trashed.trashId }),
    error => error?.code === 'LIBRARY_TRASH_RESTORE_CONFLICT'
      && error?.conflictKind === 'file'
      && error?.conflictAt === 'destination'
      && error?.conflictRelativePath === 'A/Novel'
  );
  await fs.promises.rm(path.join(libraryRoot, 'A'), { recursive:true, force:true });
  await fs.promises.writeFile(path.join(libraryRoot, 'A'), 'parent-is-file');
  await assert.rejects(
    () => service.restoreTrashEntry({ trashId:trashed.trashId }),
    error => error?.code === 'LIBRARY_TRASH_RESTORE_PARENT_CONFLICT'
      && error?.conflictKind === 'parent'
      && error?.conflictAt === 'parent'
      && error?.conflictRelativePath === 'A/Novel'
  );
  await fs.promises.rm(path.join(libraryRoot, 'A'), { force:true });
  const restored = await service.restoreTrashEntry({ trashId:trashed.trashId });
  assert.equal(restored.restored, true);
  assert.equal(await fs.promises.readFile(path.join(libraryRoot, 'A', 'Novel', 'nested', 'three.txt'), 'utf8'), '123');

  await fs.promises.rm(tmp, { recursive:true, force:true });
  return { exactFolderBytes:true, cachedSecondRead:true, destinationConflictTyped:true, parentConflictTyped:true, restoreAfterConflict:true };
}

function testUiContracts() {
  assert.equal(formatTrashBytes(0), '0 B');
  assert.equal(formatTrashBytes(1024), '1.00 KB');
  assert.equal(formatTrashBytes(1024 * 1024, false), '≥ 1.00 MB');
  const now = Date.UTC(2026, 8, 11, 7, 0, 0);
  assert.equal(formatTrashStoredDuration(now - 3 * 24 * 60 * 60 * 1000, now), '보관 3일');
  const runtime = read('public/scripts/rebuild/features/library-trash-runtime.mjs');
  const shell = read('public/fragments/library-shell.html');
  const css = read('public/styles/library-page.css');
  const routes = read('server/routes/fileops-routes.js');
  const service = read('server/services/library-service.js');
  assert.equal(LIBRARY_TRASH_UI_PASS, 'v710-library-trash-ui-pass');
  assert(shell.includes('library-trash-summary'));
  assert(shell.includes('자동으로 영구 삭제하지 않습니다.'));
  assert(runtime.includes('app.api.trashUsage(items.map(') && runtime.includes('{ noRedirect:true }'));
  assert(runtime.includes('library-trash-item-path-value'));
  assert(runtime.includes('LIBRARY_TRASH_RESTORE_PARENT_CONFLICT'));
  assert(css.includes('user-select:text'));
  assert(routes.includes("router.get('/trash/usage', requireTrashAccessSession"));
  assert(routes.includes('visible.map(item => item.id)'));
  assert(service.includes('safeConflictDetails'));
  assert(!runtime.includes('emptyTrash'));
  assert(!runtime.includes('permanentDelete'));
  return { retentionAgeVisible:true, automaticDeletionFalse:true, usageLazyEndpoint:true, originalPathReadable:true, conflictCauseVisible:true, permanentDeleteAbsent:true };
}

console.log(JSON.stringify({ pass:PASS, usage:await testUsageAndConflictDetails(), ui:testUiContracts() }));
