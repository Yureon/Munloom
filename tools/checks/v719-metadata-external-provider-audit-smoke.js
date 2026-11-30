#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const { getMetadataProvider, isPathAllowed } = require('../../server/services/metadata-provider-registry');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataService } = require('../../server/services/metadata-service');

const root = path.resolve(__dirname, '../..');
const fixture = rel => fs.readFileSync(path.join(root, 'tools/fixtures/metadata', rel), 'utf8');

function waitFor(check, timeoutMs = 5000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); } catch (error) { return reject(error); }
      if (Date.now() - start > timeoutMs) return reject(new Error('v719 external-provider smoke timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}
function enableOnly(store, providerId) {
  for (const id of ['builtin-ssn','builtin-naver-series','builtin-kakaopage','builtin-novelpia','builtin-munpia','builtin-joara']) {
    store.setProviderSettings(id, { enabled:id === providerId, autoApply:true, priority:id === providerId ? 1 : 99 });
  }
}
function buildService(tempRoot, providerId, transport, playwrightService = null) {
  fs.mkdirSync(tempRoot, { recursive:true });
  const store = createMetadataStoreService({ storePath:path.join(tempRoot, 'metadata.json') });
  enableOnly(store, providerId);
  let virtualNow = 0;
  const service = createMetadataService({
    store,
    transport,
    playwrightService,
    coverService:{ cacheRemoteCover:async() => null },
    queuePath:path.join(tempRoot, 'queue.json'),
    bulkDir:path.join(tempRoot, 'batches'),
    enabled:true,
    requestIntervalMs:3000,
    now:() => virtualNow,
    delay:async ms => { virtualNow += ms; },
    random:() => 0,
    concurrency:1,
    maxJobs:8,
    maxAttempts:1,
    pollMs:10
  });
  return { service, store };
}

(async () => {
  // 1) Naver + SSN current parser contracts stay healthy after the recent fixes.
  const naver = getMetadataSiteAdapter('naver-series-webnovel-v1');
  const naverDetail = naver.parseDetail(
    fixture('naver-series-webnovel-v1/r8/detail-desktop-search-ui-noise.html'),
    'https://series.naver.com/novel/detail.series?productNo=9918181',
    8000
  );
  assert.equal(naver.revision, 9);
  assert(naverDetail?.author && !/@txt@|바로가기|@in_txt@/iu.test(naverDetail.author), 'Naver author must not regress to search-UI placeholder text');

  const ssn = getMetadataSiteAdapter('ssn-series-v1');
  const ssnDetail = ssn.parseDetail(
    fixture('ssn-series-v1/r3/detail-body-cover.html'),
    'https://ssn.so/series/230438/',
    8000
  );
  assert.equal(ssn.revision, 3);
  assert(/^https:\/\//u.test(String(ssnDetail?.coverUrl || '')), 'SSN body-cover fallback must keep producing a usable HTTPS cover');

  // 2) Munpia: current public search observed on mm.munpia.com uses a root query route.
  const munpia = getMetadataSiteAdapter('munpia-webnovel-v1');
  const munpiaProvider = getMetadataProvider('builtin-munpia');
  const munpiaSearch = munpia.buildSearchRequests({ title:'창설자', author:'츠타에제르' }, 5);
  assert.equal(munpia.revision, 7);
  assert.equal(new URL(munpiaSearch[0].url).hostname, 'mm.munpia.com');
  assert.equal(new URL(munpiaSearch[0].url).searchParams.get('menu'), 'detailSearchV2');
  assert.equal(new URL(munpiaSearch[0].url).searchParams.get('action'), 'search');
  assert.equal(isPathAllowed(munpiaProvider, '/', '?action=search&keyword=%EC%B0%BD%EC%84%A4%EC%9E%90&menu=detailSearchV2&searchKey=all'), true);
  assert.equal(isPathAllowed(munpiaProvider, '/', '?menu=novel&id=523433'), true);
  assert.equal(isPathAllowed(munpiaProvider, '/', '?menu=admin&id=523433'), false, 'Munpia root query allowlist must not become a broad root bypass');
  assert.equal(isPathAllowed(munpiaProvider, '/', '?action=search&keyword=x&menu=detailSearchV2&searchKey=all&redirect=https://evil.example'), false, 'unexpected Munpia root query keys must be blocked');
  const currentMunpiaHtml = `<!doctype html><html><body>
    <article class="search-result-card novel-card">
      <a href="https://mm.munpia.com/?menu=novel&id=523433" title="창설자"><strong>창설자</strong></a>
      <span class="writer">츠타에제르</span>
    </article>
  </body></html>`;
  const munpiaCandidates = munpia.parseSearchResults(currentMunpiaHtml, munpiaSearch[0].url, { title:'창설자', author:'츠타에제르' }, 5);
  assert.equal(munpiaCandidates[0]?.remoteId, '523433');
  assert.equal(munpiaCandidates[0]?.sourceUrl, 'https://www.munpia.com/novel/detail/523433');
  assert.equal(munpia.buildDetailRequests(munpiaCandidates[0].sourceUrl, '523433')[0].url, 'https://mm.munpia.com/?menu=novel&id=523433');

  // 3) Joara: a static JS shell must fall through to an authenticated rendered search instead of terminating early.
  const joara = getMetadataSiteAdapter('joara-search-card-v1');
  assert.equal(joara.revision, 7);
  const joaraRequests = joara.buildSearchRequests({ title:'19금 소설의 히든 관리자입니다', author:'선소' }, 5);
  assert.equal(joaraRequests.length, 3);
  assert.equal(joaraRequests[1].renderRequired, true);
  assert.equal(joaraRequests[1].requiresBrowserProfile, true);
  const joaraRendered = `<!doctype html><html><body>
    <a href="/book/1872188" data-title="19금 소설의 히든 관리자입니다" data-author="선소">
      <div class="highlight-title">19금 소설의 히든 관리자입니다</div>
      <div class="nickname"><button>선소</button></div>
      <div class="info"><span>BL</span><span>무료연재</span><span>연재</span></div>
      <div class="introduce">던전과 헌터를 관리하는 비밀 관리자의 이야기.</div>
      <img src="https://cf-image.joara.com/cover/1872188.jpg" alt="19금 소설의 히든 관리자입니다">
    </a>
  </body></html>`;
  const parsedJoara = joara.parseSearchResults(joaraRendered, 'https://www.joara.com/search?word=test', { title:'19금 소설의 히든 관리자입니다', author:'선소' }, 5);
  assert.equal(parsedJoara[0]?.remoteId, '1872188', 'Joara current /book/<id> card links must be recognized even without data-link-type=book-preview');
  assert.equal(parsedJoara[0]?.author, '선소');

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'v719-provider-audit-'));
  try {
    const joaraCalls = [];
    const joaraTransport = {
      async fetchProvider(_provider, url, options = {}) {
        joaraCalls.push({ via:'transport', url, variant:options.variant || '' });
        return { statusCode:200, finalUrl:url, contentType:'text/html', headers:{ 'content-type':'text/html' }, body:'<!doctype html><html><body><div id="root"></div><script src="/app.js"></script><noscript>You need to enable JavaScript</noscript></body></html>' };
      }
    };
    const joaraPlaywright = {
      describe:() => ({ supported:true, configured:true, status:'ready', enabled:true }),
      canFetch:() => true,
      async fetchProvider(_provider, url, options = {}) {
        joaraCalls.push({ via:'playwright', url, variant:options.variant || '', rendered:options.renderRequired === true });
        return { statusCode:200, finalUrl:url, contentType:'text/html', headers:{ 'content-type':'text/html' }, body:joaraRendered };
      }
    };
    const { service:joaraService } = buildService(path.join(tempRoot, 'joara'), 'builtin-joara', joaraTransport, joaraPlaywright);
    try {
      const probe = await joaraService.probeProvider('builtin-joara', '19금 소설의 히든 관리자입니다');
      assert.equal(probe.ok, true, probe.message);
      assert.equal(probe.stage, 'candidate');
      assert(joaraCalls.some(call => call.via === 'transport' && call.variant === 'desktop-static'));
      assert(joaraCalls.some(call => call.via === 'playwright' && call.variant === 'desktop-rendered' && call.rendered), 'Joara JS shell must reach rendered Playwright fallback');
    } finally { await joaraService.stop(); }

    // 4) KakaoPage: BFF schema failures are optional and fall through to the rendered page; when a saved profile exists BFF uses same-origin page fetch.
    const kakao = getMetadataSiteAdapter('kakaopage-webnovel-v1');
    assert.equal(kakao.revision, 14);
    const kakaoSearch = kakao.buildSearchRequests({ title:'오직 탈출만이 살 길이다 [19세 완전판]', author:'메냑우유' }, 5);
    assert.equal(kakaoSearch[0].optional, true);
    assert.equal(kakaoSearch[0].browserSameOriginRequired, true);
    const kakaoDetails = kakao.buildDetailRequests('https://page.kakao.com/content/69767422', '69767422');
    assert.equal(kakaoDetails[0].optional, true);
    assert.equal(kakaoDetails[0].browserSameOriginRequired, true);
    assert.equal(kakaoDetails[1].browserSameOriginRequired, true);

    const kakaoCalls = [];
    const kakaoMobileSearch = fixture('kakaopage-webnovel-v1/r12/search-mobile.html');
    const kakaoDetail = fixture('kakaopage-adult-detail.html');
    const kakaoTransport = {
      async fetchProvider(_provider, url, options = {}) {
        const parsed = new URL(url);
        kakaoCalls.push({ url, path:parsed.pathname, variant:options.variant || '' });
        if (parsed.hostname === 'bff-page.kakao.com' && /\/search\/series$/u.test(parsed.pathname)) {
          return { statusCode:200, finalUrl:url, contentType:'application/json', headers:{ 'content-type':'application/json' }, body:'{"status":"ok","result":{}}' };
        }
        if (parsed.hostname === 'page.kakao.com' && parsed.pathname.startsWith('/search/result/')) {
          return { statusCode:200, finalUrl:url, contentType:'text/html', headers:{ 'content-type':'text/html' }, body:kakaoMobileSearch };
        }
        if (parsed.hostname === 'bff-page.kakao.com' && /\/content\/(?:overview|about)$/u.test(parsed.pathname)) {
          throw Object.assign(new Error('simulated BFF detail schema/access failure'), { code:'METADATA_PROVIDER_ACCESS_BLOCKED' });
        }
        if (parsed.hostname === 'page.kakao.com' && parsed.pathname.startsWith('/content/69767422/')) {
          return { statusCode:200, finalUrl:url, contentType:'text/html', headers:{ 'content-type':'text/html' }, body:kakaoDetail };
        }
        throw new Error(`unexpected Kakao URL ${url}`);
      }
    };
    const { service:kakaoService } = buildService(path.join(tempRoot, 'kakao'), 'builtin-kakaopage', kakaoTransport, null);
    try {
      const novel = { id:'kp-v719', title:'오직 탈출만이 살 길이다 [19세 완전판]', author:'메냑우유', progressAliases:['kp-v719'] };
      const job = await kakaoService.collect(novel, { providerIds:['builtin-kakaopage'] }, 'owner');
      const done = await waitFor(() => {
        const current = kakaoService.getJob(job.id);
        return current && ['completed','failed'].includes(current.status) ? current : null;
      });
      assert.equal(done.status, 'completed', done.lastError);
      const metadata = kakaoService.getNovelMetadata(novel);
      assert(metadata.applied, 'Kakao rendered fallback result should still produce/apply metadata after BFF search schema failure');
      assert(kakaoCalls.some(call => call.variant === 'mobile-rendered' && call.path.startsWith('/search/result/')), 'Kakao BFF search schema failure must reach rendered fallback');
    } finally { await kakaoService.stop(); }
  } finally {
    fs.rmSync(tempRoot, { recursive:true, force:true });
  }

  console.log(JSON.stringify({
    pass:'v719-metadata-external-provider-audit-pass',
    naver:true, ssn:true, munpiaCurrentSearch:true, joaraRenderedFallback:true, kakaoRenderedFallback:true
  }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
