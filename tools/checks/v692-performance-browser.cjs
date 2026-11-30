const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-chromium');
const root = path.resolve(__dirname, '../../public');
let baseline = false;
const fixture = `<!doctype html><html><body>
<select id="site-language-select"></select><div id="site-language-combobox"><button id="site-language-trigger"><span id="site-language-trigger-label"></span></button><div id="site-language-list"></div></div><div id="site-language-status"></div><div id="dynamic"></div><div id="content"></div></body></html>`;
const server = http.createServer((req, res) => {
  if (req.url === '/') { res.setHeader('Content-Type','text/html; charset=utf-8'); return res.end(fixture); }
  if (req.url === '/api/site-languages') { res.setHeader('Content-Type','application/json'); return res.end('{"languages":[]}'); }
  const relative = decodeURIComponent(req.url.split('?')[0]);
  let file = path.resolve(root, '.' + relative);
  if (!file.startsWith(root + path.sep)) { res.statusCode = 403; return res.end(); }
  if (baseline && relative.endsWith('/site-language-runtime.mjs')) file = path.join(__dirname,'fixtures/v691-site-language-runtime.mjs');
  try { res.setHeader('Content-Type', relative.endsWith('.mjs') ? 'text/javascript; charset=utf-8' : 'text/plain'); res.end(fs.readFileSync(file)); }
  catch { res.statusCode = 404; res.end(); }
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHANNEL ? {channel:process.env.PLAYWRIGHT_CHANNEL} : {})});
  const results = {};
  try {
    for (const original of [true, false]) {
      baseline = original;
      const page = await browser.newPage({viewport:{width:390,height:844}});
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      await page.evaluate(async () => {
        document.getElementById('content').innerHTML = '<p>소설 본문 내용</p>'.repeat(5000);
        window.walks = 0; window.frames = 0;
        const walk = document.createTreeWalker.bind(document);
        document.createTreeWalker = (...args) => { window.walks++; return walk(...args); };
        const raf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = fn => raf(t => { window.frames++; fn(t); });
        window.langModule = await import('/scripts/rebuild/features/settings/site-language-runtime.mjs');
        window.app = { state:{prefs:{siteLanguage:'en'},siteLanguages:[]},els:{} };
        langModule.installSiteLanguageRuntime(app); langModule.applySiteLanguage(app);
      });
      await page.waitForTimeout(500);
      await page.evaluate(() => { window.walks = 0; window.frames = 0; });
      await page.waitForTimeout(500);
      results[original ? 'baselineIdle500ms' : 'optimizedIdle500ms'] = await page.evaluate(() => ({walks,frames}));
      if (!original) {
        assert.equal(results.optimizedIdle500ms.walks,0,'idle DOM translation must stop');
        assert.equal(results.optimizedIdle500ms.frames,0,'idle translation RAF must stop');
        await page.evaluate(() => { document.getElementById('dynamic').innerHTML = '<button title="검색">검색</button>'; });
        await page.waitForFunction(() => document.querySelector('#dynamic button').textContent === 'Search');
        assert.equal(await page.locator('#dynamic button').getAttribute('title'),'Search');
        await page.evaluate(() => { document.querySelector('#dynamic button').firstChild.nodeValue = '설정'; });
        await page.waitForFunction(() => document.querySelector('#dynamic button').textContent === 'Settings');
        await page.evaluate(() => { app.state.prefs.siteLanguage = 'ko'; langModule.applySiteLanguage(app); });
        assert.equal(await page.locator('#dynamic button').textContent(),'설정');
        assert.equal(await page.locator('#content p').first().textContent(),'소설 본문 내용');
        await page.evaluate(() => { document.querySelector('#dynamic button').textContent = '검색'; });
        await page.waitForTimeout(80);
        await page.evaluate(() => { app.state.prefs.siteLanguage = 'en'; langModule.applySiteLanguage(app); });
        assert.equal(await page.locator('#dynamic button').textContent(),'Search');
        results.languageRegression = 'PASS: idle, dynamic element/text/attribute, language switch, excluded novel body';
        results.bookSync = await page.evaluate(async () => {
          const { persistAndSync } = await import('/scripts/rebuild/features/bookmarks/model.mjs');
          let calls = 0, fail = false;
          const syncApp = { state:{shared:{},bookmarks:[],recents:[],favorites:new Set(),userTags:[],novelUserTags:{}}, api:{putShared:async patch => { calls++; if(fail) throw Error('offline'); return {shared:patch,sharedVersion:calls}; }} };
          await persistAndSync(syncApp, {onlyIfChanged:true});
          await Promise.all([persistAndSync(syncApp,{onlyIfChanged:true}),persistAndSync(syncApp,{onlyIfChanged:true})]);
          const unchangedCalls = calls;
          syncApp.state.favorites.add('novel-a');
          await persistAndSync(syncApp,{onlyIfChanged:true});
          const mutationCalls = calls;
          fail = true; syncApp.state.favorites.add('novel-b');
          await persistAndSync(syncApp,{onlyIfChanged:true});
          const failedCalls = calls;
          fail = false;
          await persistAndSync(syncApp,{onlyIfChanged:true});
          return {unchangedCalls,mutationCalls,failedCalls,recoveryCalls:calls};
        });
        assert.deepEqual(results.bookSync,{unchangedCalls:1,mutationCalls:2,failedCalls:5,recoveryCalls:6});
        results.hydration = await page.evaluate(async () => {
          const { createState } = await import('/scripts/rebuild/state/app-state.mjs');
          const { hydrateServerState } = await import('/scripts/rebuild/features/sync/server-state-hydration.mjs');
          let calls = 0;
          const app = {state:createState({profile:'library'}),els:{},api:{userState:async () => { calls++; return {}; }}};
          const prefetched = await hydrateServerState(app,{silent:true,serverStateRequest:Promise.resolve({data:{}})});
          const prefetchCalls = calls;
          const failed = await hydrateServerState(app,{silent:true,serverStateRequest:Promise.resolve({error:new Error('offline')})});
          const retry = await hydrateServerState(app,{silent:true});
          return {prefetched,prefetchCalls,failed,retry,calls};
        });
        assert.deepEqual(results.hydration,{prefetched:true,prefetchCalls:0,failed:false,retry:true,calls:1});
      }
      await page.close();
    }
    assert(results.baselineIdle500ms.walks > 0,'baseline must reproduce repeated translation');
    fs.mkdirSync('data/diagnostics',{recursive:true}); fs.writeFileSync(path.join(process.cwd(),'data/diagnostics/v692-browser-results.json'), JSON.stringify(results,null,2));
    console.log(JSON.stringify(results,null,2));
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });


