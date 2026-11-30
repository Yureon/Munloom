#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');

const root = path.resolve(__dirname, '../..');
const fixtureRoot = path.join(root, 'tools/fixtures/metadata');
const read = rel => fs.readFileSync(path.join(fixtureRoot, rel), 'utf8');

const completeCases = [
  {
    key:'naver-series-webnovel-v1',
    fixture:'naver-series-adult-detail.html',
    url:'https://m.series.naver.com/novel/detail.series?productNo=13327562',
    remoteId:'13327562',
    requirements:'cover-and-genre'
  },
  {
    key:'novelpia-webnovel-v1',
    fixture:'novelpia-webnovel-v1/r1/detail-primary.html',
    url:'https://novelpia.com/novel/294489',
    remoteId:'294489',
    requirements:'cover-and-classification'
  },
  {
    key:'munpia-webnovel-v1',
    fixture:'munpia-webnovel-v1/r6/detail-hashtags.html',
    url:'https://www.munpia.com/novel/detail/900002',
    remoteId:'900002',
    requirements:'cover-and-genre'
  },
  {
    key:'joara-search-card-v1',
    fixture:'joara-search-card-v1/r1/detail-primary.html',
    url:'https://www.joara.com/book/1728770',
    remoteId:'1728770',
    requirements:'cover-and-genre'
  }
];

for (const item of completeCases) {
  const adapter = getMetadataSiteAdapter(item.key);
  assert(adapter, `${item.key} missing`);
  const body = read(item.fixture);
  const detail = adapter.parseDetail(body, item.url, 8000);
  assert(detail?.title, `${item.key} title missing`);
  assert(detail?.author, `${item.key} author missing`);
  assert(detail?.synopsis, `${item.key} synopsis missing`);
  assert(detail?.coverUrl, `${item.key} cover missing`);
  if (item.requirements === 'cover-and-genre') assert(detail.genres?.length, `${item.key} genre missing`);
  else assert(detail.genres?.length || detail.tags?.length, `${item.key} classification missing`);
  assert(detail.tags?.length, `${item.key} tags missing from canonical field fixture`);
  assert.equal(
    adapter.shouldFetchDetailFallback([{ requestUrl:item.url, finalUrl:item.url, responseType:'html', body }], item.url, item.remoteId, 8000),
    false,
    `${item.key} complete detail should skip fallback`
  );

  const originalParseDetail = adapter.parseDetail;
  try {
    adapter.parseDetail = () => ({
      remoteId:item.remoteId,
      sourceUrl:item.url,
      title:'필드 보강 검증작',
      author:'검증작가',
      synopsis:'제목, 작가, 소개글만 있는 9점 상세 응답입니다.',
      genres:[],
      tags:[],
      publicationStatus:null,
      publicationYear:null,
      sourceLanguage:'ko',
      coverUrl:null,
      rawSha256:'fixture'
    });
    assert.equal(
      adapter.shouldFetchDetailFallback([{ requestUrl:item.url, finalUrl:item.url, responseType:'html', body:'fixture' }], item.url, item.remoteId, 8000),
      true,
      `${item.key} must fetch fallback when cover/classification fields are absent`
    );
  } finally {
    adapter.parseDetail = originalParseDetail;
  }
}

const ssn = getMetadataSiteAdapter('ssn-series-v1');
const ssnBody = read('ssn-series-v1/r1/detail-primary.html');
const ssnDetail = ssn.parseDetail(ssnBody, 'https://ssn.so/series/283549/', 8000);
for (const field of ['title','author','synopsis','coverUrl']) assert(ssnDetail?.[field], `SSN ${field} missing`);
assert(ssnDetail.genres?.length, 'SSN genres missing');
assert(ssnDetail.tags?.length, 'SSN tags missing');

const kakao = getMetadataSiteAdapter('kakaopage-webnovel-v1');
const kakaoSourceUrl = 'https://page.kakao.com/content/66136165';
const kakaoRemoteId = '66136165';
const kakaoRequests = kakao.buildDetailRequests(kakaoSourceUrl, kakaoRemoteId);
assert.equal(kakaoRequests.length, 3);
const overview = {
  requestUrl:kakaoRequests[0].url,
  finalUrl:kakaoRequests[0].url,
  responseType:'json',
  body:read('kakaopage-webnovel-v1/r11/detail-overview.json')
};
const about = {
  requestUrl:kakaoRequests[1].url,
  finalUrl:kakaoRequests[1].url,
  responseType:'json',
  body:read('kakaopage-webnovel-v1/r11/detail-about.json')
};
assert.equal(kakao.shouldFetchDetailFallback([overview], kakaoSourceUrl, kakaoRemoteId, 8000), true, 'Kakao about request must not be skipped after overview');
assert.equal(kakao.shouldFetchDetailFallback([overview, about], kakaoSourceUrl, kakaoRemoteId, 8000), false, 'Kakao complete overview+about should skip rendered fallback');
const kakaoDetail = kakao.parseDetailDocuments([overview, about], kakaoSourceUrl, kakaoRemoteId, 8000);
assert.deepEqual(kakaoDetail.tags, ['성장','먹방/요리','요리사']);
assert.equal(kakaoDetail.title, '요리의 신이 강림했다');
assert.equal(kakaoDetail.author, '김촌지');
assert(kakaoDetail.synopsis);
assert(kakaoDetail.genres.length);
assert(kakaoDetail.coverUrl);

console.log(JSON.stringify({
  pass:'v684-metadata-detail-field-enrichment-pass',
  providers:6,
  completeFieldCases:completeCases.length,
  kakaoAboutTags:kakaoDetail.tags.length
}));
