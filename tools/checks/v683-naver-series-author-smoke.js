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
assert.equal(adapter.revision, 9);

const terms = { title:'검증용 네이버 작품', author:'검증작가' };
const searchUrl = adapter.buildSearchRequests(terms, 5)[0].url;
const search = adapter.parseSearchResults(
  fixture('naver-series-webnovel-v1/r5/search-author-noise.html'),
  searchUrl,
  terms,
  5
);
assert.equal(search[0]?.remoteId, '998877');
assert.equal(search[0]?.author, '검증작가', 'search author must remove role labels and UI suffixes');

const detailUrl = 'https://series.naver.com/novel/detail.series?productNo=998877';
const detail = adapter.parseDetail(
  fixture('naver-series-webnovel-v1/r5/detail-author-role.html'),
  detailUrl,
  8000
);
assert.equal(detail?.title, '검증용 네이버 작품');
assert.equal(detail?.author, '검증작가', 'detail parser must accept role label variants without capturing adjacent UI text');
assert(!/작가\s*정보|세트\s*보기|작품\s*소개/u.test(detail?.author || ''));


const mobileDetail = adapter.parseDetail(
  fixture('naver-series-webnovel-v1/r7/detail-mobile-author-related.html'),
  'https://m.series.naver.com/novel/detail.series?productNo=887766',
  8000
);
assert.equal(mobileDetail?.author, '검증작가', 'mobile visible-info fallback must stop before related-content controls');
assert(!/연관\s*콘텐츠|단행본\s*보기|작품\s*소개/u.test(mobileDetail?.author || ''));
assert(mobileDetail?.tags?.includes('회귀'), 'description tags must remain separate from author');

const tagBoundaryDetail = adapter.parseDetail(
  fixture('naver-series-webnovel-v1/r7/detail-mobile-author-tags.html'),
  'https://m.series.naver.com/novel/detail.series?productNo=887767',
  8000
);
assert.equal(tagBoundaryDetail?.author, '검증작가', 'author cleanup must stop before tag/keyword/hash fragments');
assert(!/(?:태그|키워드|해시태그|#)/u.test(tagBoundaryDetail?.author || ''));

const helper = fs.readFileSync(path.join(root, 'extensions/metadata-login-helper/popup.js'), 'utf8');
assert(helper.includes('const cleanNaverAuthor = (value) =>'));
assert(helper.includes("/^(?:글|작가|글쓴이|저자)$/u"));
assert(helper.includes("/^원작$/u"));
assert(helper.includes(String.raw`연관\s*콘텐츠`));
assert(helper.includes('태그|키워드|해시태그'));
assert(helper.includes(String.raw`.replace(/\s+#.*$/u`));

console.log(JSON.stringify({
  pass:'v683-naver-series-author-pass', revision:adapter.revision,
  searchAuthor:search[0].author, detailAuthor:detail.author,
  mobileAuthor:mobileDetail.author, tagBoundaryAuthor:tagBoundaryDetail.author
}));
