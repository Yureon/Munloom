#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');

const root = path.resolve(__dirname, '../..');
const fixtureRoot = path.join(root, 'tools/fixtures/metadata');
const matrix = JSON.parse(fs.readFileSync(path.join(fixtureRoot, 'provider-regression-matrix-v767.json'), 'utf8'));
const uiNoise = /(?:연재본\s*보기|무료로\s*첫\s*권\s*보기|선호작|관심작품?|작품정보|작가정보|알림|공유|로그인|구매|대여)/u;
const results = [];

for (const entry of matrix.providers) {
  const adapter = getMetadataSiteAdapter(entry.adapterKey);
  assert(adapter, `${entry.adapterKey}: adapter missing`);
  const searchHtml = fs.readFileSync(path.join(fixtureRoot, entry.searchFixture), 'utf8');
  const search = adapter.parseSearchResults(searchHtml, entry.searchUrl, entry.query, 10);
  assert(search.length >= 1, `${entry.adapterKey}: mobile/stored search fixture returned no results`);
  const candidate = search.find(item => String(item.remoteId || '') === entry.expected.remoteId) || search[0];
  assert.equal(candidate.remoteId, entry.expected.remoteId, `${entry.adapterKey}: search remoteId`);
  assert.equal(candidate.title, entry.expected.title, `${entry.adapterKey}: search title`);
  assert.equal(candidate.author, entry.expected.author, `${entry.adapterKey}: search author`);
  assert(!uiNoise.test(candidate.author || ''), `${entry.adapterKey}: search author contains UI chrome: ${candidate.author}`);

  const detailHtml = fs.readFileSync(path.join(fixtureRoot, entry.detailFixture), 'utf8');
  const detail = adapter.parseDetail(detailHtml, entry.detailUrl, 12000);
  assert(detail, `${entry.adapterKey}: detail fixture returned no metadata`);
  assert.equal(detail.remoteId, entry.expected.remoteId, `${entry.adapterKey}: detail remoteId`);
  assert.equal(detail.title, entry.expected.title, `${entry.adapterKey}: detail title`);
  assert.equal(detail.author, entry.expected.author, `${entry.adapterKey}: detail author`);
  assert(!uiNoise.test(detail.author || ''), `${entry.adapterKey}: detail author contains UI chrome: ${detail.author}`);
  if (detail.coverUrl) assert(!/_files\//i.test(detail.coverUrl), `${entry.adapterKey}: local browser-saved cover path leaked`);
  results.push({ adapterKey:entry.adapterKey, search:true, detail:true, author:detail.author });
}

assert.equal(results.length, 5, 'five built-in Korean provider fixtures must be covered');
console.log(JSON.stringify({ pass:'v767-provider-fixture-matrix-pass', providers:results.length, results }));
