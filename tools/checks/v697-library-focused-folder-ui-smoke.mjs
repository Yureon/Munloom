#!/usr/bin/env node
import assert from 'node:assert/strict';
import { buildTree, flattenLibraryTree } from '../../public/scripts/rebuild/features/library-model.mjs';
import { navigateLibraryExplorerRuntime, toggleCategoryFolderRuntime } from '../../public/scripts/rebuild/features/library-event-delegation.mjs';
import { renderLibraryOrchestratorRuntime, LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS } from '../../public/scripts/rebuild/features/library-render-orchestrator.mjs';

const folderIndex = [
  { path:'장르', count:7 },
  { path:'장르>판타지', count:5 },
  { path:'장르>판타지>하위', count:2 },
  { path:'장르>무협', count:2 }
];
const tree = buildTree([], { folderIndex });
assert(tree.folders.has('장르'));
assert(tree.folders.get('장르').folders.has('판타지'));
assert(tree.folders.get('장르').folders.get('판타지').folders.has('하위'));

const collapsed = flattenLibraryTree([], {
  tree,
  folderIndex,
  loadedFolders:new Set(),
  focusedFolderMode:true,
  collapsedFolders:new Set(),
  expandedEpisodeNovels:new Set()
});
assert.deepEqual(collapsed.rows.filter(row => row.visible).map(row => row.folderKey), ['장르']);

const loadedTop = flattenLibraryTree([], {
  tree,
  folderIndex,
  loadedFolders:new Set(['장르']),
  focusedFolderMode:true,
  collapsedFolders:new Set(),
  expandedEpisodeNovels:new Set()
});
assert(loadedTop.rows.some(row => row.folderKey === '장르>판타지' && row.visible));
assert(loadedTop.rows.find(row => row.folderKey === '장르>판타지').collapsed);

let explorerLoad = '';
const explorerApp = {
  state:{ libraryViewMode:'explorer', libraryExplorerPath:'', libraryFolderIndexItems:folderIndex, libraryFocusedFolderLoaded:new Set(), collapsedFolders:new Set() }
};
assert.equal(navigateLibraryExplorerRuntime(explorerApp, '장르>판타지', {
  persistLibraryUi(){}, renderLibrary(){},
  loadFocusedFolder(_app, key) { explorerLoad = key; return Promise.resolve(); },
  toast(){ throw new Error('unexpected toast'); }
}), true);
await Promise.resolve();
assert.equal(explorerApp.state.libraryExplorerPath, '장르>판타지');
assert.equal(explorerLoad, '장르>판타지');

let treeLoad = '';
const treeApp = {
  state:{
    libraryViewMode:'files', libraryFolderIndexItems:folderIndex,
    libraryFocusedFolderLoaded:new Set(), collapsedFolders:new Set(),
    libraryFocusedFolderLoading:new Set()
  }
};
assert.equal(toggleCategoryFolderRuntime(treeApp, '장르>무협', {
  getLibraryScrollAnchor(){ return null; }, persistLibraryUi(){}, renderLibrary(){},
  loadFocusedFolder(_app, key) { treeLoad = key; return Promise.resolve(); },
  toast(){ throw new Error('unexpected toast'); }
}), true);
await Promise.resolve();
assert.equal(treeLoad, '장르>무협');

const removed = [];
const box = {
  dataset:{},
  classList:{ add(){}, remove(){} },
  querySelectorAll(selector) {
    assert.equal(selector, '[data-library-tree-page-control]');
    return [{ remove(){ removed.push('pager'); } }];
  },
  scrollTop:0
};
const renderApp = { state:{ libraryViewMode:'files', libraryFolderIndexItems:folderIndex }, els:{ novelList:box } };
renderLibraryOrchestratorRuntime(renderApp, {}, {
  normalizeLibraryRenderOptions:value => value,
  cancelLibraryVirtualRender(){}, syncLibraryChrome(){}, renderLibraryQuickList(){},
  getLibraryFilteredNovels(){ return []; },
  renderLibraryVirtualIfEnabled(){ return { rendered:false, reason:'fixture' }; },
  renderLibraryFull(){},
  renderLibraryEmptyState(){ throw new Error('folder index must avoid empty state'); }
});
assert.equal(removed.length, 1);
assert.equal(box.dataset.libraryTreeAutoloadNoPager, LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS);

console.log(JSON.stringify({
  pass:'v697-library-focused-folder-ui-smoke-pass',
  folderSkeleton:true,
  explorerAutoload:true,
  treeAutoload:true,
  manualPager:false
}));
