#!/usr/bin/env node
'use strict';
const assert = require('assert');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const { getMetadataProvider, isHostAllowed } = require('../../server/services/metadata-provider-registry');

const adapter = getMetadataSiteAdapter('ssn-series-v1');
const provider = getMetadataProvider('builtin-ssn');
assert(adapter, 'ssn adapter missing');
assert(provider, 'ssn provider missing');
assert(adapter.revision >= 2, 'ssn adapter revision must retain cover-host fix');

const liveObservedHosts = [
  'cdn1.munpia.com',
  'comicthumb-phinf.pstatic.net',
  'page-images.kakaoentcdn.com',
  'dn-img-page.kakao.com'
];
for (const host of liveObservedHosts) assert.equal(isHostAllowed(provider, host, 'cover'), true, `SSN current cover host blocked: ${host}`);
assert.equal(isHostAllowed(provider, 'evil.invalid', 'cover'), false);
assert.equal(isHostAllowed(provider, 'attacker.pstatic.net', 'cover'), false, 'SSN cover allowlist must stay exact, not suffix-wide');

const urls = [
  'https://comicthumb-phinf.pstatic.net/20230427_30/pocket_1682567953252nPkOp_JPEG/cover.jpg?type=m260',
  'https://page-images.kakaoentcdn.com/download/resource?filename=th3&kid=test',
  'https://dn-img-page.kakao.com/download/resource?kid=test',
  'https://cdn1.munpia.com/v2/files/cover/2024/test'
];
for (let index = 0; index < urls.length; index += 1) {
  const coverUrl = urls[index];
  const html = `<!doctype html><html><head><link rel="canonical" href="https://ssn.so/series/${900000 + index}/"><meta property="og:title" content="표지 호스트 검증 ${index} - 웹소설 리뷰·평점 - 소설넷"><meta property="og:description" content="현재 소설넷 표지 CDN 검증용 소개입니다."><meta property="og:image" content="${coverUrl}"></head><body><a href="/series/genre/fantasy/">판타지</a><a href="/profile/author/1/series/">검증작가</a><h1>표지 호스트 검증 ${index}</h1></body></html>`;
  const parsed = adapter.parseDetail(html, `https://ssn.so/series/${900000 + index}/`, 8000);
  assert(parsed, `SSN detail parse failed for ${coverUrl}`);
  assert.equal(parsed.coverUrl, coverUrl, `SSN og:image lost for ${coverUrl}`);
  assert.equal(isHostAllowed(provider, new URL(parsed.coverUrl).hostname, 'cover'), true, `parsed SSN cover would be blocked: ${coverUrl}`);
}

console.log(JSON.stringify({
  pass:'v686-ssn-cover-hosts-pass',
  adapterRevision:adapter.revision,
  allowedCurrentHosts:liveObservedHosts
}));
