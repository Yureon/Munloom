#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const { getMetadataProvider, isHostAllowed } = require('../../server/services/metadata-provider-registry');

const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const adapter = getMetadataSiteAdapter('ssn-series-v1');
const provider = getMetadataProvider('builtin-ssn');
assert(adapter, 'ssn adapter missing');
assert(provider, 'ssn provider missing');
assert.equal(adapter.revision, 3, 'ssn adapter revision must record body cover fallback');

const bodyOnly = read('tools/fixtures/metadata/ssn-series-v1/r3/detail-body-cover.html');
const parsed = adapter.parseDetail(bodyOnly, 'https://ssn.so/series/230438/', 8000);
assert(parsed, 'SSN body-cover detail parse failed');
assert.equal(parsed.title, '새벽의 소네트');
assert.equal(parsed.author, '수지그린');
assert.equal(
  parsed.coverUrl,
  'https://comicthumb-phinf.pstatic.net/20240423_144/pocket_1713828107489T9BP4_JPEG/cover.jpg?type=m260',
  'SSN body image cover fallback failed'
);
assert.equal(isHostAllowed(provider, new URL(parsed.coverUrl).hostname, 'cover'), true, 'SSN body cover host must remain allowlisted');

const ogCover = 'https://cdn1.munpia.com/v2/files/cover/2026/og-wins';
const withOg = bodyOnly.replace('</head>', `<meta property="og:image" content="${ogCover}"></head>`);
const parsedOg = adapter.parseDetail(withOg, 'https://ssn.so/series/230438/', 8000);
assert.equal(parsedOg.coverUrl, ogCover, 'SSN Open Graph cover must retain precedence over body fallback');

const decoyOnly = bodyOnly
  .replace(/<div class="series-cover">[\s\S]*?<\/div>/, '<div><img class="profile-icon" src="https://ssn.so/static/avatar.png" alt="프로필"></div>');
const parsedDecoy = adapter.parseDetail(decoyOnly, 'https://ssn.so/series/230438/', 8000);
assert.equal(parsedDecoy.coverUrl, null, 'SSN unrelated body images must not be mistaken for the cover');

console.log(JSON.stringify({
  pass:'metadata-ssn-body-cover-pass',
  adapterRevision:adapter.revision,
  coverHost:new URL(parsed.coverUrl).hostname,
  ogPrecedence:true,
  decoyRejected:true
}));
