import { createEl } from '../core/utils.mjs';
import { activateModalFocus } from './ui/modal-focus-manager.mjs';

export const LIBRARY_VARIANT_REPRESENTATIVE_DIALOG_PASS = 'v693-library-variant-representative-dialog-pass';
export const LIBRARY_VARIANT_REPRESENTATIVE_FOCUS_PASS = 'v734-library-variant-representative-focus-pass';
export const LIBRARY_VARIANT_REPRESENTATIVE_RADIO_PASS = 'v747-library-variant-native-radio-pass';

function relationLabel(value) {
  const key = String(value || '');
  if (key === 'canonical') return '현재 대표';
  if (key === 'duplicate-copy') return '중복본';
  if (key === 'superseded') return '이전 판본';
  if (key === 'alternate-edition') return '다른 판본';
  return '중복 후보';
}

function variantSubtitle(item = {}) {
  const path = String(item.relativePath || '').trim();
  const category = String(item.categoryPath || '').trim();
  const fileName = String(item.fileName || '').trim();
  return path || [category, fileName].filter(Boolean).join(' › ') || fileName || String(item.id || '');
}

function sortedVariants(novel = {}) {
  const currentId = String(novel.id || '');
  return (Array.isArray(novel.variants) ? novel.variants : [])
    .filter(item => item && item.id)
    .slice()
    .sort((left, right) => {
      const currentDelta = Number(String(right.id || '') === currentId) - Number(String(left.id || '') === currentId);
      if (currentDelta) return currentDelta;
      return String(left.title || left.fileName || left.id).localeCompare(String(right.title || right.fileName || right.id), 'ko', { numeric:true, sensitivity:'base' });
    });
}

export function openLibraryVariantRepresentativeDialog(app, novel, deps = {}) {
  const variants = sortedVariants(novel);
  if (!novel?.isVariantGroup || variants.length < 2) return Promise.resolve(null);
  const api = app?.api;
  if (!api || typeof api.setNovelVariantRepresentative !== 'function') {
    deps.toast?.(app, 'error', '대표작 설정', '대표작 설정 API가 연결되지 않았습니다.');
    return Promise.resolve(null);
  }

  const currentId = String(novel.id || '');
  const manualId = String(novel.variantManualRepresentativeId || '');
  let selectedId = currentId;
  let busy = false;
  let settled = false;
  let returnFocus = deps.returnFocus?.() || document.activeElement;

  const status = createEl('div', { class:'library-variant-representative-status', role:'status', 'aria-live':'polite', text:manualId ? '수동으로 지정한 대표작이 적용 중입니다.' : '현재 대표작은 품질 기준으로 자동 선정되었습니다.' });
  const list = createEl('div', { class:'library-variant-representative-list', role:'radiogroup', 'aria-label':'대표작 후보', dataset:{ libraryVariantRepresentativeRadioPass:LIBRARY_VARIANT_REPRESENTATIVE_RADIO_PASS } });

  const rows = new Map();
  const syncRows = () => {
    for (const [id, row] of rows) {
      const selected = id === selectedId;
      row.classList.toggle('selected', selected);
      const input = row.querySelector('input[type="radio"]');
      if (input) input.checked = selected;
    }
  };

  variants.forEach(item => {
    const id = String(item.id || '');
    const selected = id === selectedId;
    const row = createEl('label', {
      class:`library-variant-representative-row${selected ? ' selected' : ''}`,
      dataset:{ variantRepresentativeId:id }
    }, [
      createEl('input', { type:'radio', name:'library-variant-representative', value:id, checked:selected ? 'checked' : null, 'aria-label':String(item.title || item.fileName || id) }),
      createEl('span', { class:'library-variant-representative-copy' }, [
        createEl('span', { class:'library-variant-representative-title', text:String(item.title || item.fileName || id) }),
        createEl('span', { class:'library-variant-representative-path', text:variantSubtitle(item), title:variantSubtitle(item) }),
        createEl('span', { class:'library-variant-representative-meta' }, [
          createEl('span', { text:relationLabel(item.relation) }),
          item.author ? createEl('span', { text:String(item.author) }) : null,
          id === manualId ? createEl('strong', { text:'수동 지정' }) : null
        ])
      ]),
      id === currentId ? createEl('span', { class:'library-variant-representative-current', text:'현재' }) : null
    ]);
    const choose = () => { if (!busy) { selectedId = id; syncRows(); } };
    row.addEventListener('click', choose);
    rows.set(id, row);
    list.append(row);
  });

  const closeButton = createEl('button', { class:'library-variant-representative-close', type:'button', 'aria-label':'닫기', text:'×' });
  const autoButton = createEl('button', { class:'library-variant-representative-button secondary', type:'button', text:'자동 선정으로 되돌리기', disabled:manualId ? null : 'disabled' });
  const cancelButton = createEl('button', { class:'library-variant-representative-button secondary', type:'button', text:'취소' });
  const saveButton = createEl('button', { class:'library-variant-representative-button primary', type:'button', text:'대표작으로 설정' });

  const dialog = createEl('section', {
    class:'library-variant-representative-dialog',
    role:'dialog',
    'aria-modal':'true',
    'aria-labelledby':'library-variant-representative-title',
    dataset:{ libraryVariantRepresentativeDialogPass:LIBRARY_VARIANT_REPRESENTATIVE_DIALOG_PASS }
  }, [
    createEl('header', { class:'library-variant-representative-header' }, [
      createEl('div', {}, [
        createEl('h2', { id:'library-variant-representative-title', text:'중복 묶음 대표작 선택' }),
        createEl('p', { text:`카드형 서재에서 이 묶음을 대표할 파일을 선택합니다. 트리·탐색기형의 실제 파일 구조는 변경하지 않습니다.` })
      ]),
      closeButton
    ]),
    status,
    list,
    createEl('footer', { class:'library-variant-representative-actions' }, [autoButton, cancelButton, saveButton])
  ]);
  const overlay = createEl('div', { class:'library-variant-representative-overlay' }, dialog);
  document.body.append(overlay);
  let deactivateFocus = () => {};

  return new Promise(resolve => {
    const finish = value => {
      if (settled) return;
      settled = true;
      deactivateFocus();
      overlay.remove();
      try { returnFocus?.focus?.({ preventScroll:true }); } catch {}
      resolve(value);
    };
    const setBusy = value => {
      busy = !!value;
      saveButton.disabled = busy;
      cancelButton.disabled = busy;
      closeButton.disabled = busy;
      autoButton.disabled = busy || !manualId;
      for (const row of rows.values()) row.classList.toggle('busy', busy);
    };
    const reload = async source => {
      app.state.libraryShelfFacetsLoaded = false;
      await app.library?.loadShelf?.({ reset:true, preserveScroll:true, preserveLoadedWindow:true, source });
    };
    const applyRepresentative = async representativeId => {
      setBusy(true);
      status.classList.remove('error');
      status.textContent = representativeId ? '대표작 설정을 저장하는 중…' : '자동 선정으로 되돌리는 중…';
      try {
        const result = await api.setNovelVariantRepresentative(currentId, representativeId);
        await reload(representativeId ? 'variant-representative-updated' : 'variant-representative-auto');
        deps.toast?.(app, 'success', '대표작 설정', representativeId ? '선택한 파일을 카드형 서재의 대표작으로 설정했습니다.' : '대표작을 자동 선정으로 되돌렸습니다.');
        finish(result || true);
      } catch (error) {
        setBusy(false);
        status.classList.add('error');
        status.textContent = error?.message || '대표작 설정을 저장하지 못했습니다.';
      }
    };

    closeButton.addEventListener('click', () => { if (!busy) finish(null); });
    cancelButton.addEventListener('click', () => { if (!busy) finish(null); });
    saveButton.addEventListener('click', () => { if (!busy && selectedId) void applyRepresentative(selectedId); });
    autoButton.addEventListener('click', () => { if (!busy && manualId) void applyRepresentative(''); });
    overlay.addEventListener('click', event => { if (event.target === overlay && !busy) finish(null); });
    deactivateFocus = activateModalFocus({
      overlay, dialog, initialFocus:() => dialog.querySelector('.library-variant-representative-row.selected input[type="radio"]') || closeButton,
      returnFocus, onRequestClose:() => { if (!busy) finish(null); }, accessibleName:'중복 묶음 대표작 선택'
    });
  });
}
