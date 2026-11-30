#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
const runtime=fs.readFileSync('public/scripts/rebuild/features/library-list-actions.mjs','utf8');
const sharedCss=fs.readFileSync('public/styles/ux-v749.css','utf8');
const libraryCss=fs.readFileSync('public/styles/library-page.css','utf8');
assert(runtime.includes("window.matchMedia?.('(min-width: 701px)')"),'desktop side-panel breakpoint missing');
assert(runtime.includes("submenu.classList.toggle('is-side-panel', sideBySide)"),'side-panel class missing');
assert(runtime.includes("if (actions) actions.hidden = !sideBySide"),'action list visibility must follow resolved side-panel placement');
assert(runtime.includes("submenu.style.left = `calc(100% + ${placement.gap}px)`"),'submenu must be positioned beside the action sheet');
for(const css of [sharedCss,libraryCss]) {
  assert(css.includes('#list-action-sheet.has-variant-side-panel{overflow:visible}'),'side overflow contract missing');
  assert(css.includes('#list-action-variant-submenu.las-submenu.is-side-panel'),'desktop side panel style missing');
  assert(css.includes('@media (max-width:700px)'),'mobile fallback missing');
}
console.log(JSON.stringify({pass:'v752-action-submenu-side-smoke-pass',desktop:'side-by-side',mobile:'in-sheet'}));
