#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

(async () => {
  const storageSource = read('public/scripts/rebuild/core/storage.mjs');
  const stateSource = read('public/scripts/rebuild/state/app-state.mjs');
  const filterSource = read('public/scripts/rebuild/features/library-shelf-filters.mjs');
  const shelfSource = read('public/scripts/rebuild/features/library-shelf-runtime.mjs');
  const uiSource = read('public/scripts/rebuild/features/ui.mjs');
  const metadataPageSource = read('public/scripts/rebuild/metadata-page.mjs');
  const libraryMetadataSource = read('public/scripts/rebuild/features/library-metadata-runtime.mjs');
  const scrollSource = read('public/scripts/scroll-to-top.js');
  const autofillSource = read('public/scripts/non-auth-autofill-guard.js');

  assert(storageSource.includes('export function saveLocalIfChanged(key, value)'));
  assert(storageSource.includes('if (localStorage.getItem(storageKey) === serialized) return false;'));
  assert(stateSource.includes("saveLocalIfChanged('libraryViewMode'"));
  assert(stateSource.includes("saveLocalIfChanged('libraryShelfFilters'"));

  const data = new Map();
  let writes = 0;
  global.localStorage = {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { writes += 1; data.set(String(key), String(value)); },
    removeItem(key) { data.delete(String(key)); },
    key(index) { return Array.from(data.keys())[index] ?? null; },
    get length() { return data.size; }
  };
  const storage = await import(pathToFileURL(path.join(root, 'public/scripts/rebuild/core/storage.mjs')).href + `?v703=${Date.now()}`);
  storage.setStorageScope('v703-smoke');
  assert.equal(storage.saveLocalIfChanged('same', { a:1, b:[2,3] }), true);
  assert.equal(storage.saveLocalIfChanged('same', { a:1, b:[2,3] }), false);
  assert.equal(storage.saveLocalIfChanged('same', { a:2, b:[2,3] }), true);
  assert.equal(writes, 2, 'unchanged localStorage payload must not be rewritten');
  delete global.localStorage;

  assert(filterSource.includes('export function syncLibraryShelfFilterUi(app, options = {})'));
  assert(filterSource.includes('const renderDetails = options.details !== false;'));
  assert(filterSource.includes('if (renderDetails) {'));
  assert(shelfSource.includes('syncLibraryShelfFilterUi(app, { details:!!app.els.libraryFilterPopover?.open })'));
  assert(/if \(!open\) \{[\s\S]*?clearMobileSheetDraft\(\);[\s\S]*?return;[\s\S]*?\}/.test(filterSource));
  assert(filterSource.includes("syncLibraryShelfFilterUi(app, isMobileSheet() ? { filters:app.state.libraryShelfFilterDraft, details:true, draft:true } : {});"));
  assert(filterSource.includes('app.state.libraryShelfSortDraft = app.state.libraryShelfSort;') && filterSource.includes('app.state.libraryShelfDensityDraft = app.state.libraryShelfDensity;'));

  assert(uiSource.includes('const hasClockTargets = !!(app.els.safeClock || app.els.safeProgress || app.els.toolbarNetworkMode);'));
  assert(uiSource.includes('const stopClock = hasClockTargets ? startClock(app) : null;'));

  assert(metadataPageSource.includes('function waitForJobPollVisible(serial)'));
  assert(metadataPageSource.includes('if (!await waitForJobPollVisible(serial)) return;'));
  assert(metadataPageSource.includes("document.addEventListener('visibilitychange', onVisibility)"));
  assert(libraryMetadataSource.includes('function waitForMetadataPollVisible(controller)'));
  assert(libraryMetadataSource.includes('if (!await waitForMetadataPollVisible(controller)) return null;'));
  assert(libraryMetadataSource.includes('controller.pollVisibilityCancel?.();'));

  assert(scrollSource.includes("var MUTATION_FILTER_PASS = 'v703-scroll-to-top-mutation-filter-pass';"));
  assert(scrollSource.includes('function mutationRecordsMayAffectRoots(records)'));
  assert(scrollSource.includes('if (!mutationRecordsMayAffectRoots(records || [])) return;'));
  assert(autofillSource.includes("var OBSERVER_FILTER_PASS = 'v703-autofill-observer-filter-pass';"));
  assert(autofillSource.includes('function treeMayContainGuardTargets(root)'));
  assert(autofillSource.includes('compactMutationRoots(added).forEach(function (node) { guardTree(node); });'));

  console.log(JSON.stringify({
    pass:'v703-conservative-runtime-optimization-smoke-pass',
    unchangedStorageWrites:2,
    filterDetailsClosedDeferred:true,
    libraryClockTargetGuard:true,
    metadataHiddenPollingPaused:true,
    mutationObserversFiltered:true
  }));
})().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
