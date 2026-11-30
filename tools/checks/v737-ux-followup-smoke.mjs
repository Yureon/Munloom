#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');

const filters=read('public/scripts/rebuild/features/library-shelf-filters.mjs');
for(const token of ['v737-library-facet-request-consistency-pass','requestController?.abort','controller.signal','library-facet-browser-status','library-facet-retry','최대 ${FACET_RENDER_MAX}개까지 표시']) assert(filters.includes(token),`facet consistency missing ${token}`);
assert(filters.includes('browser.requestSerial = Math.max(0, Number(browser.requestSerial) || 0) + 1'),'facet input must invalidate in-flight request immediately');

const cssEditor=read('public/scripts/rebuild/features/settings/custom-css.mjs');
for(const token of ['v737-custom-css-dirty-guard-pass','customCssCleanSnapshots','confirmCustomCssDiscard','저장되지 않은 변경 있음','showConfirmDialog']) assert(cssEditor.includes(token),`custom CSS dirty guard missing ${token}`);
assert(!cssEditor.includes("if (!confirm(scope === 'shared'"),'custom CSS reset still uses native confirm');

const tree=read('public/scripts/rebuild/features/library-tree-renderer.mjs');
const delegation=read('public/scripts/rebuild/features/library-event-delegation.mjs');
for(const token of ["class:'library-row-open-btn novel-open-btn'", "class:'library-row-open-btn episode-open-btn'", 'libraryOpenNovel', 'libraryOpenEpisode']) assert(tree.includes(token),`tree explicit keyboard target missing ${token}`);
for(const token of ['v737-library-keyboard-activation-pass','v737-library-explorer-tree-keyboard-pass','library-row-open-btn', "['ArrowDown','ArrowUp','Home','End','ArrowRight','ArrowLeft']"]) assert(delegation.includes(token),`library keyboard behavior missing ${token}`);
const explorer=read('public/scripts/rebuild/features/library-explorer-renderer.mjs');
assert(explorer.includes("role:'tree'") && explorer.includes("role:'treeitem'"),'explorer tree semantics missing');

const search=read('public/scripts/rebuild/features/search.mjs');
assert(search.includes("SEARCH_RESULTS_SELECTION_ONLY_PASS = 'v737-search-results-selection-only-pass'"),'search selection-only marker missing');
assert(!search.includes('await jumpToResult(app, 0);'),'search still auto-jumps on run');
const results=read('public/scripts/rebuild/features/search/results-view.mjs');
assert(results.includes("tabindex:idx === app.state.search.activeIndex ? '0' : '-1'") && results.includes('v737-search-roving-keyboard-pass'),'search roving keyboard missing');

const appShell=read('public/fragments/app-shell.html');
assert(appShell.includes('id="empty-library-open"') && appShell.includes('읽을 작품을 선택하세요'),'reader empty recovery CTA missing');
assert(appShell.includes('id="chunk-loading" hidden aria-hidden="true" role="status" aria-live="polite"'),'chunk loading static a11y missing');
const readerDom=read('public/scripts/rebuild/features/reader/dom-actions.mjs');
assert(readerDom.includes("v737-chunk-loading-a11y-pass") && readerDom.includes("aria-hidden', visible ? 'false' : 'true'"),'chunk loading runtime a11y missing');
const appCss=read('public/styles/app.css');
assert(appCss.includes('body[data-client-profile="mobile"] #offline-ready-btn{display:inline-flex!important;}'),'mobile offline entry still hidden');

const deferred=read('public/fragments/deferred-ui.html');
assert(deferred.includes('id="nsearch-status" class="nsearch-status-line" role="status" aria-live="polite"'),'search status live region missing');
const readData=read('public/scripts/rebuild/features/bookmarks/read-data-modal.mjs');
for(const token of ['v737-read-data-tab-keyboard-pass',"role:'tab'","setAttribute('role','tabpanel')","`rdm-tab-${tab}`"]) assert(readData.includes(token),`read-data keyboard contract missing ${token}`);
const metadata=read('public/scripts/rebuild/metadata-page.mjs');
for(const token of ['v737-metadata-work-auto-load-pass','METADATA_WORK_AUTO_LOAD_COOLDOWN_MS','remaining > 320',"addEventListener('scroll'"]) assert(metadata.includes(token),`metadata auto load missing ${token}`);

console.log(JSON.stringify({pass:'v737-ux-followup-pass',facetRace:true,cssDirtyGuard:true,libraryKeyboard:true,searchSelectionOnly:true,readerA11y:true,readDataTabs:true,metadataAutoLoad:true}));
