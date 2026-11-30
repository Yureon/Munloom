#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';

const shells = ['public/fragments/library-shell.html','public/fragments/app-shell.html'].map(file => fs.readFileSync(file,'utf8'));
for (const html of shells) {
  assert.match(html, /id="list-action-variants"[^>]*aria-controls="list-action-variant-submenu"/);
  assert.match(html, /id="list-action-variant-submenu"[^>]*role="(?:menu|group)"/);
  assert.match(html, /id="list-action-variant-back"/);
  const mainScroll = html.match(/<div class="las-actions-scroll">([\s\S]*?)<\/div>\s*<div class="las-actions-critical"/)?.[1] || '';
  assert.equal(/list-action-variant-merge/.test(mainScroll), false, 'duplicate actions must move out of the primary action list');
}
const js = fs.readFileSync('public/scripts/rebuild/features/library-list-actions.mjs','utf8');
assert.match(js, /setVariantSubmenuOpen/);
assert.match(js, /positionVariantSubmenu/);
assert.match(js, /aria-expanded/);
const css = fs.readFileSync('public/styles/library-page.css','utf8');
assert.match(css, /#list-action-variant-submenu\.las-submenu/);
assert.match(css, /scrollbar-color:color-mix\(in srgb,var\(--accent\)/);
console.log(JSON.stringify({ pass:'v724-library-action-submenu-pass', hierarchicalMenu:true, responsivePlacement:true, themedScrollbar:true }));
