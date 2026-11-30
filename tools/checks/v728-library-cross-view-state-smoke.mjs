#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { normalizeLibraryCatalog } from '../../public/scripts/rebuild/features/library-load-state.mjs';
import { findLibraryNovelByIdentity, getLibraryCanonicalNovelId, getLibraryIdentityIdsForNovel, isNovelFavoriteForState } from '../../public/scripts/rebuild/features/library-model.mjs';

const raw = normalizeLibraryCatalog([{ id:'copy', title:'작품 복사본', categoryPath:'A', duplicateEstimated:true, duplicateGroupId:'g1', duplicateRepresentativeId:'preferred', duplicateRelation:'duplicate-copy', progressAliases:['old','preferred','copy'], variantMemberIds:['old','preferred','copy'] }], { compactFocused:true })[0];
assert.deepEqual(new Set(raw.progressAliases), new Set(['old','preferred','copy']));
assert.deepEqual(new Set(raw.variantMemberIds), new Set(['old','preferred','copy']));
assert.equal(raw.duplicateRepresentativeId, 'preferred');
assert.equal(getLibraryCanonicalNovelId(raw), 'preferred');
assert.deepEqual(new Set(getLibraryIdentityIdsForNovel(raw)), new Set(['old','preferred','copy']));

const state = { novelById:new Map([['copy',raw]]), novels:[raw], libraryShelfItems:[], favorites:new Set(['preferred']) };
assert.equal(findLibraryNovelByIdentity(state, 'preferred'), raw, 'tree/explorer raw member must resolve a shelf representative id');
assert.equal(findLibraryNovelByIdentity(state, 'old'), raw, 'tree/explorer raw member must resolve any grouped alias');
assert.equal(isNovelFavoriteForState(state, raw), true, 'tree/explorer row must inherit card favorite through grouped aliases');

const route = fs.readFileSync('server/routes/novels-routes.js','utf8');
assert(route.includes('progressAliases:aliases'), 'tree duplicate info must carry grouped progress aliases');
assert(route.includes('variantMemberIds:aliases'), 'tree duplicate info must carry grouped member ids');
assert(route.includes('...(Array.isArray(duplicate && duplicate.progressAliases) ? duplicate.progressAliases : [])'), 'tree payload must merge grouped aliases into raw row identity');
const quick = fs.readFileSync('public/scripts/rebuild/features/library-quick-list.mjs','utf8');
assert(quick.includes('findLibraryNovelByIdentity(app.state, id)'), 'favorite quick list must resolve grouped identity rather than exact raw id only');
assert(quick.includes('findLibraryNovelByIdentity(app.state, storedNovelId)'), 'recent quick list must resolve grouped identity rather than exact raw id only');
const tree = fs.readFileSync('public/scripts/rebuild/features/library-tree-renderer.mjs','utf8');
assert(tree.includes('isNovelFavoriteForState(app.state, novel)'), 'tree favorite badge must use shared alias-aware favorite contract');
console.log('v728-library-cross-view-state-smoke-pass');
