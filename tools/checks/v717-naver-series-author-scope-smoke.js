#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const root = path.resolve(__dirname, '../..');
const fixture = relative => fs.readFileSync(path.join(root, 'tools/fixtures/metadata', relative), 'utf8');
const adapter = getMetadataSiteAdapter('naver-series-webnovel-v1');
assert(adapter, 'Naver Series adapter missing');
assert.equal(adapter.revision, 9, 'author-scope fix must invalidate prior parser cache');

const currentLike = adapter.parseDetail(
  fixture('naver-series-webnovel-v1/r8/detail-desktop-search-ui-noise.html'),
  'https://series.naver.com/novel/detail.series?productNo=14515949',
  8000
);
assert.equal(currentLike?.author, '신수지', 'header search UI author placeholder must never override detail writer');
assert(!/@txt@|바로가기|@in_txt@/u.test(currentLike?.author || ''), 'autocomplete placeholder leaked into author');

const priority = adapter.parseDetail(
  fixture('naver-series-webnovel-v1/r8/detail-role-priority.html'),
  'https://series.naver.com/novel/detail.series?productNo=14515950',
  8000
);
assert.equal(priority?.author, '실제집필자', 'writer role must take precedence over original-author role');

const noDetailScope = `<!doctype html><html><head><meta property="og:title" content="잡음만 있는 작품"><meta property="og:url" content="https://series.naver.com/novel/detail.series?productNo=14515951"></head><body><header><div>작가 @txt@ 바로가기 @in_txt@</div></header></body></html>`;
const noiseOnly = adapter.parseDetail(noDetailScope, 'https://series.naver.com/novel/detail.series?productNo=14515951', 8000);
assert.equal(noiseOnly?.author ?? null, null, 'missing detail scope must fail closed instead of using global search UI text');

const helper = fs.readFileSync(path.join(root, 'extensions/metadata-login-helper/popup.js'), 'utf8');
assert(helper.includes("document.querySelector('main')"), 'Metadata Helper must scope Naver fallback to detail main');
assert(helper.includes('@(?:txt|in_txt|serviceType)@|바로가기'), 'Metadata Helper must reject Naver autocomplete placeholders');
assert(helper.includes("for (const role of ['글', '작가', '글쓴이', '저자'])"), 'Metadata Helper must prioritize writer roles');

console.log(JSON.stringify({
  pass:'v717-naver-series-author-scope-pass',
  revision:adapter.revision,
  currentAuthor:currentLike.author,
  priorityAuthor:priority.author,
  noiseAuthor:noiseOnly?.author ?? null
}));
