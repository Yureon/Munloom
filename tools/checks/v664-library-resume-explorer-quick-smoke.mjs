import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildReaderPageUrl } from '../../public/scripts/rebuild/features/library-navigation-actions.mjs';
import { openLibraryQuickItem } from '../../public/scripts/rebuild/features/library-quick-actions.mjs';
import { renderLibraryOrchestratorRuntime } from '../../public/scripts/rebuild/features/library-render-orchestrator.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const main = read('public/scripts/rebuild/main.mjs');
const shell = read('public/fragments/app-shell.html');
const elements = read('public/scripts/rebuild/features/ui/elements.mjs');
const css = read('public/styles/app.css');

class FakeClassList {
  constructor(){ this.values = new Set(); }
  add(...values){ values.forEach(value => this.values.add(value)); }
  remove(...values){ values.forEach(value => this.values.delete(value)); }
  contains(value){ return this.values.has(value); }
}

assert(!main.includes('continue-reading-prompt.mjs'), 'library open must not load a continue-reading prompt');
assert(!main.includes("choice = await import('./features/reader/continue-reading-prompt.mjs')"), 'library open must resume directly');
assert(main.includes('const episodeId = explicitEpisodeId || snap?.episodeId || null;'), 'library open must keep saved episode resume');
assert(!shell.includes('id="continue-reading-bar"'), 'obsolete continue-reading bar must be removed from app shell');
assert(!elements.includes("'continue-reading-bar'"), 'obsolete continue-reading elements must not be collected');
assert(!css.includes('#continue-reading-bar'), 'obsolete continue-reading CSS must be removed');

const url = buildReaderPageUrl('novel-1', '', { windowObject:{ location:{ origin:'https://reader.example' }, localStorage:{ getItem(){ return 'site'; } }, matchMedia(){ return { matches:false }; } } });
assert.equal(url, '/site.html?novelId=novel-1&from=library');

let assignedHref = '';
globalThis.window = { location:{ assign(value){ assignedHref=String(value); }, origin:'https://reader.example' }, localStorage:{ getItem(){ return 'site'; } }, matchMedia(){ return { matches:false }; } };
const quickOpen = openLibraryQuickItem({ profile:'library', state:{ novelById:new Map([['novel-1',{ id:'novel-1', title:'검증 소설' }]]) } }, { dataset:{ novelId:'novel-1', episodeId:'' } });
assert.equal(quickOpen.navigated, true);
assert.equal(assignedHref, '/site.html?novelId=novel-1&from=library');

let quick=0, explorer=0;
const box = { scrollTop:0, classList:new FakeClassList() };
const app = { els:{ novelList:box }, state:{ libraryViewMode:'explorer' } };
renderLibraryOrchestratorRuntime(app, {}, {
  normalizeLibraryRenderOptions:value=>value,
  cancelLibraryVirtualRender(){}, syncLibraryChrome(){},
  renderLibraryQuickList(){ quick += 1; },
  getLibraryFilteredNovels(){ return [{ id:'novel-1' }]; },
  renderLibraryExplorer(){ explorer += 1; }
});
assert.equal(quick, 1, 'explorer view must render Recent/Favorites quick list');
assert.equal(explorer, 1);

console.log(JSON.stringify({ pass:'v664-library-resume-explorer-quick-pass', directResume:true, promptRemoved:true, explorerQuick:true }));
