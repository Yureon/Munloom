import { createEl } from '../core/utils.mjs';
import { normalizeLibraryShelfFilters, normalizeLibraryTagFacetMinCount, persistLibraryUi } from '../state/app-state.mjs';
import { clearLibraryBulkSelectionState } from './library-bulk-selection.mjs';
import { activateMobileSheetState } from './ui/mobile-sheet-state.mjs';

export const LIBRARY_SHELF_FILTER_UI_PASS = 'v685-library-shelf-filter-ui-pass';
export const LIBRARY_FILTER_BATCH_APPLY_PASS = 'v734-library-filter-batch-apply-pass';
export const LIBRARY_FILTER_BATCH_WAIT_MS = 220;
export const LIBRARY_LARGE_FACET_BROWSER_PASS = 'v736-library-large-facet-browser-pass';
export const LIBRARY_FILTER_MOBILE_COMMIT_PASS = 'v736-library-filter-mobile-commit-pass';
export const LIBRARY_FACET_REQUEST_CONSISTENCY_PASS = 'v737-library-facet-request-consistency-pass';
const FACET_PAGE_LIMIT = 120;
const FACET_RENDER_STEP = 120;
const FACET_RENDER_MAX = 360;
export const LIBRARY_TAG_FACET_THRESHOLD_PASS = 'v601-library-tag-facet-threshold-pass';
const TAG_RENDER_LIMIT = 180;

const FILTER_DEFS = Object.freeze([
{ key:'publicationStatuses', label:'연재 상태', element:'libraryFilterStatusOptions', labels:{ complete:'완결', ongoing:'연재·미표기' } },
{ key:'authors', label:'작가', element:'libraryFilterAuthorOptions', searchElement:'libraryAuthorFilterSearch', moreElement:'libraryAuthorLoadMore', remoteKind:'authors', renderLimit:FACET_RENDER_MAX },
{ key:'categories', label:'분류', element:'libraryFilterCategoryOptions', searchElement:'libraryCategoryFilterSearch', moreElement:'libraryCategoryLoadMore', remoteKind:'categories', renderLimit:FACET_RENDER_MAX },
{ key:'groupKinds', label:'구성', element:'libraryFilterGroupOptions', labels:{ single:'단일 파일', series:'다중 화', sequence:'연속 파일', variants:'판본 묶음' } },
{ key:'metadataStatuses', label:'메타데이터', element:'libraryFilterMetadataStatusOptions', labels:{ applied:'적용됨', missing:'없음' } },
{ key:'metadataProviderIds', label:'Provider', element:'libraryFilterProviderOptions', searchElement:'libraryProviderFilterSearch', moreElement:'libraryProviderLoadMore', remoteKind:'metadataProviderIds', renderLimit:FACET_RENDER_MAX },
{ key:'folderPaths', label:'폴더', element:'libraryFilterFolderOptions', searchElement:'libraryFolderFilterSearch', moreElement:'libraryFolderLoadMore', remoteKind:'folderPaths', renderLimit:FACET_RENDER_MAX },
{ key:'tags', label:'태그', element:'libraryFilterTagOptions' }
]);

export function libraryShelfFilterCount(filters = {}) {
const normalized = normalizeLibraryShelfFilters(filters);
return Object.values(normalized).reduce((sum, values) => sum + values.length, 0);
}

export function libraryShelfFilterSignature(filters = {}) {
const normalized = normalizeLibraryShelfFilters(filters);
return FILTER_DEFS.map(def => `${def.key}:${normalized[def.key].slice().sort((a,b) => a.localeCompare(b, 'ko')).join('|')}`).join('::');
}

export function toggleLibraryShelfFilterValue(filters = {}, key = '', value = '') {
const normalized = normalizeLibraryShelfFilters(filters);
if (!Object.prototype.hasOwnProperty.call(normalized, key)) return normalized;
const text = String(value || '').trim();
if (!text) return normalized;
const values = new Set(normalized[key]);
if (values.has(text)) values.delete(text);
else values.add(text);
return normalizeLibraryShelfFilters({ ...normalized, [key]:Array.from(values) });
}

function normalizedTagDistribution(items = [], distribution = null) {
const rows = (Array.isArray(items) ? items : []).map(item => ({ value:String(item?.value || '').trim(), count:Math.max(0, Math.floor(Number(item?.count) || 0)) })).filter(item => item.value && item.count > 0);
const declared = Math.max(0, Math.floor(Number(distribution?.distinct) || 0));
const supplied = (Array.isArray(distribution?.histogram) ? distribution.histogram : []).map(item => ({ count:Math.max(0, Math.floor(Number(item?.count) || 0)), tags:Math.max(0, Math.floor(Number(item?.tags) || 0)) })).filter(item => item.count && item.tags).sort((a,b) => b.count-a.count);
const suppliedTotal = supplied.reduce((sum,item) => sum+item.tags, 0);
if (suppliedTotal && (!declared || declared === suppliedTotal)) return { histogram:supplied, tagTotal:suppliedTotal, totalUsage:supplied.reduce((sum,item) => sum+item.count*item.tags, 0) };
const counts = new Map();
rows.forEach(item => counts.set(item.count, (counts.get(item.count) || 0)+1));
return { histogram:Array.from(counts, ([count,tags]) => ({ count,tags })).sort((a,b) => b.count-a.count), tagTotal:rows.length, totalUsage:rows.reduce((sum,item) => sum+item.count,0) };
}
function tagCountAtRank(histogram, rank) {
let seen = 0;
for (const item of histogram) if ((seen += item.tags) >= rank) return Math.max(1,item.count);
return 1;
}
function tagVisibleCount(histogram, minCount) {
return histogram.reduce((sum,item) => sum+(item.count >= minCount ? item.tags : 0),0);
}
export function automaticLibraryTagFacetPolicy(items = [], distribution = null) {
const { histogram,tagTotal,totalUsage } = normalizedTagDistribution(items,distribution);
const averageUsage = tagTotal ? totalUsage/tagTotal : 0;
if (tagTotal <= 36) return { minCount:1,tagTotal,totalUsage,averageUsage,targetVisible:tagTotal,visibleEstimate:tagTotal,histogram };
const targetVisible = Math.min(tagTotal,Math.max(48,Math.min(240,Math.ceil(tagTotal*(tagTotal > 400 ? .48 : tagTotal > 160 ? .55 : .65)))));
const minimumVisible = Math.min(tagTotal,Math.max(16,Math.ceil(tagTotal*.08)));
const minCount = Math.max(1,Math.min(Math.max(tagCountAtRank(histogram,targetVisible),Math.ceil(Math.log2(averageUsage+1)/1.7)),tagCountAtRank(histogram,minimumVisible)));
return { minCount,tagTotal,totalUsage,averageUsage,targetVisible,visibleEstimate:tagVisibleCount(histogram,minCount),histogram };
}
export function automaticLibraryTagFacetMinCount(items = [], distribution = null) { return automaticLibraryTagFacetPolicy(items,distribution).minCount; }
export function effectiveLibraryTagFacetMinCount(state = {}, tagItems = state?.libraryShelfFacets?.tags) {
const setting = normalizeLibraryTagFacetMinCount(state?.libraryTagFacetMinCount);
return setting === 'auto' ? automaticLibraryTagFacetMinCount(tagItems,state?.libraryShelfTagDistribution) : Math.max(1,Number(setting) || 1);
}

function labelFor(def, value) {
return def.labels?.[value] || value;
}

function tagKey(value) {
return String(value || '').trim().toLocaleLowerCase('ko-KR');
}

function ensureFacetBrowserState(app, def) {
if (!def?.remoteKind || !app?.state) return null;
if (!app.state.libraryShelfFacetBrowser || typeof app.state.libraryShelfFacetBrowser !== 'object') app.state.libraryShelfFacetBrowser = {};
const current = app.state.libraryShelfFacetBrowser[def.key];
if (current && typeof current === 'object') return current;
const created = { query:'', items:[], total:0, nextOffset:null, hasMore:false, loading:false, error:'', visibleLimit:FACET_RENDER_STEP, requestSerial:0, requestController:null };
app.state.libraryShelfFacetBrowser[def.key] = created;
return created;
}

function facetBrowserTotal(app, def, stats = null) {
const browser = ensureFacetBrowserState(app, def);
if (!browser) return Math.max(0, Number(stats?.total) || 0);
if (browser.query) return Math.max(0, Number(browser.total) || Number(stats?.matchingTotal) || 0);
const declared = Math.max(0, Number(app?.state?.libraryShelfFacetTotals?.[def.key]) || 0);
return Math.max(declared, Number(browser.total) || 0, Number(stats?.matchingTotal) || Number(stats?.total) || 0);
}

function mergeFacetBrowserValues(app, def, baseValues = [], selected = new Set()) {
const browser = ensureFacetBrowserState(app, def);
if (!browser) return { values:baseValues, matchingTotal:baseValues.length, browser:null };
const queryKey = tagKey(browser.query);
const selectedItems = baseValues.filter(item => selected.has(String(item?.value || '').trim()));
const localMatches = queryKey ? baseValues.filter(item => tagKey(item?.value).includes(queryKey)) : baseValues;
const remoteMatches = Array.isArray(browser.items) ? browser.items.filter(item => !queryKey || tagKey(item?.value).includes(queryKey)) : [];
const values = mergeFacetItems(selectedItems, remoteMatches, localMatches);
return { values, matchingTotal:facetBrowserTotal(app, def, { total:values.length, matchingTotal:values.length }), browser };
}

function ensureFacetBrowserStatusNode(input) {
const tools = input?.closest?.('.library-facet-browser-tools');
if (!tools?.parentElement) return null;
let node = tools.nextElementSibling;
if (!node?.classList?.contains?.('library-facet-browser-status')) {
node = createEl('div', { class:'library-facet-browser-status', role:'status', 'aria-live':'polite', hidden:true });
tools.after(node);
}
return node;
}

function syncFacetBrowserUi(app, def, stats = {}) {
if (!def?.remoteKind) return;
const browser = ensureFacetBrowserState(app, def);
const input = app?.els?.[def.searchElement];
const more = app?.els?.[def.moreElement];
if (input && input.value !== browser.query) input.value = browser.query;
if (input) input.dataset.largeFacetBrowserPass = LIBRARY_LARGE_FACET_BROWSER_PASS;
const statusNode = ensureFacetBrowserStatusNode(input);
const total = facetBrowserTotal(app, def, stats);
const rendered = Math.max(0, Number(stats.rendered) || 0);
const hiddenRendered = Math.max(0, Number(stats.renderHidden) || 0);
const atRenderCap = rendered >= FACET_RENDER_MAX && (!!browser.hasMore || total > rendered);
if (statusNode) {
statusNode.dataset.facetRequestConsistencyPass = LIBRARY_FACET_REQUEST_CONSISTENCY_PASS;
if (browser.error) {
const retry = createEl('button', { class:'library-facet-retry empty-action-btn', type:'button', text:'다시 시도' });
retry.addEventListener('click', () => { void loadFacetBrowserPage(app, def, { reset:true, query:browser.query }); });
statusNode.replaceChildren(createEl('span', { text:`불러오지 못했습니다: ${browser.error}` }), retry);
statusNode.hidden = false;
} else if (browser.loading) {
statusNode.textContent = browser.query ? `“${browser.query}” 검색 중…` : '필터 항목을 불러오는 중…';
statusNode.hidden = false;
} else if (atRenderCap) {
statusNode.textContent = `최대 ${FACET_RENDER_MAX}개까지 표시합니다. 검색어로 범위를 좁혀주세요.`;
statusNode.hidden = false;
} else if (browser.query && total > 0) {
statusNode.textContent = `“${browser.query}” 검색 ${total.toLocaleString('ko-KR')}개`;
statusNode.hidden = false;
} else {
statusNode.hidden = true;
statusNode.replaceChildren();
}
}
if (!more) return;
const canGrowRender = hiddenRendered > 0 && (Number(browser.visibleLimit) || FACET_RENDER_STEP) < FACET_RENDER_MAX;
const canLoadRemote = (Number(browser.visibleLimit) || FACET_RENDER_STEP) < FACET_RENDER_MAX && (!!browser.hasMore || total > Math.max(rendered, Array.isArray(browser.items) ? browser.items.length : 0));
more.hidden = !(canGrowRender || canLoadRemote);
more.disabled = !!browser.loading;
more.textContent = browser.loading ? '불러오는 중…' : browser.query ? `검색 결과 더 보기${total ? ` (${total})` : ''}` : `더 보기${total ? ` (${total})` : ''}`;
more.dataset.largeFacetBrowserPass = LIBRARY_LARGE_FACET_BROWSER_PASS;
}

async function loadFacetBrowserPage(app, def, options = {}) {
const browser = ensureFacetBrowserState(app, def);
if (!browser || typeof app?.api?.novelShelfFilterFacets !== 'function') return browser;
const reset = options.reset === true;
if (browser.loading && !reset) return browser;
const query = String(options.query ?? browser.query ?? '').trim().slice(0, 160);
if (reset) browser.requestController?.abort?.();
const localLoaded = Array.isArray(app?.state?.libraryShelfFacets?.[def.key]) ? app.state.libraryShelfFacets[def.key].length : 0;
const offset = reset ? 0 : (Number.isFinite(Number(browser.nextOffset)) && browser.nextOffset != null ? Math.max(0, Number(browser.nextOffset)) : (query ? 0 : localLoaded));
const serial = Math.max(0, Number(browser.requestSerial) || 0) + 1;
const controller = typeof AbortController === 'function' ? new AbortController() : null;
browser.requestSerial = serial;
browser.requestController = controller;
browser.query = query;
browser.loading = true;
browser.error = '';
if (reset) { browser.items = []; browser.total = 0; browser.nextOffset = 0; browser.hasMore = false; browser.visibleLimit = FACET_RENDER_STEP; }
syncLibraryShelfFilterUi(app, { details:true, draft:!!app.state.libraryShelfFilterDraft });
try {
const payload = await app.api.novelShelfFilterFacets({ kind:def.remoteKind, query, offset, limit:FACET_PAGE_LIMIT }, controller ? { signal:controller.signal } : undefined);
if (serial !== browser.requestSerial || query !== browser.query) return browser;
const incoming = Array.isArray(payload?.items) ? payload.items : [];
browser.items = reset ? incoming : mergeFacetItems(browser.items, incoming);
browser.total = Math.max(browser.items.length, Number(payload?.total) || 0);
browser.nextOffset = payload?.nextOffset == null ? null : Math.max(0, Number(payload.nextOffset) || 0);
browser.hasMore = !!payload?.hasMore;
return browser;
} catch (error) {
if (serial !== browser.requestSerial || error?.name === 'AbortError') return browser;
browser.error = error?.message || String(error);
return browser;
} finally {
if (serial === browser.requestSerial) {
if (browser.requestController === controller) browser.requestController = null;
browser.loading = false;
syncLibraryShelfFilterUi(app, { details:true, draft:!!app.state.libraryShelfFilterDraft });
}
}
}

function facetValues(state, def, activeFilters = null) {
const source = state?.libraryShelfFacets?.[def.key];
const selected = new Set(normalizeLibraryShelfFilters(activeFilters ?? state?.libraryShelfFilters)[def.key]);
const values = Array.isArray(source) ? source.slice() : [];
for (const value of selected) {
if (!values.some(item => String(item?.value || '') === value)) values.push({ value, count:0 });
}
if (def.key !== 'tags') return { values, total:values.length, hidden:0, minCount:1 };

const policy = automaticLibraryTagFacetPolicy(values, state?.libraryShelfTagDistribution);
const minCount = normalizeLibraryTagFacetMinCount(state?.libraryTagFacetMinCount) === 'auto'
? policy.minCount
: effectiveLibraryTagFacetMinCount(state, values);
const userDefinitions = new Set([
...(Array.isArray(state?.libraryShelfFacetUserTags) ? state.libraryShelfFacetUserTags : []),
...(Array.isArray(state?.userTags) ? state.userTags : [])
].map(tagKey).filter(Boolean));
const selectedKeys = new Set(Array.from(selected, tagKey));
const visible = values.filter(item => {
const key = tagKey(item?.value);
const count = Math.max(0, Number(item?.count) || 0);
return count >= minCount || selectedKeys.has(key) || userDefinitions.has(key);
});
const forcedBelowThreshold = new Set(visible
.filter(item => Math.max(0, Number(item?.count) || 0) < minCount)
.map(item => tagKey(item?.value))
.filter(Boolean)).size;
const distributionVisible = tagVisibleCount(policy.histogram, minCount);
return {
values:visible,
available:values.length,
total:Math.max(values.length, policy.tagTotal),
hidden:Math.max(0, policy.tagTotal - distributionVisible - forcedBelowThreshold),
minCount,
userDefinitionCount:userDefinitions.size,
policy
};
}

function mergeFacetItems(...groups) {
const out = [];
const seen = new Set();
for (const group of groups) {
for (const item of (Array.isArray(group) ? group : [])) {
const key = tagKey(item?.value);
if (!key || seen.has(key)) continue;
seen.add(key);
out.push(item);
}
}
return out;
}

function renderFacetOptions(app, def, activeFilters = null) {
const box = app?.els?.[def.element];
if (!box) return { values:[], total:0, hidden:0, minCount:1 };
const normalizedActiveFilters = normalizeLibraryShelfFilters(activeFilters ?? app.state.libraryShelfFilters);
const selected = new Set(normalizedActiveFilters[def.key]);
const stats = facetValues(app.state, def, normalizedActiveFilters);
let values = stats.values;
let matchingTotal = values.length;
let renderHidden = 0;
let query = def.key === 'tags' ? String(app.state.libraryTagFilterQuery || '').trim() : '';
if (def.remoteKind) {
const merged = mergeFacetBrowserValues(app, def, values, selected);
values = merged.values;
matchingTotal = merged.matchingTotal;
query = String(merged.browser?.query || '').trim();
}
if (def.key === 'tags') {
const queryKey = tagKey(query);
const remoteSearch = tagKey(app.state.libraryShelfTagSearch?.query) === queryKey
? app.state.libraryShelfTagSearch?.items
: [];
const selectedItems = values.filter(item => selected.has(String(item?.value || '').trim()));
const localMatches = queryKey ? values.filter(item => tagKey(item?.value).includes(queryKey)) : values;
const remoteMatches = queryKey ? (Array.isArray(remoteSearch) ? remoteSearch : []).filter(item => tagKey(item?.value).includes(queryKey)) : [];
const candidates = mergeFacetItems(selectedItems, remoteMatches, localMatches);
matchingTotal = queryKey
? Math.max(candidates.length, Number(app.state.libraryShelfTagSearch?.total) || 0)
: candidates.length;
const active = candidates.filter(item => selected.has(String(item?.value || '').trim()));
const inactive = candidates.filter(item => !selected.has(String(item?.value || '').trim()));
const room = Math.max(0, TAG_RENDER_LIMIT-active.length);
const maximumOffset = Math.max(0, inactive.length-room);
const requestedOffset = queryKey ? 0 : Math.max(0, Math.floor(Number(app.state.libraryTagRenderOffset) || 0));
const renderOffset = Math.min(maximumOffset, requestedOffset);
if (!queryKey) app.state.libraryTagRenderOffset = renderOffset;
values = mergeFacetItems(active, inactive.slice(renderOffset, renderOffset+room));
renderHidden = Math.max(0, matchingTotal-values.length);
box.dataset.tagRenderBudgetPass = 'v603-library-tag-render-budget-pass';
box.dataset.tagRendered = String(values.length);
box.dataset.tagMatchingTotal = String(matchingTotal);
}
if (def.renderLimit && values.length > 0) {
const browser = def.remoteKind ? ensureFacetBrowserState(app, def) : null;
const visibleLimit = browser ? Math.min(def.renderLimit, Math.max(FACET_RENDER_STEP, Number(browser.visibleLimit) || FACET_RENDER_STEP)) : def.renderLimit;
if (values.length > visibleLimit) {
const activeValues = values.filter(item => selected.has(String(item?.value || '').trim()));
const inactiveValues = values.filter(item => !selected.has(String(item?.value || '').trim()));
values = mergeFacetItems(activeValues, inactiveValues.slice(0, Math.max(0, visibleLimit-activeValues.length)));
}
renderHidden = Math.max(renderHidden, matchingTotal-values.length);
}
const resultStats = { ...stats, values, matchingTotal, rendered:values.length, renderHidden, query };
if (!values.length) {
const emptyText = app.state.libraryShelfFacetsLoading
? '불러오는 중…'
: def.key === 'tags' && query
? '검색 조건에 맞는 태그가 없습니다.'
: def.key === 'tags' && stats.hidden > 0
? '현재 태그 표시 기준을 만족하는 태그가 없습니다.'
: '선택 가능한 항목이 없습니다.';
box.replaceChildren(createEl('span', { class:'library-filter-empty', text:emptyText }));
return resultStats;
}
const fragment = document.createDocumentFragment();
values.forEach(item => {
const value = String(item?.value || '').trim();
if (!value) return;
const active = selected.has(value);
fragment.append(createEl('button', {
class:`library-filter-option${active ? ' active' : ''}`,
type:'button',
'aria-pressed':active ? 'true' : 'false',
dataset:{ libraryFilterKey:def.key, libraryFilterValue:value },
title:`${def.label}: ${labelFor(def, value)}`
}, [
createEl('span', { text:labelFor(def, value) }),
createEl('span', { class:'library-filter-option-count', text:String(Math.max(0, Number(item?.count) || 0)) })
]));
});
box.replaceChildren(fragment);
return resultStats;
}

function syncTagThresholdUi(app, stats = {}) {
const setting = normalizeLibraryTagFacetMinCount(app?.state?.libraryTagFacetMinCount);
if (app?.state) app.state.libraryTagFacetMinCount = setting;
if (app?.els?.libraryTagMinCount) app.els.libraryTagMinCount.value = setting;
if (!app?.els?.libraryTagThresholdNote) return;
if (app.state.libraryShelfFacetsLoading) {
app.els.libraryTagThresholdNote.textContent = '태그 사용 빈도를 계산하는 중…';
return;
}
const minCount = Math.max(1, Number(stats.minCount) || effectiveLibraryTagFacetMinCount(app.state));
const policy = stats.policy && typeof stats.policy === 'object' ? stats.policy : automaticLibraryTagFacetPolicy(app?.state?.libraryShelfFacets?.tags, app?.state?.libraryShelfTagDistribution);
const mode = setting === 'auto'
? `자동 기준 ${minCount}개 이상 · 전체 ${Math.max(0, Number(policy.tagTotal) || 0)}개 태그·평균 ${Math.max(0, Number(policy.averageUsage) || 0).toFixed(1)}회 분포 반영`
: minCount <= 1 ? '태그 빈도 제한 없음' : `${minCount}개 작품 이상`;
const hidden = Math.max(0, Number(stats.hidden) || 0);
const renderHidden = Math.max(0, Number(stats.renderHidden) || 0);
const query = String(app.state.libraryTagFilterQuery || '').trim();
const pageState = app.state.libraryShelfTagPage || {};
if (app.els.libraryTagFilterSearch && app.els.libraryTagFilterSearch.value !== query) app.els.libraryTagFilterSearch.value = query;
const searchState = app.state.libraryShelfTagSearch || {};
const activePageState = query ? searchState : pageState;
const loadedTagCount = query
? Math.max(0, Number(searchState.items?.length) || 0)
: Math.max(0, Number(app.state.libraryShelfFacets?.tags?.length) || 0);
const renderOffset = Math.max(0, Math.floor(Number(app.state.libraryTagRenderOffset) || 0));
if (app.els.libraryTagPrevious) {
app.els.libraryTagPrevious.hidden = renderOffset < 1;
app.els.libraryTagPrevious.disabled = !!activePageState.loading;
}
if (app.els.libraryTagLoadMore) {
const hasLocalNext = renderOffset + TAG_RENDER_LIMIT < Math.max(loadedTagCount, Number(stats.matchingTotal) || 0);
app.els.libraryTagLoadMore.hidden = !hasLocalNext && !activePageState.hasMore;
app.els.libraryTagLoadMore.disabled = !!activePageState.loading;
app.els.libraryTagLoadMore.textContent = activePageState.loading ? '불러오는 중…' : '다음 태그';
}
const renderNote = renderHidden ? `화면 성능을 위해 ${Math.max(0, Number(stats.rendered) || 0)}개만 표시` : '';
const searchNote = query ? `“${query}” 검색 ${Math.max(0, Number(stats.matchingTotal) || 0)}개` : '';
const pageNote = pageState.hasMore ? `현재 ${Math.max(0, Number(app.state.libraryShelfFacets?.tags?.length) || 0)}개 로드` : '';
const userNote = (Array.isArray(app.state.libraryShelfFacetUserTags) ? app.state.libraryShelfFacetUserTags.length : 0) > 0
? '사용 중인 사용자 태그는 항상 표시'
: '';
app.els.libraryTagThresholdNote.textContent = [mode, hidden ? `희소 태그 ${hidden}개 숨김` : '숨긴 태그 없음', searchNote, renderNote, pageNote, userNote].filter(Boolean).join(' · ');
app.els.libraryTagThresholdNote.dataset.tagThresholdPass = LIBRARY_TAG_FACET_THRESHOLD_PASS;
}

export function syncLibraryShelfFilterUi(app, options = {}) {
const implicitDraft = app?.els?.libraryFilterPopover?.open && app?.state?.libraryShelfFilterDraft ? app.state.libraryShelfFilterDraft : null;
const filters = normalizeLibraryShelfFilters(options.filters ?? implicitDraft ?? app?.state?.libraryShelfFilters);
if (app?.state && options.filters === undefined && !implicitDraft) app.state.libraryShelfFilters = filters;
const count = libraryShelfFilterCount(filters);
if (app.els.libraryFilterCount) {
app.els.libraryFilterCount.textContent = String(count);
app.els.libraryFilterCount.hidden = count < 1;
}
if (app.els.libraryFilterTrigger) {
app.els.libraryFilterTrigger.classList.toggle('active', count > 0);
app.els.libraryFilterTrigger.setAttribute('aria-label', count ? `서재 필터 ${count}개 적용됨` : '서재 필터');
}
if (app.els.libraryFilterClear) app.els.libraryFilterClear.disabled = count < 1;
let tagStats = { values:[], total:0, hidden:0, minCount:effectiveLibraryTagFacetMinCount(app?.state), policy:automaticLibraryTagFacetPolicy(app?.state?.libraryShelfFacets?.tags, app?.state?.libraryShelfTagDistribution) };
const renderDetails = options.details !== false;
if (renderDetails) {
FILTER_DEFS.forEach(def => {
const stats = renderFacetOptions(app, def, filters);
if (def.key === 'tags') tagStats = stats;
syncFacetBrowserUi(app, def, stats);
});
syncTagThresholdUi(app, tagStats);
}
if (app.els.libraryActiveFilters) {
const fragment = document.createDocumentFragment();
FILTER_DEFS.forEach(def => filters[def.key].forEach(value => {
fragment.append(createEl('button', {
class:'library-active-filter-chip',
type:'button',
dataset:{ libraryFilterRemoveKey:def.key, libraryFilterRemoveValue:value },
title:`${labelFor(def, value)} 필터 해제`
}, [createEl('span', { text:labelFor(def, value) }), createEl('span', { 'aria-hidden':'true', text:'×' })]));
}));
app.els.libraryActiveFilters.replaceChildren(fragment);
app.els.libraryActiveFilters.hidden = count < 1;
}
if (app.els.libraryFilterStatus) {
const filterDraftChanged = (options.draft === true || !!implicitDraft) && libraryShelfFilterSignature(filters) !== libraryShelfFilterSignature(app.state.libraryShelfFilters);
const sortDraftChanged = app.state.libraryShelfSortDraft != null && app.state.libraryShelfSortDraft !== app.state.libraryShelfSort;
const densityDraftChanged = app.state.libraryShelfDensityDraft != null && app.state.libraryShelfDensityDraft !== app.state.libraryShelfDensity;
const draftChanged = filterDraftChanged || sortDraftChanged || densityDraftChanged;
const draftParts = [filterDraftChanged ? `${count}개 조건` : '', sortDraftChanged ? '정렬' : '', densityDraftChanged ? '카드 크기' : ''].filter(Boolean);
app.els.libraryFilterStatus.textContent = app.state.libraryShelfFacetsError
? `필터 항목을 불러오지 못했습니다: ${app.state.libraryShelfFacetsError}`
: draftChanged ? `${draftParts.join(' · ')} 변경 · 적용 버튼을 눌러 목록에 반영합니다.`
: count ? `${count}개 필터 적용 중` : '같은 항목 안에서는 하나라도 일치, 다른 항목끼리는 모두 일치하는 작품을 표시합니다.';
if (app.els.libraryFilterApply) app.els.libraryFilterApply.disabled = !draftChanged;
if (app.els.libraryFilterApply) app.els.libraryFilterApply.dataset.mobileCommitPass = LIBRARY_FILTER_MOBILE_COMMIT_PASS;
}
return { count, filters, tagStats, pass:LIBRARY_SHELF_FILTER_UI_PASS };
}

let shelfFacetsRuntimePromise;
export async function loadLibraryShelfFacets(app, options = {}) {
shelfFacetsRuntimePromise ||= import('./library-shelf-facets-runtime.mjs');
const runtime = await shelfFacetsRuntimePromise;
return runtime.loadLibraryShelfFacetsRuntime(app, options, { syncLibraryShelfFilterUi });
}

export function installLibraryShelfFilterControls(app, on, deps = {}) {
const isMobileSheet = () => document.body?.dataset?.clientProfile === 'mobile' || window.matchMedia?.('(max-width: 640px)')?.matches === true || Number(window.innerWidth) <= 640;
const sortSelect = app?.els?.librarySortSelect;
if (sortSelect) {
  sortSelect.value = app.state.libraryShelfSort === 'recent' ? 'recent' : 'title';
  on(sortSelect, 'change', () => {
    if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode) return;
    const nextSort = sortSelect.value === 'recent' ? 'recent' : 'title';
    if (isMobileSheet() && app?.els?.libraryFilterPopover?.open) {
      app.state.libraryShelfSortDraft = nextSort;
      syncLibraryShelfFilterUi(app, { filters:app.state.libraryShelfFilterDraft ?? app.state.libraryShelfFilters, details:true, draft:true });
      return;
    }
    app.state.libraryShelfSort = nextSort;
    persistLibraryUi(app.state);
    void deps.loadShelfPage?.(app, { reset:true, source:'shelf-sort-change' });
  });
}
const commitFilters = async (next, source = 'facet-filter-change') => {
if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode) return;
app.state.libraryNavigationPersistedUi = null;
clearLibraryBulkSelectionState(app, { reason:'facet-filter-change' });
app.state.libraryShelfFilters = normalizeLibraryShelfFilters(next);
app.state.libraryShelfFilterDraft = null;
persistLibraryUi(app.state);
syncLibraryShelfFilterUi(app);
await deps.loadShelfPage?.(app, { reset:true, source });
};
const scheduleDesktopCommit = next => {
if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode) return;
app.state.libraryNavigationPersistedUi = null;
clearLibraryBulkSelectionState(app, { reason:'facet-filter-change' });
app.state.libraryShelfFilters = normalizeLibraryShelfFilters(next);
persistLibraryUi(app.state);
syncLibraryShelfFilterUi(app);
window.clearTimeout(app.state.libraryShelfFilterApplyTimer || 0);
app.state.libraryShelfFilterApplyTimer = window.setTimeout(() => {
  app.state.libraryShelfFilterApplyTimer = 0;
  void deps.loadShelfPage?.(app, { reset:true, source:'facet-filter-batched' });
}, LIBRARY_FILTER_BATCH_WAIT_MS);
};
const updateDraft = next => {
app.state.libraryShelfFilterDraft = normalizeLibraryShelfFilters(next);
syncLibraryShelfFilterUi(app, { filters:app.state.libraryShelfFilterDraft, details:true, draft:true });
};
const currentInteractiveFilters = () => isMobileSheet()
? normalizeLibraryShelfFilters(app.state.libraryShelfFilterDraft ?? app.state.libraryShelfFilters)
: normalizeLibraryShelfFilters(app.state.libraryShelfFilters);
const handleInteractiveChange = next => isMobileSheet() ? updateDraft(next) : scheduleDesktopCommit(next);
let tagControlsPromise = null;
const ensureTagControls = () => {
if (!tagControlsPromise) tagControlsPromise = import('./library-tag-filter-controls.mjs').then(runtime => {
runtime.installLibraryTagFilterControlsRuntime(app, on, {
syncLibraryShelfFilterUi,
effectiveLibraryTagFacetMinCount,
loadLibraryShelfFacets
});
return runtime;
});
return tagControlsPromise;
};
const clearMobileSheetDraft = () => {
  app.state.libraryShelfFilterDraft = null;
  app.state.libraryShelfSortDraft = null;
  app.state.libraryShelfDensityDraft = null;
  if (sortSelect) sortSelect.value = app.state.libraryShelfSort === 'recent' ? 'recent' : 'title';
  if (app?.els?.libraryDensitySelect) app.els.libraryDensitySelect.value = ['compact','default','large'].includes(app.state.libraryShelfDensity) ? app.state.libraryShelfDensity : 'default';
};

const commitMobileSheet = async () => {
  if (app.state.libraryBulkSelectionBusy && app.state.libraryBulkSelectionMode) return;
  const nextFilters = normalizeLibraryShelfFilters(app.state.libraryShelfFilterDraft ?? app.state.libraryShelfFilters);
  const nextSort = app.state.libraryShelfSortDraft === 'recent' ? 'recent' : 'title';
  const nextDensity = ['compact','default','large'].includes(app.state.libraryShelfDensityDraft) ? app.state.libraryShelfDensityDraft : app.state.libraryShelfDensity;
  const filterChanged = libraryShelfFilterSignature(nextFilters) !== libraryShelfFilterSignature(app.state.libraryShelfFilters);
  const sortChanged = nextSort !== app.state.libraryShelfSort;
  const densityChanged = nextDensity !== app.state.libraryShelfDensity;
  app.state.libraryNavigationPersistedUi = null;
  if (filterChanged || sortChanged) clearLibraryBulkSelectionState(app, { reason:'facet-filter-change' });
  app.state.libraryShelfFilters = nextFilters;
  app.state.libraryShelfSort = nextSort;
  app.state.libraryShelfDensity = nextDensity;
  clearMobileSheetDraft();
  persistLibraryUi(app.state);
  deps.syncShelfChrome?.(app);
  syncLibraryShelfFilterUi(app);
  if (filterChanged || sortChanged) await deps.loadShelfPage?.(app, { reset:true, source:'facet-filter-mobile-apply' });
  return { filterChanged, sortChanged, densityChanged, pass:LIBRARY_FILTER_MOBILE_COMMIT_PASS };
};

on(app.els.libraryFilterTrigger, 'pointerdown', () => { ensureTagControls().catch(() => {}); });
on(app.els.libraryFilterTrigger, 'focusin', () => { ensureTagControls().catch(() => {}); });
on(app.els.libraryFilterPopover, 'toggle', () => {
const open = !!app.els.libraryFilterPopover?.open;
document.body?.classList.toggle('library-filter-open', open);
if (!open) {
  clearMobileSheetDraft();
  app.state.libraryFilterMobileSheetDeactivate?.();
  app.state.libraryFilterMobileSheetDeactivate = null;
  return;
}
if (isMobileSheet()) {
  app.state.libraryShelfFilterDraft = normalizeLibraryShelfFilters(app.state.libraryShelfFilters);
  app.state.libraryShelfSortDraft = app.state.libraryShelfSort;
  app.state.libraryShelfDensityDraft = app.state.libraryShelfDensity;
  if (sortSelect) sortSelect.value = app.state.libraryShelfSortDraft;
  if (app?.els?.libraryDensitySelect) app.els.libraryDensitySelect.value = app.state.libraryShelfDensityDraft;
  app.state.libraryFilterMobileSheetDeactivate?.();
  app.state.libraryFilterMobileSheetDeactivate = activateMobileSheetState({
    dialog:app.els.libraryFilterPopover.querySelector?.('.library-filter-panel'),
    trigger:app.els.libraryFilterTrigger,
    onRequestClose:() => { if (app.els.libraryFilterPopover) app.els.libraryFilterPopover.open = false; },
    className:'library-filter-sheet-backdrop'
  });
}
syncLibraryShelfFilterUi(app, isMobileSheet() ? { filters:app.state.libraryShelfFilterDraft, details:true, draft:true } : {});
ensureTagControls().then(() => loadLibraryShelfFacets(app)).catch(() => {});
});
on(app.els.libraryFilterClear, 'click', () => handleInteractiveChange({}));
on(app.els.libraryFilterApply, 'click', async () => {
if (!isMobileSheet()) return;
await commitMobileSheet();
if (app.els.libraryFilterPopover) app.els.libraryFilterPopover.open = false;
});
on(app.els.libraryFilterCancel, 'click', () => {
clearMobileSheetDraft();
syncLibraryShelfFilterUi(app);
if (app.els.libraryFilterPopover) app.els.libraryFilterPopover.open = false;
});
on(app.els.libraryFilterPopover, 'click', event => {
const target = event.target instanceof Element ? event.target : null;
const option = target?.closest?.('[data-library-filter-key][data-library-filter-value]');
if (option) {
event.preventDefault();
handleInteractiveChange(toggleLibraryShelfFilterValue(currentInteractiveFilters(), option.dataset.libraryFilterKey, option.dataset.libraryFilterValue));
}
});
FILTER_DEFS.filter(def => def.remoteKind).forEach(def => {
  const input = app?.els?.[def.searchElement];
  const more = app?.els?.[def.moreElement];
  let timer = 0;
  on(input, 'input', () => {
    const browser = ensureFacetBrowserState(app, def);
    const nextQuery = String(input.value || '').trim().slice(0, 160);
    browser.requestSerial = Math.max(0, Number(browser.requestSerial) || 0) + 1;
    browser.requestController?.abort?.();
    browser.requestController = null;
    browser.loading = false;
    browser.error = '';
    browser.query = nextQuery;
    browser.items = []; browser.total = 0; browser.nextOffset = 0; browser.hasMore = false; browser.visibleLimit = FACET_RENDER_STEP;
    window.clearTimeout(timer);
    syncLibraryShelfFilterUi(app, { filters:currentInteractiveFilters(), details:true, draft:isMobileSheet() });
    if (!nextQuery) return;
    timer = window.setTimeout(() => { void loadFacetBrowserPage(app, def, { reset:true, query:nextQuery }); }, LIBRARY_FILTER_BATCH_WAIT_MS);
  });
  on(more, 'click', () => {
    const browser = ensureFacetBrowserState(app, def);
    const currentLimit = Math.max(FACET_RENDER_STEP, Number(browser.visibleLimit) || FACET_RENDER_STEP);
    const baseCount = mergeFacetBrowserValues(app, def, app?.state?.libraryShelfFacets?.[def.key] || [], new Set(currentInteractiveFilters()[def.key])).values.length;
    if (currentLimit < Math.min(FACET_RENDER_MAX, baseCount)) {
      browser.visibleLimit = Math.min(FACET_RENDER_MAX, currentLimit + FACET_RENDER_STEP);
      syncLibraryShelfFilterUi(app, { filters:currentInteractiveFilters(), details:true, draft:isMobileSheet() });
      return;
    }
    browser.visibleLimit = Math.min(FACET_RENDER_MAX, currentLimit + FACET_RENDER_STEP);
    void loadFacetBrowserPage(app, def, { reset:false });
  });
});

on(app.els.libraryActiveFilters, 'click', event => {
const target = event.target instanceof Element ? event.target : null;
const chip = target?.closest?.('[data-library-filter-remove-key][data-library-filter-remove-value]');
if (!chip) return;
void commitFilters(toggleLibraryShelfFilterValue(app.state.libraryShelfFilters, chip.dataset.libraryFilterRemoveKey, chip.dataset.libraryFilterRemoveValue), 'facet-filter-chip-remove');
});
syncLibraryShelfFilterUi(app);
}
