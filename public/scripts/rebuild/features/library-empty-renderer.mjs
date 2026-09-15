import { createEl } from '../core/utils.mjs';
import { persistLibraryUi } from '../state/app-state.mjs';

export const LIBRARY_EMPTY_RENDERER_PASS = 'v297-library-empty-renderer-pass';

export function renderLibraryEmptyStateRuntime(app, box, options = {}, deps = {}) {
  if (!box) return false;
  box.classList.remove('library-virtual-active');
  delete box.dataset.libraryVirtualActive;
  if (app?.state) app.state.libraryVirtualWindowRenderCache = null;
  const hasSearch = !!String(app?.state?.libraryFilter || '').trim();
  const actions = createEl('div', { class:'library-empty-actions' });
  if (hasSearch) {
    const clear = createEl('button', { type:'button', text:'검색 지우기' });
    clear.addEventListener('click', () => {
      app.state.libraryFilter = '';
      if (app.els?.search) app.els.search.value = '';
      persistLibraryUi(app.state);
      Promise.resolve(app.library?.load?.({ source:'empty-clear-search', resetScroll:true })).catch(() => {});
    });
    actions.append(clear);
  }
  if (hasSearch) {
    const all = createEl('button', { type:'button', text:'전체 보기' });
    all.addEventListener('click', () => {
      app.state.libraryFilter = '';
      if (app.els?.search) app.els.search.value = '';
      persistLibraryUi(app.state);
      Promise.resolve(app.library?.load?.({ source:'empty-show-all', resetScroll:true })).catch(() => {});
    });
    actions.append(all);
  }
  box.replaceChildren(createEl('div', { class:'list-empty-state' }, [
    createEl('strong', { text:hasSearch ? '검색 결과가 없습니다.' : '표시할 TXT 파일이 없습니다.' }),
    createEl('span', { text:hasSearch ? '검색어를 지우면 전체 목록으로 돌아갈 수 있습니다.' : '라이브러리 접근 범위와 폴더 상태를 확인해 주세요.' }),
    hasSearch ? actions : null
  ]));
  if (options.resetScroll) box.scrollTop = 0;
  deps.recordLibraryVirtualRender?.(app, {
    mode:'full',
    kind:'informational-empty-state',
    blocking:false,
    reason:'empty-list',
    rowCount:0,
    renderedRows:0,
    source:options.source,
    at:Date.now()
  });
  box.classList.remove('novel-list-rendering');
  return true;
}
