#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createMetadataPlaywrightService } = require('../../server/services/metadata-playwright-service');
const { getMetadataProvider } = require('../../server/services/metadata-provider-registry');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');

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
      trace.launches += 1;
      fs.mkdirSync(dir, { recursive:true });
      fs.writeFileSync(path.join(dir, 'profile-marker.json'), '{"profile":true}', { mode:0o600 });
      const launchNo = trace.launches;
      const state = { cookie:false, session:false };
      const makePage = kind => {
        let current = 'about:blank';
        let closed = false;
        return {
          url:() => current,
          isClosed:() => closed,
          async goto(url) { current = url; trace.gotos.push({ launchNo, kind, url }); return response(url); },
          async waitForTimeout() {},
          async waitForSelector() {},
          async setViewportSize() {},
          async setExtraHTTPHeaders() {},
          locator(selector) {
            if (selector === 'body') return { innerText:async() => '로그인 완료 성인 작품 열람 가능' };
            if (selector === '.cover_img') return { getAttribute:async() => 'https://images.novelpia.com/imagebox/cover/verified.webp' };
            return { innerText:async() => '', getAttribute:async() => '' };
          },
          async evaluate() {
            return { origin:'https://novelpia.com', entries:[{ name:'adultMode', value:'on' }] };
          },
          async content() {
            if (kind === 'collector' && state.cookie && state.session) return authenticatedHtml;
            return '<html><body>성인 인증이 필요합니다.<img src="/img/novel/adult_cover_img.jpg"></body></html>';
          },
          mouse:{ click:async()=>{}, wheel:async()=>{} },
          keyboard:{ insertText:async()=>{}, press:async()=>{} },
          async screenshot() { return Buffer.from('png'); },
          async close() { closed = true; }
        };
      };
      const loginPage = makePage('login');
      return {
        pages:() => [loginPage],
        newPage:async() => makePage('collector'),
        request:{ fetch:async(url) => response(url) },
        async route() {},
        async storageState() {
          return {
            cookies:[{ name:'np_session', value:'verified-session', domain:'novelpia.com', path:'/', secure:true, httpOnly:true, sameSite:'Lax' }],
            origins:[{ origin:'https://novelpia.com', localStorage:[{ name:'adultPreference', value:'enabled' }] }]
          };
        },
        async addCookies(cookies) {
          state.cookie = cookies.some(cookie => cookie.name === 'np_session' && cookie.value === 'verified-session');
          trace.cookiesRestored = trace.cookiesRestored || state.cookie;
        },
        async addInitScript(_fn, payload) {
          state.session = !!(payload && payload.sessionStorage && payload.sessionStorage.origin === 'https://novelpia.com'
            && payload.sessionStorage.entries.some(item => item.name === 'adultMode' && item.value === 'on'));
          trace.sessionStorageRestored = trace.sessionStorageRestored || state.session;
        },
        async close() { trace.contextCloses += 1; }
      };
    }
  };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v715-novelpia-auth-state-'));
  const trace = { launches:0, gotos:[], contextCloses:0, cookiesRestored:false, sessionStorageRestored:false };
  try {
    const fixture = fs.readFileSync(path.join(__dirname, '../fixtures/metadata/novelpia-adult-detail.html'), 'utf8');
    const authenticatedHtml = fixture.replace(
      '</body>',
      '<div style="display:none">성인 인증이 필요합니다.<img src="/img/novel/adult_cover_img.jpg"></div></body>'
    );
    const profilesDir = path.join(root, 'profiles');
    const service = createMetadataPlaywrightService({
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
    const login = await service.startLogin(provider.id, { targetUrl:'https://novelpia.com/' });
    const ready = await service.finishLogin(provider.id, login.sessionId);
    assert.equal(ready.status, 'ready');
    assert.equal(ready.configured, true);
    assert.equal(service.canFetch(provider.id), true);

    const authSnapshot = path.join(profilesDir, provider.id, '.txt-reader-auth-state.json');
    assert(fs.existsSync(authSnapshot), 'auth state snapshot must be written next to the private persistent profile');
    const saved = JSON.parse(fs.readFileSync(authSnapshot, 'utf8'));
    assert(saved.cookies.some(cookie => cookie.name === 'np_session'));
    assert(saved.sessionStorage.entries.some(item => item.name === 'adultMode'));

    const result = await service.fetchProvider(provider, 'https://novelpia.com/novel/294489', {
      profile:'browser-html', variant:'desktop-rendered', renderRequired:true, deviceProfile:'desktop'
    });
    assert.equal(result.statusCode, 200);
    assert(trace.cookiesRestored, 'session cookie must be restored after the login context is closed');
    assert(trace.sessionStorageRestored, 'sessionStorage must be restored after the login context is closed');
    assert.match(result.body, /epnew-novel-title/u);
    assert.match(result.body, /adult_cover_img/u, 'fixture must contain a dormant adult placeholder');

    const adapter = getMetadataSiteAdapter('novelpia-webnovel-v1');
    const parsed = adapter.parseDetail(result.body, result.finalUrl, 8000);
    assert.equal(parsed.title, '재벌집 망나니가 되었다');
    assert(parsed.coverUrl && !/adult_cover_img/u.test(parsed.coverUrl), 'real cover must win over dormant adult placeholder');

    const detailRequests = adapter.buildDetailRequests('https://novelpia.com/novel/294489', '294489');
    assert.equal(detailRequests[1].variant, 'desktop-rendered', 'authenticated direct URL fallback must match the desktop login profile first');
    assert.equal(detailRequests[2].variant, 'mobile-rendered');

    await service.stop();
    console.log(JSON.stringify({
      pass:'v715-novelpia-auth-state-pass',
      cookiesRestored:trace.cookiesRestored,
      sessionStorageRestored:trace.sessionStorageRestored,
      authenticatedFallbackOrder:detailRequests.slice(1).map(item => item.variant),
      dormantAdultPlaceholderAccepted:true
    }));
  } finally {
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
