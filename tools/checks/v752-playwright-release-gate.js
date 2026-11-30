#!/usr/bin/env node
'use strict';
const fs=require('fs');
const path=require('path');
const assert=require('assert');
const {chromium}=require('playwright-chromium');
const root=path.resolve(__dirname,'../..');
const publicRoot=path.join(root,'public');
const executablePath=process.env.TXT_READER_CHROMIUM_PATH || chromium.executablePath();
const PASS='v752-playwright-release-gate-pass';
if(!fs.existsSync(executablePath)) throw new Error(`Playwright Chromium executable is required for release-current: ${executablePath}`);
const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.ico':'image/x-icon','.svg':'image/svg+xml'};
function safeFile(urlPath){const pathname=decodeURIComponent(urlPath.split('?')[0]);const rel=pathname==='/'?'library.html':pathname.replace(/^\/+/, '');const file=path.resolve(publicRoot,rel);return file===publicRoot||file.startsWith(publicRoot+path.sep)?file:null;}
function apiPayload(pathname){
  if(pathname==='/api/user-state') return {shared:{viewerPrefs:{uiFontSize:15,animationsMs:220}},device:{prefs:{}},sharedVersion:0,deviceVersion:0,syncPolicySummary:null};
  if(pathname==='/api/theme-bootstrap') return {ok:true,sessionKind:'user',userId:'v752-browser',prefs:{uiFontSize:15,animationsMs:220,themeMode:'dark',brightness:100},sharedVersion:0,deviceVersion:0};
  if(pathname==='/api/user-access/snapshot') return {userId:'v752-browser',accessVersion:1,accessibleNovelIds:[],metadataAccessAllowed:true,appPermissions:{fullSearch:true,metadataAccess:true},libraryAccess:{mode:'all',folders:[]},folderMutationAccess:{moveFolders:[''],deleteFolders:['']}};
  if(pathname==='/api/novels/shelf') return {items:[],total:0,nextCursor:'',counts:{all:0,favorites:0,recent:0}};
  if(pathname==='/api/novels/shelf/filters') return {publicationStatuses:[],authors:[],categories:[],tags:[],groupKinds:[],providers:[],metadataStatuses:[]};
  if(pathname==='/api/csrf') return {csrfToken:'v752-browser-csrf'};
  if(pathname==='/api/fonts') return {fonts:[]};
  if(pathname==='/api/search-performance-profile') return {profile:'balanced'};
  if(pathname==='/api/novels/bulk-jobs') return {ok:true,jobs:[]};
  return {ok:true};
}
async function installRoutes(page,writes){
  await page.route('https://reader.test/**',async route=>{
    const request=route.request(); const url=new URL(request.url());
    if(url.pathname.startsWith('/api/')){
      if(request.method()==='PUT' && url.pathname==='/api/user-state/shared'){
        let body={}; try{body=request.postDataJSON()||{};}catch{} writes.push(body);
        return route.fulfill({status:200,contentType:'application/json; charset=utf-8',body:JSON.stringify({ok:true,sharedVersion:writes.length,shared:{viewerPrefs:{...(body.viewerPrefs||{})}}})});
      }
      return route.fulfill({status:200,contentType:'application/json; charset=utf-8',body:JSON.stringify(apiPayload(url.pathname))});
    }
    const file=safeFile(url.pathname);
    if(!file||!fs.existsSync(file)||fs.statSync(file).isDirectory())return route.fulfill({status:404,body:'not found'});
    return route.fulfill({status:200,contentType:contentTypes[path.extname(file)]||'application/octet-stream',body:fs.readFileSync(file)});
  });
  await page.route('https://fonts.googleapis.com/**',route=>route.fulfill({status:200,contentType:'text/css; charset=utf-8',body:''}));
  await page.route('https://fonts.gstatic.com/**',route=>route.fulfill({status:204,body:''}));
}
async function boot(browser,viewport){
  const context=await browser.newContext({viewport,serviceWorkers:'block',reducedMotion:'reduce',locale:'ko-KR'});
  const page=await context.newPage(); const errors=[]; const writes=[];
  page.on('pageerror',e=>errors.push(String(e.message||e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await installRoutes(page,writes);
  let html=fs.readFileSync(path.join(publicRoot,'library.html'),'utf8');
  html=html.replace('<head>','<head><base href="https://reader.test/">').replace(/<script[^>]+service-worker-register[^>]*><\/script>/gi,'');
  await page.setContent(html,{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__TXT_READER_REBUILD_BOOT_OK__===true,null,{timeout:20000});
  await page.waitForTimeout(100);
  const layout=await page.evaluate(()=>({innerWidth:window.innerWidth,scrollWidth:Math.max(document.documentElement.scrollWidth,document.body.scrollWidth),boot:window.__TXT_READER_REBUILD_BOOT_OK__===true}));
  assert(layout.boot); assert(layout.scrollWidth<=layout.innerWidth+2,`horizontal overflow ${layout.scrollWidth} > ${layout.innerWidth}`);
  return {context,page,errors,writes,layout};
}
(async()=>{
  const browser=await chromium.launch({executablePath,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
  try{
    const matrix=[];
    for(const viewport of [{width:1365,height:900},{width:390,height:844},{width:360,height:800}]){
      const run=await boot(browser,viewport); matrix.push({viewport,layout:run.layout,errors:run.errors.slice()});
      assert.deepStrictEqual(run.errors,[],`browser errors at ${viewport.width}px: ${run.errors.join(' | ')}`);
      await run.context.close();
    }
    const interactive=await boot(browser,{width:390,height:844}); const {page,writes}=interactive;
    await page.focus('#library-settings-page-btn');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#settings-panel.open',{timeout:10000});
    const openState=await page.evaluate(()=>({active:document.body.classList.contains('settings-page-active'),inside:document.querySelector('#settings-panel')?.contains(document.activeElement),ariaHidden:document.querySelector('#settings-panel')?.getAttribute('aria-hidden')}));
    assert(openState.active&&openState.inside&&openState.ariaHidden==='false','keyboard settings open/focus contract failed');
    await page.locator('#ui-fs-slider').evaluate(el=>{el.value='18';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
    await page.locator('#anim-range').evaluate(el=>{el.value='340';el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));});
    await page.waitForTimeout(700);
    assert(writes.some(body=>Number(body?.viewerPrefs?.uiFontSize)===18),'UI font size shared write not observed');
    assert(writes.some(body=>Number(body?.viewerPrefs?.animationsMs)===340),'UI transition speed shared write not observed');
    await page.focus('#settings-close'); await page.keyboard.press('Enter');
    await page.waitForFunction(()=>!document.body.classList.contains('settings-page-active'));
    await page.waitForTimeout(50);
    const focusId=await page.evaluate(()=>document.activeElement?.id||'');
    assert.strictEqual(focusId,'library-settings-page-btn','settings close must restore keyboard focus');
    assert.deepStrictEqual(interactive.errors,[],interactive.errors.join(' | '));
    await interactive.context.close();
    console.log(JSON.stringify({pass:PASS,matrix,writes:writes.length,keyboardModal:true,focusReturn:true,appearanceSharedPersist:true}));
  } finally { await browser.close(); }
})().catch(e=>{console.error(e.stack||e);process.exit(1)});
