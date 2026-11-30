#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'public/scripts/service-worker-register.js'), 'utf8');
const currentBuild = JSON.parse(fs.readFileSync(path.join(root, 'public/version.json'), 'utf8')).buildId;

function makeStorage(seed = new Map()) {
  return {
    getItem(key){ return seed.has(key) ? seed.get(key) : null; },
    setItem(key, value){ seed.set(key, String(value)); },
    removeItem(key){ seed.delete(key); },
    _seed:seed
  };
}

function makeElements(created) {
  return function createElement(tag) {
    const listeners = new Map();
    const el = {
      tag, textContent:'', disabled:false, className:'', id:'', isConnected:true, onclick:null,
      setAttribute(){}, append(){}, remove(){ this.isConnected = false; },
      addEventListener(type, fn){ const list=listeners.get(type)||[]; list.push(fn); listeners.set(type,list); },
      click(){
        if (this.disabled) return;
        const event={ type:'click', target:this, currentTarget:this };
        for (const fn of listeners.get('click') || []) fn.call(this,event);
        if (typeof this.onclick === 'function') return this.onclick.call(this,event);
      }
    };
    created.push(el);
    return el;
  };
}

function createSandbox(options = {}) {
  const created = [];
  const swListeners = {};
  let reloads = 0;
  let skipWaitingMessages = 0;
  const sessionStorage = options.sessionStorage || makeStorage();
  const worker = options.worker || {
    state:'installed',
    addEventListener(){},
    postMessage(message){ if (message?.type === 'TXT_READER_SKIP_WAITING') skipWaitingMessages += 1; }
  };
  const registration = options.registration || { waiting:worker, installing:null, addEventListener(){}, update:async () => {} };
  const sandbox = {
    console, URL, Promise, Date, Set, Math, CustomEvent:function(){}, Headers,
    sessionStorage,
    fetch:async () => ({ ok:true, status:200, text:async () => JSON.stringify({ allowed:true, libraryAccessAllowed:true, metadataAccessAllowed:true, activeBuild:currentBuild, pendingBuild:'', packageBuild:currentBuild }) }),
    location:{ protocol:'https:', hostname:'reader.test', reload(){ reloads += 1; } },
    document:{
      currentScript:{ src:`https://reader.test/service-worker-register.js?v=${currentBuild}`, dataset:{} },
      documentElement:{ dataset:{} }, body:{ dataset:{ buildVersion:currentBuild }, append(node){ node.isConnected=true; } },
      createElement:makeElements(created), addEventListener(){}, dispatchEvent(){}
    },
    navigator:{ serviceWorker:{
      controller:{ postMessage(){} }, register:async () => registration,
      addEventListener(type, fn){ swListeners[type]=fn; }
    } },
    window:{ addEventListener(){}, setTimeout, clearTimeout },
    globalThis:null, setTimeout, clearTimeout
  };
  sandbox.globalThis=sandbox;
  vm.runInNewContext(source, sandbox, { filename:'service-worker-register.js' });
  return { sandbox, created, swListeners, sessionStorage, getReloads:()=>reloads, getSkipWaitingMessages:()=>skipWaitingMessages };
}

(async () => {
  const shared = makeStorage();
  const first = createSandbox({ sessionStorage:shared });
  for (let i=0;i<12;i+=1) await Promise.resolve();
  await first.sandbox.__TXT_READER_REQUIRE_UPDATE__({ source:'v731-auto-transition-fixture' });
  const apply = first.created.find(el => el.tag === 'button' && el.textContent === '업데이트 적용');
  assert(apply, 'explicit update apply button must be rendered');
  apply.click();
  for (let i=0;i<24;i+=1) await Promise.resolve();
  assert.equal(first.getSkipWaitingMessages(), 1, 'explicit apply must issue one skipWaiting request');
  const intentRaw = shared.getItem('txt-reader.system-update-intent');
  assert(intentRaw, 'explicit apply must persist a short-lived same-tab transition intent');
  const intent = JSON.parse(intentRaw);
  assert.equal(intent.build, currentBuild, 'transition intent must be tied to the current build');

  // Simulate the script being reconstructed before the new worker's reload-required
  // message arrives. The in-memory activationAttempt is gone, but the same-tab intent remains.
  const second = createSandbox({ sessionStorage:shared, registration:{ waiting:null, installing:null, addEventListener(){}, update:async () => {} } });
  for (let i=0;i<8;i+=1) await Promise.resolve();
  second.swListeners.message?.({ data:{ type:'TXT_READER_RELOAD_REQUIRED', activeBuild:currentBuild } });
  assert.equal(second.getReloads(), 1, 'approved tab must automatically reload without rendering a second transition button');
  assert(!second.created.some(el => el.tag === 'button' && el.textContent === '새 버전으로 전환'), 'approved tab must not require a second click');

  // A separate tab with no approval intent still defers, preserving unsaved work.
  const third = createSandbox({ sessionStorage:makeStorage(), registration:{ waiting:null, installing:null, addEventListener(){}, update:async () => {} } });
  for (let i=0;i<8;i+=1) await Promise.resolve();
  third.swListeners.message?.({ data:{ type:'TXT_READER_RELOAD_REQUIRED', activeBuild:currentBuild } });
  assert.equal(third.getReloads(), 0, 'non-approving secondary tab must not be force-reloaded');
  assert(third.created.some(el => el.tag === 'button' && el.textContent === '새 버전으로 전환'), 'non-approving secondary tab must retain explicit transition control');

  console.log(JSON.stringify({ pass:'v731-update-apply-auto-transition-pass', oneClick:true, secondaryTabDeferred:true }));
})().catch(error => { console.error(error?.stack || error); process.exitCode=1; });
