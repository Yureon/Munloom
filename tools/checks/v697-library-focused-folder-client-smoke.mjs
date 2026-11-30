#!/usr/bin/env node
import assert from 'node:assert/strict';
import {
  LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS,
  LIBRARY_FOLDER_INDEX_AUTOLOAD_PASS,
  loadFocusedLibraryFolderRuntime,
  loadLibraryFolderIndexRuntime,
  loadMoreLibraryTreeRuntime
} from '../../public/scripts/rebuild/features/library-shelf-runtime.mjs';

const folderCalls = [];
const treeCalls = [];
const app = {
  api:{
    async novelShelfFilterFolders({ cursor = '', selected = '' }) {
      folderCalls.push({ cursor, selected });
      if (!cursor) return {
        items:[{ value:'장르', count:8 }, { value:'장르/판타지', count:6 }],
        total:3,
        nextCursor:'folder-2'
      };
      return { items:[{ value:'장르/무협', count:2 }], total:3, nextCursor:'' };
    },
    async novelTree({ cursor = '', folderPath = '', scope = '' }) {
      treeCalls.push({ cursor, folderPath, scope });
      assert.equal(scope, 'focus');
      assert.equal(folderPath, '장르>판타지');
      if (!cursor) return {
        items:[
          { id:'one', title:'one', categoryPath:'장르 > 판타지', category:['장르','판타지'], isMultiFile:false, episodeCount:1, episodes:[], episodesLoaded:true },
          { id:'series', title:'series', categoryPath:'장르 > 판타지', category:['장르','판타지'], isMultiFile:true, episodeCount:200, episodes:[], episodesLoaded:false, episodeSearchText:'', episodeBoundaryPass:'v697-library-episode-boundary-payload-pass' }
        ],
        total:3,
        nextCursor:'tree-2'
      };
      return {
        items:[{ id:'two', title:'two', categoryPath:'장르 > 판타지', category:['장르','판타지'], isMultiFile:false, episodeCount:1, episodes:[], episodesLoaded:true }],
        total:3,
        nextCursor:''
      };
    }
  },
  state:{
    libraryViewMode:'explorer',
    libraryExplorerPath:'장르>판타지',
    libraryTreeFocusPath:'',
    libraryFolderIndexItems:[],
    libraryFolderIndexLoaded:false,
    libraryFolderIndexLoading:false,
    libraryFolderIndexRequest:null,
    libraryFolderIndexTotal:0,
    libraryFocusedFolderCache:new Map(),
    libraryFocusedFolderLoaded:new Set(),
    libraryFocusedFolderLoading:new Set(),
    libraryFocusedFolderRequest:null,
    libraryFocusedFolderAbortController:null,
    libraryFocusedFolderGeneration:0,
    libraryTreeModelCache:null,
    libraryTreePageSize:1000,
    libraryTreeNextCursor:'legacy-manual-cursor',
    libraryTreeLoadingMore:false,
    libraryTreeTotal:0,
    libraryTreeLoadedCount:0,
    libraryCatalogMode:'shelf',
    libraryFullCatalogLoaded:false,
    novels:[], novelById:new Map(), current:null,
    libraryFilteredNovelsCache:null, libraryVirtualRowsCache:null, libraryVirtualWindowRenderCache:null, libraryVirtualGateCache:null
  }
};
const renders = [];
const deps = {
  renderLibrary(_app, options) { renders.push(options?.source || ''); },
  syncLibraryChrome(){}, status(){}, toast(){ throw new Error('toast should not be called'); }
};

const index = await loadLibraryFolderIndexRuntime(app, { selectedFolder:'장르>판타지' }, deps);
assert.equal(index.length, 3);
assert.equal(folderCalls.length, 2, 'folder index must consume every cursor page automatically');
assert.equal(app.state.libraryFolderIndexLoaded, true);
assert(index.some(item => item.path === '장르>무협'));

const result = await loadFocusedLibraryFolderRuntime(app, '장르>판타지', {}, deps);
assert.equal(result.pass, LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS);
assert.equal(treeCalls.length, 2, 'focused folder must consume every tree cursor page automatically');
assert.equal(app.state.libraryTreeNextCursor, '', 'manual load-more cursor must not remain');
assert.equal(app.state.libraryTreeLoadedCount, 3);
assert.equal(app.state.libraryTreeTotal, 3);
assert.equal(app.state.novels.length, 3);
assert(app.state.libraryFocusedFolderLoaded.has('장르>판타지'));
const series = app.state.novelById.get('series');
assert.equal(series.episodesLoaded, false);
assert.deepEqual(series.episodes, []);
assert.equal(series.episodeCount, 200);

const cached = await loadFocusedLibraryFolderRuntime(app, '장르>판타지', {}, deps);
assert.equal(cached.cached, true);
assert.equal(treeCalls.length, 2, 'revisiting a loaded folder must reuse the local cache');

const manual = await loadMoreLibraryTreeRuntime(app);
assert.equal(manual.hasMore, false);
assert.equal(manual.automatic, true);
assert.equal(manual.pass, LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS);

console.log(JSON.stringify({
  pass:'v697-library-focused-folder-client-smoke-pass',
  folderIndexPass:LIBRARY_FOLDER_INDEX_AUTOLOAD_PASS,
  folderPages:folderCalls.length,
  treePages:treeCalls.length,
  loaded:app.state.novels.length,
  cached:true,
  manualPager:false
}));
