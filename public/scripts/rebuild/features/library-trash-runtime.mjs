import { createEl } from '../core/utils.mjs';
import { toast } from './ui.mjs';
import { activateModalFocus } from './ui/modal-focus-manager.mjs';
import { showConfirmDialog } from './ui/dialog-prompts.mjs';

export const LIBRARY_TRASH_UI_PASS = 'v710-library-trash-ui-pass';
export const LIBRARY_TRASH_PERMISSION_UI_PASS = 'v711-library-trash-permission-ui-pass';
export const LIBRARY_TRASH_PAGE_SEARCH_PASS = 'v748-library-trash-page-search-pass';
export const LIBRARY_TRASH_BULK_RESTORE_PASS = 'v748-library-trash-bulk-restore-pass';
const TRASH_PAGE_SIZE = 80;

const deletedAtFormatter = (() => {
  try { return new Intl.DateTimeFormat('ko-KR', { dateStyle:'medium', timeStyle:'short' }); }
  catch { return null; }
})();

let trashRefreshGeneration = 0;

function normalizePermissionList(value) {
  return Array.isArray(value) ? value.map(item => String(item || '').trim()).filter(Boolean) : [];
}

export function hasLibraryTrashPermission(snapshot) {
  if (!snapshot?.userId) return false;
  if (typeof snapshot.trashAccessAllowed === 'boolean') return snapshot.trashAccessAllowed;
  return normalizePermissionList(snapshot.folderMutationAccess?.moveFolders).length > 0
    || normalizePermissionList(snapshot.folderMutationAccess?.deleteFolders).length > 0;
}

export function syncLibraryTrashAccessUi(app) {
  const button = app?.els?.libraryTrashBtn;
  if (!button) return { allowed:false, pass:LIBRARY_TRASH_UI_PASS };
  const allowed = hasLibraryTrashPermission(app?.state?.userAccessSnapshot);
  button.hidden = !allowed;
  button.setAttribute('aria-hidden', String(!allowed));
  button.dataset.libraryTrashUiPass = LIBRARY_TRASH_UI_PASS;
  button.dataset.trashAccessPermissionPass = LIBRARY_TRASH_PERMISSION_UI_PASS;
  if (!allowed) closeLibraryTrash(app);
  return { allowed, pass:LIBRARY_TRASH_UI_PASS };
}

function formatDeletedAt(value) {
  const timestamp = Number(value) || 0;
  if (!timestamp) return '';
  try { return deletedAtFormatter ? deletedAtFormatter.format(new Date(timestamp)) : new Date(timestamp).toLocaleString(); }
  catch { return new Date(timestamp).toLocaleString(); }
}

export function formatTrashStoredDuration(value, now = Date.now()) {
  const timestamp = Number(value) || 0;
  if (!timestamp) return '';
  const ms = Math.max(0, Number(now) - timestamp);
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (ms < minute) return '방금 이동됨';
  if (ms < hour) return `보관 ${Math.max(1, Math.floor(ms / minute))}분`;
  if (ms < day) return `보관 ${Math.max(1, Math.floor(ms / hour))}시간`;
  const days = Math.max(1, Math.floor(ms / day));
  if (days < 31) return `보관 ${days}일`;
  if (days < 365) return `보관 ${Math.max(1, Math.floor(days / 30))}개월`;
  return `보관 ${Math.max(1, Math.floor(days / 365))}년`;
}

export function formatTrashBytes(value, exact = true) {
  const bytes = Math.max(0, Number(value) || 0);
  const prefix = exact === false ? '≥ ' : '';
  if (bytes < 1024) return `${prefix}${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let amount = bytes;
  let unit = 'B';
  for (const candidate of units) {
    amount /= 1024;
    unit = candidate;
    if (amount < 1024 || candidate === 'TB') break;
  }
  const digits = amount >= 100 ? 0 : (amount >= 10 ? 1 : 2);
  return `${prefix}${amount.toFixed(digits)} ${unit}`;
}

function itemTypeLabel(type) {
  if (type === 'folder' || type === 'novel-folder') return '폴더';
  if (type === 'episode-file') return '회차 파일';
  return 'TXT 파일';
}

function setTrashStatus(app, text) {
  if (app?.els?.libraryTrashStatus) app.els.libraryTrashStatus.textContent = String(text || '');
}

function setTrashSummary(app, text) {
  if (app?.els?.libraryTrashSummary) app.els.libraryTrashSummary.textContent = String(text || '');
}

export const LIBRARY_TRASH_FOCUS_PASS = 'v734-library-trash-focus-pass';

export function closeLibraryTrash(app) {
  const overlay = app?.els?.libraryTrashOverlay;
  if (!overlay) return;
  trashRefreshGeneration += 1;
  overlay.hidden = true;
  overlay.setAttribute('aria-hidden', 'true');
  app.state.libraryTrashDeactivateFocus?.();
  app.state.libraryTrashDeactivateFocus = null;
}

function oldestDeletedAt(items) {
  return (Array.isArray(items) ? items : []).reduce((oldest, item) => {
    const value = Math.max(0, Number(item?.deletedAt) || 0);
    if (!value) return oldest;
    return !oldest || value < oldest ? value : oldest;
  }, 0);
}

function trashSelectedSet(app) {
  if (!(app?.state?.libraryTrashSelectedIds instanceof Set)) app.state.libraryTrashSelectedIds = new Set();
  return app.state.libraryTrashSelectedIds;
}

function syncTrashSelectionUi(app) {
  const selected=trashSelectedSet(app); const loaded=Array.isArray(app?.state?.libraryTrashItems)?app.state.libraryTrashItems:[];
  if (app?.els?.libraryTrashRestoreSelected) { app.els.libraryTrashRestoreSelected.disabled = selected.size < 1; app.els.libraryTrashRestoreSelected.textContent = selected.size ? `선택 ${selected.size.toLocaleString('ko-KR')}개 복원` : '선택 복원'; }
  if (app?.els?.libraryTrashSelectPage) { const all=!!loaded.length && loaded.every(item=>selected.has(String(item.id||''))); app.els.libraryTrashSelectPage.textContent = all ? '현재 목록 선택 해제' : `현재 목록 ${loaded.length.toLocaleString('ko-KR')}개 선택`; }
}

function renderTrashSummary(app, items, usage = null, total = null) {
  const safeItems = Array.isArray(items) ? items : [];
  if (!safeItems.length) {
    setTrashSummary(app, '자동 삭제 없음');
    return;
  }
  const oldest = oldestDeletedAt(safeItems);
  const duration = oldest ? formatTrashStoredDuration(oldest) : '';
  const totalCount = total == null ? safeItems.length : Math.max(safeItems.length, Number(total) || 0);
  const parts = [totalCount > safeItems.length ? `${totalCount.toLocaleString('ko-KR')}개 중 ${safeItems.length.toLocaleString('ko-KR')}개 표시` : `${safeItems.length.toLocaleString('ko-KR')}개`];
  if (usage) {
    const label = totalCount > safeItems.length ? (usage.sizeExact === false ? '현재 목록 확인 용량' : '현재 목록 용량') : (usage.sizeExact === false ? '확인된 용량' : '총 용량');
    parts.push(`${label} ${formatTrashBytes(usage.totalBytes, usage.sizeExact !== false)}`);
  } else {
    parts.push('용량 계산 중…');
  }
  if (duration) parts.push(`최장 ${duration}`);
  parts.push('자동 삭제 없음');
  setTrashSummary(app, parts.join(' · '));
}

function createOriginalPathNode(item) {
  const pathValue = String(item?.originalRelativePath || '-');
  const value = createEl('span', { class:'library-trash-item-path-value', text:pathValue });
  value.title = pathValue;
  return createEl('div', { class:'library-trash-item-path' }, [
    createEl('span', { class:'library-trash-item-path-label', text:'원래 위치' }),
    value
  ]);
}

function renderTrashItems(app, items) {
  const list=app?.els?.libraryTrashList; if(!list)return;
  const safeItems=Array.isArray(items)?items:[]; const selected=trashSelectedSet(app);
  if(!safeItems.length){list.replaceChildren(createEl('div',{class:'library-trash-empty',text:'조건에 맞는 복원 항목이 없습니다.'})); syncTrashSelectionUi(app); return;}
  list.replaceChildren(...safeItems.map(item=>{
    const id=String(item.id||'');
    const check=document.createElement('input'); check.type='checkbox'; check.className='library-trash-select'; check.dataset.trashId=id; check.checked=selected.has(id); check.setAttribute('aria-label',`${item.title||item.originalRelativePath||'삭제된 항목'} 선택`);
    const restore=createEl('button',{type:'button',class:'library-trash-restore',text:'원래 위치로 복원'}); restore.dataset.trashId=id;
    const size=createEl('span',{class:'library-trash-item-size',text:'용량 계산 중…'}); size.dataset.trashSizeFor=id;
    const metaParts=[createEl('span',{text:itemTypeLabel(item.type)}),size,createEl('span',{text:formatDeletedAt(item.deletedAt)}),createEl('span',{class:'library-trash-item-age',text:formatTrashStoredDuration(item.deletedAt)})];
    const meta=createEl('div',{class:'library-trash-item-meta'}); metaParts.forEach((part,index)=>{if(index)meta.append(createEl('span',{class:'library-trash-meta-separator',text:'·'}));meta.append(part);});
    const main=createEl('div',{class:'library-trash-item-main'},[createEl('div',{class:'library-trash-item-title-row'},[check,createEl('div',{class:'library-trash-item-title',text:item.title||item.originalRelativePath||'삭제된 항목'})]),createOriginalPathNode(item),meta]);
    const row=createEl('article',{class:'library-trash-item',role:'listitem'},[main,restore]); row.dataset.trashId=id; row.dataset.originalRelativePath=String(item.originalRelativePath||''); return row;
  }));
  syncTrashSelectionUi(app);
}

function applyTrashUsage(app, usage) {
  const rows = Array.from(app?.els?.libraryTrashList?.querySelectorAll?.('.library-trash-item[data-trash-id]') || []);
  const byId = new Map((Array.isArray(usage?.items) ? usage.items : []).map(item => [String(item?.id || ''), item]));
  rows.forEach(row => {
    const id = String(row?.dataset?.trashId || '');
    const value = byId.get(id);
    const size = row.querySelector?.('.library-trash-item-size');
    if (!size) return;
    if (!value) {
      size.textContent = '용량 확인 불가';
      return;
    }
    size.textContent = formatTrashBytes(value.sizeBytes, value.sizeExact !== false);
    size.title = value.sizeExact === false
      ? '대형 폴더의 안전한 스캔 상한까지 확인한 최소 용량입니다.'
      : `${Math.max(0, Number(value.fileCount) || 0).toLocaleString('ko-KR')}개 파일`;
  });
}

async function refreshLibraryTrashUsage(app, items, generation) {
  if (!items?.length || generation !== trashRefreshGeneration) return null;
  try {
    const usage = await app.api.trashUsage(items.map(item => String(item?.id || '')).filter(Boolean), { noRedirect:true });
    if (generation !== trashRefreshGeneration) return null;
    applyTrashUsage(app, usage);
    renderTrashSummary(app, items, usage, app.state.libraryTrashTotal);
    return usage;
  } catch {
    if (generation !== trashRefreshGeneration) return null;
    Array.from(app?.els?.libraryTrashList?.querySelectorAll?.('.library-trash-item-size') || []).forEach(node => { node.textContent = '용량 확인 불가'; });
    const oldest = oldestDeletedAt(items);
    const suffix = oldest ? ` · 최장 ${formatTrashStoredDuration(oldest)}` : '';
    setTrashSummary(app, `${Math.max(items.length, Number(app.state.libraryTrashTotal)||0).toLocaleString('ko-KR')}개 · 현재 목록 용량 확인 불가${suffix} · 자동 삭제 없음`);
    return null;
  }
}

export async function refreshLibraryTrash(app, { append = false } = {}) {
  if(!hasLibraryTrashPermission(app?.state?.userAccessSnapshot)){closeLibraryTrash(app);return [];}
  const generation=++trashRefreshGeneration; const query=String(app?.els?.libraryTrashSearch?.value||'').trim(); const sort=String(app?.els?.libraryTrashSort?.value||'deleted_desc');
  const offset=append?Math.max(0,Number(app.state.libraryTrashNextOffset)||0):0;
  setTrashStatus(app,append?'이전 삭제 항목을 더 불러오는 중…':'휴지통을 불러오는 중…'); if(!append)setTrashSummary(app,'');
  const response=await app.api.trashItems({query,sort,offset,limit:TRASH_PAGE_SIZE},{noRedirect:true}); if(generation!==trashRefreshGeneration)return [];
  const page=Array.isArray(response?.items)?response.items:[]; const previous=append&&Array.isArray(app.state.libraryTrashItems)?app.state.libraryTrashItems:[];
  const items=[...previous,...page]; app.state.libraryTrashItems=items; app.state.libraryTrashTotal=Math.max(items.length,Number(response?.total)||0); app.state.libraryTrashNextOffset=response?.nextOffset==null?null:Math.max(0,Number(response.nextOffset)||0);
  const validIds=new Set(items.map(item=>String(item?.id||''))); for(const id of [...trashSelectedSet(app)])if(!validIds.has(id))trashSelectedSet(app).delete(id);
  renderTrashItems(app,items); setTrashStatus(app,items.length?`복원할 항목을 선택하세요. ${items.length.toLocaleString('ko-KR')} / ${app.state.libraryTrashTotal.toLocaleString('ko-KR')} 표시`:(query?'검색 결과가 없습니다.':'휴지통이 비어 있습니다.'));
  renderTrashSummary(app,items,null,app.state.libraryTrashTotal); if(app?.els?.libraryTrashLoadMore){app.els.libraryTrashLoadMore.hidden=app.state.libraryTrashNextOffset==null; app.els.libraryTrashLoadMore.textContent=`이전 삭제 항목 더 보기${app.state.libraryTrashNextOffset!=null?` · ${Math.max(0,app.state.libraryTrashTotal-items.length).toLocaleString('ko-KR')}개 남음`:''}`;}
  void refreshLibraryTrashUsage(app,page.length?page:items.slice(-TRASH_PAGE_SIZE),generation); return items;
}

export async function openLibraryTrash(app) {
  if (!hasLibraryTrashPermission(app?.state?.userAccessSnapshot)) return;
  const overlay = app?.els?.libraryTrashOverlay;
  if (!overlay) return;
  const returnFocus = document.activeElement;
  overlay.hidden = false;
  overlay.setAttribute('aria-hidden', 'false');
  app.state.libraryTrashDeactivateFocus?.();
  app.state.libraryTrashDeactivateFocus = activateModalFocus({
    overlay, dialog:app.els.libraryTrashDialog, initialFocus:app.els.libraryTrashClose, returnFocus,
    onRequestClose:() => closeLibraryTrash(app), accessibleName:'휴지통'
  });
  app.state.libraryTrashItems = []; app.state.libraryTrashTotal = 0; app.state.libraryTrashNextOffset = 0; trashSelectedSet(app).clear();
  try { await refreshLibraryTrash(app); }
  catch (error) {
    renderTrashItems(app, []);
    setTrashSummary(app, '');
    setTrashStatus(app, error?.message || '휴지통을 불러오지 못했습니다.');
  }
}

function restoreConflictMessage(error, fallbackPath = '') {
  const data = error?.data || {};
  const pathValue = String(data.conflictRelativePath || fallbackPath || '').replace(/^원래 위치:\s*/u, '').trim();
  if (error?.code === 'LIBRARY_TRASH_RESTORE_PARENT_CONFLICT' || data.conflictAt === 'parent') {
    return `원래 위치${pathValue ? ` “${pathValue}”` : ''}로 가는 상위 경로 중 폴더가 아닌 항목이 있어 복원하지 않았습니다.`;
  }
  const kindLabel = data.conflictKind === 'directory' ? '폴더'
    : data.conflictKind === 'file' ? '파일'
      : data.conflictKind === 'symlink' ? '심볼릭 링크'
        : '항목';
  return `원래 위치${pathValue ? ` “${pathValue}”` : ''}에 ${kindLabel}이 이미 있어 복원하지 않았습니다.`;
}

async function restoreTrashItem(app, trashId, { confirm = true, refresh = true } = {}) {
  if(!trashId)return {ok:false}; const item=(app.state.libraryTrashItems||[]).find(candidate=>String(candidate?.id||'')===String(trashId))||null; const originalPath=String(item?.originalRelativePath||'');
  if(confirm && !await showConfirmDialog({title:'휴지통 복원',message:`이 항목을 정확한 원래 위치로 복원합니다.\n원래 위치: ${originalPath||'-'}\n\n원래 경로에 다른 파일이 있으면 덮어쓰지 않고 복원을 중단합니다.`,confirmLabel:'원래 위치로 복원'}))return {ok:false,cancelled:true};
  const scrollAnchor=app.library?.captureScrollAnchor?.()||null; setTrashStatus(app,'복원 중…');
  try { const result=await app.api.restoreTrashItem(trashId); trashSelectedSet(app).delete(String(trashId)); if(refresh){toast(app,'success','휴지통 복원',`${result?.originalRelativePath||'원래 위치'}로 복원했습니다.`); await refreshLibraryTrash(app); await app.library?.load?.({source:'trash-restored', preserveScroll:true, preserveLoadedWindow:true, resetScroll:false, scrollAnchor});} return {ok:true,result}; }
  catch(error){ if(error?.code==='LIBRARY_TRASH_RESTORE_CONFLICT'||error?.code==='LIBRARY_TRASH_RESTORE_PARENT_CONFLICT'){const message=restoreConflictMessage(error,originalPath); if(refresh){setTrashStatus(app,message+' 기존 항목을 정리한 뒤 다시 시도하세요.');toast(app,'warn','복원 충돌',message);} return {ok:false,error,message};} if(refresh){setTrashStatus(app,error?.message||'복원하지 못했습니다.');toast(app,'error','휴지통 복원 실패',error?.message||String(error));} return {ok:false,error}; }
}

async function restoreSelectedTrashItems(app) {
  const ids=[...trashSelectedSet(app)]; if(!ids.length)return;
  if(!await showConfirmDialog({title:'선택 항목 일괄 복원',message:`선택한 ${ids.length.toLocaleString('ko-KR')}개 항목을 각각의 원래 위치로 복원할까요?\n충돌 항목은 덮어쓰지 않고 실패로 남깁니다.`,confirmLabel:'선택 복원'}))return;
  const button=app?.els?.libraryTrashRestoreSelected; if(button)button.disabled=true; let ok=0; const failures=[]; const scrollAnchor=app.library?.captureScrollAnchor?.()||null;
  for(let index=0;index<ids.length;index+=1){setTrashStatus(app,`${index+1} / ${ids.length} 복원 중…`); const result=await restoreTrashItem(app,ids[index],{confirm:false,refresh:false}); if(result.ok)ok+=1; else failures.push({id:ids[index],message:result.message||result.error?.message||'복원 실패'});}
  await refreshLibraryTrash(app); await app.library?.load?.({source:'trash-bulk-restored', preserveScroll:true, preserveLoadedWindow:true, resetScroll:false, scrollAnchor});
  toast(app,failures.length?'warn':'success','휴지통 일괄 복원',`복원 ${ok.toLocaleString('ko-KR')}개${failures.length?` · 실패 ${failures.length.toLocaleString('ko-KR')}개`:''}`); setTrashStatus(app,failures.length?`일부 항목을 복원하지 못했습니다: ${failures.slice(0,3).map(item=>item.message).join(' / ')}`:'선택 항목을 복원했습니다.'); syncTrashSelectionUi(app);
}

export function installLibraryTrashRuntime(app, on) {
  syncLibraryTrashAccessUi(app); let searchTimer=0;
  on(app?.els?.libraryTrashBtn,'click',()=>openLibraryTrash(app)); on(app?.els?.libraryTrashClose,'click',()=>closeLibraryTrash(app)); on(app?.els?.libraryTrashDone,'click',()=>closeLibraryTrash(app)); on(app?.els?.libraryTrashRefresh,'click',()=>refreshLibraryTrash(app));
  on(app?.els?.libraryTrashLoadMore,'click',()=>refreshLibraryTrash(app,{append:true}));
  on(app?.els?.libraryTrashSearch,'input',()=>{window.clearTimeout(searchTimer);searchTimer=window.setTimeout(()=>refreshLibraryTrash(app),260);}); on(app?.els?.libraryTrashSort,'change',()=>refreshLibraryTrash(app));
  on(app?.els?.libraryTrashSelectPage,'click',()=>{const set=trashSelectedSet(app),items=app.state.libraryTrashItems||[];const all=!!items.length&&items.every(item=>set.has(String(item.id||'')));items.forEach(item=>{const id=String(item.id||'');if(all)set.delete(id);else set.add(id);});renderTrashItems(app,items);});
  on(app?.els?.libraryTrashRestoreSelected,'click',()=>{void restoreSelectedTrashItems(app);});
  on(app?.els?.libraryTrashOverlay,'click',event=>{if(event.target===app.els.libraryTrashOverlay)closeLibraryTrash(app);});
  on(app?.els?.libraryTrashList,'change',event=>{const input=event.target?.closest?.('.library-trash-select[data-trash-id]');if(!input)return;const set=trashSelectedSet(app),id=String(input.dataset.trashId||'');if(input.checked)set.add(id);else set.delete(id);syncTrashSelectionUi(app);});
  on(app?.els?.libraryTrashList,'click',event=>{const button=event.target?.closest?.('.library-trash-restore[data-trash-id]');if(button)return restoreTrashItem(app,button.dataset.trashId||'');});
  on(document,'txt-reader:user-access-updated',()=>syncLibraryTrashAccessUi(app));
}
