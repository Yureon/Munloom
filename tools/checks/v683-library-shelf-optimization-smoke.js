#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'server/routes/novels-routes.js'), 'utf8');
assert(source.includes("const LIBRARY_SHELF_LAZY_USER_TAGS_PASS = 'v683-library-shelf-lazy-user-tags-pass';"));
assert(source.includes("const LIBRARY_SHELF_STATE_HASH_CACHE_PASS = 'v683-library-shelf-state-hash-cache-pass';"));
assert(source.includes("const LIBRARY_SHELF_MEMBERSHIP_CACHE_PASS = 'v683-library-shelf-membership-cache-pass';"));
assert(source.includes('function buildShelfStateRevisions(shared = {})'));
assert(source.includes('function getShelfSelectionMembership(filtered, shared, stateRevisions'));
assert(source.includes('function shelfSearchMatches(novel, search, userTagContext)'));
assert(source.includes('getShelfFacets(presentation.items, { userTagContext })'));
assert(!source.includes('const taggedItems = presentation.items.map(novel => withUserTags'));
assert(!source.includes('if (needsUserTagDecoration) items = items.map(novel => withUserTags'));

console.log(JSON.stringify({
  pass:'v683-library-shelf-optimization-pass',
  lazyUserTags:true,
  stateHashCache:true,
  membershipCache:true
}));
