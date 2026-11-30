#!/usr/bin/env node
import assert from 'node:assert/strict';
import { loadLibraryShelfPageRuntime, LIBRARY_SHELF_MUTATION_WINDOW_PASS } from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

const total = 240;
const catalog = Array.from({ length:total }, (_, index) => ({ id:`n${index}`, title:`Novel ${String(index).padStart(3,'0')}`, fileName:`n${index}.txt`, isMultiFile:false }));
const state = {
  libraryShelfScope:'all', libraryShelfSort:'title', libraryFilter:'', libraryShelfFilters:{},
  libraryShelfItems:catalog.slice(96, 192), novelById:new Map(catalog.slice(96, 192).map(item => [item.id, { ...item }])),
  libraryShelfNextCursor:'', libraryShelfLoading:false, libraryShelfLoadedCount:192, libraryShelfDroppedCount:96,
  libraryFullCatalogLoaded:false, favorites:new Set(), recents:[], current:null, progress:{}, libraryShelfCounts:{}
};
let scrollTop = 3000;
const box = {
  clientHeight:600,
  get scrollHeight() { return Math.max(600, state.libraryShelfItems.length * 100); },
  get scrollTop() { return scrollTop; },
  set scrollTop(value) { scrollTop = Number(value) || 0; },
  dataset:{},
  getBoundingClientRect(){ return { top:0, bottom:600 }; },
  querySelectorAll(selector) {
    if (!String(selector).includes('library-shelf-card')) return [];
    return state.libraryShelfItems.map((item, index) => ({
      dataset:{ novelId:item.id },
      getBoundingClientRect(){ const top = index * 100 - scrollTop; return { top, bottom:top + 96 }; }
    }));
  }
};

globalThis.window = { innerWidth:1200, matchMedia:() => ({ matches:false }) };
globalThis.document = { body:{ dataset:{} } };

function encode(offset=0){ return Buffer.from(JSON.stringify({ pass:'v566-library-shelf-cursor-pass', offset }), 'utf8').toString('base64url'); }
function decode(cursor=''){ if (!cursor) return 0; return Number(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')).offset) || 0; }
const calls = [];
const app = {
  state,
  els:{ novelList:box },
  api:{
    async novelShelf(query){
      calls.push({ ...query });
      const focusIndex = query.focusNovelId ? catalog.findIndex(item => item.id === query.focusNovelId) : -1;
      const offset = query.cursor ? decode(query.cursor) : focusIndex >= 0 ? Math.floor(focusIndex / 48) * 48 : 0;
      const items = catalog.slice(offset, offset + 48);
      return {
        items, total, nextCursor:offset + items.length < total ? encode(offset + items.length) : '', counts:{ all:total, favorites:0, recent:0 },
        focus:{ requested:query.focusNovelId || '', found:focusIndex >= 0, index:focusIndex, offset }
      };
    }
  }
};
const renders=[];
const result = await loadLibraryShelfPageRuntime(app, { reset:true, preserveScroll:true, preserveLoadedWindow:true, source:'v727-smoke' }, {
  syncLibraryChrome(){}, renderLibrary(_app, options){ renders.push(options); }, toast(){ throw new Error('unexpected toast'); }
});

assert.equal(LIBRARY_SHELF_MUTATION_WINDOW_PASS, 'v727-library-shelf-mutation-window-pass');
assert.equal(result.loaded, true);
assert.equal(calls[0].focusNovelId, 'n126', 'first visible card must be used as mutation refresh focus');
assert.ok(calls.every(call => call.cursor !== '' || call.focusNovelId === 'n126'), 'mutation refresh must not silently collapse to an unrelated first-page request');
assert.equal(state.libraryShelfItems[0].id, 'n96');
assert.equal(state.libraryShelfItems.at(-1).id, 'n191');
assert.equal(state.libraryShelfItems.length, 96, 'previous loaded shelf window size should be retained');
assert.equal(state.libraryShelfDroppedCount, 96);
assert.equal(state.libraryShelfLoadedCount, 192);
assert.equal(state.libraryShelfMutationWindowLast?.pass, LIBRARY_SHELF_MUTATION_WINDOW_PASS);
assert.equal(state.libraryShelfItems.some(item => item.id === 'n126'), true, 'visual anchor novel must remain in the refreshed window');
assert.equal(renders.at(-1)?.shelfScrollView?.anchorId, 'n126', 'renderer must receive the original visual anchor for exact restoration');

// Mutation targets can disappear or move after rename/move/delete. Excluding the
// mutated card must pick a stable adjacent visual anchor instead of chasing it.
calls.length = 0;
renders.length = 0;
await loadLibraryShelfPageRuntime(app, {
  reset:true, preserveScroll:true, preserveLoadedWindow:true, preserveExcludeNovelIds:['n126'], source:'v727-excluded-anchor-smoke'
}, { syncLibraryChrome(){}, renderLibrary(_app, options){ renders.push(options); }, toast(){ throw new Error('unexpected toast'); } });
assert.equal(calls[0].focusNovelId, 'n127', 'mutation target must be excluded from the visual anchor selection');
assert.equal(renders.at(-1)?.shelfScrollView?.anchorId, 'n127', 'adjacent surviving card must become the restore anchor');
console.log('v727 library mutation scroll continuity smoke: PASS');
