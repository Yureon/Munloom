#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  LIBRARY_FOLDER_INDEX_GENERATION_OWNERSHIP_PASS,
  LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS,
  LIBRARY_FOCUSED_FOLDER_PUBLISH_THROTTLE_PASS,
  LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS,
  LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS,
  LIBRARY_VIEW_REQUEST_OWNERSHIP_PASS,
  loadFocusedLibraryFolderRuntime,
  loadFullLibraryCatalogRuntime,
  loadLibraryFolderIndexRuntime,
  loadLibraryShelfPageRuntime,
  switchLibraryViewRuntime
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

function state(overrides={}) {
  return {
    libraryViewMode:'explorer', libraryExplorerPath:'A', libraryTreeFocusPath:'', libraryFocusedPath:'A',
    libraryFolderIndexItems:[], libraryFolderIndexLoaded:false, libraryFolderIndexLoading:false,
    libraryFolderIndexRequest:null, libraryFolderIndexAbortController:null, libraryFolderIndexGeneration:0,
    libraryFolderIndexMetrics:{ requests:0, pages:0, aborts:0, failures:0, staleIgnored:0 }, libraryFolderIndexTotal:0,
    libraryFocusedFolderCache:new Map(), libraryFocusedFolderCacheLru:[], libraryFocusedFolderCacheLimit:12,
    libraryFocusedFolderCacheItemLimit:24000, libraryFocusedFolderCacheByteLimit:24*1024*1024,
    libraryFocusedFolderCacheMetrics:{ hits:0, misses:0, deduped:0, evictions:0, partialDiscards:0, pages:0, pageItems:0, aborted:0, failures:0, staleIgnored:0, publishes:0, publishSkips:0, cachedItems:0, estimatedBytes:0, overBudget:false },
    libraryFocusedFolderLoaded:new Set(), libraryFocusedFolderLoading:new Set(), libraryFocusedFolderLoadingGeneration:new Map(),
    libraryFocusedFolderRequest:null, libraryFocusedFolderRequestPromise:null, libraryFocusedFolderAbortController:null,
    libraryFocusedFolderGeneration:0, libraryFocusedFolderLastPublishAt:0,
    libraryTreeModelCache:null, libraryTreePageSize:1000, libraryTreeNextCursor:'', libraryTreeLoadingMore:false,
    libraryTreeTotal:0, libraryTreeLoadedCount:0, libraryCatalogMode:'tree', libraryFullCatalogLoaded:false,
    libraryFullCatalogRequest:null, libraryFullCatalogGeneration:0,
    libraryShelfItems:[], libraryShelfLoading:false, libraryShelfError:'', libraryShelfScope:'all', libraryShelfSort:'title',
    libraryShelfFilters:{}, libraryShelfDensity:'default', libraryShelfRequestSerial:0, libraryShelfRequestPromise:null,
    libraryShelfRequestKey:'', libraryShelfAbortController:null, libraryShelfNextCursor:'', libraryShelfTotal:0,
    libraryNavigationPersistedUi:null, libraryNavigationTarget:null, expandedEpisodeNovels:new Set(), collapsedFolders:new Set(),
    libraryExplorerCollapsedFolders:new Set(), novels:[], novelById:new Map(), current:null,
    libraryFilteredNovelsCache:null, libraryVirtualRowsCache:null, libraryVirtualWindowRenderCache:null, libraryVirtualGateCache:null,
    ...overrides
  };
}
const baseDeps={ renderLibrary(){}, syncLibraryChrome(){}, status(){}, toast(){}, showLoading(){} };
const tick=(ms=0)=>new Promise(resolve=>setTimeout(resolve,ms));
function item(id, folder='A') { return { id, title:id, fileName:`${id}.txt`, categoryPath:folder, category:[folder], isMultiFile:false, episodeCount:1, episodes:[], episodesLoaded:true, progressAliases:[id] }; }

// Same focused folder requests must join instead of aborting/restarting each other.
{
  let calls=0, resolveRequest;
  const app={ state:state(), api:{ novelTree(){ calls+=1; return new Promise(resolve=>{ resolveRequest=()=>resolve({items:[item('joined')],total:1,nextCursor:''}); }); } } };
  const first=loadFocusedLibraryFolderRuntime(app,'A',{},baseDeps);
  const second=loadFocusedLibraryFolderRuntime(app,'A',{},baseDeps);
  assert.strictEqual(first,second,'same-key focused request was not joined');
  assert.equal(calls,1);
  resolveRequest();
  const result=await first;
  assert.equal(result.dedupePass,LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS);
  assert.equal(app.state.libraryFocusedFolderCacheMetrics.deduped,1);
}

// A late abort from an old focused generation must not delete the replacement map
// or clear the replacement loading indicator.
{
  let call=0, rejectOld, resolveNewSecond;
  const app={ state:state(), api:{
    novelTree({cursor}) {
      call+=1;
      if (call===1) return new Promise((resolve,reject)=>{ rejectOld=()=>reject(Object.assign(new Error('late old focused'),{name:'AbortError'})); });
      if (call===2) return Promise.resolve({items:[item('new-1')],total:2,nextCursor:'next'});
      if (call===3) return new Promise(resolve=>{ resolveNewSecond=()=>resolve({items:[item('new-2')],total:2,nextCursor:''}); });
      throw new Error(`unexpected focused call ${call}`);
    }
  } };
  const oldRequest=loadFocusedLibraryFolderRuntime(app,'A',{},baseDeps);
  await tick();
  const newRequest=loadFocusedLibraryFolderRuntime(app,'A',{force:true},baseDeps);
  await tick(10);
  rejectOld();
  await tick(10);
  assert(app.state.libraryFocusedFolderCache.has('A'),'stale focused abort deleted replacement cache');
  assert(app.state.libraryFocusedFolderLoading.has('A'),'stale focused finally cleared replacement loading state');
  resolveNewSecond();
  const [,result]=await Promise.all([oldRequest,newRequest]);
  assert.equal(result.generationOwnershipPass,LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS);
  assert.deepEqual(app.state.novels.map(value=>value.id),['new-1','new-2']);
  assert(app.state.libraryFocusedFolderCacheMetrics.staleIgnored>=1);
}

// A late old folder-index abort must not erase pages published by a forced replacement.
{
  let call=0, rejectOld, resolveNewSecond;
  const publishedRefs=[];
  const app={ state:state(), api:{
    novelShelfFilterFolders() {
      call+=1;
      if (call===1) return new Promise((resolve,reject)=>{ rejectOld=()=>reject(Object.assign(new Error('late old index'),{name:'AbortError'})); });
      if (call===2) return Promise.resolve({items:[{value:'A',count:1},{value:'B',count:1}],total:3,nextCursor:'next'});
      if (call===3) {
        publishedRefs.push(app.state.libraryFolderIndexItems);
        return new Promise(resolve=>{ resolveNewSecond=()=>resolve({items:[{value:'C',count:1}],total:3,nextCursor:''}); });
      }
      throw new Error(`unexpected index call ${call}`);
    }
  } };
  const oldRequest=loadLibraryFolderIndexRuntime(app,{selectedFolder:'A'},baseDeps);
  await tick();
  const newRequest=loadLibraryFolderIndexRuntime(app,{selectedFolder:'A',force:true},baseDeps);
  await tick(10);
  assert.deepEqual(app.state.libraryFolderIndexItems.map(value=>value.path),['A','B']);
  rejectOld();
  await tick(10);
  assert.deepEqual(app.state.libraryFolderIndexItems.map(value=>value.path),['A','B'],'stale index abort erased replacement page');
  resolveNewSecond();
  await Promise.all([oldRequest,newRequest]);
  assert.deepEqual(app.state.libraryFolderIndexItems.map(value=>value.path),['A','B','C']);
  assert.strictEqual(publishedRefs[0],app.state.libraryFolderIndexItems,'folder index should retain one published array per generation');
  assert(app.state.libraryFolderIndexMetrics.staleIgnored>=1);
}

// Leaving Shelf must invalidate its serial, not just AbortSignal. A late transport
// completion must therefore be ignored even if it never rejects on abort.
{
  let resolveShelf;
  const app={ state:state({libraryViewMode:'shelf',libraryCatalogMode:'shelf',libraryShelfItems:[item('old')]}), api:{
    novelShelf(){ return new Promise(resolve=>{ resolveShelf=()=>resolve({items:[item('late')],total:1,nextCursor:''}); }); }
  } };
  const shelfRequest=loadLibraryShelfPageRuntime(app,{reset:true},baseDeps);
  await tick();
  await switchLibraryViewRuntime(app,'explorer',{...baseDeps, async loadFullCatalog(){ app.state.libraryCatalogMode='tree'; }});
  assert.equal(app.state.libraryViewMode,'explorer');
  resolveShelf();
  const result=await shelfRequest;
  assert.equal(result.loaded,false);
  assert.equal(app.state.libraryCatalogMode,'tree');
  assert.deepEqual(app.state.libraryShelfItems.map(value=>value.id),['old']);
}

// Explorer -> Shelf -> Explorer must be able to start a fresh full-catalog request
// before an old transport that ignored abort finally settles.
{
  let treeCall=0, resolveOldTree;
  const app={ state:state(), api:{
    novelShelfFilterFolders(){ return Promise.resolve({items:[{value:'A',count:1}],total:1,nextCursor:''}); },
    novelTree() {
      treeCall+=1;
      if (treeCall===1) return new Promise(resolve=>{ resolveOldTree=()=>resolve({items:[item('old-tree')],total:1,nextCursor:''}); });
      return Promise.resolve({items:[item('fresh-tree')],total:1,nextCursor:''});
    }
  } };
  const fullDeps={...baseDeps};
  const oldFull=loadFullLibraryCatalogRuntime(app,{},fullDeps);
  await tick();
  await switchLibraryViewRuntime(app,'shelf',{...baseDeps, async loadShelfPage(){ app.state.libraryShelfItems=[]; }});
  await switchLibraryViewRuntime(app,'explorer',{...baseDeps, loadFullCatalog:(target,opts)=>loadFullLibraryCatalogRuntime(target,opts,fullDeps)});
  assert.deepEqual(app.state.novels.map(value=>value.id),['fresh-tree'],'fresh Explorer entry did not start independently');
  resolveOldTree();
  await oldFull;
  assert.deepEqual(app.state.novels.map(value=>value.id),['fresh-tree'],'late stale full-catalog request overwrote fresh state');
}

// Fast multi-page autoload should publish a bounded number of intermediate catalog
// states/renders while still exposing every logical item at completion.
{
  let renderCalls=0;
  const total=20000;
  const app={ state:state(), api:{
    async novelTree({cursor,limit,folderPath}) {
      const offset=cursor ? Number(cursor) : 0;
      const end=Math.min(total,offset+limit);
      const items=[];
      for(let index=offset;index<end;index+=1) items.push(item(`n${index}`,folderPath));
      return {items,total,nextCursor:end<total?String(end):''};
    }
  } };
  const result=await loadFocusedLibraryFolderRuntime(app,'A',{}, {...baseDeps, renderLibrary(){renderCalls+=1;}});
  assert.equal(result.publishThrottlePass,LIBRARY_FOCUSED_FOLDER_PUBLISH_THROTTLE_PASS);
  assert.equal(result.sparseRowPass,LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS);
  assert.equal(app.state.novels.length,total);
  const sample=app.state.novels[0];
  assert(!Object.prototype.hasOwnProperty.call(sample,'episodes'),'single-file sparse row retained an empty episodes array');
  assert(!Object.prototype.hasOwnProperty.call(sample,'category'),'sparse row retained redundant category parts');
  assert(!Object.prototype.hasOwnProperty.call(sample,'progressAliases'),'identity-only aliases should use id fallback');
  assert(app.state.libraryFocusedFolderCacheMetrics.publishSkips>0,'fast pages were not coalesced');
  assert(renderCalls<10,`too many renders for fast 20-page load: ${renderCalls}`);
}

// The currently open reader novel is retained independently; its entire old folder
// must not be pinned outside the focused-folder LRU after browsing elsewhere.
{
  const app={ state:state({libraryFocusedFolderCacheLimit:2}), api:{
    async novelTree({folderPath}) { return {items:[item(`${folderPath}-novel`,folderPath)],total:1,nextCursor:''}; }
  } };
  await loadFocusedLibraryFolderRuntime(app,'A',{},baseDeps);
  const currentNovel=app.state.novelById.get('A-novel');
  app.state.current={novel:currentNovel,episode:null,novelId:currentNovel.id,episodeId:'',path:''};
  app.state.libraryExplorerPath='B'; app.state.libraryFocusedPath='B';
  await loadFocusedLibraryFolderRuntime(app,'B',{},baseDeps);
  app.state.libraryExplorerPath='C'; app.state.libraryFocusedPath='C';
  await loadFocusedLibraryFolderRuntime(app,'C',{},baseDeps);
  assert(!app.state.libraryFocusedFolderCache.has('A'),'reader current folder bypassed cache LRU');
  assert(app.state.libraryFocusedFolderCache.has('B') && app.state.libraryFocusedFolderCache.has('C'));
  assert(app.state.novelById.has('A-novel'),'current reader novel must survive its folder cache eviction');
}

console.log(JSON.stringify({
  pass:'v702-library-request-ownership-smoke-pass',
  focusedGenerationPass:LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS,
  folderIndexGenerationPass:LIBRARY_FOLDER_INDEX_GENERATION_OWNERSHIP_PASS,
  requestDedupePass:LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS,
  publishThrottlePass:LIBRARY_FOCUSED_FOLDER_PUBLISH_THROTTLE_PASS,
  sparseRowPass:LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS,
  viewRequestOwnershipPass:LIBRARY_VIEW_REQUEST_OWNERSHIP_PASS
}));
