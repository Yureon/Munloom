import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// 1) Keep success/info compact, but let long errors expose readable detail and a
//    copyable full message instead of the historical one-line height lock.
const ui = read('public/scripts/rebuild/features/ui.mjs');
const appCss = read('public/styles/app.css');
assert(ui.includes("export const ERROR_TOAST_DETAIL_PASS = 'v766-error-toast-detail-pass'"));
assert(ui.includes("class:'toast-detail-btn'"));
assert(ui.includes("text:'자세히'"));
assert(ui.includes("title:'오류 상세 · 복사'"));
assert(ui.includes('showCopyDialog'));
assert(appCss.includes('#toast-wrap .toast[data-pill-toast-compact-pass="v464-pill-toast-fullscreen-height-lock-pass"]'), 'compact success/info contract must remain');
assert(appCss.includes('#toast-wrap .toast.toast-error:not(.toast-actionable)[data-error-toast-detail-pass="v766-error-toast-detail-pass"]'));
assert(appCss.includes('-webkit-line-clamp:4!important'));
assert(appCss.includes('max-height:5.8em!important'));

// 2) Every deferred settings toggle needs an explicit accessible name. On a
//    coarse pointer, enlarge the label hit target without visually inflating the
//    44x24 track itself.
const deferred = read('public/fragments/deferred-ui.html');
const checkboxTags = [...deferred.matchAll(/<label class="toggle">\s*(<input\b[^>]*type="checkbox"[^>]*>)/g)].map(match => match[1]);
assert.equal(checkboxTags.length, 30, 'unexpected settings toggle inventory');
for (const tag of checkboxTags) assert(/\baria-label="[^"]+"/.test(tag), `toggle missing aria-label: ${tag}`);
assert(/@media\(max-width:760px\),\(pointer:coarse\)\{[\s\S]*?\.toggle\{width:44px;height:44px\}[\s\S]*?\.toggle-track\{inset:10px 0\}/.test(appCss));

// 3) Reader bottom controls must meet the 44px mobile touch target contract.
assert(/body\[data-client-profile="mobile"\] \.nav-btn,[\s\S]*?body\[data-client-profile="mobile"\] \.nav-info\{min-height:44px\}/.test(appCss));

// 4) Common mobile/coarse dialogs use the dynamic viewport and respect the top
//    safe area instead of the layout viewport's static vh height.
for (const rel of ['public/styles/library-page.css','public/styles/metadata-page.css','public/styles/admin-users.css']) {
  const css = read(rel);
  assert(css.includes('max-height:calc(100dvh - max(12px,env(safe-area-inset-top,0px)))'), `${rel}: mobile dialog must use dynamic viewport`);
  assert(!/@media\(max-width:640px\),\(pointer:coarse\)\{[^}]*\.ui-dialog-panel\{[^}]*max-height:88vh/.test(css), `${rel}: stale mobile 88vh dialog contract`);
}
const libraryCss = read('public/styles/library-core.css');
assert(libraryCss.includes('.user-tag-dialog{width:100%;max-height:calc(100dvh - max(12px,env(safe-area-inset-top,0px)))'));
assert(appCss.includes('max-height:calc(100dvh - max(18px,env(safe-area-inset-top,0px)) - max(18px,env(safe-area-inset-bottom,0px)))'));

// 5) The later profile-specific mobile rule must not shrink library view/scope
//    tabs back below the 44px target restored by the general mobile rule.
assert(/body\[data-client-profile="library"\] \.library-view-tab,\s*\n\s*body\[data-client-profile="library"\] \.library-scope-tab\{min-height:44px\}/.test(libraryCss));
assert(!/body\[data-client-profile="library"\] \.library-view-tab,\s*\n\s*body\[data-client-profile="library"\] \.library-scope-tab\{min-height:40px\}/.test(libraryCss));

console.log(JSON.stringify({ pass:'v766-mobile-feedback-accessibility-pass', toggles:checkboxTags.length, facets:5 }));
