#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS,
  LIBRARY_FOCUSED_FOLDER_CACHE_PASS,
  loadFocusedLibraryFolderRuntime
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

const calls=[];
const app={
  api:{
    async novelTree({ folderPath='', scope='' }) {
      assert.equal(scope,'focus');
      calls.push(folderPath);
      return { items:[{ id:`id-${folderPath}`, title:folderPath, categoryPath:folderPath, category:folderPath.split('>'), isMultiFile:false, episodeCount:1, episodes:[], episodesLoaded:true }], total:1, nextCursor:'' };
    }
  },
  state:{
    libraryViewMode:'explorer', libraryExplorerPath:'', libraryTreeFocusPath:'',
    libraryFocusedFolderCache:new Map(), libraryFocusedFolderCacheLru:[], libraryFocusedFolderCacheLimit:2,
    libraryFocusedFolderLoaded:new Set(), libraryFocusedFolderLoading:new Set(), libraryFocusedFolderRequest:null,
    libraryFocusedFolderAbortController:null, libraryFocusedFolderGeneration:0,
    libraryTreeModelCache:null, libraryTreePageSize:1000, libraryTreeNextCursor:'', libraryTreeLoadingMore:false,
    libraryTreeTotal:0, libraryTreeLoadedCount:0, libraryCatalogMode:'tree', libraryFullCatalogLoaded:false,
    novels:[], novelById:new Map(), current:null,
    libraryFilteredNovelsCache:null, libraryVirtualRowsCache:null, libraryVirtualWindowRenderCache:null, libraryVirtualGateCache:null
  }
};
const deps={ renderLibrary(){}, syncLibraryChrome(){}, status(){}, toast(_app,_type,_title,message){ throw new Error(message); } };
for (const folder of ['A','B','C']) {
  app.state.libraryExplorerPath=folder;
  const result=await loadFocusedLibraryFolderRuntime(app,folder,{},deps);
  assert.equal(result.pass,LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS);
  assert.equal(result.cachePass,LIBRARY_FOCUSED_FOLDER_CACHE_PASS);
}
assert.equal(calls.length,3);
assert.equal(app.state.libraryFocusedFolderCache.size,2,'focused folder cache must remain bounded');
assert(!app.state.libraryFocusedFolderCache.has('A'),'least-recently-used folder must be evicted');
assert(app.state.libraryFocusedFolderCache.has('B'));
assert(app.state.libraryFocusedFolderCache.has('C'));
assert.equal(app.state.novels.length,2,'evicted folder rows must also leave the active catalog state');
console.log(JSON.stringify({ pass:'v697-library-focused-folder-cache-smoke-pass', cachePass:LIBRARY_FOCUSED_FOLDER_CACHE_PASS, limit:2, cached:[...app.state.libraryFocusedFolderCache.keys()] }));
