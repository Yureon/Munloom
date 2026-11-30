#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const deferred = read('public/fragments/deferred-ui.html');
const appearance = read('public/scripts/rebuild/features/settings/appearance.mjs');
const state = read('public/scripts/rebuild/state/app-state.mjs');
const themeEditor = read('public/scripts/rebuild/features/settings/theme-editor.mjs');
const main = read('public/scripts/rebuild/main.mjs');
const shell = read('public/fragments/app-shell.html');
const elements = read('public/scripts/rebuild/features/ui/elements.mjs');
const css = read('public/styles/app.css');

const ranges = [
  ['ui-fs-slider', 'min="12" max="22"'],
  ['lh-slider', 'min="1.2" max="3.5"'],
  ['lw-slider', 'min="320" max="1400"'],
  ['pad-h-slider', 'min="0" max="120"'],
  ['pad-v-slider', 'min="0" max="160"'],
  ['brightness-range', 'min="50" max="130"']
];
for (const [id, range] of ranges) {
  const at = deferred.indexOf(`id="${id}"`);
  assert(at >= 0, `${id} missing`);
  assert(deferred.slice(at - 100, at + 220).includes(range), `${id} UI/runtime range mismatch`);
}
assert(deferred.includes('data-lw="700">보통</button>'), 'normal reader width preset must match the 700px default');
assert(deferred.includes('id="lw-slider" min="320" max="1400" step="20" value="700"'), 'reader width slider default must match state default');

const themeAt = appearance.indexOf('if (p.themeColors) applyThemeColors(p.themeColors);');
const readerBgAt = appearance.indexOf("if (p.readerBg) document.documentElement.style.setProperty('--reader-bg', p.readerBg);");
assert(themeAt >= 0 && readerBgAt > themeAt, 'explicit Reader colors must be applied after the base theme');
assert(appearance.includes("content.style.setProperty('--viewer-preview-pad-h'"), 'viewer preview horizontal margin wiring missing');
assert(appearance.includes("content.style.setProperty('--viewer-preview-pad-v'"), 'viewer preview vertical margin wiring missing');
assert(state.includes("if (!Object.prototype.hasOwnProperty.call(incoming, 'readerBg'))"), 'reload must preserve explicit Reader background');
assert(state.includes("if (!Object.prototype.hasOwnProperty.call(incoming, 'readerText'))"), 'reload must preserve explicit Reader text');
assert(themeEditor.includes("readerBg: prefs.readerBg || prefs.themeColors?.readerBg || ''"), 'theme sync must include effective Reader background');
assert(themeEditor.includes("readerText: prefs.readerText || prefs.themeColors?.readerText || ''"), 'theme sync must include effective Reader text');

for (const marker of ['data-settings-contexts="library reader"', 'id="viewer-panel"', 'id="func-panel"']) {
  assert(deferred.includes(marker), `shared library/reader settings contract missing: ${marker}`);
}

assert(!main.includes('continue-reading-prompt.mjs'), 'library-origin reader open must not invoke a resume prompt');
assert(!shell.includes('id="continue-reading-bar"'), 'continue-reading UI must be removed');
assert(!elements.includes("'continue-reading-bar'"), 'continue-reading element mapping must be removed');
assert(!css.includes('#continue-reading-bar'), 'continue-reading styles must be removed');
assert(!fs.existsSync(path.join(root, 'public/scripts/rebuild/features/reader/continue-reading-prompt.mjs')), 'dead continue-reading module must be removed');

console.log(JSON.stringify({
  pass:'v691-settings-wiring-resume-smoke-pass',
  ranges:ranges.length,
  readerColorAuthority:true,
  previewMargins:true,
  sharedContexts:true,
  continuePromptRemoved:true
}));
