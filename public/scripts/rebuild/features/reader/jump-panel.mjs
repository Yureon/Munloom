import { clamp, createEl } from '../../core/utils.mjs';
import { toast } from '../ui.mjs';
import { getViewportAddress } from './virtual-layout.mjs';
import { addressToDocumentRatio, estimateTotalBlocks } from './coordinates.mjs';
import { activateModalFocus } from '../ui/modal-focus-manager.mjs';

export const READER_JUMP_MODAL_FOCUS_PASS = 'v736-reader-jump-modal-focus-pass';
export const READER_JUMP_POSITION_MODE_PASS = 'v744-reader-jump-position-mode-pass';
export const READER_JUMP_INPUT_VALIDATION_PASS = 'v747-reader-jump-input-validation-pass';

export function installJumpPanel(app, { goBlock, goPercent, goEpisode } = {}) {
  const overlay = document.getElementById('chunk-jumper-overlay');
  const panel = document.getElementById('chunk-jumper-panel');
  const slider = document.getElementById('chunk-slider');
  const percentInput = document.getElementById('chunk-input');
  const cancel = document.getElementById('chunk-cancel');
  const go = document.getElementById('chunk-go');
  if (!overlay || !panel || !slider || !percentInput || !cancel || !go || typeof goBlock !== 'function' || typeof goPercent !== 'function') return;
  app.jumpPanelCleanup?.();
  const disposers = [];
  const on = (target, type, handler, options) => {
    if (!target) return;
    target.addEventListener(type, handler, options);
    disposers.push(() => target.removeEventListener(type, handler, options));
  };
  app.jumpPanelCleanup = () => { disposers.splice(0).forEach(dispose => dispose()); };

  normalizePanel(panel, percentInput);
  const blockInput = document.getElementById('block-input');
  const episodeSelect = document.getElementById('episode-jump-select');
  let blockDirty = false;
  let blockBaselineValue = '';
  let percentDirty = false;
  let percentComposing = false;
  let deactivateFocus = () => {};
  const modeHint = document.getElementById('reader-jump-mode-hint');
  const validation = document.getElementById('reader-jump-validation');
  const setMoveMode = mode => {
    if (!modeHint) return;
    modeHint.textContent = mode === 'block' ? '이동 기준: 블럭 번호' : '이동 기준: 진행률';
    modeHint.dataset.readerJumpPositionModePass = READER_JUMP_POSITION_MODE_PASS;
  };
  const setValidation = (message = '', target = null) => {
    const invalid = !!message;
    if (validation) {
      validation.textContent = message;
      validation.hidden = !invalid;
      validation.dataset.readerJumpInputValidationPass = READER_JUMP_INPUT_VALIDATION_PASS;
    }
    [percentInput, blockInput].filter(Boolean).forEach(input => {
      const ownInvalid = invalid && input === target;
      input.setAttribute('aria-invalid', ownInvalid ? 'true' : 'false');
      if (ownInvalid) input.setAttribute('aria-describedby', 'reader-jump-validation');
      else if (input.getAttribute('aria-describedby') === 'reader-jump-validation') input.removeAttribute('aria-describedby');
    });
    go.disabled = invalid;
    return !invalid;
  };
  const validatePercent = () => {
    const parsed = parsePercentValue(percentInput.value);
    if (parsed == null) return { valid:false, message:'진행률을 0~100 사이의 숫자로 입력하세요.' };
    if (parsed < 0 || parsed > 100) return { valid:false, message:'진행률은 0% 이상 100% 이하여야 합니다.' };
    return { valid:true, value:parsed };
  };
  const validateBlock = () => {
    const raw = String(blockInput?.value || '').trim();
    const totalBlocks = estimateTotalBlocks(app);
    if (!/^\d+$/.test(raw)) return { valid:false, message:'블럭 번호를 정수로 입력하세요.' };
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 1 || value > totalBlocks) return { valid:false, message:`블럭 번호는 1~${totalBlocks} 사이여야 합니다.` };
    return { valid:true, value };
  };
  const validateActiveInput = () => {
    const result = blockDirty ? validateBlock() : validatePercent();
    setValidation(result.valid ? '' : result.message, blockDirty ? blockInput : percentInput);
    return result;
  };

  const close = () => {
    deactivateFocus();
    deactivateFocus = () => {};
    overlay.classList.remove('open');
    panel.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  };
  const open = () => {
    if (!app.state.current) return toast(app, 'info', '위치 이동', '먼저 작품을 열어주세요.');
    const address = getViewportAddress(app);
    const ratio = addressToDocumentRatio(app, address);
    const totalBlocks = estimateTotalBlocks(app);
    slider.min = '0'; slider.max = '1000'; slider.step = '1'; slider.value = String(Math.round(ratio * 1000));
    percentInput.value = formatPercentValue(ratio * 100);
    syncEpisodeSelect(app, episodeSelect);
    if (blockInput) {
      blockInput.min = '1';
      blockInput.max = String(totalBlocks);
      blockInput.value = address.globalBlockIndex >= 0 ? String(Number(address.globalBlockIndex) + 1) : '';
      blockInput.placeholder = `1-${totalBlocks}`;
      blockInput.title = `현재 화 예상 전체 블럭: ${totalBlocks}`;
      blockInput.disabled = false;
      blockBaselineValue = String(blockInput.value || '');
    }
    blockDirty = false;
    setMoveMode('percent');
    percentDirty = false;
    setValidation('');
    overlay.classList.add('open'); panel.classList.add('open');
    overlay.setAttribute('aria-hidden', 'false');
    panel.dataset.readerJumpModalFocusPass = READER_JUMP_MODAL_FOCUS_PASS;
    deactivateFocus();
    deactivateFocus = activateModalFocus({
      overlay,
      dialog:panel,
      initialFocus:percentInput,
      returnFocus:app.els.navInfo,
      onRequestClose:close,
      accessibleName:'위치 이동'
    });
    requestAnimationFrame(() => percentInput.select?.());
  };
  const syncPercentFromSlider = value => {
    const ratio = clamp((Number(value) || 0) / 100, 0, 1);
    slider.value = String(Math.round(ratio * 1000));
    percentInput.value = formatPercentValue(ratio * 100);
    percentDirty = false;
    blockDirty = false;
    setMoveMode('percent');
  };
  const syncSliderFromPercentInput = () => {
    blockDirty = false;
    setMoveMode('percent');
    const result = validatePercent();
    if (!result.valid) { setValidation(result.message, percentInput); return; }
    slider.value = String(Math.round((result.value / 100) * 1000));
    setValidation('');
  };
  const normalizePercentInput = () => {
    const result = validatePercent();
    if (!result.valid) { setValidation(result.message, percentInput); return null; }
    percentInput.value = formatPercentValue(result.value);
    slider.value = String(Math.round(result.value * 10));
    percentDirty = false;
    setValidation('');
    return result.value;
  };
  const resetPositionInputsForEpisode = () => {
    slider.value = '0';
    percentInput.value = '0';
    if (blockInput) {
      blockInput.value = '1';
      blockInput.placeholder = '선택한 화 기준';
      blockInput.title = '선택한 화의 블럭 번호. 값을 바꾸면 블럭 기준으로 이동합니다.';
      blockBaselineValue = String(blockInput.value || '');
    }
    blockDirty = false;
    setMoveMode('percent');
    percentDirty = false;
    setValidation('');
  };
  on(slider, 'input', ev => { syncPercentFromSlider((Number(ev.target.value) || 0) / 10); setValidation(''); });
  on(percentInput, 'compositionstart', () => { percentComposing = true; });
  on(percentInput, 'compositionend', () => { percentComposing = false; percentDirty = true; syncSliderFromPercentInput(); });
  on(percentInput, 'input', () => {
    percentDirty = true;
    if (!percentComposing) syncSliderFromPercentInput();
  });
  on(percentInput, 'blur', () => { if (!percentComposing) normalizePercentInput(); });
  on(blockInput, 'input', () => {
    blockDirty = String(blockInput?.value || '').trim() !== String(blockBaselineValue || '').trim();
    setMoveMode(blockDirty ? 'block' : 'percent');
    validateActiveInput();
  });
  on(episodeSelect, 'change', () => {
    if (!episodeSelect || episodeSelect.disabled) return;
    resetPositionInputsForEpisode();
  });
  on(cancel, 'click', close);
  on(overlay, 'click', close);
  on(go, 'click', async () => {
    const active = validateActiveInput();
    if (!active.valid) {
      (blockDirty ? blockInput : percentInput)?.focus?.();
      return;
    }
    const blockValue = blockDirty ? active.value : null;
    const percentValue = blockDirty ? null : normalizePercentInput();
    if (!blockDirty && percentValue == null) return;
    const ratio = blockDirty ? null : percentValue / 100;
    const selectedEpisodeId = getSelectedEpisodeId(app, episodeSelect);
    const currentEpisodeId = app.state.current?.episode?.id || '';
    const episodeChanged = !!selectedEpisodeId && selectedEpisodeId !== currentEpisodeId;
    close();
    if (episodeChanged) {
      if (typeof goEpisode !== 'function') return;
      await goEpisode(selectedEpisodeId, blockDirty
        ? { globalBlockIndex:blockValue - 1, align:'start' }
        : { ratio, align:'start' });
      return;
    }
    if (blockDirty) {
      await goBlock(blockValue - 1, { align:'start' });
      return;
    }
    await goPercent(ratio, { align:'start' });
  });
  on(panel, 'keydown', ev => {
    if (ev.key === 'Enter' && ev.target?.tagName !== 'SELECT' && ev.target?.tagName !== 'BUTTON') go.click();
  });
  on(app.els.navInfo, 'click', open);
  if (app.els.navInfo) app.els.navInfo.dataset.readerJumpEntryPass = 'v736-reader-jump-button-pass';
}

function normalizePanel(panel, percentInput) {
  const title = panel.querySelector('h3');
  if (title) title.textContent = '위치 이동';
  percentInput.type = 'text';
  percentInput.inputMode = 'decimal';
  percentInput.autocomplete = 'off';
  percentInput.title = '현재 화 위치(%)';
  percentInput.setAttribute('aria-label', '현재 화 위치 퍼센트');
  let blockInput = document.getElementById('block-input');
  if (!blockInput) {
    const row = createEl('div', { class:'reader-jump-block-row' }, [
      createEl('label', { class:'reader-jump-label', for:'block-input', text:'블럭' }),
      createEl('input', { id:'block-input', type:'number', min:'1', value:'1', class:'reader-jump-block-input', title:'전체 블럭 번호' })
    ]);
    const actions = panel.querySelector('div:last-child');
    panel.insertBefore(row, actions || null);
    blockInput = row.querySelector('#block-input');
  }
  const firstRow = percentInput.closest('div');
  if (firstRow && !firstRow.querySelector('.reader-jump-percent-label')) {
    firstRow.prepend(createEl('span', { class:'reader-jump-percent-label', text:'%' }));
  }
  if (!panel.querySelector('#reader-jump-mode-hint')) {
    const hint = createEl('div', { id:'reader-jump-mode-hint', class:'reader-jump-mode-hint', role:'status', 'aria-live':'polite', text:'이동 기준: 진행률' });
    const actions = panel.querySelector('div:last-child');
    panel.insertBefore(hint, actions || null);
  }
  if (!panel.querySelector('#reader-jump-validation')) {
    const validation = createEl('div', { id:'reader-jump-validation', class:'reader-jump-validation', role:'alert', hidden:'hidden', text:'' });
    const actions = panel.querySelector('div:last-child');
    panel.insertBefore(validation, actions || null);
  }
  let episodeSelect = document.getElementById('episode-jump-select');
  if (!episodeSelect) {
    const row = createEl('div', { class:'reader-jump-block-row reader-jump-episode-row' }, [
      createEl('label', { class:'reader-jump-label', for:'episode-jump-select', text:'화' }),
      createEl('select', { id:'episode-jump-select', class:'reader-jump-block-input reader-jump-episode-select', title:'이동할 화 선택' })
    ]);
    const percentRow = panel.querySelector('.reader-jump-percent-row') || percentInput.closest('div');
    panel.insertBefore(row, percentRow || panel.firstChild?.nextSibling || null);
    episodeSelect = row.querySelector('#episode-jump-select');
  }
}

function parsePercentValue(rawValue) {
  const raw = String(rawValue ?? '').trim().replace(',', '.');
  if (!raw || raw === '.' || raw === '+' || raw === '-') return null;
  if (!/^(?:\d{0,3})(?:\.\d*)?$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function formatPercentValue(value) {
  const normalized = clamp(Number(value) || 0, 0, 100);
  if (Number.isInteger(normalized)) return String(normalized);
  return normalized.toFixed(1).replace(/\.0$/, '');
}

function syncEpisodeSelect(app, select) {
  if (!select) return;
  const current = app?.state?.current || null;
  const episodes = Array.isArray(current?.novel?.episodes) ? current.novel.episodes : [];
  const isMulti = !!current?.episode && episodes.length > 0;
  select.disabled = !isMulti;
  select.innerHTML = '';
  if (!isMulti) {
    select.append(createEl('option', { value:'', text:'단일 파일' }));
    return;
  }
  episodes.forEach((episode, index) => {
    const title = formatEpisodeJumpTitle(episode, index);
    const option = createEl('option', { value:String(episode?.id || ''), text:title });
    if (episode?.id === current.episode?.id) option.selected = true;
    select.append(option);
  });
}

function getSelectedEpisodeId(app, select) {
  if (!select || select.disabled) return app?.state?.current?.episode?.id || '';
  return String(select.value || '').trim();
}


function formatEpisodeJumpTitle(episode, index = 0) {
  const rawTitle = String(episode?.title || episode?.filename || '').trim();
  const title = rawTitle || `제 ${Number(index) + 1}화`;
  return /^\d+$/.test(title) ? `${title}화` : title;
}
