'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const adapter = getMetadataSiteAdapter('naver-series-webnovel-v1');
assert(adapter, 'Naver Series adapter missing');
const fixturePath = path.resolve(__dirname, '../fixtures/metadata/naver-series-user-saved-search-20260720.html');
const html = fs.readFileSync(fixturePath, 'utf8');
const results = adapter.parseSearchResults(
  html,
  'https://series.naver.com/search/search.series?t=all&fs=novel&q=%ED%99%A9%EC%A0%9C%EC%9D%98+%EB%8F%85%EC%82%AC%EA%B3%BC',
  { title:'황제의 독사과', author:'' },
  10
);
assert(results.length >= 1, 'saved Naver result was not parsed');
const target = results.find(item => item.remoteId === '4431634');
assert(target, 'saved Naver product 4431634 missing');
assert.strictEqual(target.title, '황제의 독사과');
assert.strictEqual(target.author, '주산지의꿈');
assert(!/연재본\s*보기|관심|공유|무료로\s*첫\s*권\s*보기/u.test(target.author));
console.log(JSON.stringify({pass:'v752-naver-saved-site-author-smoke-pass',remoteId:target.remoteId,title:target.title,author:target.author,fixture:path.basename(fixturePath)}));
