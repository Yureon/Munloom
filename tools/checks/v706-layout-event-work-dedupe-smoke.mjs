#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  renderLibraryOrchestratorRuntime,
  LIBRARY_SHELF_SINGLE_CHROME_SYNC_PASS
} from '../../public/scripts/rebuild/features/library-render-orchestrator.mjs';
import {
  shouldMeasureLibraryTitleOverflowPointerRuntime,
  LIBRARY_TITLE_OVERFLOW_POINTER_DEDUPE_PASS
} from '../../public/scripts/rebuild/features/library-event-delegation.mjs';
import {
  getLibraryRecentNovelCountRuntime,
  LIBRARY_RECENT_COUNT_CACHE_PASS,
  LIBRARY_SHELF_RENDERED_HEADER_LISTENER_PASS
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

assert.equal(LIBRARY_SHELF_SINGLE_CHROME_SYNC_PASS, 'v706-library-shelf-single-chrome-sync-pass');
assert.equal(LIBRARY_TITLE_OVERFLOW_POINTER_DEDUPE_PASS, 'v706-library-title-overflow-pointer-dedupe-pass');
assert.equal(LIBRARY_RECENT_COUNT_CACHE_PASS, 'v706-library-recent-count-cache-pass');
assert.equal(LIBRARY_SHELF_RENDERED_HEADER_LISTENER_PASS, 'v706-library-shelf-rendered-header-listener-pass');

function classListStub() {
  const set = new Set();
  return { add(...v){v.forEach(x=>set.add(x));}, remove(...v){v.forEach(x=>set.delete(x));}, contains(v){return set.has(v);} };
}
function renderFor(mode, source = 'render') {
  const calls = { chrome:0, shelf:0, quick:0, explorer:0, virtual:0 };
  const box = { scrollTop:0, dataset:{}, classList:classListStub(), querySelectorAll(){ return []; } };
  const app = { state:{ libraryViewMode:mode, libraryFolderIndexItems:[] }, els:{ novelList:box } };
  renderLibraryOrchestratorRuntime(app, { source }, {
    normalizeLibraryRenderOptions:o=>({ ...o, source:String(o.source||'render'), resetScroll:false }),
    cancelLibraryVirtualRender(){},
    syncLibraryChrome(){ calls.chrome += 1; },
    renderLibraryShelf(){ calls.shelf += 1; },
    renderLibraryQuickList(){ calls.quick += 1; },
    getLibraryFilteredNovels(){ return [{id:'n1'}]; },
    renderLibraryExplorer(){ calls.explorer += 1; },
    renderLibraryVirtualIfEnabled(){ calls.virtual += 1; return { rendered:true }; }
  });
  return calls;
}
const shelfCalls = renderFor('shelf');
assert.equal(shelfCalls.chrome, 0, 'orchestrator must not duplicate Shelf-owned chrome synchronization');
assert.equal(shelfCalls.shelf, 1);
const treeCalls = renderFor('files');
assert.equal(treeCalls.chrome, 1, 'Tree must retain orchestrator chrome synchronization');
const virtualCalls = renderFor('files', 'virtual-scroll');
assert.equal(virtualCalls.chrome, 0, 'virtual scroll must retain v705 chrome skip');

const title = { closest(sel){ return sel === '.library-title-marquee' ? this : null; } };
const childA = { closest(sel){ return sel === '.library-title-marquee' ? title : null; } };
const childB = { closest(sel){ return sel === '.library-title-marquee' ? title : null; } };
const outside = { closest(){ return null; } };
assert.equal(shouldMeasureLibraryTitleOverflowPointerRuntime(childA, outside), title, 'entering a title row should measure overflow once');
assert.equal(shouldMeasureLibraryTitleOverflowPointerRuntime(childB, childA), null, 'moving inside the same title row must not remeasure layout');
assert.equal(shouldMeasureLibraryTitleOverflowPointerRuntime(outside, childA), null);

const recents = [{novelId:'a'},{novelId:'a'},{novelId:'b'},{novelId:''},{}];
assert.equal(getLibraryRecentNovelCountRuntime(recents), 2);
assert.equal(getLibraryRecentNovelCountRuntime(recents), 2, 'same immutable recent array must reuse derived count');
assert.equal(getLibraryRecentNovelCountRuntime([...recents,{novelId:'c'}]), 3, 'replacement array must compute fresh count');

const shelfSource = read('public/scripts/rebuild/features/library-shelf-runtime.mjs');
assert.equal((shelfSource.match(/on\(app\.els\.novelList, 'library-shelf-rendered'/g) || []).length, 1, 'Shelf header update must use one rendered-event listener');
assert(shelfSource.includes('libraryRecentNovelCountCache = new WeakMap()'));

const scrollTopSource = read('public/scripts/scroll-to-top.js');
assert(scrollTopSource.includes("FRAME_ROOT_RESOLUTION_PASS = 'v706-scroll-to-top-frame-root-resolution-pass'"));
assert(scrollTopSource.includes('updateButton(activeRoot || null);'), 'frame callback must defer root discovery to updateButton');
assert(scrollTopSource.includes('activeRoot = bestVisibleRoot(overlayRoot);'), 'best root must reuse current-frame overlay resolution');
assert(scrollTopSource.includes('updateStackingMode(activeRoot, overlayRoot);'), 'stacking update must reuse current-frame overlay resolution');
assert(scrollTopSource.includes("window.addEventListener('resize', function () { scheduleUpdate(null); }"), 'resize must not query roots before the coalesced frame');
const observerStart = scrollTopSource.indexOf('observer = new MutationObserver');
const observerEnd = scrollTopSource.indexOf('observer.observe', observerStart);
const observerBody = scrollTopSource.slice(observerStart, observerEnd);
assert(!observerBody.includes('visibleOverlayRoot()'), 'mutation callback must defer overlay DOM scans to frame update');
assert(!observerBody.includes('bestVisibleRoot()'), 'mutation callback must defer root DOM scans to frame update');

console.log(JSON.stringify({
  pass:'v706-layout-event-work-dedupe-smoke-pass',
  shelfChromeSyncsPerRender:1,
  shelfRenderedHeaderListeners:1,
  titleOverflowPointerDedupe:true,
  recentCountCache:true,
  scrollTopFrameRootResolution:true
}));
