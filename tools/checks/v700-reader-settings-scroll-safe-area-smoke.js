#!/usr/bin/env node
'use strict';
const fs = require('fs');
const assert = require('assert');
const read = rel => fs.readFileSync(rel, 'utf8');
const shell = read('public/fragments/app-shell.html');
const appCss = read('public/styles/app.css');
const deferredCss = read('public/styles/deferred-ui.css');
const mobile = read('public/mobile.html');
const site = read('public/site.html');

assert(shell.includes('data-safe-area-immutable-black="v700"'), 'safe-area immutable black DOM marker missing');
assert(!/data-safe-area-immutable-black="v700"[^>]*\sstyle=/.test(shell), 'safe-area black lock must not require an inline style under CSP style-src-attr none');
assert(appCss.includes('v700: hard-lock Reader safe-area strip to pure black'), 'v700 safe-area CSS marker missing');
assert(appCss.includes('#safe-area-bar[data-safe-area-zone="top"][data-safe-area-immutable-black="v700"]'), 'safe-area high-specificity selector missing');
assert(appCss.includes('background-color:#000000 !important') && appCss.includes('background-image:none !important'), 'safe-area pure black/background-image lock missing');
assert(mobile.includes('data-reader-safe-area-fixed="true"') && mobile.includes('content="#000000"'), 'mobile theme-color must remain black');
assert(site.includes('data-reader-safe-area-fixed="true"') && site.includes('content="#000000"'), 'site theme-color must remain black');
assert(deferredCss.includes('v700: keep the final Reader settings card fully scrollable'), 'v700 settings scroll-tail marker missing');
assert(deferredCss.includes('.settings-panel:not(.settings-page)[data-settings-context="reader"] .sp-tab-panel.active'), 'reader active-tab scroll-tail selector missing');
assert(deferredCss.includes('padding-bottom:calc(104px + env(safe-area-inset-bottom,0px) + var(--safe-browser-bottom-extra,0px)) !important'), 'reader settings active-tab bottom tail missing');
assert(deferredCss.includes('scroll-padding-bottom:calc(104px + env(safe-area-inset-bottom,0px) + var(--safe-browser-bottom-extra,0px)) !important'), 'reader settings scroll padding guard missing');
console.log(JSON.stringify({pass:'v700-reader-settings-scroll-safe-area-smoke-pass'}));
