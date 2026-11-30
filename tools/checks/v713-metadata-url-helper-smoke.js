#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { getMetadataSiteAdapter, resolveMetadataSiteDirectTarget } = require('../../server/services/metadata-site-adapters');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataBrowserCaptureService } = require('../../server/services/metadata-browser-capture-service');

const root = path.resolve(__dirname, '../..');
const fixture = rel => fs.readFileSync(path.join(root, 'tools/fixtures/metadata', rel), 'utf8');

function assertDirect(input, expectedAdapter, expectedCanonical) {
  const target = resolveMetadataSiteDirectTarget(input);
  assert(target, `direct URL unsupported: ${input}`);
  assert.equal(target.adapterKey, expectedAdapter);
  assert.equal(target.canonicalUrl, expectedCanonical);
}

async function testPairingIdempotency() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'metadata-v713-pairing-'));
  try {
    const store = createMetadataStoreService({ storePath:path.join(tmp, 'metadata.json') });
    let coverCalls = 0;
    const browser = createMetadataBrowserCaptureService({
      store,
      coverService:{
        async cacheRemoteCover() { coverCalls += 1; await new Promise(resolve => setTimeout(resolve, 25)); return null; }
      },
      describeProviders:() => [{ id:'builtin-novelpia', name:'노벨피아', enabled:true, supportsDirect:true }]
    });
    const novel = { id:'np-v713', title:'재벌집 망나니가 되었다', author:'물랑말랑', progressAliases:['np-v713'] };
    const pairing = browser.createPairing(novel, 'owner:1');
    const payload = {
      pageUrl:'https://novelpia.com/novel/294489?utm_source=share#detail',
      title:novel.title,
      author:novel.author,
      synopsis:'동일 페이지 재전송 검증',
      coverUrl:'https://images.novelpia.com/imagebox/cover/fixture_q_ori.file',
      capturedAt:'2026-09-11T10:00:00.000Z',
      evidence:{ documentTitle:'재벌집 망나니가 되었다 - 노벨피아' }
    };
    const laterPayload = { ...payload, capturedAt:'2026-09-11T10:00:04.000Z' };
    const [first, concurrent] = await Promise.all([
      browser.importCapture(novel, 'owner:1', pairing.token, payload),
      browser.importCapture(novel, 'owner:1', pairing.token, payload)
    ]);
    assert.equal(first.candidate.id, concurrent.candidate.id);
    assert.equal(concurrent.replayed, true);
    const replay = await browser.importCapture(novel, 'owner:1', pairing.token, laterPayload);
    assert.equal(replay.candidate.id, first.candidate.id, 'timestamp-only retry must replay prior import');
    assert.equal(replay.replayed, true);
    assert.equal(store.listCandidatesForNovel(novel).length, 1, 'idempotent retry must not create a duplicate candidate');
    assert.equal(coverCalls, 1, 'idempotent retry must not download the cover twice');
    await assert.rejects(
      () => browser.importCapture(novel, 'owner:1', pairing.token, { ...laterPayload, title:'다른 작품' }),
      error => error?.code === 'METADATA_BROWSER_CAPTURE_TOKEN_FORBIDDEN'
    );
    await store.close();
  } finally {
    fs.rmSync(tmp, { recursive:true, force:true });
  }
}

function testExtensionUrlPolicy() {
  const source = fs.readFileSync(path.join(root, 'extensions/metadata-login-helper/url-policy.js'), 'utf8');
  const scope = { URL, self:null, globalThis:null };
  scope.self = scope;
  scope.globalThis = scope;
  vm.runInNewContext(source, scope, { filename:'url-policy.js' });
  const policy = scope.TxtReaderMetadataUrlPolicy;
  assert(policy);
  assert.equal(policy.PASS, 'v713-extension-shared-url-policy-pass');
  assert.equal(policy.canonicalDetailTarget('builtin-naver-series', 'https://m.series.naver.com/novel/moreDetail.series?OSType=pc&productNo=6370586&utm_source=share'), 'https://series.naver.com/novel/detail.series?productNo=6370586');
  assert.equal(policy.canonicalDetailTarget('builtin-munpia', 'https://mm.munpia.com/?action=view&id=523433&menu=novel&utm_source=share'), 'https://www.munpia.com/novel/detail/523433');
  assert.equal(policy.canonicalDetailTarget('builtin-ssn', 'https://ssn.so/series/283549/?utm_source=share#top'), 'https://ssn.so/series/283549/');
  assert.equal(policy.canonicalDetailTarget('builtin-novelpia', 'https://novelpia.com/novel/294489?utm_source=share#top'), 'https://novelpia.com/novel/294489');
  assert.equal(policy.canonicalDetailTarget('builtin-kakaopage', 'https://page.kakao.com/content/69767422?tab_type=about&utm_source=share'), 'https://page.kakao.com/content/69767422');
  assert.equal(policy.canonicalDetailTarget('builtin-naver-series', 'https://series.naver.com/novel/detail.series?productNo=123456&productNo=654321'), null);
  assert.equal(policy.canonicalDetailTarget('builtin-kakaopage', 'https://page.kakao.com/content/69767422?tab_type=invalid'), null);
}

(async () => {
  assertDirect('https://novelpia.com/novel/294489?utm_source=share#detail', 'novelpia-webnovel-v1', 'https://novelpia.com/novel/294489');
  assertDirect('https://m.series.naver.com/novel/moreDetail.series?OSType=pc&productNo=6370586&utm_source=share', 'naver-series-webnovel-v1', 'https://series.naver.com/novel/detail.series?productNo=6370586');
  assertDirect('https://page.kakao.com/content/69767422?tab_type=about&utm_source=share', 'kakaopage-webnovel-v1', 'https://page.kakao.com/content/69767422');
  assertDirect('https://www.munpia.com/novel/detail/523433?utm_source=share', 'munpia-webnovel-v1', 'https://www.munpia.com/novel/detail/523433');
  assertDirect('https://mm.munpia.com/?action=view&id=523433&menu=novel&utm_source=share', 'munpia-webnovel-v1', 'https://www.munpia.com/novel/detail/523433');
  assertDirect('https://www.joara.com/book/1728770?utm_source=share#top', 'joara-search-card-v1', 'https://www.joara.com/book/1728770');
  assertDirect('https://ssn.so/series/283549/?utm_source=share#top', 'ssn-series-v1', 'https://ssn.so/series/283549/');
  assert.equal(resolveMetadataSiteDirectTarget('http://novelpia.com/novel/294489'), null);
  assert.equal(resolveMetadataSiteDirectTarget('https://evil.invalid/novel/294489'), null);
  assert.equal(resolveMetadataSiteDirectTarget('https://series.naver.com/novel/detail.series?productNo=123456&productNo=654321'), null);

  const novelpia = getMetadataSiteAdapter('novelpia-webnovel-v1');
  const detailUrl = 'https://novelpia.com/novel/294489';
  const requests = novelpia.buildDetailRequests(detailUrl, '294489');
  assert.equal(requests.length, 3);
  assert.equal(requests[0].variant, 'desktop-public');
  assert.notEqual(requests[0].requiresBrowserProfile, true);
  assert(requests.slice(1).every(item => item.requiresBrowserProfile === true && item.fallbackOnly === true));
  const blocked = '<html><body>비정상적인 접근입니다. CAPTCHA를 완료하세요.</body></html>';
  assert.equal(novelpia.shouldFetchDetailFallback([{ requestUrl:detailUrl, finalUrl:detailUrl, body:blocked }], detailUrl, '294489', 8000), true);
  const merged = novelpia.parseDetailDocuments([
    { requestUrl:detailUrl, finalUrl:detailUrl, body:blocked },
    { requestUrl:detailUrl, finalUrl:detailUrl, body:fixture('novelpia-adult-detail.html') }
  ], detailUrl, '294489', 8000);
  assert.equal(merged.title, '재벌집 망나니가 되었다');
  assert.equal(merged.author, '물랑말랑');

  testExtensionUrlPolicy();
  await testPairingIdempotency();

  const popupSource = fs.readFileSync(path.join(root, 'extensions/metadata-login-helper/popup.js'), 'utf8');
  const pageSource = fs.readFileSync(path.join(root, 'public/scripts/rebuild/metadata-page.mjs'), 'utf8');
  assert(popupSource.includes('let actionInFlight = false'));
  assert(popupSource.includes('runExclusiveAction'));
  assert(pageSource.includes('The server mutation already succeeded at this point'));
  assert(pageSource.includes('return { ok:true, replayed:!!result.replayed'));

  console.log(JSON.stringify({ pass:'v713-metadata-url-helper-pass', directProviders:6, novelpiaDetailVariants:requests.length, pairingIdempotent:true }));
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
