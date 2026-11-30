#!/usr/bin/env node
import assert from 'node:assert/strict';
import { applyLibraryVariantMergeInPlace, shiftLibraryShelfCursor, LIBRARY_VARIANT_LOCAL_MERGE_PASS } from '../../public/scripts/rebuild/features/library-variant-local-merge.mjs';

const cursor = Buffer.from(JSON.stringify({ pass:'v566-library-shelf-cursor-pass', offset:48 }), 'utf8').toString('base64url');
const shifted = shiftLibraryShelfCursor(cursor, -1);
assert.equal(JSON.parse(Buffer.from(shifted, 'base64url').toString('utf8')).offset, 47);

const items = Array.from({ length:40 }, (_, index) => ({ id:`n${index}`, title:`작품 ${String(index).padStart(2,'0')}`, progressAliases:[`n${index}`], variantMemberIds:[`n${index}`], variantCount:1 }));
const source = items[30];
const candidate = items[2];
const state = {
  libraryShelfItems:items.slice(),
  novels:items.slice(),
  novelById:new Map(items.map(item => [item.id, item])),
  libraryFullCatalogLoaded:false,
  libraryShelfTotal:120,
  libraryShelfLoadedCount:48,
  libraryShelfNextCursor:cursor,
  libraryShelfCounts:{ all:120, favorites:3, recent:4 },
  favorites:new Set(['n2','n30']),
  recents:[{ novelId:'n2' },{ novelId:'n30' }]
};
const patch = {
  id:'n30', title:'작품 30', progressAliases:['n30','n2'], variantMemberIds:['n30','n2'],
  variantCount:2, hiddenVariantCount:1, isVariantGroup:true, variantGroupMode:'manual', variants:[{id:'n30'},{id:'n2'}]
};
const result = applyLibraryVariantMergeInPlace(state, source, candidate, patch);
assert.equal(result.applied, true);
assert.equal(result.pass, LIBRARY_VARIANT_LOCAL_MERGE_PASS);
assert.equal(state.libraryShelfItems.length, 39, 'visible duplicate must be collapsed without resetting to page one');
assert.equal(state.libraryShelfItems.some(item => item.id === 'n2'), false, 'first-page candidate card must disappear immediately');
assert.equal(state.libraryShelfItems.filter(item => item.id === 'n30').length, 1);
assert.equal(state.libraryShelfTotal, 119);
assert.equal(state.libraryShelfLoadedCount, 47);
assert.equal(JSON.parse(Buffer.from(state.libraryShelfNextCursor, 'base64url').toString('utf8')).offset, 47, 'next cursor must track the collapsed visible card');
assert.equal(state.libraryShelfCounts.all, 119);
assert.equal(state.libraryShelfCounts.favorites, 2);
assert.equal(state.libraryShelfCounts.recent, 3);
assert.equal(state.libraryShelfFacetsLoaded, false);
console.log(JSON.stringify({ pass:LIBRARY_VARIANT_LOCAL_MERGE_PASS, firstPageCandidateCollapsed:true, inPlace:true, cursorAdjusted:true }));
