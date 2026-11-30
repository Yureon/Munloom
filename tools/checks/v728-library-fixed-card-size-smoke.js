#!/usr/bin/env node
const assert = require('assert');
const fs = require('fs');
const css = fs.readFileSync('public/styles/library-page.css','utf8');
const appCss = fs.readFileSync('public/styles/app.css','utf8');
const shell = fs.readFileSync('public/fragments/library-shell.html','utf8');
const runtime = fs.readFileSync('public/scripts/rebuild/features/library-shelf-runtime.mjs','utf8');
assert(css.includes('--library-fixed-card-width:206px'), 'desktop fixed card width missing');
assert(css.includes('--library-fixed-card-height:392px'), 'desktop fixed card height missing');
assert(css.includes('grid-template-columns:repeat(auto-fill,var(--library-fixed-card-width))'), 'fixed card grid contract missing');
assert(css.includes('--library-fixed-card-height:132px'), 'narrow fixed horizontal card height missing');
assert(!appCss.includes('data-library-density="compact"] .library-shelf-grid'), 'legacy compact sizing must not change card geometry');
assert(!appCss.includes('data-library-density="large"] .library-shelf-grid'), 'legacy large sizing must not change card geometry');
assert(shell.includes('class="library-filter-section library-density-section" hidden aria-hidden="true"'), 'legacy card-size setting must be hidden');
assert(shell.includes('id="library-density-select"') && shell.includes('disabled'), 'legacy density control must not be interactive');
assert(runtime.includes("document.body.dataset.libraryDensity = 'fixed'"), 'runtime must expose fixed density contract');
console.log('v728-library-fixed-card-size-smoke-pass');
