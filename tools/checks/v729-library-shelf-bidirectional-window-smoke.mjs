#!/usr/bin/env node
import assert from 'node:assert/strict';
import { loadLibraryShelfPageRuntime, LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS } from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

const total = 1200;
const catalog = Array.from({ length:total }, (_, index) => ({ id:`n${index}`, title:`Novel ${String(index).padStart(4,'0')}`, fileName:`n${index}.txt`, isMultiFile:false }));
function encode(offset=0){ return Buffer.from(JSON.stringify({ pass:'v566-library-shelf-cursor-pass', offset }), 'utf8').toString('base64url'); }
function decode(cursor=''){ if (!cursor) return 0; return Number(JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')).offset) || 0; }
function createBox(state) {
  let scrollTop = 80;
  return {
    clientHeight:600,
    get scrollHeight(){ return Math.max(600, state.libraryShelfItems.length * 100); },
    get scrollTop(){ return scrollTop; },
    set scrollTop(value){ scrollTop=Number(value)||0; },
    dataset:{}, classList:{ remove(){} },
    getBoundingClientRect(){ return { top:0, bottom:600 }; },
    querySelector(){ return null; },
    querySelectorAll(selector){
      if (!String(selector).includes('library-shelf-card')) return [];
      return state.libraryShelfItems.map((item,index)=>({ dataset:{ novelId:item.id }, getBoundingClientRect(){ const top=index*100-scrollTop; return { top, bottom:top+96 }; } }));
    }
  };
}
globalThis.window = { innerWidth:1200, matchMedia:()=>({matches:false}), setTimeout, clearTimeout };
globalThis.document = { body:{ dataset:{} } };

function makeApp(start,count){
  const items=catalog.slice(start,start+count);
  const state={
    libraryShelfScope:'all', libraryShelfSort:'title', libraryFilter:'', libraryShelfFilters:{},
    libraryShelfItems:items.map(item=>({...item})), novelById:new Map(items.map(item=>[item.id,{...item}])),
    libraryShelfNextCursor:start+count<total?encode(start+count):'', libraryShelfLoading:false,
    libraryShelfLoadedCount:start+count, libraryShelfDroppedCount:start, libraryFullCatalogLoaded:false,
    favorites:new Set(), recents:[], current:null, progress:{}, libraryShelfCounts:{}, libraryShelfDomLimit:480
  };
  const calls=[];
  const box=createBox(state);
  const app={ state, els:{novelList:box}, api:{ async novelShelf(query){
    calls.push({...query});
    const offset=decode(query.cursor||'');
    const limit=Math.max(12,Math.min(100,Number(query.limit)||48));
    const page=catalog.slice(offset,offset+limit);
    return { items:page, total, nextCursor:offset+page.length<total?encode(offset+page.length):'', counts:{all:total,favorites:0,recent:0}, focus:{requested:'',found:false,index:-1,offset} };
  } } };
  return {app,calls,box};
}
const deps={ syncLibraryChrome(){}, renderLibrary(){}, toast(){ throw new Error('unexpected toast'); } };

assert.equal(LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS,'v729-library-shelf-bidirectional-window-pass');
{
  const {app,calls}=makeApp(96,96);
  const result=await loadLibraryShelfPageRuntime(app,{reset:false,prepend:true,source:'v729-previous-smoke'},deps);
  assert.equal(result.loaded,true);
  assert.equal(result.pass,LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS);
  assert.equal(decode(calls[0].cursor),48,'previous fetch must start one page before current window');
  assert.equal(calls[0].limit,48);
  assert.equal(app.state.libraryShelfDroppedCount,48);
  assert.equal(app.state.libraryShelfItems[0].id,'n48');
  assert.equal(app.state.libraryShelfItems.at(-1).id,'n191');
  assert.equal(app.state.libraryShelfLoadedCount,192);
  assert.equal(decode(app.state.libraryShelfNextCursor),192,'forward cursor must still point after the retained window');
  await loadLibraryShelfPageRuntime(app,{reset:false,prepend:true,source:'v729-previous-smoke-2'},deps);
  assert.equal(app.state.libraryShelfDroppedCount,0);
  assert.equal(app.state.libraryShelfItems[0].id,'n0');
}
{
  const {app}=makeApp(480,480);
  await loadLibraryShelfPageRuntime(app,{reset:false,prepend:true,source:'v729-bounded-previous-smoke'},deps);
  assert.equal(app.state.libraryShelfItems.length,480,'bidirectional window must remain bounded by DOM budget');
  assert.equal(app.state.libraryShelfDroppedCount,432);
  assert.equal(app.state.libraryShelfItems[0].id,'n432');
  assert.equal(app.state.libraryShelfItems.at(-1).id,'n911','tail rows must be pruned when prepending into a full window');
  assert.equal(decode(app.state.libraryShelfNextCursor),912,'forward cursor must be rewound to the retained tail boundary');
  assert.equal(app.state.libraryShelfBidirectionalWindowLast?.pass,LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS);
}
const runtime = await import('node:fs').then(fs=>fs.readFileSync('public/scripts/rebuild/features/library-shelf-runtime.mjs','utf8'));
assert(runtime.includes("prepend:true, source:`auto-previous-${source}`"), 'upward auto-load must request prepend mode');
assert(runtime.includes("data-library-shelf-action:\'load-previous\'") || runtime.includes("libraryShelfAction:'load-previous'"), 'manual previous loader action missing');
console.log('v729-library-shelf-bidirectional-window-smoke-pass');
