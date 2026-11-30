import assert from 'node:assert/strict';
import { renderLibraryOrchestratorRuntime, LIBRARY_EXPLORER_PAGER_INLINE_PASS, LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS } from '../../public/scripts/rebuild/features/library-render-orchestrator.mjs';

class ClassList {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach(n => this.values.add(n)); }
  remove(...names) { names.forEach(n => this.values.delete(n)); }
  contains(name) { return this.values.has(name); }
}

class Node {
  constructor(tag = 'div') {
    this.tagName = String(tag).toUpperCase();
    this.children = [];
    this.parentNode = null;
    this.className = '';
    this.classList = new ClassList();
    this.dataset = {};
    this.attributes = {};
    this.disabled = false;
    this.textContent = '';
    this.scrollTop = 0;
  }
  append(...nodes) { nodes.forEach(node => { node.parentNode = this; this.children.push(node); }); }
  remove() {
    if (!this.parentNode) return;
    const i = this.parentNode.children.indexOf(this);
    if (i >= 0) this.parentNode.children.splice(i, 1);
    this.parentNode = null;
  }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  matches(selector) {
    if (selector === '[data-library-tree-page-control]') return this.dataset.libraryTreePageControl != null;
    if (selector === '.library-explorer-content') return String(this.className).split(/\s+/).includes('library-explorer-content');
    return false;
  }
  querySelector(selector) {
    for (const child of this.children) {
      if (child.matches(selector)) return child;
      const nested = child.querySelector(selector);
      if (nested) return nested;
    }
    return null;
  }
  querySelectorAll(selector) {
    const out = [];
    for (const child of this.children) {
      if (child.matches(selector)) out.push(child);
      out.push(...child.querySelectorAll(selector));
    }
    return out;
  }
}

globalThis.document = { createElement: tag => new Node(tag) };
globalThis.requestAnimationFrame = fn => { fn(); return 1; };

function baseDeps() {
  return {
    normalizeLibraryRenderOptions: options => options,
    cancelLibraryVirtualRender: () => {},
    syncLibraryChrome: () => {},
    getLibraryFilteredNovels: () => [{ id:'n1' }],
    renderLibraryQuickList: () => {},
    renderLibraryEmptyState: () => {},
    renderLibraryVirtualIfEnabled: () => ({ rendered:false, reason:'flag-off' }),
    renderLibraryFull: () => {}
  };
}

const explorerBox = new Node('div');
const explorerContent = new Node('div');
explorerContent.className = 'library-explorer-content';
const explorerApp = {
  els:{ novelList:explorerBox },
  state:{
    libraryViewMode:'explorer',
    libraryTreeNextCursor:'next',
    libraryTreeTotal:2000,
    libraryTreeLoadedCount:1000,
    libraryTreeLoadingMore:false,
    novels:[{ id:'n1' }]
  }
};
const explorerDeps = {
  ...baseDeps(),
  renderLibraryExplorer: (_app, box) => {
    const shell = new Node('div');
    shell.className = 'library-explorer-shell';
    shell.append(explorerContent);
    box.children = [];
    box.append(shell);
  }
};
renderLibraryOrchestratorRuntime(explorerApp, {}, explorerDeps);
const explorerPager = explorerContent.querySelector('[data-library-tree-page-control]');
if (explorerBox.dataset.libraryTreeAutoloadNoPager === LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS) {
  assert.equal(explorerPager, null, 'v697+ Explorer autoload must not render a manual pager');
  assert.equal(explorerBox.querySelector('[data-library-tree-page-control]'), null, 'v697+ Explorer root must not own a detached pager');
} else {
  assert(explorerPager, 'Explorer pager must be inserted inside the Explorer scroll content');
  assert.equal(explorerPager.parentNode, explorerContent, 'Explorer pager must not be a sibling below the Explorer shell');
  assert(String(explorerPager.className).includes('is-explorer-inline'));
  assert.equal(explorerPager.dataset.libraryExplorerPagerInline, LIBRARY_EXPLORER_PAGER_INLINE_PASS);
  assert.equal(explorerBox.children.filter(child => child.dataset.libraryTreePageControl != null).length, 0, 'Explorer root must not own a detached pager');
}

const treeBox = new Node('div');
const treeApp = {
  els:{ novelList:treeBox },
  state:{
    libraryViewMode:'files',
    libraryTreeNextCursor:'next',
    libraryTreeTotal:2000,
    libraryTreeLoadedCount:1000,
    libraryTreeLoadingMore:false,
    novels:[{ id:'n1' }]
  }
};
const treeDeps = {
  ...baseDeps(),
  renderLibraryFull: (_app, box) => { box.children = []; }
};
renderLibraryOrchestratorRuntime(treeApp, {}, treeDeps);
const treePager = treeBox.querySelector('[data-library-tree-page-control]');
if (treeBox.dataset.libraryTreeAutoloadNoPager === LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS) {
  assert.equal(treePager, null, 'v697+ Tree autoload must not render a manual pager');
} else {
  assert(treePager, 'Tree view pager must remain available');
  assert.equal(treePager.parentNode, treeBox, 'Tree view pager must remain attached to the tree list root');
  assert(!String(treePager.className).includes('is-explorer-inline'));
}

console.log(JSON.stringify({ pass:'v695-library-explorer-pager-inline-pass', autoloadNoPager:explorerBox.dataset.libraryTreeAutoloadNoPager === LIBRARY_TREE_AUTOLOAD_NO_PAGER_PASS }));
