#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(ROOT, 'public/styles/app.css'), 'utf8');
const required = [
  '.library-explorer-navigation::-webkit-scrollbar',
  '.library-explorer-nav-tree::-webkit-scrollbar',
  'scrollbar-color:color-mix(in srgb,var(--accent) 52%,var(--border)) color-mix(in srgb,var(--bg2) 86%,var(--surface))',
  'background:color-mix(in srgb,var(--accent) 52%,var(--border))',
  'background:color-mix(in srgb,var(--accent) 72%,var(--border))'
];
const missing = required.filter(token => !css.includes(token));
if (missing.length) {
  console.error(JSON.stringify({ ok:false, pass:'v696-explorer-folder-scrollbar-theme-smoke', missing }, null, 2));
  process.exit(1);
}
console.log(JSON.stringify({ ok:true, pass:'v696-explorer-folder-scrollbar-theme-smoke', themeVars:['--accent','--border','--bg2','--surface'], targets:['desktop-navigation','mobile-nav-tree'] }, null, 2));
