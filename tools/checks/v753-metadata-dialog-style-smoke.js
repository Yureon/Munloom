#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const html = read('public/metadata.html');
const page = read('public/scripts/rebuild/metadata-page.mjs');
const css = read('public/styles/metadata-page.css');
assert(/href=["']\/styles\/metadata-page\.css/.test(html), 'metadata.html must load metadata-page.css');
assert(/showConfirmDialog/.test(page), 'metadata page must use shared confirmation dialog');
assert(/action === 'apply-candidate'[\s\S]{0,1400}showConfirmDialog/.test(page), 'candidate replacement must use confirmation dialog');
assert(/action === 'delete-candidate'[\s\S]{0,900}showConfirmDialog/.test(page), 'candidate deletion must use confirmation dialog');
for (const selector of ['.ui-dialog-overlay', '.ui-dialog-panel', '.ui-dialog-title', '.ui-dialog-message', '.ui-dialog-actions', '.ui-dialog-btn', '.ui-dialog-btn.primary.danger']) {
  assert(css.includes(selector), `metadata page CSS missing ${selector}`);
}
assert(/@media\(max-width:640px\),\(pointer:coarse\)/.test(css), 'metadata dialog mobile layout missing');
assert(/z-index:2147482500/.test(css), 'metadata dialog must stay above metadata workspace');
console.log(JSON.stringify({ ok:true, pass:'v753-metadata-dialog-style-pass', checks:10 }, null, 2));
