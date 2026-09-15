import { createEl } from '../core/utils.mjs';
import { putSharedPatch } from './sync/shared-state-write.mjs';

export const LIBRARY_SEARCH_HISTORY_PASS = 'v751-library-search-history-individual-delete-pass';
const MAX_HISTORY = 100;

function normalizedHistory(app) {
  const source = Array.isArray(app?.state?.shared?.searchHistory) ? app.state.shared.searchHistory : [];
  return source.map(value => String(value || '').trim()).filter(Boolean).slice(0, MAX_HISTORY);
}

async function persistHistory(app, history) {
  const next = history.slice(0, MAX_HISTORY);
  app.state.shared = { ...(app.state.shared || {}), searchHistory:next };
  try { await putSharedPatch(app, { searchHistory:next }); } catch {}
}

export function installLibrarySearchHistory(app, on, { renderFilteredLibrary } = {}) {
  const input = app?.els?.search;
  const box = app?.els?.searchHistoryBox || document.getElementById('search-history-box');
  if (!input || !box) return;
  box.dataset.librarySearchHistoryPass = LIBRARY_SEARCH_HISTORY_PASS;
  const close = () => { box.hidden = true; };
  const applyQuery = value => {
    const query = String(value || '').trim();
    input.value = query;
    app.state.libraryFilter = query;
    close();
    if (typeof renderFilteredLibrary === 'function') renderFilteredLibrary();
  };
  const render = () => {
    const history = normalizedHistory(app);
    box.replaceChildren();
    if (!history.length) { box.hidden = true; return; }
    const list = createEl('div', { class:'search-history-list', role:'list', 'aria-label':'최근 검색' });
    history.slice(0, 12).forEach(value => list.append(createEl('div', { class:'search-history-item', role:'listitem' }, [
      createEl('button', { class:'search-history-chip', type:'button', text:value, dataset:{ searchHistoryValue:value } }),
      createEl('button', { class:'search-history-delete', type:'button', text:'×', title:`${value} 기록 삭제`, 'aria-label':`${value} 검색 기록 삭제`, dataset:{ searchHistoryDelete:value } })
    ])));
    box.append(createEl('div', { class:'search-history-head' }, [
      createEl('strong', { text:'최근 검색' }),
      createEl('button', { class:'search-history-clear', type:'button', text:'전체 삭제', dataset:{ searchHistoryClear:'1' } })
    ]), list);
    box.hidden = false;
  };
  const record = () => {
    const query = String(input.value || '').trim();
    if (!query) return;
    const history = [query, ...normalizedHistory(app).filter(item => item !== query)].slice(0, MAX_HISTORY);
    void persistHistory(app, history);
  };
  on(input, 'focus', render);
  on(input, 'keydown', event => {
    if (event.key === 'Enter') { record(); close(); }
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowDown' && !box.hidden) {
      const first = box.querySelector('.search-history-chip');
      if (first) { event.preventDefault(); first.focus(); }
    }
  });
  on(box, 'click', event => {
    const remove = event.target?.closest?.('[data-search-history-delete]');
    if (remove) {
      const value = String(remove.dataset.searchHistoryDelete || '');
      const next = normalizedHistory(app).filter(item => item !== value);
      void persistHistory(app, next).then(() => { if (next.length) render(); else close(); });
      return;
    }
    const chip = event.target?.closest?.('[data-search-history-value]');
    if (chip) { applyQuery(chip.dataset.searchHistoryValue); return; }
    if (event.target?.closest?.('[data-search-history-clear]')) { void persistHistory(app, []); close(); }
  });
  on(box, 'keydown', event => {
    const chips = Array.from(box.querySelectorAll('.search-history-chip'));
    const index = chips.indexOf(document.activeElement);
    if (index < 0) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      chips[(index + (event.key === 'ArrowDown' ? 1 : -1) + chips.length) % chips.length]?.focus();
    } else if (event.key === 'Escape') { event.preventDefault(); close(); input.focus(); }
  });
  on(document, 'pointerdown', event => { if (!box.contains(event.target) && event.target !== input) close(); }, true);
}
