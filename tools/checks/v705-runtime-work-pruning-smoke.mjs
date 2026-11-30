#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { flattenLibraryTree, LIBRARY_TREE_COUNT_MEMO_PASS, LIBRARY_SORT_COLLATOR_REUSE_PASS } from '../../public/scripts/rebuild/features/library-model.mjs';
import { renderLibraryOrchestratorRuntime, LIBRARY_VIRTUAL_SCROLL_AUX_RENDER_SKIP_PASS } from '../../public/scripts/rebuild/features/library-render-orchestrator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

assert.equal(LIBRARY_TREE_COUNT_MEMO_PASS, 'v705-library-tree-count-memo-pass');
assert.equal(LIBRARY_SORT_COLLATOR_REUSE_PASS, 'v705-library-sort-collator-reuse-pass');
assert.equal(LIBRARY_VIRTUAL_SCROLL_AUX_RENDER_SKIP_PASS, 'v705-library-virtual-scroll-aux-render-skip-pass');

const fixture = [
  { id:'n10', title:'10화', categoryPath:'A>10', isMultiFile:false, episodes:[] },
  { id:'n2', title:'2화', categoryPath:'A>2', isMultiFile:false, episodes:[] },
  { id:'nm', title:'묶음', categoryPath:'A>2', isMultiFile:true, episodes:[{id:'e1',title:'1화'},{id:'e2',title:'2화'}] },
  { id:'nb', title:'B', categoryPath:'B', isMultiFile:false, episodes:[] }
];
const flattened = flattenLibraryTree(fixture, {
  collapsedFolders:new Set(['A>10']),
  expandedEpisodeNovels:new Set(['nm']),
  includeCollapsedChildren:false
});
assert.deepEqual(flattened.rows.map(row => row.key), [
  'folder:A',
  'folder:A>2',
  'novel:n2',
  'novel:nm',
  'episode:nm:e1',
  'episode:nm:e2',
  'folder:A>10',
  'folder:B',
  'novel:nb'
]);
const folderA = flattened.rows.find(row => row.key === 'folder:A');
assert.equal(folderA?.descendantFolderCount, 2);
assert.equal(folderA?.descendantNovelCount, 3);
assert.equal(folderA?.descendantEpisodeCount, 2);
assert.equal(folderA?.descendantRowCount, 7);
assert.equal(flattened.diagnostics.visibleRows, 9);
assert.equal(flattened.diagnostics.collapsedFolderRows, 1);

function makeClassList() {
  const values = new Set();
  return {
    add(...names) { names.forEach(name => values.add(name)); },
    remove(...names) { names.forEach(name => values.delete(name)); },
    contains(name) { return values.has(name); }
  };
}
function makeBox() {
  return {
    scrollTop:0,
    dataset:{ libraryVirtualActive:'1' },
    classList:makeClassList(),
    querySelectorAllCalls:0,
    querySelectorAll() { this.querySelectorAllCalls += 1; return []; }
  };
}
function runRender(source) {
  const box = makeBox();
  const calls = { chrome:0, quick:0, virtual:0 };
  const app = { state:{ libraryViewMode:'files', libraryFolderIndexItems:[] }, els:{ novelList:box } };
  renderLibraryOrchestratorRuntime(app, { source }, {
    normalizeLibraryRenderOptions: options => ({ ...options, source:String(options.source || 'render'), resetScroll:false }),
    cancelLibraryVirtualRender() {},
    syncLibraryChrome() { calls.chrome += 1; },
    renderLibraryQuickList() { calls.quick += 1; },
    getLibraryFilteredNovels() { return [{id:'n1',title:'N'}]; },
    renderLibraryVirtualIfEnabled() { calls.virtual += 1; return { rendered:true, reason:'windowed' }; }
  });
  return { box, calls };
}

const scrollRender = runRender('virtual-scroll');
assert.equal(scrollRender.calls.chrome, 0, 'virtual scroll must not rebuild unchanged Library chrome');
assert.equal(scrollRender.calls.quick, 0, 'virtual scroll must not rebuild recent/favorite quick list');
assert.equal(scrollRender.calls.virtual, 1, 'virtual scroll must still render the row window');
assert.equal(scrollRender.box.querySelectorAllCalls, 0, 'virtual scroll must not rescan obsolete tree pager controls');

const normalRender = runRender('filter-input');
assert.equal(normalRender.calls.chrome, 1, 'normal state render must still synchronize Library chrome');
assert.equal(normalRender.calls.quick, 1, 'normal state render must still refresh quick list');
assert.equal(normalRender.calls.virtual, 1);
assert.equal(normalRender.box.querySelectorAllCalls, 1, 'normal render retains pager cleanup contract');

const explorer = read('public/scripts/rebuild/features/library-explorer-renderer.mjs');
assert(explorer.includes("LIBRARY_EXPLORER_RENDER_MEMO_PASS = 'v705-library-explorer-render-memo-pass'"));
assert(explorer.includes('descendantCounts:new WeakMap()'));
assert(explorer.includes('sortedFolders:new WeakMap()'));
assert(explorer.includes('sortedNovels:new WeakMap()'));
assert(explorer.includes('const renderMemo = createExplorerRenderMemo();'));
assert(explorer.includes('scheduleHeaderScrollUpdate();'), 'Explorer scroll header work should be animation-frame coalesced');

const shelf = read('public/scripts/rebuild/features/library-shelf-runtime.mjs');
assert(shelf.includes("LIBRARY_SHELF_SCROLL_RAF_PASS = 'v705-library-shelf-scroll-raf-pass'"));
assert(shelf.includes('const scheduleShelfScrollWork = () => {'));
assert(shelf.includes("maybeAutoLoadPrevious('scroll')"), 'Shelf RAF must evaluate previous-page autoload inside the coalesced callback');
assert(shelf.includes("maybeAutoLoadNext('scroll')"), 'Shelf RAF must evaluate next-page autoload inside the coalesced callback');
assert(/on\(app\.els\.novelList, 'scroll', \(\) => \{\s*scheduleShelfScrollWork\(\);/m.test(shelf), 'Shelf scroll work should be coalesced to one frame callback');

const modelSource = read('public/scripts/rebuild/features/library-model.mjs');
assert(modelSource.includes('const descendantCountMemo = new WeakMap();'));
assert(modelSource.includes('countDescendants(folder, descendantCountMemo)'));
assert(!/function countDescendants[\s\S]*?sortedFolders\(node\)/m.test(modelSource.slice(modelSource.indexOf('function countDescendants'), modelSource.indexOf('export function flattenLibraryTree'))), 'descendant counting must not sort subtrees just to count them');

console.log(JSON.stringify({
  pass:'v705-runtime-work-pruning-smoke-pass',
  virtualScrollAuxSkipped:true,
  virtualScrollPagerScanSkipped:true,
  treeCountMemo:true,
  collatorReuse:true,
  explorerRenderMemo:true,
  explorerScrollRaf:true,
  shelfScrollRaf:true,
  fixtureRows:flattened.rows.length
}));
