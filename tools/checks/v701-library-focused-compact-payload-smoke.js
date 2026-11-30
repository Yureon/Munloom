#!/usr/bin/env node
'use strict';
const assert=require('assert');
const Module=require('module');
const routes=new Map();
const fakeRouter={get(p,...h){routes.set(`GET ${p}`,h.at(-1));return this;},post(){return this;},put(){return this;},patch(){return this;},delete(){return this;},use(){return this;},param(){return this;}};
const original=Module._load;
Module._load=function(request,parent,isMain){
  if(parent&&/server[\\/]routes[\\/]novels-routes\.js$/u.test(parent.filename||'')){
    if(request==='../utils/async-route') return {createAsyncSafeRouter:()=>fakeRouter};
    if(request==='../services/library-access-service') return {getUserLibraryAccessFromRequest:()=>({ok:true,session:{kind:'user',userId:'v701-user'},access:{mode:'all',folders:[]}}),filterLibraryByAccess:x=>x,assertNovelAllowed(){},assertEpisodeAllowed(){}};
  }
  return original.call(this,request,parent,isMain);
};
const {createNovelsRouter,LIBRARY_FOCUSED_FOLDER_COMPACT_PAYLOAD_PASS}=require('../../server/routes/novels-routes');
Module._load=original;
function res(){const h=new Map();return{statusCode:200,body:null,writableEnded:false,setHeader(k,v){h.set(String(k).toLowerCase(),v)},getHeader(k){return h.get(String(k).toLowerCase())},status(c){this.statusCode=c;return this},json(b){this.body=b;this.writableEnded=true;return this},end(){this.writableEnded=true;return this}}}
const huge={provider:'fixture',raw:'x'.repeat(20000),nested:{raw:'y'.repeat(20000)}};
const library=[{id:'one',title:'one',singlePath:'/fixture/장르/one.txt',categoryPath:'장르',category:['장르'],isMultiFile:false,episodes:[],author:'author',description:'d'.repeat(500),tags:['a','b'],genres:['c'],userTags:['u'],coverUrl:'https://example.invalid/cover.jpg',metadata:huge,progressAliases:['one']}];
createNovelsRouter({libraryPath:'/fixture',libraryService:{getLibraryCached:()=>library,getShelfTitleCatalog:()=>library,setLibraryMetaHeaders(r){r.setHeader('X-Library-Signature','v701')}},contentService:{},sessionStore:{},accountService:{getUserAccessSnapshot:()=>({accessVersion:1})},userStateServiceManager:{readShelfStateForUserId:()=>({favorites:[],recents:[],userTags:[],novelUserTags:{},sharedVersion:1,sharedUpdatedAt:1})},setNoStore(){}});
(async()=>{
  const tree=routes.get('GET /novels/tree');
  const focused=res(); await tree({query:{scope:'focus',folderPath:'장르',limit:'1000'},headers:{}},focused);
  assert.equal(focused.body.compactPayloadPass,LIBRARY_FOCUSED_FOLDER_COMPACT_PAYLOAD_PASS);
  const item=focused.body.items[0];
  assert.equal(item.focusedCompactPayloadPass,LIBRARY_FOCUSED_FOLDER_COMPACT_PAYLOAD_PASS);
  for(const field of ['author','description','tags','userTags','coverUrl','metadata']) assert(!Object.prototype.hasOwnProperty.call(item,field),`focused payload retained ${field}`);
  assert.deepEqual(item.progressAliases,['one']);
  const focusedBytes=Buffer.byteLength(JSON.stringify(focused.body));
  const normal=res(); await tree({query:{limit:'1000'},headers:{}},normal);
  const normalItem=normal.body.items[0];
  assert(Object.prototype.hasOwnProperty.call(normalItem,'metadata'),'non-focused tree compatibility payload must retain metadata');
  const normalBytes=Buffer.byteLength(JSON.stringify(normal.body));
  assert(focusedBytes < normalBytes/5,`compact focused payload did not shrink enough: ${focusedBytes}/${normalBytes}`);
  console.log(JSON.stringify({pass:'v701-library-focused-compact-payload-smoke-pass',compactPayloadPass:LIBRARY_FOCUSED_FOLDER_COMPACT_PAYLOAD_PASS,focusedBytes,normalBytes,reduction:+(1-focusedBytes/normalBytes).toFixed(3)}));
})().catch(e=>{console.error(e.stack||e);process.exitCode=1});
