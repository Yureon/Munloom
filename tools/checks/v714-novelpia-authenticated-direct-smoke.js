#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataStoreService } = require('../../server/services/metadata-store-service');
const { createMetadataService } = require('../../server/services/metadata-service');
const { createMetadataPlaywrightService } = require('../../server/services/metadata-playwright-service');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');

function waitFor(check, timeoutMs = 5000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      try { const value = check(); if (value) return resolve(value); } catch (error) { return reject(error); }
      if (Date.now() - start > timeoutMs) return reject(new Error('v714 NovelPia direct smoke timeout'));
      setTimeout(tick, 20);
    };
    tick();
  });
}

function response(url, body = '<html></html>') {
  return {
    status:() => 200,
    headers:() => ({ 'content-type':'text/html; charset=utf-8' }),
    url:() => url,
    body:async() => Buffer.from(body, 'utf8')
  };
}

function makeChromium(trace, authenticatedHtml) {
  return {
    async launchPersistentContext(dir) {
      fs.mkdirSync(dir, { recursive:true });
      fs.writeFileSync(path.join(dir, 'profile-marker.json'), '{"profile":true}', { mode:0o600 });
      const makePage = () => {
        let current = 'about:blank';
        let closed = false;
        return {
          url:() => current,
          isClosed:() => closed,
          async goto(url) { current = url; trace.gotos.push(url); return response(url); },
          async waitForTimeout() {},
          async waitForSelector() {},
          async setViewportSize() {},
          async setExtraHTTPHeaders() {},
          locator(selector) {
            if (selector === 'body') return { innerText:async() => trace.loginBody };
            return { getAttribute:async() => '' };
          },
          async content() { return authenticatedHtml; },
          mouse:{ click:async()=>{}, wheel:async()=>{} },
          keyboard:{ insertText:async()=>{}, press:async()=>{} },
          async screenshot() { return Buffer.from('png'); },
          async close() { closed = true; }
        };
      };
      const loginPage = makePage();
      return {
        pages:() => [loginPage],
        newPage:async() => makePage(),
        request:{ fetch:async(url) => response(url) },
        route:async() => {},
        close:async() => {}
      };
    }
  };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v714-novelpia-auth-direct-'));
  try {
    const fixture = fs.readFileSync(path.join(__dirname, '../fixtures/metadata/novelpia-adult-detail.html'), 'utf8');
    const blockedPublic = '<html><body>비정상적인 접근입니다. CAPTCHA를 완료하세요.</body></html>';

    // 1) One blocked optional authenticated variant must not stop the next
    // authenticated variant from recovering the direct URL collection.
    const store = createMetadataStoreService({ storePath:path.join(root, 'metadata.json') });
    for (const id of ['builtin-ssn','builtin-naver-series','builtin-kakaopage','builtin-munpia','builtin-joara']) store.setProviderSettings(id, { enabled:false });
    store.setProviderSettings('builtin-novelpia', { enabled:true, autoApply:true, priority:1 });
    const calls = [];
    const playwrightService = {
      describe:() => ({ supported:true, configured:true, status:'ready', enabled:true }),
      canFetch:() => true,
      async fetchProvider(_provider, url, options = {}) {
        calls.push({ url, variant:options.variant, deviceProfile:options.deviceProfile });
        if (options.variant === 'desktop-rendered') {
          throw Object.assign(new Error('desktop variant blocked'), { code:'METADATA_PROVIDER_ACCESS_BLOCKED' });
        }
        if (options.variant === 'mobile-rendered') return { statusCode:200, body:fixture, finalUrl:url, headers:{ 'content-type':'text/html' } };
        throw new Error(`unexpected Playwright request: ${options.variant}`);
      }
    };
    const transport = {
      async fetchProvider(_provider, url) {
        return { statusCode:200, body:blockedPublic, finalUrl:url, headers:{ 'content-type':'text/html' } };
      }
    };
    const service = createMetadataService({
      store,
      transport,
      playwrightService,
      coverService:{ cacheRemoteCover:async() => null },
      queuePath:path.join(root, 'queue.json'),
      bulkDir:path.join(root, 'batches'),
      enabled:true,
      requestIntervalMs:0,
      delay:async()=>{},
      random:() => 0,
      concurrency:1,
      maxAttempts:1,
      pollMs:10
    });
    const novel = { id:'np-v714', title:'재벌집 망나니가 되었다', author:'물랑말랑', progressAliases:['np-v714'] };
    const job = await service.collect(novel, { url:'https://novelpia.com/novel/294489' }, 'owner');
    const done = await waitFor(() => {
      const value = service.getJob(job.id);
      return value && ['completed','failed'].includes(value.status) ? value : null;
    });
    assert.equal(done.status, 'completed', done.lastError);
    assert(calls.some(item => item.variant === 'desktop-rendered'));
    assert(calls.some(item => item.variant === 'mobile-rendered'), 'mobile authenticated fallback must run after a blocked desktop variant');
    assert.equal(service.getNovelMetadata(novel).applied?.data?.title, '재벌집 망나니가 되었다');
    await service.stop();

    // 2) A valid authenticated NovelPia detail page may contain dormant generic
    // access-block strings in script/UI text. Those strings must not override
    // the concrete detail-page structure.
    const profilesDir = path.join(root, 'profiles');
    const trace = { gotos:[], loginBody:'로그인 완료된 노벨피아 작품 목록' };
    const authenticatedHtml = fixture.replace('</body>', '<script>const dormantMessage="비정상적인 접근입니다. 잠시 후 다시 시도하세요.";</script></body>');
    const browserService = createMetadataPlaywrightService({
      profilesDir,
      statePath:path.join(profilesDir, 'profiles.json'),
      chromium:makeChromium(trace, authenticatedHtml),
      providerResolver:getMetadataProvider,
      resolvePublicAddresses:async hostname => [{ address:'93.184.216.34', family:4, hostname }],
      settleMs:0,
      persistDelayMs:0,
      logger:{ warn(){}, error(){} }
    });
    const provider = getMetadataProvider('builtin-novelpia');
    const login = await browserService.startLogin(provider.id, { targetUrl:'https://novelpia.com/' });
    await browserService.finishLogin(provider.id, login.sessionId);
    const result = await browserService.fetchProvider(provider, 'https://novelpia.com/novel/294489', {
      profile:'browser-html', variant:'desktop-rendered', renderRequired:true, deviceProfile:'desktop'
    });
    assert.equal(result.statusCode, 200);
    assert.match(result.body, /epnew-novel-title/u);
    assert.match(result.body, /비정상적인 접근/u, 'fixture must actually contain the dormant block phrase');
    assert.equal(browserService.describe(provider.id).status, 'ready');
    await browserService.stop();

    console.log(JSON.stringify({
      pass:'v714-novelpia-authenticated-direct-pass',
      authenticatedVariants:calls.map(item => item.variant),
      dormantBlockPhraseAccepted:true
    }));
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
