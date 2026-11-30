#!/usr/bin/env node
const fs = require('fs');
const assert = require('assert');
function read(file){ return fs.readFileSync(file,'utf8'); }
const runtime = read('public/scripts/rebuild/features/library-metadata-runtime.mjs');
const bridge = read('public/scripts/rebuild/features/library-action-orchestrator-bridge.mjs');
const routes = read('server/routes/metadata-routes.js');
const tags = read('public/scripts/rebuild/features/library-user-tags.mjs');
const representative = read('public/scripts/rebuild/features/library-variant-representative-dialog.mjs');
const variants = read('public/scripts/rebuild/features/library-variant-group-dialog.mjs');
const rollback = read('public/scripts/rebuild/features/bookmarks/read-data-rollback.mjs');
const actionOrchestrator = read('public/scripts/rebuild/features/library-action-orchestrator.mjs');
const bulkSelection = read('public/scripts/rebuild/features/library-bulk-selection.mjs');
const trashRuntime = read('public/scripts/rebuild/features/library-trash-runtime.mjs');
const catalogLoader = read('public/scripts/rebuild/features/library-catalog-loader.mjs');

assert.match(routes, /router\.get\('\/novels\/:novelId\/metadata'[\s\S]*?novelPatch:buildNovelPatch\(ctx\.sourceNovel \|\| ctx\.novel, metadata && metadata\.applied \|\| null\)/,
  'metadata detail response must expose a targeted shelf novelPatch');
assert.match(runtime, /if \(job\.status === 'completed'\) await refreshLibraryPresentation\(controller, controller\.payload\)/,
  'completed metadata collection must patch the shelf presentation instead of unconditionally resetting it');
assert.doesNotMatch(runtime, /job\.status === 'completed'[\s\S]{0,140}controller\.options\.refreshLibrary\(\)/,
  'metadata job completion must not directly call the full-library refresh fallback');
assert.match(runtime, /const refreshed = typeof controller\.options\.returnFocus === 'function' \? controller\.options\.returnFocus\(\) : null;/,
  'metadata modal close must reacquire the action target after a background card rerender');
assert.match(bridge, /preserveLoadedWindow:true, source:'metadata-updated'/,
  'legacy metadata fallback must preserve the currently loaded shelf window');
for (const [name, source] of [['user-tags',tags],['variant-representative',representative],['variant-group',variants],['read-data-rollback',rollback]]) {
  assert.match(source, /preserveScroll:true, preserveLoadedWindow:true/, `${name} mutation refresh must preserve the loaded shelf window`);
}

assert.match(catalogLoader, /preserveLoadedWindow:opts\.preserveLoadedWindow===true/, 'catalog loader must forward mutation-window preservation to shelf loads');
assert.match(actionOrchestrator, /source:'library-item-mutation'[\s\S]*?preserveLoadedWindow:true[\s\S]*?preserveExcludeNovelIds:/,
  'single rename/move/delete mutations must reload without collapsing the shelf context');
assert.match(bulkSelection, /bulk-move-updated[\s\S]*?bulk-move-undo[\s\S]*?bulk-delete-updated/,
  'bulk move/delete and move undo must use continuity-preserving reloads');
assert.match(trashRuntime, /source:'trash-restored', preserveScroll:true, preserveLoadedWindow:true/,
  'trash restore must retain the underlying library position');

console.log('v727 library metadata continuity smoke: PASS');
