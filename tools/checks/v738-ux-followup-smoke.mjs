#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');

const theme=read('public/scripts/rebuild/features/settings/theme-editor.mjs');
for(const token of ['v738-theme-editor-dirty-apply-cancel-pass','requestThemeEditorClose','themeEditorCleanSnapshot','showConfirmDialog','showPromptDialog','themeEditorCancel']) assert(theme.includes(token),`theme dirty contract missing ${token}`);
assert(!/\b(window\.)?(confirm|prompt)\s*\(/.test(theme),'theme editor still uses native confirm/prompt');
const deferred=read('public/fragments/deferred-ui.html');
for(const token of ['theme-editor-dirty-status','theme-editor-cancel','data-theme-editor-dirty-contract="v738"']) assert(deferred.includes(token),`theme editor UI missing ${token}`);
const ui=read('public/scripts/rebuild/features/ui.mjs');
assert(ui.includes("!['customCssOverlay','themeEditorOverlay'].includes(o)"),'generic overlay close can bypass theme/custom CSS guards');
for(const token of ['v738-toast-queue-visibility-pass','toast-queue-indicator','되돌리기 ${count}개 대기','syncToastQueueIndicator']) assert(ui.includes(token),`toast queue visibility missing ${token}`);

const ownerCss=read('public/styles/owner.css');
assert(ownerCss.includes('v738 recovery coarse-pointer touch target contract'),'recovery coarse pointer marker missing');
assert(ownerCss.includes('@media (pointer:coarse)') && ownerCss.includes('min-width:44px;min-height:44px'),'recovery 44px touch target missing');

const metadata=read('public/metadata.html');
assert(metadata.includes('data-metadata-live-region-contract="v738"'),'metadata live-region marker missing');
const section=metadata.match(/<section class="metadata-work-detail"[^>]*>/)?.[0] || '';
assert(!section.includes('aria-live'),'metadata detail still has nested outer live region');
assert(metadata.includes('id="metadata-detail-status"') && metadata.includes('role="status" aria-live="polite"'),'metadata dedicated status live region missing');

for(const rel of [
  'public/scripts/rebuild/features/recovery/cache-actions.mjs',
  'public/scripts/rebuild/features/recovery/search-panel-actions.mjs',
  'public/scripts/rebuild/features/recovery/local-maintenance-actions.mjs',
  'public/scripts/rebuild/features/recovery/import-actions.mjs',
  'public/scripts/rebuild/features/bookmarks.mjs',
  'public/scripts/rebuild/features/bookmarks/read-data-modal.mjs',
  'public/scripts/rebuild/features/bookmarks/read-data-rollback.mjs'
]) {
  const src=read(rel);
  assert(src.includes('showConfirmDialog') || src.includes('showPromptDialog'),`${rel} missing themed dialog integration`);
  assert(!/\b(window\.)?(confirm|prompt)\s*\(/.test(src),`${rel} still uses native confirm/prompt`);
}

const results=read('public/scripts/rebuild/features/search/results-view.mjs');
for(const token of ['v738-search-virtual-keyboard-boundary-pass','resultKeyboardFollowAt','getSearchResultFilterSnapshot','searchVirtualKeyboardBoundaryPass']) assert(results.includes(token),`virtual search keyboard missing ${token}`);
assert(results.includes("if (ev.key === 'End') nextPos = entries.length - 1"),'End key does not target full filtered result set');

console.log(JSON.stringify({pass:'v738-ux-followup-pass',themeDirty:true,toastQueue:true,recoveryTouch:true,metadataLive:true,themedDialogs:true,virtualKeyboard:true}));
