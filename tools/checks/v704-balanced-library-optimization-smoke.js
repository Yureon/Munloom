#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const explorer = read('public/scripts/rebuild/features/library-explorer-renderer.mjs');
const quick = read('public/scripts/rebuild/features/library-quick-list.mjs');
const quickActions = read('public/scripts/rebuild/features/library-quick-actions.mjs');
const css = read('public/styles/library-page.css');

assert(explorer.includes("LIBRARY_EXPLORER_CONTENT_VISIBILITY_THRESHOLD = 300"));
assert(explorer.includes("LIBRARY_EXPLORER_BATCH_THRESHOLD = 1000"));
assert(explorer.includes("LIBRARY_EXPLORER_BATCH_SIZE = 400"));
assert(explorer.includes("options.source !== 'quick-reveal-explorer'"), 'quick reveal must retain exact synchronous target materialization');
assert(explorer.includes('app.state.libraryExplorerDomRenderGeneration !== generation'), 'stale Explorer batches must be generation-guarded');
assert(explorer.includes("app.state.libraryViewMode !== 'explorer' || !list.isConnected"), 'batch must stop after leaving Explorer or replacing DOM');
assert(explorer.includes("document.createDocumentFragment()"), 'each Explorer batch should commit through a fragment');
assert(/const folders = sortedFolders\(resolved\.node(?:, renderMemo)?\);\s+const novelsInFolder = sortedNovels\(resolved\.node(?:, renderMemo)?\);/.test(explorer), 'folder/novel sorting should be reused within one render');
assert(css.includes('.library-explorer-novel-list.library-explorer-large-folder > .library-explorer-novel-entry'));
assert(css.includes('content-visibility: auto;'));
assert(css.includes('contain-intrinsic-size: auto 72px;'));
assert(quick.includes("LIBRARY_QUICK_RECENT_ORDER_CACHE_PASS = 'v704-library-quick-recent-order-cache-pass'"));
assert(quick.includes('const sortedRecentOrderCache = new WeakMap();'));
assert(quick.includes('sortedRecentOrderCache.get(recents)'));
assert(quick.includes('sortedRecentOrderCache.set(recents, sorted)'));
assert(quickActions.includes("source:'quick-reveal-explorer'"), 'quick reveal source contract must remain intact');

console.log(JSON.stringify({
  pass:'v704-balanced-library-optimization-smoke-pass',
  explorerBatchThreshold:1000,
  explorerBatchSize:400,
  contentVisibilityThreshold:300,
  generationSafe:true,
  quickRevealSynchronous:true,
  recentOrderCache:true
}));
