#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const Module = require('module');
const originalLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (request === 'iconv-lite') return { encodingExists:() => true, decode:buffer => Buffer.from(buffer).toString('utf8') };
  if (request === 'jschardet') return { detect:() => ({ encoding:'utf8', confidence:1 }) };
  return originalLoad.call(this, request, parent, isMain);
};
const { createMetadataPlaywrightService } = require('../../server/services/metadata-playwright-service');
Module._load = originalLoad;

const provider = {
  id:'builtin-novelpia', name:'노벨피아', browserProfileSupported:true,
  browserHomeUrl:'https://novelpia.com/', browserAuthHosts:[], browserLoginPathPrefixes:[], browserReadySelector:'',
  searchHosts:['novelpia.com'], detailHosts:['novelpia.com'], coverHosts:['images.novelpia.com'],
  allowedPathPrefixes:['/','/search','/proc/novel','/novel/'], allowedPathPatterns:[], allowedRootQueryRules:[]
};

function makePage(trace) {
  let current = 'about:blank';
  let closed = false;
  return {
    url:() => current,
    isClosed:() => closed,
    async goto(url) { current = String(url); trace.gotos.push(current); return { status:() => 200, headers:() => ({}), url:() => current }; },
    async waitForTimeout() {}, async waitForSelector() {}, async setViewportSize() {}, async setExtraHTTPHeaders() {},
    locator(selector) {
      if (selector === 'body') return { innerText:async() => trace.loginMode ? trace.loginBody : trace.originBody };
      if (selector === '.cover_img') return { getAttribute:async() => '' };
      return { innerText:async() => '', getAttribute:async() => '' };
    },
    async evaluate(_fn, input) {
      trace.sameOriginEvaluations += 1;
      return { statusCode:200, headers:{ 'content-type':'application/json' }, body:trace.sameOriginBody, finalUrl:input.url, byteLength:Buffer.byteLength(trace.sameOriginBody) };
    },
    async content() { return trace.pageBody || '<html><body>ok</body></html>'; },
    mouse:{ click:async()=>{}, wheel:async()=>{} }, keyboard:{ insertText:async()=>{}, press:async()=>{} },
    async screenshot() { return Buffer.from('png'); },
    async close() { closed = true; }
  };
}
function chromium(trace) {
  return {
    async launchPersistentContext(dir) {
      fs.mkdirSync(dir, { recursive:true });
      if (!fs.existsSync(path.join(dir, 'profile-marker.json'))) fs.writeFileSync(path.join(dir, 'profile-marker.json'), '{}');
      const loginPage = makePage(trace);
      return {
        pages:() => [loginPage],
        newPage:async() => makePage(trace),
        async route() {},
        async cookies() { return [{ name:'session', value:'verified', path:'/' }]; },
        async addCookies() {}, async addInitScript() {},
        async storageState() { return { cookies:[], origins:[] }; },
        async close() {}
      };
    }
  };
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v742-novelpia-age-isolation-'));
  const profilesDir = path.join(root, 'profiles');
  const profileDir = path.join(profilesDir, provider.id);
  const statePath = path.join(profilesDir, 'profiles.json');
  fs.mkdirSync(profileDir, { recursive:true });
  fs.writeFileSync(path.join(profileDir, 'profile-marker.json'), '{}');
  fs.writeFileSync(statePath, JSON.stringify({ schemaVersion:1, providers:{ [provider.id]:{ status:'ready', updatedAt:new Date().toISOString() } } }));

  const trace = {
    gotos:[], originBody:'성인 인증이 필요합니다. 19세 이상 이용 가능합니다.',
    sameOriginBody:JSON.stringify({ status:200, result:{ novels:[{ novel_no:'991919', novel_name:'성인 대상 검증작' }] } }),
    sameOriginEvaluations:0, pinnedMode:'force-same-origin', loginMode:false, loginBody:'', pageBody:''
  };
  let stopped = false;
  const service = createMetadataPlaywrightService({
    profilesDir, statePath, chromium:chromium(trace), providerResolver:id => id === provider.id ? provider : null,
    resolvePublicAddresses:async hostname => [{ address:'93.184.216.34', family:4, hostname }],
    requestPinnedHttps:async url => {
      if (trace.pinnedMode === 'force-same-origin') return { statusCode:403, headers:{ 'content-type':'application/json' }, buffer:Buffer.from('{"status":403}') };
      if (trace.pinnedMode === 'age-envelope') return { statusCode:200, headers:{ 'content-type':'application/json' }, buffer:Buffer.from('{"status":403,"errmsg":"성인 인증이 필요합니다. 본인 인증 후 이용해 주세요."}') };
      return { statusCode:200, headers:{ 'content-type':'application/json' }, buffer:Buffer.from('{"status":200,"result":{"novels":[]}}') };
    },
    settleMs:0, persistDelayMs:0, logger:{ warn(){}, error(){} }
  });
  try {
    assert.equal(service.describe(provider.id).status, 'ready');
    assert.equal(service.canFetch(provider.id), true);

    const adultUrl = 'https://novelpia.com/proc/novel?cmd=novel_search&novel_age=19';
    const recovered = await service.fetchProvider(provider, adultUrl, {
      profile:'novelpia-json', referer:'https://novelpia.com/search', browserSameOriginRequired:true,
      variant:'desktop-adult', kind:'request'
    });
    assert.equal(recovered.statusCode, 200);
    assert.equal(trace.sameOriginEvaluations, 1, 'dormant /search age copy must not block same-origin JSON recovery');
    assert.equal(service.describe(provider.id).status, 'ready');

    trace.pinnedMode = 'age-envelope';
    await assert.rejects(
      () => service.fetchProvider(provider, adultUrl, { profile:'novelpia-json', referer:'https://novelpia.com/search', variant:'desktop-adult', kind:'request' }),
      error => error && error.code === 'METADATA_PLAYWRIGHT_AGE_VERIFICATION_REQUIRED'
        && error.verificationScope === 'request' && error.profileStatePreserved === true
    );
    assert.equal(service.describe(provider.id).status, 'ready', 'collection age envelope must not poison the saved NovelPia profile');
    assert.equal(service.canFetch(provider.id), true, 'later collection variants/jobs must still be allowed');

    trace.pinnedMode = 'ok';
    const later = await service.fetchProvider(provider, adultUrl, { profile:'novelpia-json', referer:'https://novelpia.com/search', variant:'desktop-adult', kind:'request' });
    assert.equal(later.statusCode, 200, 'a later request must recover without re-login');
    assert.equal(service.describe(provider.id).status, 'ready');

    trace.pageBody = '<html><body>성인 인증이 필요합니다. 본인 인증 후 이용해 주세요.</body></html>';
    await assert.rejects(
      () => service.fetchProvider(provider, 'https://novelpia.com/novel/991919', {
        profile:'browser-html', variant:'desktop-rendered', renderRequired:true, deviceProfile:'desktop', kind:'request'
      }),
      error => error && error.code === 'METADATA_PLAYWRIGHT_AGE_VERIFICATION_REQUIRED'
        && error.verificationScope === 'request' && error.profileStatePreserved === true
    );
    assert.equal(service.describe(provider.id).status, 'ready', 'direct URL rendered age gate must remain request-scoped');
    assert.equal(service.canFetch(provider.id), true);
    trace.pageBody = '';

    const metadataServiceSource = fs.readFileSync(path.join(__dirname, '../../server/services/metadata-service.js'), 'utf8');
    assert(/code === 'METADATA_PLAYWRIGHT_AGE_VERIFICATION_REQUIRED'[\s\S]{0,500}return true;/u.test(metadataServiceSource),
      'optional age-verification failures must be deferred so later variants can recover');

    trace.loginMode = true;
    trace.loginBody = '성인 인증이 필요합니다. 본인 인증 후 이용해 주세요.';
    const login = await service.startLogin(provider.id, { targetUrl:'https://novelpia.com/novel/991919' });
    await assert.rejects(
      () => service.finishLogin(provider.id, login.sessionId),
      error => error && error.code === 'METADATA_PLAYWRIGHT_AGE_VERIFICATION_REQUIRED'
    );
    assert.equal(service.describe(provider.id).status, 'login_active', 'failed explicit verification keeps the interactive session open for correction');
    await service.stop();
    stopped = true;
    const persistedState = JSON.parse(fs.readFileSync(statePath, 'utf8'));
    assert.equal(persistedState.providers[provider.id].status, 'verification_required', 'explicit profile verification remains authoritative in persisted state');

    console.log(JSON.stringify({
      pass:'v742-novelpia-age-state-isolation-pass',
      dormantSearchAgeCopyIgnored:true,
      collectionAgeFailureRequestScoped:true,
      profileReadyAfterCollectionAgeFailure:true,
      laterCollectionRecovered:true,
      directUrlAgeFailureRequestScoped:true,
      optionalAgeFailureDefersToFallback:true,
      explicitProfileVerificationStillAuthoritative:true
    }));
  } finally {
    if (!stopped) await service.stop().catch(() => {});
    fs.rmSync(root, { recursive:true, force:true });
  }
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
