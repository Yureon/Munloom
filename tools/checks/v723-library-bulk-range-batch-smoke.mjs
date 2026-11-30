#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const mod = await import(pathToFileURL(path.join(root, 'public/scripts/rebuild/features/library-bulk-selection.mjs')).href + `?v=723-${Date.now()}`);

function fakeClassList() {
  const values = new Set();
  return {
    toggle(name, force) { if (force === undefined ? !values.has(name) : force) values.add(name); else values.delete(name); },
    remove(name) { values.delete(name); },
    contains(name) { return values.has(name); }
  };
}
function fakeCard(id) {
  const check = { textContent:'', attrs:{}, setAttribute(name, value){ this.attrs[name] = value; } };
  return {
    dataset:{ novelId:id, bulkSelected:'0' },
    attrs:{},
    classList:fakeClassList(),
    setAttribute(name, value){ this.attrs[name] = value; },
    querySelector(selector){ return selector === '.library-shelf-bulk-check' ? check : null; },
    check
  };
}
const cards = ['a','b','c','d','e'].map(fakeCard);
const novels = cards.map(card => ({ id:card.dataset.novelId, title:card.dataset.novelId.toUpperCase(), categoryPath:'A' }));
const novelList = {
  classList:fakeClassList(),
  querySelectorAll(selector){ return selector.includes('.library-shelf-card') ? cards : []; }
};
const app = {
  state:{
    libraryViewMode:'shelf', libraryBulkSelectionMode:false, libraryBulkSelectedNovelIds:new Set(), libraryBulkSelectionAnchorNovelId:'', libraryBulkSelectionBusy:false,
    libraryBulkOperationProgress:null, novelById:new Map(novels.map(n => [n.id, n])), libraryShelfItems:novels, favorites:new Set()
  },
  els:{
    novelList,
    libraryBulkSelectionBar:{ hidden:true, dataset:{} }, libraryBulkSelectionCount:{}, libraryBulkSelectionStatus:{},
    libraryBulkSelectAll:{}, libraryBulkFavorite:{}, libraryBulkTags:{}, libraryBulkMove:{}, libraryBulkDelete:{}, libraryBulkClose:{},
    search:{ disabled:false }, libraryFilterTrigger:{ style:{}, setAttribute(){} },
    libraryScopeAll:{}, libraryScopeFavorites:{}, libraryScopeRecent:{}, libraryViewShelf:{}, libraryViewFiles:{}, libraryViewExplorer:{}
  }
};
const deps = { renderLibrary(){}, getLibraryScrollAnchor(){ return null; }, toast(){} };
mod.enterLibraryBulkSelection(app, 'b', deps);
assert.equal(app.state.libraryBulkSelectionAnchorNovelId, 'b');
assert.deepEqual([...app.state.libraryBulkSelectedNovelIds], ['b']);
assert.equal(mod.toggleLibraryBulkSelection(app, 'e', deps, { range:true }), true);
assert.deepEqual([...app.state.libraryBulkSelectedNovelIds].sort(), ['b','c','d','e']);
assert.equal(app.state.libraryBulkSelectionAnchorNovelId, 'b', 'shift range keeps the original anchor');
assert.equal(cards[2].attrs['aria-selected'], 'true');
assert.equal(cards[4].check.textContent, '✓');
mod.toggleLibraryBulkSelection(app, 'a', deps);
assert.equal(app.state.libraryBulkSelectionAnchorNovelId, 'a', 'plain click moves range anchor');
assert(app.state.libraryBulkSelectedNovelIds.has('a'));
app.state.libraryBulkSelectionBusy = true;
assert.equal(mod.clearLibraryBulkSelectionState(app, { reason:'search-filter-change' }).blocked, true, 'busy mutations must not be cleared out from under the operation');
app.state.libraryBulkSelectionBusy = false;
mod.clearLibraryBulkSelectionState(app, { reason:'search-filter-change' });
assert.equal(app.state.libraryBulkSelectedNovelIds.size, 0);
assert.equal(app.state.libraryBulkSelectionMode, false);

const batchCalls = [];
const batchApp = {
  state:{ libraryViewMode:'shelf', libraryBulkSelectionMode:true, libraryBulkSelectedNovelIds:new Set(), libraryBulkSelectionBusy:true, libraryBulkOperationProgress:null, novelById:new Map(), libraryShelfItems:[], favorites:new Set() },
  els:{ novelList:{ querySelectorAll(){return [];}, classList:fakeClassList() }, libraryBulkSelectionBar:{hidden:false,dataset:{}}, libraryBulkSelectionCount:{}, libraryBulkSelectionStatus:{}, libraryBulkSelectAll:{}, libraryBulkFavorite:{}, libraryBulkTags:{}, libraryBulkMove:{}, libraryBulkDelete:{}, libraryBulkClose:{}, search:{}, libraryFilterTrigger:{style:{},setAttribute(){}}, libraryScopeAll:{},libraryScopeFavorites:{},libraryScopeRecent:{},libraryViewShelf:{},libraryViewFiles:{},libraryViewExplorer:{} },
  api:{
    async batchMoveNovels(items) {
      batchCalls.push(items.map(item => item.novelId));
      return { results:items.map(item => ({ novelId:item.novelId, ok:true, skipped:false })) };
    }
  }
};
const items = Array.from({length:45}, (_, index) => ({ novelId:`n${index + 1}`, targetCategoryPath:'Dest' }));
const batch = await mod.runBatchNovelMutation(batchApp, 'move', items);
assert.deepEqual(batchCalls.map(x => x.length), [20,20,5], 'large bulk operations must be chunked into bounded batch requests');
assert.equal(batch.completed, 45);
assert.equal(batch.failed, 0);
assert.equal(batchApp.state.libraryBulkOperationProgress.completed, 45);
assert.equal(batchApp.els.libraryBulkSelectionCount.textContent, '45 / 45 이동 완료', 'confirmed terminal progress must expose completion');

const filterSource = read('public/scripts/rebuild/features/library-shelf-filters.mjs');
const controlsSource = read('public/scripts/rebuild/features/library-install-controls-runtime.mjs');
const shelfSource = read('public/scripts/rebuild/features/library-shelf-runtime.mjs');
assert(filterSource.includes("clearLibraryBulkSelectionState(app, { reason:'facet-filter-change' })"));
assert(controlsSource.includes("clearLibraryBulkSelectionState(app, { reason:'search-filter-change' })"));
assert(shelfSource.includes("clearLibraryBulkSelectionState(app, { reason:'scope-change' })"));
assert(shelfSource.includes("clearLibraryBulkSelectionState(app, { reason:'view-change' })"));

console.log(JSON.stringify({
  pass:'v723-library-bulk-range-batch-smoke-pass',
  shiftRange:'rendered-cards-only',
  selectionPolicy:['scope-clear','search-clear','facet-clear','view-clear','busy-lock'],
  batchChunkSize:mod.LIBRARY_BULK_BATCH_CHUNK_SIZE,
  batchCalls:batchCalls.map(x => x.length)
}));
