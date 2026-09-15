import { createEl, escapeHtml } from '../../core/utils.mjs';
import { persistPrefs } from '../../state/app-state.mjs';
import { actionToast } from '../ui.mjs';
import { showConfirmDialog } from '../ui/dialog-prompts.mjs';

import { SHORTCUT_ACTIONS, defaultShortcuts, normalizeShortcutMap, normalizeShortcutString, normalizeKeyName } from './shortcut-model.mjs';
export { SHORTCUT_ACTIONS, defaultShortcuts, normalizeShortcutMap, normalizeShortcutString } from './shortcut-model.mjs';

export const SHORTCUT_CONFLICT_CONFIRM_PASS = 'v747-shortcut-conflict-confirm-pass';
export const SHORTCUT_RESET_CONFIRM_PASS = 'v747-shortcut-reset-confirm-pass';

export function isShortcut(app, actionId, event) {
  if (!event) return false;
  const map = normalizeShortcutMap(app?.state?.prefs?.shortcuts);
  const configured = normalizeShortcutString(map[actionId]);
  if (!configured) return false;
  return configured === shortcutFromEvent(event);
}

export function shortcutFromEvent(event) {
  if (!event) return '';
  const key = normalizeKeyName(event.key || event.code || '');
  if (!key) return '';
  const parts = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(key);
  return parts.join('+');
}

export function formatShortcut(value) {
  const normalized = normalizeShortcutString(value);
  return normalized || '미지정';
}

export function bindShortcuts(app, { applyPrefs, on, bindGlobal = true } = {}) {
  const listen = typeof on === 'function'
    ? on
    : (target, type, handler, options) => target?.addEventListener(type, handler, options);
  ensureShortcutPrefs(app);
  let recordingActionId = '';
  const rerenderShortcutList = () => renderShortcutList(app, { getRecording: () => recordingActionId, setRecording });
  const setRecording = id => {
    recordingActionId = String(id || '');
    rerenderShortcutList();
  };

  const open = () => {
    ensureShortcutPrefs(app);
    rerenderShortcutList();
    app.openLayer?.('shortcutOverlay', 'shortcutPanel');
  };
  const close = () => {
    recordingActionId = '';
    app.closeLayer?.('shortcutOverlay', 'shortcutPanel');
  };
  const reset = async event => {
    const before = cloneShortcutMap(app.state.prefs.shortcuts);
    const confirmed = await showConfirmDialog({
      title:'단축키 초기화',
      message:'현재 사용자 단축키를 기본값으로 되돌릴까요? 다른 설정은 변경하지 않습니다.',
      confirmLabel:'기본값으로 초기화',
      danger:true,
      returnFocus:event?.currentTarget || app.els.resetShortcutBtn
    });
    if (!confirmed) return;
    app.state.prefs.shortcuts = defaultShortcuts();
    persistPrefs(app.state);
    applyPrefs?.(app);
    rerenderShortcutList();
    actionToast(app, 'success', '단축키 초기화', '기본 단축키로 복원했습니다.', {
      label:'실행 취소',
      timeout:7000,
      onAction:async () => {
        app.state.prefs.shortcuts = cloneShortcutMap(before);
        persistPrefs(app.state);
        applyPrefs?.(app);
        rerenderShortcutList();
      }
    });
  };

  listen(app.els.openShortcutBtn, 'click', open);
  listen(app.els.closeShortcutBtn, 'click', close);
  listen(app.els.resetShortcutBtn, 'click', event => void reset(event));
  listen(app.els.shortcutOverlay, 'click', ev => { if (ev.target === app.els.shortcutOverlay) close(); });
  listen(app.els.shortcutPanel, 'keydown', async ev => {
    if (recordingActionId) {
      ev.preventDefault();
      ev.stopPropagation();
      if (ev.key === 'Escape') {
        recordingActionId = '';
        rerenderShortcutList();
        return;
      }
      const targetActionId = recordingActionId;
      const proposed = (ev.key === 'Backspace' || ev.key === 'Delete') ? '' : shortcutFromEvent(ev);
      if (proposed) {
        const conflictId = shortcutConflictAction(app, targetActionId, proposed);
        if (conflictId) {
          const conflict = SHORTCUT_ACTIONS.find(action => action.id === conflictId);
          const target = SHORTCUT_ACTIONS.find(action => action.id === targetActionId);
          const confirmed = await showConfirmDialog({
            title:'단축키 재할당',
            message:`${formatShortcut(proposed)}은(는) 현재 “${conflict?.label || conflictId}”에서 사용 중입니다.\n“${target?.label || targetActionId}”에 재할당하고 기존 단축키를 해제할까요?`,
            confirmLabel:'재할당',
            cancelLabel:'취소',
            returnFocus:app.els.shortcutPanel?.querySelector?.(`[data-shortcut-action="${CSS.escape(targetActionId)}"]`) || app.els.shortcutPanel
          });
          if (!confirmed) {
            recordingActionId = targetActionId;
            rerenderShortcutList();
            return;
          }
          app.state.prefs.shortcuts[conflictId] = '';
        }
      }
      setShortcut(app, targetActionId, proposed);
      recordingActionId = '';
      persistPrefs(app.state);
      applyPrefs?.(app);
      rerenderShortcutList();
      return;
    }
    if (ev.key === 'Escape') close();
  });

  if (bindGlobal) listen(window, 'keydown', ev => {
    if (recordingActionId) return;
    if (isShortcut(app, 'settingsOpen', ev) && !isEditableTarget(ev.target)) {
      ev.preventDefault();
      app.openLayer?.('settingsOverlay', 'settingsPanel');
      return;
    }
    if (isShortcut(app, 'bookmarksOpen', ev) && !isEditableTarget(ev.target)) {
      ev.preventDefault();
      app.bookmarks?.render?.();
      app.openLayer?.('bookmarkOverlay');
      return;
    }
    if (isShortcut(app, 'themeToggle', ev) && !isEditableTarget(ev.target)) {
      ev.preventDefault();
      app.state.prefs.themeMode = app.state.prefs.themeMode === 'dark' ? 'light' : 'dark';
      applyPrefs?.(app);
    }
  });
}

function ensureShortcutPrefs(app) {
  app.state.prefs.shortcuts = normalizeShortcutMap(app.state.prefs.shortcuts);
}

function renderShortcutList(app, options = {}) {
  const list = app.els.shortcutList;
  if (!list) return;
  const recording = typeof options.getRecording === 'function' ? options.getRecording() : '';
  list.innerHTML = '';
  const groups = new Map();
  SHORTCUT_ACTIONS.forEach(action => {
    if (!groups.has(action.category)) groups.set(action.category, []);
    groups.get(action.category).push(action);
  });
  groups.forEach((actions, category) => {
    list.append(createEl('div', { class: 'sc-category', text: category }));
    actions.forEach(action => {
      const key = app.state.prefs.shortcuts?.[action.id] || '';
      const button = createEl('button', {
        class: `sc-key-btn ${recording === action.id ? 'recording' : ''}`,
        type: 'button',
        safeHtml: recording === action.id ? '입력 중…' : escapeHtml(formatShortcut(key)),
        dataset: { shortcutAction: action.id }
      });
      button.addEventListener('click', () => {
        options.setRecording?.(action.id);
        window.setTimeout(() => button.focus(), 0);
      });
      list.append(createEl('div', { class: 'sc-row' }, [
        createEl('div', { class: 'sc-meta' }, [
          createEl('div', { class: 'sc-label', text: action.label }),
          createEl('div', { class: 'sc-desc', text: action.desc })
        ]),
        button
      ]));
    });
  });
}

function shortcutConflictAction(app, actionId, shortcut) {
  ensureShortcutPrefs(app);
  const normalized = normalizeShortcutString(shortcut);
  if (!normalized) return '';
  return Object.keys(app.state.prefs.shortcuts).find(key => key !== actionId && normalizeShortcutString(app.state.prefs.shortcuts[key]) === normalized) || '';
}

function setShortcut(app, actionId, shortcut) {
  ensureShortcutPrefs(app);
  app.state.prefs.shortcuts[actionId] = normalizeShortcutString(shortcut);
}

function cloneShortcutMap(value) {
  return { ...normalizeShortcutMap(value) };
}

function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}
