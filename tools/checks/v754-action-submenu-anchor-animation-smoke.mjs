#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
const runtime=fs.readFileSync('public/scripts/rebuild/features/library-list-actions.mjs','utf8');
const sharedCss=fs.readFileSync('public/styles/ux-v749.css','utf8');
const libraryCss=fs.readFileSync('public/styles/library-page.css','utf8');
assert(!runtime.includes('--las-variant-group-shift'),'submenu must not shift the parent action sheet');
assert(runtime.includes("const rightAvailable = Math.floor(window.innerWidth - rect.right - gap - edge)"),'right-side room calculation missing');
assert(runtime.includes("const leftAvailable = Math.floor(rect.left - gap - edge)"),'left-side room calculation missing');
assert(runtime.includes("placement?.side === 'left'"),'left fallback class missing');
assert(runtime.includes("placement?.side === 'right'"),'right placement class missing');
assert(runtime.includes("void submenu.getBoundingClientRect?.()"),'enter animation must commit closed geometry before opening');
assert(runtime.includes("requestAnimationFrame(() => {\n      submenu.classList.add('open')"),'enter animation must open on next frame');
for (const css of [sharedCss,libraryCss]) {
  assert(!css.includes('--las-variant-group-shift'),'CSS must not translate the parent action sheet for submenu room');
  assert(!css.includes('#list-action-overlay.open #list-action-sheet.has-variant-side-panel{transform:'),'parent sheet open transform must remain unchanged');
  assert(css.includes('.is-side-panel.is-side-right{transform:translateX(-22px) scale(.985)'),'right submenu must emerge from sheet edge');
  assert(css.includes('.is-side-panel.is-side-left{transform:translateX(22px) scale(.985)'),'left submenu must emerge from sheet edge');
  assert(css.includes('.is-side-panel.open{opacity:1;transform:translateX(0) scale(1);pointer-events:auto}'),'submenu open transition contract missing');
  assert(css.includes('transition:transform var(--tr),opacity var(--tr)'),'submenu transition missing');
}
console.log(JSON.stringify({pass:'v754-action-submenu-anchor-animation-pass',parentAnchored:true,desktopAnimation:'edge-emerge',narrowFallback:'in-sheet'}));
