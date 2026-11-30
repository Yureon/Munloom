#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(root, 'public/styles/deferred-ui.css'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public/fragments/deferred-ui.html'), 'utf8');

assert(html.includes('id="font-modal-body"'), 'font modal body missing');
assert(html.includes('id="shared-font-btns"'), 'account font list missing');
assert(css.includes('v717-font-modal-scrollbar-overflow-pass'), 'v717 font modal marker missing');
assert(css.includes('scrollbar-color:color-mix(in srgb,var(--accent2) 68%,var(--text3)) color-mix(in srgb,var(--bg2) 88%,transparent)'), 'font modal scrollbar must use theme variables');
assert(css.includes('#font-modal-body > .fmp::-webkit-scrollbar-thumb'), 'font panel webkit scrollbar thumb theme missing');
assert(css.includes('overflow-x:hidden'), 'font modal must suppress horizontal scroll');
assert(css.includes('#shared-font-btns,'), 'account font list overflow guard missing');
assert(css.includes('.font-choice-card{\n  overflow:hidden;'), 'font card overflow containment missing');
assert(css.includes('.font-upload-btn{\n  max-width:100%;'), 'font upload button width guard missing');
assert(css.includes('@media (max-width:720px){\n  #font-modal-body{\n    overflow-y:auto;\n    overflow-x:hidden;'), 'mobile font modal body must remain vertical-only scroll');

console.log(JSON.stringify({
  pass:'v717-font-modal-scroll-ui-pass',
  themedScrollbar:true,
  horizontalOverflowBlocked:true,
  accountFontWidthContained:true
}));
