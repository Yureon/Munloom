#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  LIBRARY_SHARED_FOCUS_PATH_PASS,
  getSharedLibraryFocusedPath,
  setSharedLibraryFocusedPath,
  syncSharedLibraryFocusedPathForViewSwitch
} from '../../public/scripts/rebuild/features/library-focused-path.mjs';
import {
  loadFullLibraryCatalogRuntime,
  switchLibraryViewRuntime
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';
import { navigateLibraryExplorerRuntime } from '../../public/scripts/rebuild/features/library-event-delegation.mjs';

const folder = '장르>판타지';
const cachedNovel = {
  id:'cached-novel', title:'캐시 작품', categoryPath:'장르 > 판타지', category:['장르','판타지'],
  isMultiFile:false, episodes:[], episodesLoaded:true
};
let treeCalls = 0;
const app = {
  api:{
    async novelTree() { treeCalls += 1; throw new Error('shared cache hit must not refetch the focused folder'); },
    async novelShelfFilterFolders() { return { items:[], total:0, nextCursor:'' }; }
  },
  state:{
    libraryViewMode:'explorer',
    libraryFocusedPath:folder,
    libraryExplorerPath:folder,
    libraryTreeFocusPath:'이전>트리',
    libraryFolderIndexItems:[{ path:'장르', count:1 }, { path:folder, count:1 }],
    libraryFolderIndexLoaded:true,
    libraryFolderIndexLoading:false,
    libraryFolderIndexRequest:null,
    libraryFolderIndexTotal:2,
    libraryFocusedFolderCache:new Map([[folder, new Map([[cachedNovel.id, cachedNovel]])]]),
    libraryFocusedFolderCacheLru:[folder],
    libraryFocusedFolderCacheLimit:12,
    libraryFocusedFolderLoaded:new Set([folder]),
    libraryFocusedFolderLoading:new Set(),
    libraryFocusedFolderRequest:null,
    libraryFocusedFolderAbortController:null,
    libraryFocusedFolderGeneration:0,
    libraryTreeModelCache:null,
    libraryTreePageSize:1000,
    libraryTreeNextCursor:'', libraryTreeLoadingMore:false, libraryTreeTotal:1, libraryTreeLoadedCount:1,
    libraryCatalogMode:'tree', libraryFullCatalogLoaded:false, libraryFullCatalogRequest:null,
    novels:[cachedNovel], novelById:new Map([[cachedNovel.id, cachedNovel]]), current:null,
    libraryShelfAbortController:null, libraryShelfItems:[], libraryShelfLoading:false,
    libraryNavigationTarget:null, libraryNavigationPersistedUi:null,
    expandedEpisodeNovels:new Set(), collapsedFolders:new Set(), libraryExplorerCollapsedFolders:new Set(),
    libraryShelfScope:'all', libraryShelfSort:'title', libraryShelfFilters:{}, libraryTagFacetMinCount:'auto', libraryShelfDensity:'default',
    libraryFilteredNovelsCache:null, libraryVirtualRowsCache:null, libraryVirtualWindowRenderCache:null, libraryVirtualGateCache:null
  }
};
const renderSources = [];
const deps = {
  syncLibraryChrome(){}, showLoading(){}, status(){},
  renderLibrary(_app, options = {}) { renderSources.push(options.source || ''); },
  async loadFullCatalog(targetApp, options = {}) {
    return loadFullLibraryCatalogRuntime(targetApp, options, deps);
  },
  applyLibraryCatalogState(){},
  toast(_app, level, title, message) { throw new Error(`${level}:${title}:${message}`); }
};

assert.equal(getSharedLibraryFocusedPath(app.state), folder);
const switched = syncSharedLibraryFocusedPathForViewSwitch({
  libraryFocusedPath:'', libraryExplorerPath:folder, libraryTreeFocusPath:'다른>경로'
}, 'explorer', 'files');
assert.equal(switched.pass, LIBRARY_SHARED_FOCUS_PATH_PASS);
assert.equal(switched.shared, true);
assert.equal(switched.path, folder);

await switchLibraryViewRuntime(app, 'files', deps);
assert.equal(app.state.libraryViewMode, 'files');
assert.equal(app.state.libraryFocusedPath, folder, 'shared path must survive Explorer -> Tree');
assert.equal(app.state.libraryTreeFocusPath, folder, 'Tree must inherit Explorer focus path');
assert.equal(app.state.novels.length, 1);
assert.equal(app.state.novels[0].id, cachedNovel.id);
assert.equal(treeCalls, 0, 'Explorer cache must be reused by Tree without a server refetch');
assert(renderSources.includes('focused-folder-cache'));

await switchLibraryViewRuntime(app, 'explorer', deps);
assert.equal(app.state.libraryExplorerPath, folder, 'Explorer must inherit the same shared focus on return');
assert.equal(app.state.libraryFocusedPath, folder);
assert.equal(treeCalls, 0, 'Tree -> Explorer must reuse the same cache too');

let navigatedTo = '';
navigateLibraryExplorerRuntime(app, '장르>무협', {
  persistLibraryUi(){}, renderLibrary(){},
  loadFocusedFolder(_app, key) { navigatedTo = key; return Promise.resolve(); },
  toast(){ throw new Error('unexpected toast'); }
});
await Promise.resolve();
assert.equal(navigatedTo, '장르>무협');
assert.equal(app.state.libraryFocusedPath, '장르>무협');
assert.equal(app.state.libraryExplorerPath, '장르>무협');

setSharedLibraryFocusedPath(app.state, ' 장르 / 판타지 / 하위 ', { mode:'files' });
assert.equal(app.state.libraryFocusedPath, '장르>판타지>하위');
assert.equal(app.state.libraryTreeFocusPath, '장르>판타지>하위');

console.log(JSON.stringify({
  pass:'v698-library-shared-focus-cache-smoke-pass',
  contractPass:LIBRARY_SHARED_FOCUS_PATH_PASS,
  explorerToTreeCacheReuse:true,
  treeToExplorerCacheReuse:true,
  serverRefetches:treeCalls,
  persistedSharedFocusReady:true
}));
