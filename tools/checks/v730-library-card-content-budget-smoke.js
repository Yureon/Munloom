#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const css = fs.readFileSync('public/styles/library-page.css','utf8');
const shell = fs.readFileSync('public/fragments/library-shell.html','utf8');
assert(shell.includes('<option value="compact">조밀하게</option>') && shell.includes('<option value="large">크게</option>'), 'density selector must remain available');
assert(css.includes('--library-card-body-height:224px'), 'default content budget missing');
assert(css.includes('--library-card-body-height:196px'), 'compact content budget missing');
assert(css.includes('--library-card-body-height:258px'), 'large content budget missing');
assert(css.includes('--library-card-height:calc(var(--library-cover-height) + var(--library-card-body-height))'), 'fixed card height must derive from cover + content budget');
assert(css.includes('--library-description-lines:1') && css.includes('--library-description-lines:2') && css.includes('--library-description-lines:3'), 'density-aware description line budgets missing');
assert(css.includes('--library-tag-rows:2'), 'large-card tag budget missing');
assert(css.includes('height:var(--library-card-body-height)'), 'copy region must consume a deliberate fixed content budget');
assert(!css.includes('max-height:calc(var(--library-card-height) - var(--library-cover-height))'), 'blind metadata clipping contract must be removed');
assert(css.includes('text-overflow:ellipsis'), 'metadata status rows need deliberate ellipsis');
assert(css.includes('.library-shelf-card.has-scope-remove .library-shelf-card-description'), 'mobile scope action must explicitly prioritize footer space');
console.log('v730-library-card-content-budget-smoke-pass');
