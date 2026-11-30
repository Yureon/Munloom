#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root, 'public/scripts/service-worker-register.js'), 'utf8');

function storage(seed = new Map()) { return { getItem:k=>seed.has(k)?seed.get(k):null, setItem:(k,v)=>seed.set(k,String(v)), removeItem:k=>seed.delete(k), _seed:seed }; }
function elementFactory(created) { return tag => { const listeners={}; const el={ tag,textContent:'',disabled:false,className:'',id:'',isConnected:true,onclick:null,setAttribute(){},append(){},remove(){this.isConnected=false;},addEventListener(t,fn){(listeners[t] ||= []).push(fn);},click(){if(this.disabled)return;const e={type:'click',target:this,currentTarget:this};for(const fn of listeners.click||[]) fn.call(this,e);if(typeof this.onclick==='function')return this.onclick.call(this,e);} }; created.push(el); return el; }; }

function sandboxFor({ allowed=true, shared=storage() } = {}) {
  const created=[]; const swListeners={}; let reloads=0; let skip=0; let registerUrl=''; const requests=[];
  const worker={ state:'installed', addEventListener(){}, postMessage(message){ if(message?.type==='TXT_READER_SKIP_WAITING'){ skip+=1; assert.equal(message.build,'rebuild-v732'); } } };
  const registration={ waiting:worker, installing:null, addEventListener(){}, update:async()=>{} };
  const fetch = async (url, options={}) => {
    const u=String(url); requests.push({url:u,method:String(options.method||'GET').toUpperCase(),body:options.body||''});
    if(u==='/api/system-update/authorization') return { ok:allowed, status:allowed?200:403, text:async()=>JSON.stringify(allowed?{allowed:true,libraryAccessAllowed:true,metadataAccessAllowed:true,activeBuild:'rebuild-v731',pendingBuild:'rebuild-v732',packageBuild:'rebuild-v732',updateAvailable:true}:{allowed:false,reason:'permission_required',activeBuild:'rebuild-v731',pendingBuild:'',packageBuild:'rebuild-v732'}) };
    if(u==='/api/csrf') return { ok:true,status:200,text:async()=>JSON.stringify({csrfToken:'csrf-v732'}) };
    if(u==='/api/system-update/activate') return { ok:true,status:200,text:async()=>JSON.stringify({ok:true,activeBuild:'rebuild-v732',previousBuild:'rebuild-v731'}) };
    throw new Error('unexpected fetch '+u);
  };
  const document={ currentScript:{ src:'https://reader.test/service-worker-register.js?v=rebuild-v731', dataset:{} }, documentElement:{dataset:{}}, body:{dataset:{buildVersion:'rebuild-v731'},append(n){n.isConnected=true;}}, createElement:elementFactory(created), addEventListener(){}, dispatchEvent(){} };
  const sb={ console,URL,Promise,Date,Set,Math,CustomEvent:function(){},Headers,sessionStorage:shared,fetch,location:{protocol:'https:',hostname:'reader.test',href:'https://reader.test/library.html',reload(){reloads+=1;}},document,navigator:{serviceWorker:{controller:{postMessage(){}},register:async url=>{registerUrl=String(url);return registration;},addEventListener(t,fn){swListeners[t]=fn;}}},window:{addEventListener(){},setTimeout,clearTimeout},globalThis:null,setTimeout,clearTimeout };
  sb.globalThis=sb; vm.runInNewContext(source,sb,{filename:'service-worker-register.js'});
  return {sb,created,swListeners,shared,requests,getReloads:()=>reloads,getSkip:()=>skip,getRegisterUrl:()=>registerUrl};
}

(async()=>{
  const shared=storage();
  const first=sandboxFor({allowed:true,shared});
  for(let i=0;i<30;i++) await Promise.resolve();
  assert.equal(first.getRegisterUrl(),'/sw-rebuild-v732.js','authorized updater must install pending worker while page remains v731');
  const apply=first.created.find(el=>el.tag==='button'&&el.textContent==='업데이트 적용');
  assert(apply,'pending release must expose one apply action to authorized user');
  apply.click();
  for(let i=0;i<80;i++) await Promise.resolve();
  const activateIndex=first.requests.findIndex(r=>r.url==='/api/system-update/activate'&&r.method==='POST');
  assert(activateIndex>=0,'server active pointer must be switched before worker activation');
  assert.equal(first.getSkip(),1,'successful server activation must issue one skipWaiting');
  const intent=JSON.parse(shared.getItem('txt-reader.system-update-intent'));
  assert.equal(intent.build,'rebuild-v732','same-tab transition intent must follow pending target build');
  const activationBody=JSON.parse(first.requests[activateIndex].body);
  assert.equal(activationBody.build,'rebuild-v732');

  const denied=sandboxFor({allowed:false,shared:storage()});
  for(let i=0;i<30;i++) await Promise.resolve();
  assert.equal(denied.getRegisterUrl(),'/sw-rebuild-v731.js','unauthorized user must stay registered to active pre-activation release');
  assert(!denied.created.some(el=>el.tag==='button'&&el.textContent==='업데이트 적용'),'unauthorized user must not receive activation control');

  console.log(JSON.stringify({pass:'v732-update-atomic-transition-pass',authorizedPendingWorker:true,serverFirstActivation:true,unauthorizedPinnedToActive:true}));
})().catch(error=>{console.error(error?.stack||error);process.exitCode=1;});
