import { createEl, installImageFallback } from '../core/utils.mjs';
import { normalizeLibraryShelfFilters, persistLibraryUi } from '../state/app-state.mjs';
import { applyLibraryCatalogState, normalizeLibraryCatalog, resetLibraryDerivedCaches } from './library-load-state.mjs';
import { getCategoryParts, getProgressRatioForState, isNovelFavoriteForState } from './library-model.mjs';
import { novelMatchesNavigationTarget } from './library-navigation-context.mjs';
import { installLibraryShelfFilterControls, libraryShelfFilterCount, libraryShelfFilterSignature, syncLibraryShelfFilterUi } from './library-shelf-filters.mjs';
import { applyLibraryHeaderCompactState, createLibraryHeaderScrollState } from './library-header-scroll-state.mjs';
import { getSharedLibraryFocusedPath, normalizeLibraryFocusedPath, setSharedLibraryFocusedPath, syncSharedLibraryFocusedPathForViewSwitch } from './library-focused-path.mjs';
import { clearLibraryBulkSelectionState } from './library-bulk-selection.mjs';
import { getLibraryScrollAnchor } from './library-scroll-anchor.mjs';
import { actionToast } from './ui.mjs';

export const LIBRARY_SHELF_RUNTIME_PASS = 'v567-library-shelf-runtime-pass';
export const LIBRARY_SHELF_APPEND_RENDER_PASS = 'v567-library-shelf-append-render-pass';
export const LIBRARY_EPISODE_LRU_PASS = 'v567-library-episode-lru-pass';
export const LIBRARY_SHELF_DOM_BUDGET_PASS = 'v569-library-shelf-dom-budget-pass';
export const LIBRARY_SHELF_PAGE_SIZE = 48;
export const LIBRARY_SHELF_DOM_LIMIT = 480;
export const LIBRARY_SHELF_MOBILE_DOM_LIMIT = 192;
export const LIBRARY_SHELF_ADAPTIVE_DOM_PASS = 'v598-library-shelf-adaptive-dom-pass';
export const LIBRARY_SHELF_AUTOLOAD_PASS = 'v581-library-shelf-autoload-pass';
export const LIBRARY_SHELF_AUTOLOAD_COOLDOWN_MS = 1200;
export const LIBRARY_TREE_LAZY_CATALOG_PASS = 'v575-library-tree-lazy-catalog-pass';
export const LIBRARY_TREE_PAGED_CATALOG_PASS = 'v677-library-tree-paged-catalog-pass';
export const LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS = 'v697-library-focused-folder-autoload-pass';
export const LIBRARY_FOLDER_INDEX_AUTOLOAD_PASS = 'v697-library-folder-index-autoload-pass';
export const LIBRARY_EPISODE_BOUNDARY_LAZY_PASS = 'v697-library-episode-boundary-lazy-pass';
export const LIBRARY_FOCUSED_FOLDER_CACHE_PASS = 'v697-library-focused-folder-cache-lru-pass';
export const LIBRARY_FOCUSED_FOLDER_CACHE_LIMIT = 12;
export const LIBRARY_FOCUSED_FOLDER_CACHE_ITEM_LIMIT = 24000;
export const LIBRARY_FOCUSED_FOLDER_CACHE_BYTE_LIMIT = 24 * 1024 * 1024;
export const LIBRARY_FOCUSED_FOLDER_CACHE_BUDGET_PASS = 'v701-library-focused-folder-cache-budget-pass';
export const LIBRARY_FOLDER_INDEX_CANCELLATION_PASS = 'v701-library-folder-index-cancellation-pass';
export const LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS = 'v701-library-focused-folder-compact-cache-pass';
export const LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS = 'v702-library-focused-folder-generation-ownership-pass';
export const LIBRARY_FOLDER_INDEX_GENERATION_OWNERSHIP_PASS = 'v702-library-folder-index-generation-ownership-pass';
export const LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS = 'v702-library-focused-folder-request-dedupe-pass';
export const LIBRARY_FOCUSED_FOLDER_PUBLISH_THROTTLE_PASS = 'v702-library-focused-folder-publish-throttle-pass';
export const LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS = 'v702-library-focused-folder-sparse-row-pass';
export const LIBRARY_VIEW_REQUEST_OWNERSHIP_PASS = 'v702-library-view-request-ownership-pass';
export const LIBRARY_FOCUSED_FOLDER_PUBLISH_INTERVAL_MS = 160;
export const LIBRARY_SHELF_SCROLL_RAF_PASS = 'v705-library-shelf-scroll-raf-pass';
export const LIBRARY_SHELF_RENDERED_HEADER_LISTENER_PASS = 'v706-library-shelf-rendered-header-listener-pass';
export const LIBRARY_RECENT_COUNT_CACHE_PASS = 'v706-library-recent-count-cache-pass';
export const LIBRARY_FOCUS_RESTORE_PASS = 'v575-library-focus-restore-pass';
export const LIBRARY_SHELF_REQUEST_STABILITY_PASS = 'v646-library-shelf-request-stability-pass';
export const LIBRARY_SHELF_REQUEST_MAX_RETRIES = 3;
export const LIBRARY_SHELF_MUTATION_WINDOW_PASS = 'v727-library-shelf-mutation-window-pass';
export const LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS = 'v729-library-shelf-bidirectional-window-pass';
export const LIBRARY_VIEW_POSITION_MEMORY_PASS = 'v734-library-view-position-memory-pass';
const LIBRARY_SHELF_CURSOR_PASS = 'v566-library-shelf-cursor-pass';

export function resolveLibraryShelfDomLimit(state = {}) {
  const configured = Number(state.libraryShelfDomLimit) || LIBRARY_SHELF_DOM_LIMIT;
  const mobile = typeof window !== 'undefined' && (
    window.matchMedia?.('(max-width: 700px)')?.matches === true ||
    Number(window.innerWidth) <= 700 ||
    document.body?.dataset?.clientProfile === 'mobile'
  );
  const cap = mobile ? LIBRARY_SHELF_MOBILE_DOM_LIMIT : LIBRARY_SHELF_DOM_LIMIT;
  return Math.max(LIBRARY_SHELF_PAGE_SIZE * 2, Math.min(configured, cap));
}

function validDensity(value) {
  return ['compact','default','large'].includes(String(value || '')) ? String(value) : 'default';
}

function validScope(value) {
  return ['all', 'favorites', 'recent'].includes(String(value || '')) ? String(value) : 'all';
}

const libraryRecentNovelCountCache = new WeakMap();

export function getLibraryRecentNovelCountRuntime(recents) {
  if (!Array.isArray(recents) || !recents.length) return 0;
  const cached = libraryRecentNovelCountCache.get(recents);
  if (Number.isFinite(cached)) return cached;
  const ids = new Set();
  for (const item of recents) {
    const id = String(item?.novelId || '');
    if (id) ids.add(id);
  }
  const count = ids.size;
  libraryRecentNovelCountCache.set(recents, count);
  return count;
}

export function removeLibraryRecentNovelState(state = {}, novelId = '') {
  const id = String(novelId || '');
  const recents = Array.isArray(state?.recents) ? state.recents : [];
  if (!id || !recents.length) return { changed:false, novelId:id, removed:0 };
  const novel = state.novelById?.get?.(id) || state.libraryShelfItems?.find?.(item => String(item?.id || '') === id) || null;
  const aliases = new Set([id, ...(Array.isArray(novel?.progressAliases) ? novel.progressAliases : [])].map(String).filter(Boolean));
  const next = recents.filter(item => !aliases.has(String(item?.novelId || item?.id || '')));
  const removed = recents.length - next.length;
  if (!removed) return { changed:false, novelId:id, removed:0 };
  state.recents = next;
  return { changed:true, novelId:id, removed };
}

function validSort(value, scope = 'all') {
  const raw = String(value || '');
  if (raw === 'recent') return 'recent';
  return scope === 'recent' ? 'recent' : 'title';
}

function shelfKey(app) {
  return [validScope(app?.state?.libraryShelfScope), validSort(app?.state?.libraryShelfSort, app?.state?.libraryShelfScope), String(app?.state?.libraryFilter || '').trim(), libraryShelfFilterSignature(app?.state?.libraryShelfFilters)].join('::');
}

function upsertCatalogNovel(app, incoming) {
  const id = String(incoming?.id || '');
  if (!id) return null;
  const existing = app.state.novelById?.get?.(id) || null;
  const keepEpisodes = existing && Array.isArray(existing.episodes) && existing.episodes.length > 0;
  const merged = {
    ...(existing || {}),
    ...incoming,
    episodes: keepEpisodes ? existing.episodes : (Array.isArray(incoming.episodes) ? incoming.episodes : []),
    episodesLoaded: keepEpisodes || incoming.episodesLoaded === true || !incoming.isMultiFile
  };
  app.state.novelById.set(id, merged);
  return merged;
}

function pruneShelfNovelMap(app, removedItems, retainedItems) {
  if (!removedItems.length || !app.state.novelById?.delete) return;
  const retainedIds = new Set(retainedItems.map(item => String(item?.id || '')).filter(Boolean));
  const protectedIds = new Set([
    String(app.state.current?.novel?.id || ''),
    String(app.state.progress?.lastRead?.novelId || ''),
    ...Array.from(app.state.favorites || []).map(String)
  ].filter(Boolean));
  let removed = 0;
  for (const item of removedItems) {
    const id = String(item?.id || '');
    const catalogItem = id ? app.state.novelById.get(id) : null;
    if (!id || retainedIds.has(id) || protectedIds.has(id) || catalogItem?._episodesRequest) continue;
    if (app.state.novelById.delete(id)) removed += 1;
  }
  app.state.libraryShelfPrunedNovelMapCount = Math.max(0, Number(app.state.libraryShelfPrunedNovelMapCount) || 0) + removed;
}

function replaceShelfItems(app, incomingItems, append = false) {
  const previous = append ? (Array.isArray(app.state.libraryShelfItems) ? app.state.libraryShelfItems : []) : [];
  const appendFrom = previous.length;
  const byId = new Map(previous.map(item => [String(item?.id || ''), item]).filter(([id]) => id));
  for (const item of incomingItems) {
    const merged = upsertCatalogNovel(app, item);
    if (merged) byId.set(merged.id, merged);
  }
  let nextItems = Array.from(byId.values());
  const limit = resolveLibraryShelfDomLimit(app.state);
  const prunedCount = append ? Math.max(0, nextItems.length - limit) : 0;
  const prunedItems = prunedCount ? nextItems.slice(0, prunedCount) : [];
  if (prunedCount) nextItems = nextItems.slice(prunedCount);
  app.state.libraryShelfItems = nextItems;
  pruneShelfNovelMap(app, prunedItems, nextItems);
  app.state.libraryShelfLoadedCount = append
    ? Math.max(Number(app.state.libraryShelfLoadedCount) || previous.length, Number(app.state.libraryShelfDroppedCount) + previous.length) + incomingItems.length
    : incomingItems.length;
  app.state.libraryShelfDroppedCount = append ? Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0) + prunedCount : 0;
  app.state.libraryShelfPrunedLastCount = prunedCount;
  app.state.libraryShelfPrunedTailLastCount = 0;
  app.state.libraryShelfAppendFrom = append ? Math.max(0, appendFrom - prunedCount) : -1;
  app.state.libraryShelfPrependCount = 0;
  if (!app.state.libraryFullCatalogLoaded) app.state.novels = app.state.libraryShelfItems.slice();
  resetLibraryDerivedCaches(app.state);
}

function prependShelfItems(app, incomingItems, startOffset = 0, total = 0) {
  const previous = Array.isArray(app.state.libraryShelfItems) ? app.state.libraryShelfItems : [];
  const previousIds = new Set(previous.map(item => String(item?.id || '')).filter(Boolean));
  const combined = [];
  const seen = new Set();
  let prependedCount = 0;
  for (const item of incomingItems) {
    const merged = upsertCatalogNovel(app, item);
    const id = String(merged?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    combined.push(merged);
    if (!previousIds.has(id)) prependedCount += 1;
  }
  for (const item of previous) {
    const id = String(item?.id || '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    combined.push(item);
  }
  const limit = resolveLibraryShelfDomLimit(app.state);
  const prunedTailCount = Math.max(0, combined.length - limit);
  const prunedTailItems = prunedTailCount ? combined.slice(combined.length - prunedTailCount) : [];
  const nextItems = prunedTailCount ? combined.slice(0, combined.length - prunedTailCount) : combined;
  app.state.libraryShelfItems = nextItems;
  pruneShelfNovelMap(app, prunedTailItems, nextItems);
  app.state.libraryShelfDroppedCount = Math.max(0, Math.floor(Number(startOffset) || 0));
  app.state.libraryShelfLoadedCount = app.state.libraryShelfDroppedCount + nextItems.length;
  app.state.libraryShelfPrunedLastCount = 0;
  app.state.libraryShelfPrunedTailLastCount = prunedTailCount;
  app.state.libraryShelfAppendFrom = -1;
  app.state.libraryShelfPrependCount = prependedCount;
  const resolvedTotal = Math.max(app.state.libraryShelfLoadedCount, Number(total) || 0);
  app.state.libraryShelfNextCursor = app.state.libraryShelfLoadedCount < resolvedTotal
    ? encodeLibraryShelfCursor(app.state.libraryShelfLoadedCount)
    : '';
  if (!app.state.libraryFullCatalogLoaded) app.state.novels = nextItems.slice();
  resetLibraryDerivedCaches(app.state);
  return { prependedCount, prunedTailCount, startOffset:app.state.libraryShelfDroppedCount, endOffset:app.state.libraryShelfLoadedCount };
}

function touchEpisodeCache(app, novel) {
  if (!app?.state || !novel?.isMultiFile || app.state.libraryFullCatalogLoaded) return;
  const id = String(novel.id || '');
  if (!id) return;
  const lru = Array.isArray(app.state.libraryEpisodeCacheLru) ? app.state.libraryEpisodeCacheLru : [];
  const next = lru.filter(item => String(item) !== id);
  next.push(id);
  const limit = Math.max(2, Number(app.state.libraryEpisodeCacheLimit) || 12);
  const protectedIds = new Set([
    id,
    String(app.state.current?.novel?.id || ''),
    String(app.state.progress?.lastRead?.novelId || '')
  ].filter(Boolean));
  let guard = next.length + 2;
  while (next.length > limit && guard-- > 0) {
    const victimId = String(next.shift() || '');
    if (!victimId) continue;
    if (protectedIds.has(victimId)) {
      next.push(victimId);
      continue;
    }
    const victim = app.state.novelById?.get?.(victimId);
    if (!victim || victim._episodesRequest) continue;
    victim.episodes = [];
    victim.episodesLoaded = false;
  }
  app.state.libraryEpisodeCacheLru = next.slice(-limit);
}

function setShelfLoading(app, loading, error = '') {
  app.state.libraryShelfLoading = !!loading;
  app.state.libraryShelfError = String(error || '');
}


function captureShelfScrollView(box, excludeNovelIds = []) {
  const excluded = new Set((Array.isArray(excludeNovelIds) ? excludeNovelIds : []).map(value => String(value || '')).filter(Boolean));
  if (!box) return null;
  let boxTop = 0;
  try { boxTop = Number(box.getBoundingClientRect?.().top) || 0; } catch {}
  let anchorId = '';
  let anchorOffset = 0;
  let fallbackAnchorId = '';
  let fallbackAnchorOffset = 0;
  for (const card of Array.from(box.querySelectorAll?.('.library-shelf-card[data-novel-id]') || [])) {
    let rect = null;
    try { rect = card.getBoundingClientRect?.(); } catch {}
    if (!rect || Number(rect.bottom) < boxTop + 1) continue;
    const cardId = String(card.dataset.novelId || '');
    if (!cardId || excluded.has(cardId)) continue;
    const cardOffset = Math.round((Number(rect.top) || boxTop) - boxTop);
    if (!anchorId) {
      anchorId = cardId;
      anchorOffset = cardOffset;
      continue;
    }
    fallbackAnchorId = cardId;
    fallbackAnchorOffset = cardOffset;
    break;
  }
  const maxTop = Math.max(0,(Number(box.scrollHeight)||0) - (Number(box.clientHeight)||0));
  const scrollTop = Math.max(0,Number(box.scrollTop)||0);
  return {
    anchorId,
    anchorOffset,
    fallbackAnchorId,
    fallbackAnchorOffset,
    scrollTop,
    bottomDistance:Math.max(0,Math.round(maxTop - Math.min(maxTop,scrollTop))),
    nearBottom:maxTop - scrollTop <= Math.max(96,Math.min(240,Math.round((Number(box.clientHeight)||0)*0.35)||160))
  };
}


function encodeLibraryShelfCursor(offset = 0) {
  const payload = JSON.stringify({ pass:LIBRARY_SHELF_CURSOR_PASS, offset:Math.max(0, Math.floor(Number(offset) || 0)) });
  let encoded = '';
  if (typeof globalThis.btoa === 'function') encoded = globalThis.btoa(payload);
  else if (typeof Buffer !== 'undefined') encoded = Buffer.from(payload, 'utf8').toString('base64');
  return encoded ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '') : '';
}

function shelfMutationWindowPlan(app, shelfScrollView) {
  const items = Array.isArray(app?.state?.libraryShelfItems) ? app.state.libraryShelfItems : [];
  const anchorId = String(shelfScrollView?.anchorId || '');
  const anchorIndex = anchorId ? items.findIndex(item => String(item?.id || '') === anchorId) : -1;
  const targetCount = Math.max(
    LIBRARY_SHELF_PAGE_SIZE,
    Math.min(resolveLibraryShelfDomLimit(app?.state || {}), items.length || LIBRARY_SHELF_PAGE_SIZE)
  );
  return { anchorId, anchorIndex, targetCount, itemCount:items.length, pass:LIBRARY_SHELF_MUTATION_WINDOW_PASS };
}

function restoreShelfScrollView(box, snapshot) {
  if (!box || !snapshot) return false;
  if (snapshot.nearBottom) {
    const maxTop = Math.max(0,(Number(box.scrollHeight)||0) - (Number(box.clientHeight)||0));
    box.scrollTop = Math.max(0,maxTop - Math.max(0,Number(snapshot.bottomDistance)||0));
    return true;
  }
  const anchor = snapshot.anchorId
    ? Array.from(box.querySelectorAll?.('.library-shelf-card[data-novel-id]') || []).find(card => String(card.dataset.novelId || '') === snapshot.anchorId)
    : null;
  if (anchor) {
    let boxTop = 0;
    let anchorTop = 0;
    try {
      boxTop = Number(box.getBoundingClientRect?.().top) || 0;
      anchorTop = Number(anchor.getBoundingClientRect?.().top) || boxTop;
    } catch {}
    const delta = Math.round(anchorTop - boxTop - (Number(snapshot.anchorOffset)||0));
    if (Math.abs(delta) > 1) box.scrollTop = Math.max(0,(Number(box.scrollTop)||0) + delta);
    return true;
  }
  const maxTop = Math.max(0,(Number(box.scrollHeight)||0) - (Number(box.clientHeight)||0));
  box.scrollTop = Math.min(maxTop,Math.max(0,Number(snapshot.scrollTop)||0));
  return false;
}

export function loadLibraryShelfPageRuntime(app, options = {}, deps = {}) {
  const reset = options.reset !== false;
  const prepend = !reset && options.prepend === true;
  const preserveScroll = (reset && options.preserveScroll === true) || prepend;
  let shelfScrollView = options.shelfScrollView || (preserveScroll ? captureShelfScrollView(app?.els?.novelList, options.preserveExcludeNovelIds) : null);
  const preserveLoadedWindow = preserveScroll && options.preserveLoadedWindow === true && !!shelfScrollView?.anchorId;
  let mutationWindow = preserveLoadedWindow ? shelfMutationWindowPlan(app, shelfScrollView) : null;
  const requestKey = shelfKey(app);
  if (prepend && Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0) <= 0) return Promise.resolve({ loaded:false, reason:'start' });
  if (!reset && !prepend && !app.state.libraryShelfNextCursor) return Promise.resolve({ loaded:false, reason:'end' });
  if (!reset && app.state.libraryShelfLoading) return Promise.resolve({ loaded:false, reason:'busy' });
  if (reset && app.state.libraryShelfRequestPromise && app.state.libraryShelfRequestKey === requestKey) {
    return app.state.libraryShelfRequestPromise;
  }

  const run = (async () => {
    if (reset) {
      app.state.libraryShelfAbortController?.abort?.();
      clearTimeout(app.state.libraryShelfAutoLoadTimer || 0);
      app.state.libraryShelfAutoLoadTimer = 0;
      app.state.libraryShelfAutoLoadActivitySerial = 0;
      app.state.libraryShelfAutoLoadLastRequestActivitySerial = 0;
      app.state.libraryShelfAutoLoadLastPreviousActivitySerial = 0;
    }
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    app.state.libraryShelfAbortController = controller;
    const serial = (Number(app.state.libraryShelfRequestSerial) || 0) + 1;
    app.state.libraryShelfRequestSerial = serial;
    const hadVisibleItems = Array.isArray(app.state.libraryShelfItems) && app.state.libraryShelfItems.length > 0;
    app.state.libraryShelfLoadingDirection = prepend ? 'previous' : (reset ? 'reset' : 'next');
    setShelfLoading(app, true, '');
    deps.syncLibraryChrome?.(app);
    deps.renderLibrary?.(app, { source:reset ? 'shelf-load-start' : (prepend ? 'shelf-load-previous-start' : 'shelf-load-more-start'), followActive:false, shelfScrollView });

    const requestPayload = async ({ cursor = reset ? '' : String(app.state.libraryShelfNextCursor || ''), focusNovelId = null, limit = LIBRARY_SHELF_PAGE_SIZE } = {}) => {
      let attempt = 0;
      while (true) {
        try {
          const requestedFocus = focusNovelId == null
            ? (reset && app.state.libraryNavigationTarget?.shelfPending ? String(app.state.libraryNavigationTarget.novelId || '') : '')
            : String(focusNovelId || '');
          return await app.api.novelShelf({
            scope: validScope(app.state.libraryShelfScope),
            sort: validSort(app.state.libraryShelfSort, app.state.libraryShelfScope),
            query: String(app.state.libraryFilter || '').trim(),
            cursor:String(cursor || ''),
            limit:Math.max(1, Math.min(100, Number(limit) || LIBRARY_SHELF_PAGE_SIZE)),
            focusNovelId:requestedFocus,
            filters: app.state.libraryShelfFilters || {}
          }, controller ? { signal:controller.signal } : undefined);
        } catch (error) {
          if (controller?.signal?.aborted || error?.name === 'AbortError') throw error;
          const retryable = [429, 502, 503, 504].includes(Number(error?.status))
            || ['library_warming','library_shelf_busy'].includes(String(error?.code || ''))
            || error instanceof TypeError;
          const maxRetries = hadVisibleItems ? 1 : LIBRARY_SHELF_REQUEST_MAX_RETRIES;
          if (!retryable || attempt >= maxRetries) throw error;
          const retryAfterMs = Math.max(0, Number(error?.retryAfterSeconds) || Number(error?.data?.retryAfterSeconds) || 0) * 1000;
          const exponentialMs = Math.min(5000, 500 * (2 ** attempt));
          const jitterMs = Math.floor(Math.random() * 250);
          const waitMs = Math.max(retryAfterMs, exponentialMs + jitterMs);
          attempt += 1;
          app.state.libraryShelfRetryAttempt = attempt;
          app.state.libraryShelfRetryAt = Date.now() + waitMs;
          deps.syncLibraryChrome?.(app);
          await new Promise((resolve, reject) => {
            let settled = false;
            const finish = callback => {
              if (settled) return;
              settled = true;
              controller?.signal?.removeEventListener?.('abort', abort);
              callback();
            };
            const timer = setTimeout(() => finish(resolve), waitMs);
            const abort = () => {
              clearTimeout(timer);
              finish(() => reject(Object.assign(new Error('aborted'), { name:'AbortError' })));
            };
            if (controller?.signal?.aborted) return abort();
            controller?.signal?.addEventListener?.('abort', abort, { once:true });
          });
        }
      }
    };

    try {
      const currentWindowStart = Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0);
      const prependStart = prepend ? Math.max(0, currentWindowStart - LIBRARY_SHELF_PAGE_SIZE) : 0;
      const prependLimit = prepend ? Math.max(1, currentWindowStart - prependStart) : LIBRARY_SHELF_PAGE_SIZE;
      let payload = await requestPayload(prepend
        ? { cursor:encodeLibraryShelfCursor(prependStart), focusNovelId:'', limit:prependLimit }
        : (preserveLoadedWindow ? { cursor:'', focusNovelId:mutationWindow.anchorId } : undefined));
      if (serial !== app.state.libraryShelfRequestSerial) return { loaded:false, reason:'superseded' };
      if (preserveLoadedWindow && !payload?.focus?.found && shelfScrollView?.fallbackAnchorId) {
        const fallbackPayload = await requestPayload({ cursor:'', focusNovelId:shelfScrollView.fallbackAnchorId });
        if (serial !== app.state.libraryShelfRequestSerial) return { loaded:false, reason:'superseded' };
        if (fallbackPayload?.focus?.found) {
          shelfScrollView = { ...shelfScrollView, anchorId:shelfScrollView.fallbackAnchorId, anchorOffset:shelfScrollView.fallbackAnchorOffset };
          mutationWindow = shelfMutationWindowPlan(app, shelfScrollView);
          payload = fallbackPayload;
        }
      }
      let mutationWindowStart = 0;
      if (preserveLoadedWindow && payload?.focus?.found) {
        const total = Math.max(0, Number(payload.total) || 0);
        const absoluteAnchorIndex = Math.max(0, Number(payload.focus.index) || 0);
        const oldAnchorIndex = Math.max(0, Number(mutationWindow.anchorIndex) || 0);
        const targetCount = Math.max(LIBRARY_SHELF_PAGE_SIZE, Number(mutationWindow.targetCount) || LIBRARY_SHELF_PAGE_SIZE);
        const maxStart = Math.max(0, total - targetCount);
        const desiredStart = Math.max(0, Math.min(maxStart, absoluteAnchorIndex - oldAnchorIndex));
        mutationWindowStart = Math.floor(desiredStart / LIBRARY_SHELF_PAGE_SIZE) * LIBRARY_SHELF_PAGE_SIZE;
        const focusOffset = Math.max(0, Number(payload.focus.offset) || 0);
        const windowItems = [];
        let cursorOffset = mutationWindowStart;
        let nextCursor = mutationWindowStart ? encodeLibraryShelfCursor(mutationWindowStart) : '';
        let lastPayload = null;
        const maxPages = Math.max(1, Math.ceil(targetCount / LIBRARY_SHELF_PAGE_SIZE));
        for (let pageIndex = 0; pageIndex < maxPages && cursorOffset < total; pageIndex += 1) {
          const pagePayload = cursorOffset === focusOffset
            ? payload
            : await requestPayload({ cursor:nextCursor, focusNovelId:'' });
          if (serial !== app.state.libraryShelfRequestSerial) return { loaded:false, reason:'superseded' };
          const pageItems = Array.isArray(pagePayload?.items) ? pagePayload.items : [];
          windowItems.push(...pageItems);
          lastPayload = pagePayload;
          if (!pagePayload?.nextCursor || !pageItems.length) break;
          nextCursor = String(pagePayload.nextCursor || '');
          cursorOffset += pageItems.length;
        }
        if (windowItems.length) {
          payload = {
            ...payload,
            items:windowItems,
            nextCursor:String(lastPayload?.nextCursor || ''),
            mutationWindow:{ ...mutationWindow, startOffset:mutationWindowStart, restoredCount:windowItems.length }
          };
        }
      }
      const normalized = normalizeLibraryCatalog(payload?.items || []).map(item => ({
        ...item,
        episodesLoaded: item.episodesLoaded === true || !item.isMultiFile
      }));
      if (prepend) {
        const windowResult = prependShelfItems(app, normalized, prependStart, payload?.total);
        app.state.libraryShelfBidirectionalWindowLast = { ...windowResult, at:Date.now(), pass:LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS };
      } else {
        replaceShelfItems(app, normalized, !reset);
        if (reset && preserveLoadedWindow && payload?.mutationWindow) {
          app.state.libraryShelfDroppedCount = mutationWindowStart;
          app.state.libraryShelfLoadedCount = mutationWindowStart + normalized.length;
          app.state.libraryShelfMutationWindowLast = { ...payload.mutationWindow, at:Date.now(), pass:LIBRARY_SHELF_MUTATION_WINDOW_PASS };
        }
        app.state.libraryShelfNextCursor = String(payload?.nextCursor || '');
      }
      app.state.libraryShelfTotal = Math.max(0, Number(payload?.total) || app.state.libraryShelfItems.length);
      app.state.libraryShelfCounts = payload?.counts && typeof payload.counts === 'object' ? payload.counts : {};
      app.state.libraryShelfFocus = payload?.focus && typeof payload.focus === 'object' ? payload.focus : null;
      app.state.libraryShelfLoadedKey = requestKey;
      app.state.libraryCatalogMode = 'shelf';
      app.state.libraryShelfRetryAttempt = 0;
      app.state.libraryShelfRetryAt = 0;
      setShelfLoading(app, false, '');
      deps.syncLibraryChrome?.(app);
      const focusRequested = reset && !!app.state.libraryNavigationTarget?.shelfPending;
      deps.renderLibrary?.(app, {
        source:reset ? 'shelf-load-complete' : (prepend ? 'shelf-load-previous-complete' : 'shelf-load-more-complete'),
        resetScroll:reset && !focusRequested && !preserveScroll,
        followActive:focusRequested,
        shelfScrollView
      });
      if (focusRequested) app.state.libraryNavigationTarget.shelfPending = false;
      return { loaded:true, count:normalized.length, total:app.state.libraryShelfTotal, nextCursor:app.state.libraryShelfNextCursor, previousOffset:Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0), focus:app.state.libraryShelfFocus, pass:prepend ? LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS : LIBRARY_SHELF_REQUEST_STABILITY_PASS };
    } catch (error) {
      if (serial !== app.state.libraryShelfRequestSerial || error?.name === 'AbortError') return { loaded:false, reason:'superseded-error' };
      setShelfLoading(app, false, error?.message || String(error));
      deps.syncLibraryChrome?.(app);
      // A transient refresh failure must not erase a previously rendered shelf.
      if (!hadVisibleItems) deps.renderLibrary?.(app, { source:'shelf-load-error', followActive:false });
      else deps.renderLibrary?.(app, { source:'shelf-load-stale-preserved', followActive:false, shelfScrollView });
      deps.toast?.(app, 'error', hadVisibleItems ? '기존 서재 목록 유지' : '서재 불러오기 실패', error?.message || String(error));
      throw error;
    } finally {
      if (serial === app.state.libraryShelfRequestSerial && app.state.libraryShelfAbortController === controller) {
        app.state.libraryShelfAbortController = null;
      }
      const expectedDirection = prepend ? 'previous' : (reset ? 'reset' : 'next');
      if (serial === app.state.libraryShelfRequestSerial && app.state.libraryShelfLoadingDirection === expectedDirection) app.state.libraryShelfLoadingDirection = '';
    }
  })();

  if (reset) {
    app.state.libraryShelfRequestKey = requestKey;
    const sharedPromise = run.finally(() => {
      if (app.state.libraryShelfRequestPromise === sharedPromise) {
        app.state.libraryShelfRequestPromise = null;
        app.state.libraryShelfRequestKey = '';
      }
    });
    app.state.libraryShelfRequestPromise = sharedPromise;
    return sharedPromise;
  }
  return run;
}

export async function prepareTreeNavigationTargetRuntime(app) {
  const target = app?.state?.libraryNavigationTarget || null;
  if (!target?.treePending || !target.novelId) return { prepared:false, reason:'no-target' };
  let novel = app.state.novelById?.get?.(String(target.novelId)) || null;
  if (!novel) {
    novel = (app.state.novels || []).find(item => novelMatchesNavigationTarget(item, target)) || null;
  }
  if (!novel) return { prepared:false, reason:'not-found' };
  const parts = getCategoryParts(novel);
  for (let index = 1; index <= parts.length; index += 1) app.state.collapsedFolders.delete(parts.slice(0, index).join('>'));
  let episode = null;
  if (target.episodeId && novel.isMultiFile) {
    await ensureNovelEpisodesLoadedRuntime(app, novel);
    episode = (novel.episodes || []).find(item => String(item?.id || '') === String(target.episodeId)) || null;
    app.state.expandedEpisodeNovels.add(novel.id);
  }
  app.state.current = { novel, episode, novelId:novel.id, episodeId:episode?.id || '', path:'' };
  target.treePending = false;
  return { prepared:true, novel, episode, pass:LIBRARY_FOCUS_RESTORE_PASS };
}

function normalizeLibraryFolderKey(value = '') {
  return normalizeLibraryFocusedPath(value);
}

function libraryFolderApiPath(value = '') {
  return normalizeLibraryFolderKey(value).replaceAll('>', '/');
}

function focusedFolderYield() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

function mergeLibraryTreePage(app, payload = {}, options = {}, deps = {}) {
  const normalized = normalizeLibraryCatalog(payload?.items || []);
  if (options.reset !== false) {
    deps.applyLibraryCatalogState?.(app.state, normalized);
  } else {
    const existingIds = new Set((Array.isArray(app.state.novels) ? app.state.novels : []).map(item => String(item?.id || '')).filter(Boolean));
    if (!(app.state.novelById instanceof Map)) app.state.novelById = new Map();
    for (const item of normalized) {
      const merged = upsertCatalogNovel(app, item);
      if (merged && !existingIds.has(merged.id)) {
        app.state.novels.push(merged);
        existingIds.add(merged.id);
      }
    }
    resetLibraryDerivedCaches(app.state);
  }
  app.state.novels.forEach(novel => { novel.episodesLoaded = novel.episodesLoaded === true || !novel.isMultiFile; });
  app.state.libraryTreeNextCursor = String(payload?.nextCursor || '');
  app.state.libraryTreeTotal = Math.max(app.state.novels.length, Number(payload?.total) || 0);
  app.state.libraryTreeLoadedCount = app.state.novels.length;
  app.state.libraryFullCatalogLoaded = !app.state.libraryTreeNextCursor;
  app.state.libraryCatalogMode = 'tree';
  return normalized;
}

function focusedFolderCacheValues(entry) {
  if (entry instanceof Map) return entry.values();
  if (Array.isArray(entry)) return entry.values();
  return [][Symbol.iterator]();
}

function focusedFolderCacheCount(entry) {
  if (entry instanceof Map) return entry.size;
  if (Array.isArray(entry)) return entry.length;
  return 0;
}

function estimateFocusedFolderItemBytes(item = {}) {
  let chars = 0;
  for (const field of ['id','title','fileName','categoryPath']) {
    chars += String(item?.[field] || '').length;
  }
  for (const field of ['progressAliases']) {
    const values = Array.isArray(item?.[field]) ? item[field] : [];
    for (const value of values) chars += String(value || '').length;
  }
  // JS string storage + object/array/map-entry overhead. This is deliberately
  // conservative and is used for eviction policy/diagnostics, not accounting.
  return 176 + chars * 2 + (Array.isArray(item?.progressAliases) ? item.progressAliases.length * 24 : 0);
}

function focusedFolderCacheBudget(app) {
  const cache = app.state.libraryFocusedFolderCache instanceof Map ? app.state.libraryFocusedFolderCache : new Map();
  let items = 0;
  let bytes = 0;
  for (const entry of cache.values()) {
    for (const item of focusedFolderCacheValues(entry)) {
      items += 1;
      bytes += estimateFocusedFolderItemBytes(item);
    }
  }
  return { items, bytes };
}

function focusedFolderCacheMetrics(app) {
  if (!app.state.libraryFocusedFolderCacheMetrics || typeof app.state.libraryFocusedFolderCacheMetrics !== 'object') {
    app.state.libraryFocusedFolderCacheMetrics = { hits:0, misses:0, deduped:0, evictions:0, partialDiscards:0, pages:0, pageItems:0, aborted:0, failures:0, staleIgnored:0, publishes:0, publishSkips:0, cachedItems:0, estimatedBytes:0, overBudget:false };
  }
  return app.state.libraryFocusedFolderCacheMetrics;
}

function syncFocusedFolderCacheMetrics(app) {
  const metrics = focusedFolderCacheMetrics(app);
  const budget = focusedFolderCacheBudget(app);
  const itemLimit = Math.max(1000, Number(app.state.libraryFocusedFolderCacheItemLimit) || LIBRARY_FOCUSED_FOLDER_CACHE_ITEM_LIMIT);
  const byteLimit = Math.max(4 * 1024 * 1024, Number(app.state.libraryFocusedFolderCacheByteLimit) || LIBRARY_FOCUSED_FOLDER_CACHE_BYTE_LIMIT);
  metrics.cachedItems = budget.items;
  metrics.estimatedBytes = budget.bytes;
  metrics.overBudget = budget.items > itemLimit || budget.bytes > byteLimit;
  return { ...budget, itemLimit, byteLimit, overBudget:metrics.overBudget };
}

function applyFocusedFolderCatalogState(app) {
  const cache = app.state.libraryFocusedFolderCache instanceof Map
    ? app.state.libraryFocusedFolderCache
    : (app.state.libraryFocusedFolderCache = new Map());
  const previous = app.state.novelById instanceof Map ? app.state.novelById : new Map();
  const nextMap = new Map();
  const nextNovels = [];
  for (const folderItems of cache.values()) {
    for (const incoming of focusedFolderCacheValues(folderItems)) {
      const id = String(incoming?.id || '');
      if (!id || nextMap.has(id)) continue;
      const existing = previous.get(id) || null;
      const keepEpisodes = existing && Array.isArray(existing.episodes) && existing.episodes.length > 0;
      // The focused folder loader reapplies the catalog after every cursor page.
      // Reuse the normalized object for the common no-episode case instead of
      // cloning every previously loaded row on every page (quadratic churn).
      const merged = keepEpisodes
        ? {
            ...(existing || {}),
            ...incoming,
            episodes:existing.episodes,
            episodesLoaded:true
          }
        : incoming;
      if (!keepEpisodes) merged.episodesLoaded = incoming.episodesLoaded === true || !incoming.isMultiFile;
      nextMap.set(id, merged);
      nextNovels.push(merged);
    }
  }
  const currentNovel = app.state.current?.novel;
  const currentId = String(currentNovel?.id || '');
  if (currentId && !nextMap.has(currentId)) {
    nextMap.set(currentId, currentNovel);
    nextNovels.push(currentNovel);
  }
  app.state.novelById = nextMap;
  app.state.novels = nextNovels;
  app.state.libraryCatalogMode = 'tree';
  app.state.libraryFullCatalogLoaded = false;
  app.state.libraryTreeNextCursor = '';
  resetLibraryDerivedCaches(app.state);
  return nextNovels;
}

function addSelectedFolderAncestors(indexMap, selected = '') {
  const parts = normalizeLibraryFolderKey(selected).split('>').filter(Boolean);
  for (let index = 1; index <= parts.length; index += 1) {
    const key = parts.slice(0, index).join('>');
    if (!indexMap.has(key)) indexMap.set(key, { path:key, value:key.replaceAll('>', '/'), count:0, synthetic:true });
  }
}

export async function loadLibraryFolderIndexRuntime(app, options = {}, deps = {}) {
  if (app.state.libraryFolderIndexLoaded && !options.force) return app.state.libraryFolderIndexItems || [];
  if (app.state.libraryFolderIndexRequest && !options.force) return app.state.libraryFolderIndexRequest;
  if (options.force) app.state.libraryFolderIndexAbortController?.abort?.();
  const selected = normalizeLibraryFolderKey(options.selectedFolder ?? getSharedLibraryFocusedPath(app.state, { mode:app.state.libraryViewMode }));
  const controller = typeof AbortController === 'function' ? new AbortController() : { signal:undefined, abort(){} };
  const generation = Math.max(0, Number(app.state.libraryFolderIndexGeneration) || 0) + 1;
  app.state.libraryFolderIndexGeneration = generation;
  app.state.libraryFolderIndexAbortController = controller;
  const metrics = app.state.libraryFolderIndexMetrics && typeof app.state.libraryFolderIndexMetrics === 'object'
    ? app.state.libraryFolderIndexMetrics
    : (app.state.libraryFolderIndexMetrics = { requests:0, pages:0, aborts:0, failures:0, staleIgnored:0 });
  metrics.requests += 1;
  const request = (async () => {
    app.state.libraryFolderIndexLoading = true;
    const byPath = new Map();
    addSelectedFolderAncestors(byPath, selected);
    // Keep one published array for the whole request. v701 rebuilt an ever-growing
    // Array.from(byPath.values()) on every 500-item page, which amplified allocation
    // for very large folder indexes. Entries are updated in place instead.
    const indexItems = Array.from(byPath.values());
    app.state.libraryFolderIndexItems = indexItems;
    app.state.libraryTreeModelCache = null;
    let cursor = '';
    let total = 0;
    try {
      do {
        if (generation !== app.state.libraryFolderIndexGeneration || app.state.libraryViewMode === 'shelf') {
          const error = new Error('library folder index superseded');
          error.name = 'AbortError';
          throw error;
        }
        const payload = await app.api.novelShelfFilterFolders({ cursor, limit:500, selected:libraryFolderApiPath(selected) }, { signal:controller.signal });
        if (generation !== app.state.libraryFolderIndexGeneration || app.state.libraryViewMode === 'shelf') {
          const error = new Error('library folder index superseded');
          error.name = 'AbortError';
          throw error;
        }
        metrics.pages += 1;
        total = Math.max(total, Number(payload?.total) || 0);
        for (const item of Array.isArray(payload?.items) ? payload.items : []) {
          const path = normalizeLibraryFolderKey(item?.value || '');
          if (!path) continue;
          const value = String(item?.value || '').replace(/\\/g, '/');
          const count = Math.max(0, Number(item?.count) || 0);
          const existing = byPath.get(path);
          if (existing) {
            existing.value = value;
            existing.count = count;
            if (Object.prototype.hasOwnProperty.call(existing, 'synthetic')) delete existing.synthetic;
          } else {
            const entry = { path, value, count };
            byPath.set(path, entry);
            indexItems.push(entry);
          }
        }
        app.state.libraryFolderIndexTotal = total;
        app.state.libraryTreeModelCache = null;
        cursor = String(payload?.nextCursor || '');
        if (cursor) await focusedFolderYield();
      } while (cursor);
      app.state.libraryFolderIndexItems = indexItems;
      app.state.libraryFolderIndexTotal = total;
      app.state.libraryFolderIndexLoaded = true;
      app.state.libraryTreeModelCache = null;
      if (app.state.libraryViewMode !== 'shelf') deps.renderLibrary?.(app, { source:'folder-index-autoload-complete', resetScroll:false, followActive:false });
      return app.state.libraryFolderIndexItems;
    } catch (error) {
      if (error?.name === 'AbortError' || generation !== app.state.libraryFolderIndexGeneration || app.state.libraryViewMode === 'shelf') {
        metrics.aborts += 1;
        // A stale generation no longer owns the published index. Never let a late
        // abort/error erase pages already published by a replacement request.
        if (generation === app.state.libraryFolderIndexGeneration) {
          app.state.libraryFolderIndexLoaded = false;
          const retained = new Map();
          addSelectedFolderAncestors(retained, selected);
          app.state.libraryFolderIndexItems = Array.from(retained.values());
          app.state.libraryFolderIndexTotal = 0;
          app.state.libraryTreeModelCache = null;
        } else {
          metrics.staleIgnored = Math.max(0, Number(metrics.staleIgnored) || 0) + 1;
        }
        return app.state.libraryFolderIndexItems;
      }
      metrics.failures += 1;
      if (generation === app.state.libraryFolderIndexGeneration) app.state.libraryFolderIndexLoaded = false;
      throw error;
    } finally {
      if (generation === app.state.libraryFolderIndexGeneration) {
        app.state.libraryFolderIndexLoading = false;
        if (app.state.libraryFolderIndexRequest === request) app.state.libraryFolderIndexRequest = null;
        if (app.state.libraryFolderIndexAbortController === controller) app.state.libraryFolderIndexAbortController = null;
      }
    }
  })();
  app.state.libraryFolderIndexRequest = request;
  return request;
}

function touchFocusedFolderCache(app, key = '') {
  const folderKey = normalizeLibraryFolderKey(key);
  const cache = app.state.libraryFocusedFolderCache instanceof Map
    ? app.state.libraryFocusedFolderCache
    : (app.state.libraryFocusedFolderCache = new Map());
  const loaded = app.state.libraryFocusedFolderLoaded instanceof Set
    ? app.state.libraryFocusedFolderLoaded
    : (app.state.libraryFocusedFolderLoaded = new Set());
  const loading = app.state.libraryFocusedFolderLoading instanceof Set
    ? app.state.libraryFocusedFolderLoading
    : (app.state.libraryFocusedFolderLoading = new Set());
  const lru = Array.isArray(app.state.libraryFocusedFolderCacheLru) ? app.state.libraryFocusedFolderCacheLru : [];
  const next = lru.filter(item => normalizeLibraryFolderKey(item) !== folderKey);
  // Root is a valid cache key. Empty-string truthiness must never exclude it.
  next.push(folderKey);
  const limit = Math.max(2, Number(app.state.libraryFocusedFolderCacheLimit) || LIBRARY_FOCUSED_FOLDER_CACHE_LIMIT);
  const itemLimit = Math.max(1000, Number(app.state.libraryFocusedFolderCacheItemLimit) || LIBRARY_FOCUSED_FOLDER_CACHE_ITEM_LIMIT);
  const byteLimit = Math.max(4 * 1024 * 1024, Number(app.state.libraryFocusedFolderCacheByteLimit) || LIBRARY_FOCUSED_FOLDER_CACHE_BYTE_LIMIT);
  const protectedKeys = new Set([folderKey]);
  const focusedPath = normalizeLibraryFolderKey(getSharedLibraryFocusedPath(app.state, { mode:app.state.libraryViewMode }));
  if (focusedPath || folderKey === '') protectedKeys.add(focusedPath);
  // The active reader novel itself is retained separately by
  // applyFocusedFolderCatalogState(). Keeping its entire previous folder protected
  // defeats the item/byte budget when the user browses elsewhere.
  const metrics = focusedFolderCacheMetrics(app);

  const evictVictim = () => {
    const scans = next.length;
    for (let i = 0; i < scans; i += 1) {
      const victim = normalizeLibraryFolderKey(next.shift());
      if (protectedKeys.has(victim) || loading.has(victim)) {
        next.push(victim);
        continue;
      }
      const existed = cache.delete(victim);
      loaded.delete(victim);
      if (existed) metrics.evictions += 1;
      return existed;
    }
    return false;
  };

  let guard = Math.max(8, next.length * 3 + 8);
  while (next.length > limit && guard-- > 0) {
    if (!evictVictim()) break;
  }
  let budget = focusedFolderCacheBudget(app);
  guard = Math.max(8, next.length * 3 + 8);
  while ((budget.items > itemLimit || budget.bytes > byteLimit) && guard-- > 0) {
    if (!evictVictim()) break;
    budget = focusedFolderCacheBudget(app);
  }
  app.state.libraryFocusedFolderCacheLru = next.slice(-Math.max(limit, protectedKeys.size));
  const synced = syncFocusedFolderCacheMetrics(app);
  return { pass:LIBRARY_FOCUSED_FOLDER_CACHE_PASS, budgetPass:LIBRARY_FOCUSED_FOLDER_CACHE_BUDGET_PASS, cached:cache.size, limit, ...synced };
}

function discardPartialFocusedFolder(app, key = '', expectedEntry = null) {
  const folderKey = normalizeLibraryFolderKey(key);
  if (expectedEntry && app.state.libraryFocusedFolderCache?.get?.(folderKey) !== expectedEntry) return false;
  if (app.state.libraryFocusedFolderLoaded instanceof Set && app.state.libraryFocusedFolderLoaded.has(folderKey)) return false;
  const removed = app.state.libraryFocusedFolderCache?.delete?.(folderKey) === true;
  if (Array.isArray(app.state.libraryFocusedFolderCacheLru)) {
    app.state.libraryFocusedFolderCacheLru = app.state.libraryFocusedFolderCacheLru.filter(item => normalizeLibraryFolderKey(item) !== folderKey);
  }
  if (removed) focusedFolderCacheMetrics(app).partialDiscards += 1;
  syncFocusedFolderCacheMetrics(app);
  return removed;
}

function focusedFolderInitialPath(app, options = {}) {
  if (options.folderPath != null) return normalizeLibraryFolderKey(options.folderPath);
  if (app.state.libraryViewMode === 'explorer') return normalizeLibraryFolderKey(getSharedLibraryFocusedPath(app.state, { mode:'explorer' }));
  const targetId = String(app.state.libraryNavigationTarget?.novelId || '');
  const targetNovel = targetId ? app.state.novelById?.get?.(targetId) : null;
  return normalizeLibraryFolderKey(
    targetNovel?.categoryPath
    || app.state.current?.novel?.categoryPath
    || getSharedLibraryFocusedPath(app.state, { mode:'files' })
    || app.state.libraryTreeFocusPath
    || ''
  );
}

export function loadFocusedLibraryFolderRuntime(app, folderPath = '', options = {}, deps = {}) {
  const key = normalizeLibraryFolderKey(folderPath);
  const loaded = app.state.libraryFocusedFolderLoaded instanceof Set
    ? app.state.libraryFocusedFolderLoaded
    : (app.state.libraryFocusedFolderLoaded = new Set());
  const loading = app.state.libraryFocusedFolderLoading instanceof Set
    ? app.state.libraryFocusedFolderLoading
    : (app.state.libraryFocusedFolderLoading = new Set());
  const cache = app.state.libraryFocusedFolderCache instanceof Map
    ? app.state.libraryFocusedFolderCache
    : (app.state.libraryFocusedFolderCache = new Map());
  const metrics = focusedFolderCacheMetrics(app);
  if (loaded.has(key) && !options.force) {
    metrics.hits += 1;
    setSharedLibraryFocusedPath(app.state, key, { mode:app.state.libraryViewMode });
    touchFocusedFolderCache(app, key);
    applyFocusedFolderCatalogState(app);
    deps.renderLibrary?.(app, { source:'focused-folder-cache', resetScroll:!!options.resetScroll, followActive:false });
    return Promise.resolve({ loaded:true, cached:true, folderPath:key, count:focusedFolderCacheCount(cache.get(key)), pass:LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS, compactCachePass:LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS, generationOwnershipPass:LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS, dedupePass:LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS, sparseRowPass:LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS });
  }
  if (!options.force && app.state.libraryFocusedFolderRequest === key && app.state.libraryFocusedFolderRequestPromise) {
    metrics.deduped = Math.max(0, Number(metrics.deduped) || 0) + 1;
    return app.state.libraryFocusedFolderRequestPromise;
  }
  metrics.misses += 1;

  app.state.libraryFocusedFolderAbortController?.abort?.();
  const controller = typeof AbortController === 'function' ? new AbortController() : { signal:undefined, abort(){} };
  app.state.libraryFocusedFolderAbortController = controller;
  const generation = Math.max(0, Number(app.state.libraryFocusedFolderGeneration) || 0) + 1;
  app.state.libraryFocusedFolderGeneration = generation;
  app.state.libraryFocusedFolderRequest = key;
  const loadingGeneration = app.state.libraryFocusedFolderLoadingGeneration instanceof Map
    ? app.state.libraryFocusedFolderLoadingGeneration
    : (app.state.libraryFocusedFolderLoadingGeneration = new Map());
  loadingGeneration.set(key, generation);
  loading.add(key);
  loaded.delete(key);
  setSharedLibraryFocusedPath(app.state, key, { mode:app.state.libraryViewMode });
  if (options.reset !== false) cache.set(key, new Map());
  let folderMap = cache.get(key) instanceof Map ? cache.get(key) : new Map((Array.isArray(cache.get(key)) ? cache.get(key) : []).map(item => [String(item?.id || ''), item]));
  cache.set(key, folderMap);
  app.state.libraryTreeModelCache = null;
  deps.renderLibrary?.(app, { source:'focused-folder-autoload-start', resetScroll:!!options.resetScroll, followActive:false });

  let cursor = '';
  let total = 0;
  let completed = false;
  let finalRendered = false;
  const request = (async () => {
  try {
    let pageNumber = 0;
    do {
      const payload = await app.api.novelTree({
        cursor,
        limit:Math.max(100, Number(app.state.libraryTreePageSize) || 1000),
        folderPath:key,
        scope:'focus'
      }, { signal:controller.signal });
      if (generation !== app.state.libraryFocusedFolderGeneration || app.state.libraryViewMode === 'shelf') {
        discardPartialFocusedFolder(app, key);
        metrics.aborted += 1;
        return { loaded:false, reason:'superseded', folderPath:key };
      }
      const normalized = normalizeLibraryCatalog(payload?.items || [], { compactFocused:true });
      pageNumber += 1;
      metrics.pages += 1;
      metrics.pageItems += normalized.length;
      for (const item of normalized) folderMap.set(String(item.id || ''), item);
      total = Math.max(total, Number(payload?.total) || folderMap.size);
      app.state.libraryTreeTotal = total;
      app.state.libraryTreeLoadedCount = folderMap.size;
      app.state.libraryTreeNextCursor = '';
      cursor = String(payload?.nextCursor || '');
      const now = Date.now();
      const lastPublishAt = Math.max(0, Number(app.state.libraryFocusedFolderLastPublishAt) || 0);
      const shouldPublish = pageNumber === 1 || (cursor && now - lastPublishAt >= LIBRARY_FOCUSED_FOLDER_PUBLISH_INTERVAL_MS);
      if (shouldPublish) {
        applyFocusedFolderCatalogState(app);
        app.state.libraryFocusedFolderLastPublishAt = now;
        metrics.publishes = Math.max(0, Number(metrics.publishes) || 0) + 1;
        deps.syncLibraryChrome?.(app);
        deps.renderLibrary?.(app, { source:'focused-folder-autoload-page', resetScroll:false, followActive:false, scrollAnchor:options.scrollAnchor || null });
      } else {
        metrics.publishSkips = Math.max(0, Number(metrics.publishSkips) || 0) + 1;
      }
      deps.status?.(app, 'sync', cursor
        ? `현재 폴더 ${folderMap.size.toLocaleString()} / ${total.toLocaleString()}개 자동 로드 중…`
        : `현재 폴더 ${folderMap.size.toLocaleString()}개 로드 완료`);
      if (cursor) await focusedFolderYield();
    } while (cursor);
    // Map is efficient while merging pages, but an immutable array has materially
    // lower resident overhead once the folder has completed loading.
    cache.set(key, Array.from(folderMap.values()));
    folderMap = null;
    loaded.add(key);
    const cacheState = touchFocusedFolderCache(app, key);
    applyFocusedFolderCatalogState(app);
    deps.syncLibraryChrome?.(app);
    deps.renderLibrary?.(app, { source:'focused-folder-autoload-complete', resetScroll:false, followActive:false, scrollAnchor:options.scrollAnchor || null });
    finalRendered = true;
    completed = true;
    return { loaded:true, cached:false, folderPath:key, count:focusedFolderCacheCount(cache.get(key)), total, pass:LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS, episodeBoundaryPass:LIBRARY_EPISODE_BOUNDARY_LAZY_PASS, cachePass:cacheState.pass, budgetPass:cacheState.budgetPass, compactCachePass:LIBRARY_FOCUSED_FOLDER_COMPACT_CACHE_PASS, generationOwnershipPass:LIBRARY_FOCUSED_FOLDER_GENERATION_OWNERSHIP_PASS, dedupePass:LIBRARY_FOCUSED_FOLDER_REQUEST_DEDUPE_PASS, publishThrottlePass:LIBRARY_FOCUSED_FOLDER_PUBLISH_THROTTLE_PASS, sparseRowPass:LIBRARY_FOCUSED_FOLDER_SPARSE_ROW_PASS, cacheItems:cacheState.items, cacheBytes:cacheState.bytes, cacheOverBudget:cacheState.overBudget };
  } catch (error) {
    if (error?.name === 'AbortError' || generation !== app.state.libraryFocusedFolderGeneration || app.state.libraryViewMode === 'shelf') {
      const discarded = discardPartialFocusedFolder(app, key, folderMap);
      if (!discarded && generation !== app.state.libraryFocusedFolderGeneration) metrics.staleIgnored = Math.max(0, Number(metrics.staleIgnored) || 0) + 1;
      metrics.aborted += 1;
      return { loaded:false, reason:'superseded', folderPath:key };
    }
    // Never retain incomplete maps outside the LRU/budget after ordinary I/O,
    // SMB, 503, or network failures. A later visit starts from a clean cursor.
    discardPartialFocusedFolder(app, key, folderMap);
    metrics.failures += 1;
    deps.toast?.(app, 'error', '폴더 자동 로드 실패', error?.message || String(error));
    throw error;
  } finally {
    if (loadingGeneration.get(key) === generation) {
      loadingGeneration.delete(key);
      loading.delete(key);
    }
    syncFocusedFolderCacheMetrics(app);
    if (generation === app.state.libraryFocusedFolderGeneration) {
      if (app.state.libraryFocusedFolderRequestPromise === request) {
        app.state.libraryFocusedFolderRequest = null;
        app.state.libraryFocusedFolderRequestPromise = null;
      }
      if (app.state.libraryFocusedFolderAbortController === controller) app.state.libraryFocusedFolderAbortController = null;
      app.state.libraryTreeModelCache = null;
      deps.syncLibraryChrome?.(app);
      if (!finalRendered && app.state.libraryViewMode !== 'shelf') deps.renderLibrary?.(app, { source:completed ? 'focused-folder-autoload-complete' : 'focused-folder-autoload-finish', resetScroll:false, followActive:false });
    }
  }
  })();
  app.state.libraryFocusedFolderRequestPromise = request;
  return request;
}

export async function loadFullLibraryCatalogRuntime(app, options = {}, deps = {}) {
  if (app.state.libraryFullCatalogRequest && !options.force) return app.state.libraryFullCatalogRequest;
  const generation = Math.max(0, Number(app.state.libraryFullCatalogGeneration) || 0) + 1;
  app.state.libraryFullCatalogGeneration = generation;
  setShelfLoading(app, true, '');
  deps.syncLibraryChrome?.(app);
  deps.showLoading?.(app, true);
  const request = (async () => {
    try {
      if (app.state.libraryNavigationTarget?.novelId && !app.state.novelById?.has?.(String(app.state.libraryNavigationTarget.novelId))) {
        await ensureShelfNovelLoadedRuntime(app, app.state.libraryNavigationTarget.novelId).catch(() => null);
      }
      const focusPath = focusedFolderInitialPath(app, options);
      if (generation !== app.state.libraryFullCatalogGeneration || app.state.libraryViewMode === 'shelf') return app.state.novels;
      // The folder index is intentionally independent from the focused catalog.
      // It autoloads in the background so Explorer/Tree can expose the whole
      // directory skeleton without materializing every novel row.
      loadLibraryFolderIndexRuntime(app, { selectedFolder:focusPath, force:!!options.force }, deps).catch(error => {
        if (error?.name !== 'AbortError') {
          deps.status?.(app, 'sync', '작품 목록은 사용할 수 있지만 폴더 색인 일부를 불러오지 못했습니다.');
          actionToast(app, 'error', '폴더 색인 불러오기 실패', '작품 목록은 계속 사용할 수 있습니다. 폴더 색인만 다시 불러올 수 있습니다.', {
            label:'다시 불러오기', timeout:12000,
            onAction:() => loadLibraryFolderIndexRuntime(app, { selectedFolder:focusPath, force:true }, deps).catch(nextError => deps.status?.(app, 'sync', nextError?.message || '폴더 색인 다시 불러오기에 실패했습니다.'))
          });
        }
      });
      const result = await loadFocusedLibraryFolderRuntime(app, focusPath, { force:!!options.force, resetScroll:options.resetScroll !== false, scrollAnchor:options.scrollAnchor || null }, deps);
      if (generation !== app.state.libraryFullCatalogGeneration || app.state.libraryViewMode === 'shelf' || result?.loaded === false) return app.state.novels;
      await prepareTreeNavigationTargetRuntime(app);
      if (generation !== app.state.libraryFullCatalogGeneration || app.state.libraryViewMode === 'shelf') return app.state.novels;
      setShelfLoading(app, false, '');
      deps.syncLibraryChrome?.(app);
      deps.renderLibrary?.(app, { source:'focused-folder-ready', resetScroll:options.resetScroll !== false && !app.state.current, followActive:!!app.state.current, scrollAnchor:options.scrollAnchor || null });
      return app.state.novels;
    } catch (error) {
      if (generation !== app.state.libraryFullCatalogGeneration || app.state.libraryViewMode === 'shelf' || error?.name === 'AbortError') return app.state.novels;
      setShelfLoading(app, false, error?.message || String(error));
      deps.syncLibraryChrome?.(app);
      deps.status?.(app, 'sync', '파일 탐색 폴더 불러오기 실패');
      throw error;
    } finally {
      // A superseded Tree/Explorer request must not hide the spinner or clear the
      // promise owned by a newer view-entry request.
      if (generation === app.state.libraryFullCatalogGeneration && app.state.libraryFullCatalogRequest === request) {
        deps.showLoading?.(app, false);
        app.state.libraryFullCatalogRequest = null;
      }
    }
  })();
  app.state.libraryFullCatalogRequest = request;
  return request;
}

export async function loadMoreLibraryTreeRuntime(app) {
  // v697+: focused folders consume every cursor page automatically. The legacy
  // manual pager entry point remains as a no-op compatibility shim.
  app.state.libraryTreeNextCursor = '';
  app.state.libraryTreeLoadingMore = false;
  return { loaded:0, hasMore:false, automatic:true, pass:LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS };
}

export async function ensureShelfNovelLoadedRuntime(app, novelId) {
  const id = String(novelId || '');
  if (!id) return null;
  const existing = app.state.novelById?.get?.(id) || null;
  if (existing) return existing;
  const payload = await app.api.novelMeta(id);
  const normalized = normalizeLibraryCatalog(payload?.novel ? [payload.novel] : [])[0] || null;
  if (!normalized) return null;
  normalized.episodesLoaded = normalized.episodesLoaded === true || !normalized.isMultiFile;
  const merged = upsertCatalogNovel(app, normalized);
  if (merged && !app.state.libraryFullCatalogLoaded && !app.state.novels.some(item => item.id === merged.id)) app.state.novels.push(merged);
  return merged;
}

export async function ensureNovelEpisodesLoadedRuntime(app, novelOrId) {
  const id = typeof novelOrId === 'string' ? novelOrId : String(novelOrId?.id || '');
  let novel = typeof novelOrId === 'object' && novelOrId ? novelOrId : app.state.novelById?.get?.(id) || null;
  if (!novel) novel = await ensureShelfNovelLoadedRuntime(app, id);
  if (!novel || !novel.isMultiFile) return novel;
  if (novel.episodesLoaded === true && Array.isArray(novel.episodes) && novel.episodes.length) {
    touchEpisodeCache(app, novel);
    return novel;
  }
  if (novel._episodesRequest) return novel._episodesRequest;
  novel._episodesRequest = (async () => {
    const payload = await app.api.novelEpisodes(novel.id);
    const normalized = normalizeLibraryCatalog([{ ...novel, episodes:payload?.episodes || [], episodesLoaded:true }])[0];
    novel.episodes = normalized?.episodes || [];
    novel.episodeCount = Number(normalized?.episodeCount || novel.episodeCount || novel.episodes.length) || novel.episodes.length;
    novel.episodesLoaded = true;
    delete novel._episodesRequest;
    resetLibraryDerivedCaches(app.state);
    touchEpisodeCache(app, novel);
    return novel;
  })().catch(error => {
    delete novel._episodesRequest;
    throw error;
  });
  return novel._episodesRequest;
}

function libraryViewSnapshots(state) {
  if (!state.libraryViewSnapshots || typeof state.libraryViewSnapshots !== 'object') state.libraryViewSnapshots = {};
  return state.libraryViewSnapshots;
}

function captureLibraryViewSnapshot(app, mode) {
  const box = app?.els?.novelList || null;
  if (!box) return null;
  if (mode === 'shelf') return {
    mode, shelfScrollView:captureShelfScrollView(box), loadedKey:String(app.state.libraryShelfLoadedKey || ''),
    itemCount:Array.isArray(app.state.libraryShelfItems) ? app.state.libraryShelfItems.length : 0, capturedAt:Date.now()
  };
  return { mode, anchor:getLibraryScrollAnchor(app), scrollTop:Math.max(0, Number(box.scrollTop) || 0), capturedAt:Date.now() };
}

export async function switchLibraryViewRuntime(app, mode, deps = {}) {
  const next = ['files','explorer'].includes(mode) ? mode : 'shelf';
  const previous = app.state.libraryViewMode;
  const snapshots = libraryViewSnapshots(app.state);
  if (previous) snapshots[previous] = captureLibraryViewSnapshot(app, previous);
  if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode && next !== previous) return previous;
  const sharedSwitch = syncSharedLibraryFocusedPathForViewSwitch(app.state, previous, next);
  if (app.state.libraryViewMode === next && !(next === 'shelf' && !app.state.libraryShelfItems.length)) {
    deps.syncLibraryChrome?.(app);
    if (next === 'files') await prepareTreeNavigationTargetRuntime(app);
    deps.renderLibrary?.(app, { source:'library-view-same', followActive:next === 'files' && !!app.state.current });
    return next;
  }
  if (next !== 'shelf') {
    clearLibraryBulkSelectionState(app, { reason:'view-change' });
    app.state.libraryShelfAbortController?.abort?.();
    // Invalidate the request serial as well as AbortSignal. Some transports may
    // resolve after abort, and their late payload must never restore Shelf state
    // after the user has already entered Tree/Explorer.
    app.state.libraryShelfRequestSerial = Math.max(0, Number(app.state.libraryShelfRequestSerial) || 0) + 1;
    app.state.libraryShelfAbortController = null;
    app.state.libraryShelfRequestPromise = null;
    app.state.libraryShelfRequestKey = '';
    setShelfLoading(app, false, '');
  } else {
    // Shelf does not consume the tree/explorer background catalogs. Stop both
    // in-flight jobs immediately rather than finishing them off-screen.
    const focusedRequestKey = app.state.libraryFocusedFolderRequest;
    app.state.libraryFocusedFolderAbortController?.abort?.();
    app.state.libraryFolderIndexAbortController?.abort?.();
    app.state.libraryFocusedFolderGeneration = Math.max(0, Number(app.state.libraryFocusedFolderGeneration) || 0) + 1;
    app.state.libraryFolderIndexGeneration = Math.max(0, Number(app.state.libraryFolderIndexGeneration) || 0) + 1;
    app.state.libraryFullCatalogGeneration = Math.max(0, Number(app.state.libraryFullCatalogGeneration) || 0) + 1;
    if (focusedRequestKey !== null && focusedRequestKey !== undefined) discardPartialFocusedFolder(app, focusedRequestKey);
    app.state.libraryFocusedFolderLoading?.clear?.();
    app.state.libraryFocusedFolderLoadingGeneration?.clear?.();
    app.state.libraryFocusedFolderRequest = null;
    app.state.libraryFocusedFolderRequestPromise = null;
    app.state.libraryFocusedFolderAbortController = null;
    // Partial folder indexes have no consumer on Shelf. Drop them synchronously so
    // a transport that ignores AbortSignal cannot retain a large off-screen array.
    if (!app.state.libraryFolderIndexLoaded) {
      app.state.libraryFolderIndexItems = [];
      app.state.libraryFolderIndexTotal = 0;
      app.state.libraryTreeModelCache = null;
    }
    app.state.libraryFolderIndexRequest = null;
    app.state.libraryFolderIndexAbortController = null;
    app.state.libraryFullCatalogRequest = null;
  }
  app.state.libraryViewMode = next;
  persistLibraryUi(app.state);
  deps.syncLibraryChrome?.(app);
  const restoreSnapshot = snapshots[next] || null;
  if (next !== 'shelf') {
    await deps.loadFullCatalog?.(app, {
      resetScroll:!restoreSnapshot && (next === 'explorer' || !app.state.libraryNavigationTarget?.treePending),
      scrollAnchor:restoreSnapshot?.anchor || null,
      ...(sharedSwitch.shared ? { folderPath:sharedSwitch.path } : {})
    });
    if (restoreSnapshot && !restoreSnapshot.anchor && app.els?.novelList) requestAnimationFrame(() => { app.els.novelList.scrollTop = Math.max(0, Number(restoreSnapshot.scrollTop) || 0); });
  } else {
    if (app.state.libraryNavigationTarget?.novelId) app.state.libraryNavigationTarget.shelfPending = true;
    const canReuseWindow = !!restoreSnapshot?.shelfScrollView && Array.isArray(app.state.libraryShelfItems) && app.state.libraryShelfItems.length > 0 && String(restoreSnapshot.loadedKey || '') === String(app.state.libraryShelfLoadedKey || '');
    if (canReuseWindow) deps.renderLibrary?.(app, { source:'library-view-restore', followActive:false, shelfScrollView:restoreSnapshot.shelfScrollView });
    else await deps.loadShelfPage?.(app, { reset:true, preserveScroll:!!restoreSnapshot?.shelfScrollView, preserveLoadedWindow:!!restoreSnapshot?.shelfScrollView, shelfScrollView:restoreSnapshot?.shelfScrollView || null });
  }
  return next;
}

export async function setLibraryShelfScopeRuntime(app, scope, deps = {}) {
  const next = validScope(scope);
  if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode) return app.state.libraryShelfScope;
  if (app.state.libraryShelfScope === next && app.state.libraryShelfItems.length) return next;
  app.state.libraryNavigationPersistedUi = null;
  clearLibraryBulkSelectionState(app, { reason:'scope-change' });
  app.state.libraryShelfScope = next;
  app.state.libraryShelfSort = next === 'recent' ? 'recent' : 'title';
  persistLibraryUi(app.state);
  deps.syncLibraryChrome?.(app);
  await deps.loadShelfPage?.(app, { reset:true });
  return next;
}

export function syncLibraryShelfChromeRuntime(app) {
  const mode = ['files','explorer'].includes(app?.state?.libraryViewMode) ? app.state.libraryViewMode : 'shelf';
  const shelfMode = mode === 'shelf';
  const scope = validScope(app?.state?.libraryShelfScope);
  document.body?.classList.toggle('library-shelf-mode', shelfMode);
  document.body?.classList.toggle('library-tree-mode', mode === 'files');
  document.body?.classList.toggle('library-explorer-mode', mode === 'explorer');
  if (document.body) document.body.dataset.libraryDensity = validDensity(app?.state?.libraryShelfDensity);
  if (app.els.librarySortSelect) app.els.librarySortSelect.value = validSort(app?.state?.libraryShelfSort, scope);
  app.els.sidebar?.classList.toggle('library-shelf-sidebar', shelfMode);
  if (app.els.libraryPanelTitle) app.els.libraryPanelTitle.textContent = '서재';
  if (app.els.search) app.els.search.placeholder = shelfMode ? '작품명 또는 폴더 검색' : (mode === 'explorer' ? '현재 서재에서 작품·폴더 검색' : '작품·회차·파일 검색');
  [app.els.libraryViewShelf, app.els.libraryViewFiles, app.els.libraryViewExplorer].forEach(button => {
    if (!button) return;
    const active = button.dataset.libraryView === mode;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', active ? 'true' : 'false');
    button.tabIndex = active ? 0 : -1;
  });
  if (app.els.libraryScopeTabs) app.els.libraryScopeTabs.hidden = !shelfMode;
  if (app.els.libraryUserTagsBtn) app.els.libraryUserTagsBtn.hidden = !shelfMode;
  if (app.els.libraryShelfSummary) app.els.libraryShelfSummary.hidden = !shelfMode;
  if (app.els.libraryFilterPopover) {
    if (!shelfMode && app.els.libraryFilterPopover.open) app.els.libraryFilterPopover.open = false;
    app.els.libraryFilterPopover.hidden = !shelfMode;
    document.body?.classList.toggle('library-filter-open', shelfMode && !!app.els.libraryFilterPopover.open);
  }
  if (app.els.libraryActiveFilters) app.els.libraryActiveFilters.hidden = !shelfMode || !app.els.libraryActiveFilters.children.length;
  if (shelfMode) syncLibraryShelfFilterUi(app, { details:!!app.els.libraryFilterPopover?.open });
  if (app.els.libraryQuickList) app.els.libraryQuickList.hidden = shelfMode || !app.els.libraryQuickList.children.length;
  const bulk = app.els.expandAllBtn?.closest?.('.folder-bulk-actions');
  if (bulk) bulk.hidden = shelfMode;
  [app.els.libraryScopeAll, app.els.libraryScopeFavorites, app.els.libraryScopeRecent].forEach(button => {
    if (!button) return;
    const active = button.dataset.libraryScope === scope;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', active ? 'true' : 'false');
    button.tabIndex = active ? 0 : -1;
  });
  const counts = app.state.libraryShelfCounts || {};
  const hasCount = key => Object.prototype.hasOwnProperty.call(counts, key);
  if (app.els.libraryScopeAllCount) app.els.libraryScopeAllCount.textContent = String(Math.max(0, hasCount('all') ? Number(counts.all) || 0 : (scope === 'all' ? app.state.libraryShelfTotal : 0)));
  if (app.els.libraryScopeFavoritesCount) app.els.libraryScopeFavoritesCount.textContent = String(Math.max(0, hasCount('favorites') ? Number(counts.favorites) || 0 : app.state.favorites?.size || 0));
  if (app.els.libraryScopeRecentCount) {
    const recentCount = hasCount('recent') ? Number(counts.recent) || 0 : getLibraryRecentNovelCountRuntime(app.state.recents);
    app.els.libraryScopeRecentCount.textContent = String(Math.max(0, recentCount));
  }
  if (app.els.libraryShelfSummary && shelfMode) {
    if (app.state.libraryShelfLoading && !app.state.libraryShelfItems.length) app.els.libraryShelfSummary.textContent = '서재를 불러오는 중…';
    else if (app.state.libraryShelfError) app.els.libraryShelfSummary.textContent = `불러오기 실패 · ${app.state.libraryShelfError}`;
    else app.els.libraryShelfSummary.textContent = `${Math.max(app.state.libraryShelfLoadedCount, app.state.libraryShelfItems.length).toLocaleString('ko-KR')} / ${Math.max(app.state.libraryShelfTotal, app.state.libraryShelfLoadedCount, app.state.libraryShelfItems.length).toLocaleString('ko-KR')} 작품`;
  }
}

function coverHue(title) {
  let hash = 0;
  for (const ch of String(title || '')) hash = ((hash << 5) - hash + ch.charCodeAt(0)) | 0;
  return Math.abs(hash) % 360;
}

function createShelfCard(app, novel) {
  const title = String(novel?.title || novel?.fileName || 'Untitled');
  const active = String(app.state.current?.novel?.id || '') === String(novel.id || '') || novelMatchesNavigationTarget(novel, app.state.libraryNavigationTarget);
  const ratio = getProgressRatioForState(app.state, novel);
  const percent = Math.round(Math.max(0, Math.min(1, Number(ratio) || 0)) * 100);
  const favorite = isNovelFavoriteForState(app.state, novel);
  const bulkMode = app.state.libraryBulkSelectionMode === true;
  const bulkSelected = bulkMode && app.state.libraryBulkSelectedNovelIds instanceof Set && app.state.libraryBulkSelectedNovelIds.has(String(novel.id || ''));
  const countLabel = novel.isMultiFile ? `${Math.max(0, Number(novel.episodeCount) || 0)}화` : '단일 작품';
  const category = String(novel.categoryPath || '').split(/\s*>\s*|\//).filter(Boolean).slice(-1)[0] || '서재';
  const coverLetter = () => createEl('span', { class:'library-shelf-cover-letter', text:title.trim().slice(0, 1) || 'T', dataset:{ assetFallback:'cover' } });
  const cover = novel.coverUrl
    ? installImageFallback(
      createEl('img', { class:'library-shelf-cover-image', src:novel.coverUrl, alt:'', loading:'lazy', decoding:'async' }),
      coverLetter,
      { label:'library-cover', url:novel.coverUrl }
    )
    : coverLetter();
  const openButton = createEl('button', {
    class:'library-shelf-open-btn',
    type:'button',
    'aria-label':`${title} 이어 읽기`
  }, [
    createEl('span', { class:'library-shelf-cover' }, [
      cover,
      createEl('span', { class:'library-shelf-cover-kind', text:countLabel }),
      createEl('span', { class:'library-shelf-cover-progress', 'aria-hidden':'true' }, createEl('span', { style:`width:${percent}%` }))
    ]),
    createEl('span', { class:'library-shelf-card-copy' }, [
      createEl('span', { class:'library-shelf-card-title', text:title, title }),
      createEl('span', { class:'library-shelf-card-meta', text:[novel.author || '', category, percent > 0 ? `진행 ${percent}%` : '미독서'].filter(Boolean).join(' · ') }),
      novel.description ? createEl('span', { class:'library-shelf-card-description', text:novel.description, title:novel.description }) : null,
      Array.isArray(novel.tags) && novel.tags.length ? createEl('span', { class:'library-shelf-card-tags' }, novel.tags.slice(0, 4).map(tag => createEl('span', { class:'library-shelf-card-tag', text:`#${tag}` }))) : null,
      novel.metadata ? createEl('span', { class:'library-shelf-metadata-source', text:'웹 메타데이터 적용됨' }) : null,
      Number(novel.hiddenVariantCount) > 0
        ? createEl('span', { class:'library-shelf-variant-hint', text:`중복·이전 판본 ${Number(novel.hiddenVariantCount).toLocaleString('ko-KR')}개 묶음` })
        : null
    ])
  ]);
  const activeScope = validScope(app.state.libraryShelfScope);
  return createEl('article', {
    class:`library-shelf-card novel-item${active ? ' active' : ''}${activeScope !== 'all' ? ' has-scope-remove' : ''}${bulkSelected ? ' is-bulk-selected' : ''}`,
    role:'listitem',
    'aria-selected':bulkSelected ? 'true' : 'false',
    dataset:{ novelId:novel.id, libraryShelfCard:'1', bulkSelected:bulkSelected ? '1' : '0' },
    style:`--library-cover-hue:${coverHue(title)}`
  }, [
    createEl('span', { class:'library-shelf-bulk-check', 'aria-hidden':'true', text:bulkSelected ? '✓' : '' }),
    openButton,
    createEl('button', {
      class:`library-shelf-favorite-btn${favorite ? ' active' : ''}`,
      type:'button',
      title:favorite ? '즐겨찾기 해제' : '즐겨찾기 추가',
      'aria-label':favorite ? `${title} 즐겨찾기 해제` : `${title} 즐겨찾기 추가`,
      'aria-pressed':favorite ? 'true' : 'false',
      dataset:{ libraryShelfAction:'favorite', novelId:novel.id },
      text:favorite ? '★' : '☆'
    }),
    activeScope === 'all' ? null : createEl('button', {
      class:'library-shelf-scope-remove-btn',
      type:'button',
      title:activeScope === 'favorites' ? '즐겨찾기에서 제거' : '최근 항목에서 제거',
      'aria-label':activeScope === 'favorites' ? `${title} 즐겨찾기에서 제거` : `${title} 최근 항목에서 제거`,
      dataset:{ libraryShelfAction:'scope-remove', libraryShelfScope:activeScope, novelId:novel.id },
      text:activeScope === 'favorites' ? '즐겨찾기 해제' : '최근에서 제거'
    }),
    createEl('button', {
      class:'library-action-btn library-shelf-menu-btn',
      type:'button',
      title:'작품 정보와 관리',
      'aria-label':`${title} 작품 정보와 관리`,
      dataset:{ type:'novel', novelId:novel.id },
      text:'⋯'
    })
  ]);
}

function createShelfPruneNotice(app) {
  const dropped = Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0);
  if (!dropped) return null;
  const loadingPrevious = app.state.libraryShelfLoading && app.state.libraryShelfLoadingDirection === 'previous';
  return createEl('div', {
    class:'library-shelf-prune-notice library-shelf-previous-loader',
    role:'status',
    'aria-live':'polite',
    dataset:{ libraryShelfDomBudgetPass:LIBRARY_SHELF_DOM_BUDGET_PASS, libraryShelfPreviousAutoload:LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS }
  }, [
    createEl('span', { text:loadingPrevious ? '이전 작품을 불러오는 중…' : `이전 작품 ${dropped.toLocaleString('ko-KR')}개 · 위로 스크롤하면 자동으로 불러옵니다.` }),
    createEl('button', { type:'button', disabled:loadingPrevious, dataset:{ libraryShelfAction:'load-previous' }, text:loadingPrevious ? '불러오는 중…' : '이전 목록 불러오기' })
  ]);
}

function createShelfFooter(app, items) {
  const loadedCount = Math.max(Number(app.state.libraryShelfLoadedCount) || 0, Number(app.state.libraryShelfDroppedCount) + items.length);
  if (app.state.libraryShelfNextCursor) {
    return createEl('div', {
      class:'library-shelf-auto-loader',
      role:'status',
      'aria-live':'polite',
      dataset:{ libraryShelfAutoload:LIBRARY_SHELF_AUTOLOAD_PASS }
    }, [
      createEl('span', { class:'library-shelf-auto-loader-spinner', 'aria-hidden':'true' }),
      createEl('span', { text:app.state.libraryShelfLoading ? '다음 작품을 불러오는 중…' : `스크롤하면 자동으로 이어집니다 · ${Math.max(0, app.state.libraryShelfTotal - loadedCount).toLocaleString('ko-KR')}개 남음` })
    ]);
  }
  return createEl('div', { class:'library-shelf-end', text:`${loadedCount.toLocaleString('ko-KR')}개 작품을 모두 불러왔습니다.` });
}

function renderShelfAppendPage(app, box, items, options = {}) {
  const appendFrom = Math.max(0, Number(app.state.libraryShelfAppendFrom) || 0);
  const grid = box.querySelector?.('.library-shelf-grid');
  if (!grid || options.source !== 'shelf-load-more-complete' || appendFrom > items.length) return false;
  const prunedCount = Math.max(0, Number(app.state.libraryShelfPrunedLastCount) || 0);
  const existingCards = Array.from(grid.querySelectorAll?.('.library-shelf-card') || []);
  const anchor = existingCards[Math.min(prunedCount, Math.max(0, existingCards.length - 1))] || null;
  const anchorTop = anchor?.getBoundingClientRect?.().top ?? null;
  existingCards.slice(0, prunedCount).forEach(node => node.remove());
  items.slice(appendFrom).forEach(novel => grid.append(createShelfCard(app, novel)));
  if (anchor && anchorTop != null && anchor.isConnected) {
    const delta = (anchor.getBoundingClientRect?.().top ?? anchorTop) - anchorTop;
    if (Number.isFinite(delta) && Math.abs(delta) > 0.5) box.scrollTop += delta;
  }
  box.querySelectorAll?.('.library-shelf-load-more,.library-shelf-auto-loader,.library-shelf-end,.library-shelf-prune-notice').forEach(node => node.remove());
  const notice = createShelfPruneNotice(app);
  if (notice) box.insertBefore(notice, grid);
  box.append(createShelfFooter(app, items));
  app.state.libraryShelfAppendFrom = -1;
  app.state.libraryShelfPrunedLastCount = 0;
  box.dataset.libraryShelfDomBudgetPass = LIBRARY_SHELF_DOM_BUDGET_PASS;
  box.classList.remove('novel-list-rendering');
  box.dispatchEvent?.(new CustomEvent('library-shelf-rendered', { detail:{ pass:LIBRARY_SHELF_AUTOLOAD_PASS, source:options.source || '' } }));
  return true;
}

export function renderLibraryShelfRuntime(app, box, options = {}) {
  syncLibraryShelfChromeRuntime(app);
  box.classList.remove('library-explorer-active');
  box.classList.remove('library-virtual-active');
  delete box.dataset.libraryVirtualActive;
  box.classList.add('library-shelf-active');
  const items = Array.isArray(app.state.libraryShelfItems) ? app.state.libraryShelfItems : [];
  if (options.source === 'shelf-load-previous-start') {
    const previousLoader = box.querySelector?.('.library-shelf-previous-loader');
    if (previousLoader) {
      const label = previousLoader.querySelector?.('span:first-child');
      const button = previousLoader.querySelector?.('button[data-library-shelf-action="load-previous"]');
      if (label) label.textContent = '이전 작품을 불러오는 중…';
      if (button) { button.disabled = true; button.textContent = '불러오는 중…'; }
      box.classList.remove('novel-list-rendering');
      return { rendered:true, mode:'shelf', count:items.length, prependPending:true, pass:LIBRARY_SHELF_BIDIRECTIONAL_WINDOW_PASS };
    }
  }
  if (options.source === 'shelf-load-more-start') {
    const autoLoader = box.querySelector?.('.library-shelf-auto-loader');
    if (autoLoader) {
      const label = autoLoader.querySelector?.('span:last-child');
      if (label) label.textContent = '다음 작품을 불러오는 중…';
      box.classList.remove('novel-list-rendering');
      return { rendered:true, mode:'shelf', count:items.length, appendPending:true, pass:LIBRARY_SHELF_APPEND_RENDER_PASS };
    }
  }
  if (renderShelfAppendPage(app, box, items, options)) {
    return { rendered:true, mode:'shelf', count:items.length, appended:true, pass:LIBRARY_SHELF_APPEND_RENDER_PASS };
  }
  const fragment = document.createDocumentFragment();
  if (app.state.libraryShelfLoading && !items.length) {
    const skeleton = createEl('div', { class:'library-shelf-grid library-shelf-skeleton', 'aria-hidden':'true' });
    for (let i = 0; i < 8; i += 1) skeleton.append(createEl('div', { class:'library-shelf-card skeleton-card' }));
    fragment.append(skeleton);
  } else if (!items.length) {
    const hasSearch = !!String(app.state.libraryFilter || '').trim();
    const hasFilters = libraryShelfFilterCount(app.state.libraryShelfFilters) > 0;
    const scoped = validScope(app.state.libraryShelfScope) !== 'all';
    const recoveryActions = app.state.libraryShelfError ? [
      createEl('button', { class:'library-shelf-retry-btn', type:'button', dataset:{ libraryShelfAction:'retry' }, text:'다시 시도' })
    ] : [
      hasSearch ? createEl('button', { class:'library-shelf-retry-btn', type:'button', dataset:{ libraryShelfAction:'clear-search' }, text:'검색 지우기' }) : null,
      hasFilters ? createEl('button', { class:'library-shelf-retry-btn', type:'button', dataset:{ libraryShelfAction:'clear-filters' }, text:'필터 초기화' }) : null,
      (hasSearch || hasFilters || scoped) ? createEl('button', { class:'library-shelf-retry-btn', type:'button', dataset:{ libraryShelfAction:'show-all' }, text:'전체 보기' }) : null
    ].filter(Boolean);
    fragment.append(createEl('div', { class:'library-shelf-empty' }, [
      createEl('div', { class:'library-shelf-empty-icon', text:app.state.libraryShelfError ? '!' : '⌕' }),
      createEl('strong', { text:app.state.libraryShelfError ? '서재를 불러오지 못했습니다.' : '표시할 작품이 없습니다.' }),
      createEl('span', { text:app.state.libraryShelfError || (hasSearch || hasFilters ? '검색어나 필터 조건을 조정해 보세요.' : '다른 범위를 선택해 보세요.') }),
      recoveryActions.length ? createEl('div', { class:'library-empty-actions' }, recoveryActions) : null
    ]));
  } else {
    const grid = createEl('div', { class:'library-shelf-grid', role:'list', 'aria-label':'서재 작품 목록' });
    items.forEach(novel => grid.append(createShelfCard(app, novel)));
    const notice = createShelfPruneNotice(app);
    if (notice) fragment.append(notice);
    fragment.append(grid);
    fragment.append(createShelfFooter(app, items));
  }
  box.replaceChildren(fragment);
  const shelfScrollRestored = options.shelfScrollView ? restoreShelfScrollView(box, options.shelfScrollView) : false;
  app.state.libraryShelfAppendFrom = -1;
  app.state.libraryShelfPrunedLastCount = 0;
  box.dataset.libraryShelfDomBudgetPass = LIBRARY_SHELF_DOM_BUDGET_PASS;
  if (!shelfScrollRestored && options.followActive) {
    const activeCard = box.querySelector?.('.library-shelf-card.active');
    if (activeCard) {
      try { activeCard.scrollIntoView({ block:'center', inline:'nearest' }); } catch {}
    }
  } else if (!shelfScrollRestored && options.resetScroll) box.scrollTop = 0;
  box.classList.remove('novel-list-rendering');
  box.dispatchEvent?.(new CustomEvent('library-shelf-rendered', { detail:{ pass:LIBRARY_SHELF_AUTOLOAD_PASS, source:options.source || '' } }));
  return { rendered:true, mode:'shelf', count:items.length, pass:LIBRARY_SHELF_RUNTIME_PASS };
}

export function installLibraryShelfControlsRuntime(app, on, deps = {}) {
  const switchView = mode => deps.switchView?.(app, mode);
  const viewTabs = [app.els.libraryViewShelf, app.els.libraryViewFiles, app.els.libraryViewExplorer].filter(Boolean);
  const scopeTabs = [app.els.libraryScopeAll, app.els.libraryScopeFavorites, app.els.libraryScopeRecent].filter(Boolean);
  installLibraryShelfFilterControls(app, on, { loadShelfPage:deps.loadShelfPage, syncShelfChrome:syncLibraryShelfChromeRuntime });
  const densitySelect = document.getElementById('library-density-select');
  if (densitySelect) {
    densitySelect.value = validDensity(app.state.libraryShelfDensity);
    densitySelect.disabled = false;
    on(densitySelect, 'change', () => {
      const nextDensity = validDensity(densitySelect.value);
      const mobileSheetOpen = !!app?.els?.libraryFilterPopover?.open && (document.body?.dataset?.clientProfile === 'mobile' || window.matchMedia?.('(max-width: 640px)')?.matches === true || Number(window.innerWidth) <= 640);
      if (mobileSheetOpen) {
        app.state.libraryShelfDensityDraft = nextDensity;
        syncLibraryShelfFilterUi(app, { filters:app.state.libraryShelfFilterDraft ?? app.state.libraryShelfFilters, details:true, draft:true });
        return;
      }
      app.state.libraryShelfDensity = nextDensity;
      persistLibraryUi(app.state);
      syncLibraryShelfChromeRuntime(app);
    });
  }

  const installTabKeys = (tabs, activate) => {
    tabs.forEach((button, index) => on(button, 'keydown', event => {
      let nextIndex = -1;
      if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') nextIndex = 0;
      else if (event.key === 'End') nextIndex = tabs.length - 1;
      if (nextIndex < 0) return;
      event.preventDefault();
      const next = tabs[nextIndex];
      next?.focus?.();
      return activate(next);
    }));
  };
  on(app.els.libraryViewShelf, 'click', () => switchView('shelf'));
  on(app.els.libraryViewFiles, 'click', () => switchView('files'));
  on(app.els.libraryViewExplorer, 'click', () => switchView('explorer'));
  scopeTabs.forEach(button => {
    on(button, 'click', () => deps.setScope?.(app, button?.dataset?.libraryScope || 'all'));
  });
  installTabKeys(viewTabs, button => switchView(button?.dataset?.libraryView || 'shelf'));
  installTabKeys(scopeTabs, button => deps.setScope?.(app, button?.dataset?.libraryScope || 'all'));
  on(app.els.novelList, 'click', ev => {
    const target = ev.target instanceof Element ? ev.target : null;
    const action = target?.closest?.('[data-library-shelf-action]');
    if (!action || !app.els.novelList.contains(action)) return;
    ev.preventDefault();
    ev.stopPropagation();
    ev.stopImmediatePropagation?.();
    const kind = String(action.dataset.libraryShelfAction || '');
    if (kind === 'load-more') return deps.loadShelfPage?.(app, { reset:false });
    if (kind === 'load-previous') return deps.loadShelfPage?.(app, { reset:false, prepend:true, source:'manual-previous' });
    if (kind === 'retry' || kind === 'restart') return deps.loadShelfPage?.(app, { reset:true });
    if (kind === 'clear-search') {
      app.state.libraryFilter = '';
      if (app.els.search) app.els.search.value = '';
      persistLibraryUi(app.state);
      return deps.loadShelfPage?.(app, { reset:true, source:'empty-clear-search' });
    }
    if (kind === 'clear-filters') {
      app.state.libraryShelfFilters = normalizeLibraryShelfFilters({});
      persistLibraryUi(app.state);
      syncLibraryShelfFilterUi(app);
      return deps.loadShelfPage?.(app, { reset:true, source:'empty-clear-filters' });
    }
    if (kind === 'show-all') {
      app.state.libraryFilter = '';
      app.state.libraryShelfFilters = normalizeLibraryShelfFilters({});
      app.state.libraryShelfScope = 'all';
      if (app.els.search) app.els.search.value = '';
      persistLibraryUi(app.state);
      deps.syncLibraryChrome?.(app);
      syncLibraryShelfFilterUi(app);
      return deps.loadShelfPage?.(app, { reset:true, source:'empty-show-all' });
    }
    if (kind === 'scope-remove') {
      const scope = validScope(action.dataset.libraryShelfScope || app.state.libraryShelfScope);
      const novelId = String(action.dataset.novelId || '');
      const result = scope === 'favorites' ? deps.toggleFavorite?.(app, novelId, { render:false }) : deps.removeRecent?.(app, novelId);
      if (result?.changed) {
        app.state.libraryShelfItems = (app.state.libraryShelfItems || []).filter(item => String(item?.id || '') !== novelId);
        app.state.libraryShelfTotal = Math.max(0, Number(app.state.libraryShelfTotal) - 1);
        const countKey = scope === 'favorites' ? 'favorites' : 'recent';
        app.state.libraryShelfCounts = { ...(app.state.libraryShelfCounts || {}), [countKey]:Math.max(0, Number(app.state.libraryShelfCounts?.[countKey]) - 1) };
        deps.syncLibraryChrome?.(app);
        deps.renderLibrary?.(app, { source:`${scope}-scope-remove`, followActive:false });
      }
      return result;
    }
    if (kind === 'favorite') {
      const result = deps.toggleFavorite?.(app, action.dataset.novelId || '');
      if (app.state.libraryShelfScope === 'favorites' && result?.changed && !result.isFavorite) {
        app.state.libraryShelfItems = (app.state.libraryShelfItems || []).filter(item => String(item?.id || '') !== String(result.novelId || ''));
        app.state.libraryShelfTotal = Math.max(0, Number(app.state.libraryShelfTotal) - 1);
        app.state.libraryShelfCounts = { ...(app.state.libraryShelfCounts || {}), favorites:Math.max(0, Number(app.state.libraryShelfCounts?.favorites) - 1) };
        deps.syncLibraryChrome?.(app);
        deps.renderLibrary?.(app, { source:'favorite-scope-remove', followActive:false });
      }
    }
  }, { capture:true });
  on(app.els.novelList, 'keydown', ev => {
    const target = ev.target instanceof Element ? ev.target : null;
    const card = target?.closest?.('.library-shelf-card');
    if (!card || !app.els.novelList.contains(card) || target.closest('button,a,input,select,textarea')) return;
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      return deps.openNovelFromElement?.(app, card);
    }
  });
  const headerScrollState = createLibraryHeaderScrollState({
    initialTop:Number(app.els.novelList?.scrollTop) || 0,
    initialCompact:document.body?.classList.contains('library-header-compact') === true
  });
  const updateCompactHeader = () => {
    const result = headerScrollState.update(Number(app.els.novelList?.scrollTop) || 0);
    applyLibraryHeaderCompactState(document.body, result);
  };
  const markAutoLoadUserActivity = () => {
    app.state.libraryShelfAutoLoadActivitySerial = Math.max(0, Number(app.state.libraryShelfAutoLoadActivitySerial) || 0) + 1;
  };
  const autoLoadCooldownReady = callback => {
    const now = Date.now();
    const notBefore = Math.max(0, Number(app.state.libraryShelfAutoLoadNotBefore) || 0);
    if (now >= notBefore) return true;
    clearTimeout(app.state.libraryShelfAutoLoadTimer || 0);
    app.state.libraryShelfAutoLoadTimer = window.setTimeout(callback, Math.max(40, notBefore - now));
    return false;
  };
  const maybeAutoLoadPrevious = (source = 'scroll') => {
    if (app.state.libraryViewMode !== 'shelf' || app.state.libraryShelfLoading) return false;
    if (Math.max(0, Number(app.state.libraryShelfDroppedCount) || 0) <= 0) return false;
    const activitySerial = Math.max(0, Number(app.state.libraryShelfAutoLoadActivitySerial) || 0);
    const lastRequestActivitySerial = Math.max(0, Number(app.state.libraryShelfAutoLoadLastPreviousActivitySerial) || 0);
    if (activitySerial <= lastRequestActivitySerial) return false;
    const box = app.els.novelList;
    if (!box) return false;
    const threshold = Math.max(280, Math.round(box.clientHeight * 0.48));
    if ((Number(box.scrollTop) || 0) > threshold) return false;
    if (!autoLoadCooldownReady(() => maybeAutoLoadPrevious(`${source}-cooldown`))) return false;
    const now = Date.now();
    app.state.libraryShelfAutoLoadLastPreviousActivitySerial = activitySerial;
    app.state.libraryShelfAutoLoadNotBefore = now + LIBRARY_SHELF_AUTOLOAD_COOLDOWN_MS;
    Promise.resolve(deps.loadShelfPage?.(app, { reset:false, prepend:true, source:`auto-previous-${source}` })).catch(() => {});
    return true;
  };
  const maybeAutoLoadNext = (source = 'scroll') => {
    if (app.state.libraryViewMode !== 'shelf' || !app.state.libraryShelfNextCursor || app.state.libraryShelfLoading) return false;
    const activitySerial = Math.max(0, Number(app.state.libraryShelfAutoLoadActivitySerial) || 0);
    const lastRequestActivitySerial = Math.max(0, Number(app.state.libraryShelfAutoLoadLastRequestActivitySerial) || 0);
    if (activitySerial <= lastRequestActivitySerial) return false;
    const box = app.els.novelList;
    if (!box) return false;
    const remaining = Math.max(0, box.scrollHeight - box.scrollTop - box.clientHeight);
    const threshold = Math.max(420, Math.round(box.clientHeight * 0.72));
    if (remaining > threshold) return false;
    if (!autoLoadCooldownReady(() => maybeAutoLoadNext(`${source}-cooldown`))) return false;
    const now = Date.now();
    app.state.libraryShelfAutoLoadLastRequestActivitySerial = activitySerial;
    app.state.libraryShelfAutoLoadNotBefore = now + LIBRARY_SHELF_AUTOLOAD_COOLDOWN_MS;
    Promise.resolve(deps.loadShelfPage?.(app, { reset:false, source:`auto-next-${source}` })).catch(() => {});
    return true;
  };
  let libraryHeaderTouchY = null;
  let libraryShelfScrollRaf = 0;
  const revealCompactHeader = () => {
    applyLibraryHeaderCompactState(document.body, headerScrollState.reveal(Number(app.els.novelList?.scrollTop) || 0));
  };
  const scheduleShelfScrollWork = () => {
    if (libraryShelfScrollRaf) return;
    const schedule = typeof window.requestAnimationFrame === 'function'
      ? window.requestAnimationFrame.bind(window)
      : callback => window.setTimeout(callback, 0);
    libraryShelfScrollRaf = schedule(() => {
      libraryShelfScrollRaf = 0;
      updateCompactHeader();
      if (!maybeAutoLoadPrevious('scroll')) maybeAutoLoadNext('scroll');
    });
  };
  on(app.els.novelList, 'wheel', event => {
    markAutoLoadUserActivity();
    if (Number(event.deltaY) < -2) revealCompactHeader();
  }, { passive:true });
  on(app.els.novelList, 'touchstart', event => {
    libraryHeaderTouchY = Number(event.touches?.[0]?.clientY);
  }, { passive:true });
  on(app.els.novelList, 'touchmove', event => {
    markAutoLoadUserActivity();
    const nextY = Number(event.touches?.[0]?.clientY);
    if (Number.isFinite(nextY) && Number.isFinite(libraryHeaderTouchY) && nextY - libraryHeaderTouchY > 5) revealCompactHeader();
    if (Number.isFinite(nextY)) libraryHeaderTouchY = nextY;
  }, { passive:true });
  on(app.els.novelList, 'touchend', () => { libraryHeaderTouchY = null; }, { passive:true });
  on(app.els.novelList, 'pointerdown', event => {
    if (event.target === app.els.novelList) markAutoLoadUserActivity();
  }, { passive:true });
  on(app.els.novelList, 'keydown', event => {
    if (['ArrowDown','PageDown','End',' ','ArrowUp','PageUp','Home'].includes(event.key)) markAutoLoadUserActivity();
    if (['ArrowUp','PageUp','Home'].includes(event.key)) revealCompactHeader();
  });
  on(app.els.novelList, 'scroll', () => {
    scheduleShelfScrollWork();
  }, { passive:true });
  on(app.els.novelList, 'library-shelf-rendered', () => {
    const top = Number(app.els.novelList?.scrollTop) || 0;
    const result = top <= 28 ? headerScrollState.reset(top, false) : headerScrollState.update(top);
    applyLibraryHeaderCompactState(document.body, result);
  });
  updateCompactHeader();
  syncLibraryShelfChromeRuntime(app);
}

export function applyFullCatalogStateRuntime(state, payload) {
  return applyLibraryCatalogState(state, payload);
}
