#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  LIBRARY_FOCUSED_FOLDER_CACHE_BUDGET_PASS,
  LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS,
  LIBRARY_FOLDER_INDEX_CANCELLATION_PASS,
  loadFocusedLibraryFolderRuntime,
  loadLibraryFolderIndexRuntime,
  switchLibraryViewRuntime
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

function state(overrides={}) {
  return {
    libraryViewMode:'explorer', libraryExplorerPath:'', libraryTreeFocusPath:'', libraryFocusedPath:'',
    libraryFolderIndexItems:[], libraryFolderIndexLoaded:false, libraryFolderIndexLoading:false,
    libraryFolderIndexRequest:null, libraryFolderIndexAbortController:null, libraryFolderIndexGeneration:0,
    libraryFolderIndexMetrics:{ requests:0, pages:0, aborts:0, failures:0 }, libraryFolderIndexTotal:0,
    libraryFocusedFolderCache:new Map(), libraryFocusedFolderCacheLru:[], libraryFocusedFolderCacheLimit:2,
    libraryFocusedFolderCacheItemLimit:24000, libraryFocusedFolderCacheByteLimit:24*1024*1024,
    libraryFocusedFolderLoaded:new Set(), libraryFocusedFolderLoading:new Set(), libraryFocusedFolderRequest:null,
    libraryFocusedFolderAbortController:null, libraryFocusedFolderGeneration:0,
    libraryTreeModelCache:null, libraryTreePageSize:1000, libraryTreeNextCursor:'', libraryTreeLoadingMore:false,
    libraryTreeTotal:0, libraryTreeLoadedCount:0, libraryCatalogMode:'tree', libraryFullCatalogLoaded:false,
    libraryShelfItems:[], libraryShelfLoading:false, libraryShelfError:'', libraryShelfScope:'all', libraryShelfSort:'title',
    libraryShelfFilters:{}, libraryShelfDensity:'default', libraryNavigationPersistedUi:null, libraryNavigationTarget:null,
    expandedEpisodeNovels:new Set(), collapsedFolders:new Set(), libraryExplorerCollapsedFolders:new Set(),
    novels:[], novelById:new Map(), current:null,
    libraryFilteredNovelsCache:null, libraryVirtualRowsCache:null, libraryVirtualWindowRenderCache:null, libraryVirtualGateCache:null,
    ...overrides
  };
}
const deps={ renderLibrary(){}, syncLibraryChrome(){}, status(){}, toast(){} };
function item(folder, suffix='one') { return { id:`${folder || 'root'}-${suffix}`, title:suffix, categoryPath:folder, category:folder ? folder.split('>') : [], isMultiFile:false, episodeCount:1, episodes:[], episodesLoaded:true, progressAliases:[`${folder || 'root'}-${suffix}`] }; }

// Root must participate in the exact same LRU as named folders.
{
  const app={ state:state(), api:{ async novelTree({folderPath}) { return {items:[item(folderPath)], total:1, nextCursor:''}; } } };
  let result=await loadFocusedLibraryFolderRuntime(app,'',{},deps);
  assert.equal(result.compactCachePass,LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS);
  assert(Array.isArray(app.state.libraryFocusedFolderCache.get('')), 'completed root cache must be sealed as an array');
  assert(app.state.libraryFocusedFolderCacheLru.includes(''), 'root must be represented in LRU order');
  for (const folder of ['A','B']) { app.state.libraryExplorerPath=folder; await loadFocusedLibraryFolderRuntime(app,folder,{},deps); }
  assert.equal(app.state.libraryFocusedFolderCache.size,2,'root cache must not bypass folder-count LRU');
  assert(!app.state.libraryFocusedFolderCache.has(''),'root must be evictable after focus moves away');
  assert(app.state.libraryFocusedFolderCache.has('A') && app.state.libraryFocusedFolderCache.has('B'));
  assert.equal(result.budgetPass,LIBRARY_FOCUSED_FOLDER_CACHE_BUDGET_PASS);
}

// Ordinary network/SMB-style errors must discard both root and named partial maps.
for (const folder of ['', 'A']) {
  let call=0;
  const app={ state:state({libraryExplorerPath:folder}), api:{ async novelTree() { call+=1; if(call===1) return {items:[item(folder)],total:2,nextCursor:'next'}; throw new Error('synthetic network failure'); } } };
  await assert.rejects(loadFocusedLibraryFolderRuntime(app,folder,{},deps),/synthetic network failure/);
  assert(!app.state.libraryFocusedFolderCache.has(folder),`partial cache leaked for ${folder || '<root>'}`);
  assert(!app.state.libraryFocusedFolderCacheLru.includes(folder),`partial LRU entry leaked for ${folder || '<root>'}`);
  assert(!app.state.libraryFocusedFolderLoaded.has(folder));
  assert.equal(app.state.libraryFocusedFolderCacheMetrics.failures,1);
  assert.equal(app.state.libraryFocusedFolderCacheMetrics.partialDiscards,1);
}

// Folder-index and focused-catalog jobs must stop when the user returns to Shelf.
{
  let indexCalls=0;
  let treeCalls=0;
  const app={
    state:state({libraryExplorerPath:'A',libraryFocusedPath:'A'}),
    api:{
      async novelShelfFilterFolders({cursor}, options={}) {
        indexCalls+=1;
        if(!cursor) return {items:[{value:'A',count:2}],total:2,nextCursor:'next'};
        return new Promise((resolve,reject)=>{
          const abort=()=>{ const e=new Error('aborted'); e.name='AbortError'; reject(e); };
          if(options.signal?.aborted) return abort();
          options.signal?.addEventListener?.('abort',abort,{once:true});
          setTimeout(()=>resolve({items:[{value:'B',count:1}],total:2,nextCursor:''}),1000);
        });
      },
      async novelTree({cursor,folderPath}, options={}) {
        treeCalls+=1;
        if(!cursor) return {items:[item(folderPath)],total:2,nextCursor:'next'};
        return new Promise((resolve,reject)=>{
          const abort=()=>{ const e=new Error('aborted'); e.name='AbortError'; reject(e); };
          if(options.signal?.aborted) return abort();
          options.signal?.addEventListener?.('abort',abort,{once:true});
          setTimeout(()=>resolve({items:[item(folderPath,'two')],total:2,nextCursor:''}),1000);
        });
      },
      async novelShelf(){ return {items:[],total:0,nextCursor:''}; }
    }
  };
  const indexPromise=loadLibraryFolderIndexRuntime(app,{selectedFolder:'A'},deps);
  const focusedPromise=loadFocusedLibraryFolderRuntime(app,'A',{},deps);
  await new Promise(resolve=>setTimeout(resolve,10));
  await switchLibraryViewRuntime(app,'shelf',{...deps, async loadShelfPage(){ app.state.libraryShelfItems=[]; }});
  await Promise.all([indexPromise,focusedPromise]);
  assert.equal(app.state.libraryViewMode,'shelf');
  assert(app.state.libraryFolderIndexMetrics.aborts>=1,'folder index abort metric');
  assert(app.state.libraryFocusedFolderCacheMetrics.aborted>=1,'focused folder abort metric');
  assert(!app.state.libraryFocusedFolderCache.has('A'),'aborted focused partial cache must be discarded');
  assert(indexCalls<=2 && treeCalls<=2,'background jobs must not continue paging after Shelf switch');
}

console.log(JSON.stringify({
  pass:'v701-library-cache-cancellation-smoke-pass',
  cacheBudgetPass:LIBRARY_FOCUSED_FOLDER_CACHE_BUDGET_PASS,
  compactCachePass:LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS,
  folderIndexCancellationPass:LIBRARY_FOLDER_INDEX_CANCELLATION_PASS,
  rootLru:true,
  partialFailureDiscard:true,
  shelfAbort:true
}));
