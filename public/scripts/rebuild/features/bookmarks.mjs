import { downloadTextFile } from '../core/utils.mjs';
import { actionToast, toast } from './ui.mjs';
import { showConfirmDialog, showPromptDialog } from './ui/dialog-prompts.mjs';
import { openOptionsFromSnapshot } from './library-paths.mjs';
import { currentSnapshot, persistAndSync } from './bookmarks/model.mjs';
import { renderBookmarks as renderBookmarkList } from './bookmarks/bookmark-view.mjs';

export function installBookmarks(app) {
  app.bookmarksCleanup?.();
  const disposers = [];
  const on = (target, type, handler, options) => {
    if (!target) return;
    target.addEventListener(type, handler, options);
    disposers.push(() => target.removeEventListener(type, handler, options));
  };

  app.bookmarks = {
    addCurrent: () => addCurrentBookmark(app),
    render: () => renderBookmarks(app),
    persist: () => persistAndSync(app),
    goto: bookmark => gotoBookmark(app, bookmark)
  };

  on(app.els.bookmarkBtn, 'click', () => {
    renderBookmarks(app);
    app.openLayer('bookmarkOverlay');
  });
  on(app.els.bookmarkClose, 'click', () => app.closeLayer('bookmarkOverlay'));
  on(app.els.bookmarkAddCurrent, 'click', () => addCurrentBookmark(app));
  on(app.els.bookmarkPrevCurrent, 'click', () => stepBookmark(app, -1));
  on(app.els.bookmarkNextCurrent, 'click', () => stepBookmark(app, 1));
  on(app.els.bookmarkClearAll, 'click', async () => {
    if (!await showConfirmDialog({ title:'북마크 전체 삭제', message:'북마크를 모두 삭제할까요?', confirmLabel:'삭제', danger:true })) return;
    app.state.bookmarks = [];
    persistAndSync(app);
    renderBookmarks(app);
  });

  app.bookmarksCleanup = () => disposers.splice(0).forEach(dispose => {
    try { dispose(); } catch {}
  });
}

const MAX_BOOKMARKS = 1000;

function sameBookmarkPosition(left, right) {
  if (!left || !right) return false;
  if (String(left.novelId || '') !== String(right.novelId || '')) return false;
  if (String(left.episodeId || '') !== String(right.episodeId || '')) return false;
  const aBlock = Number(left.globalBlockIndex);
  const bBlock = Number(right.globalBlockIndex);
  if (Number.isFinite(aBlock) && Number.isFinite(bBlock)) return Math.abs(aBlock - bBlock) <= 1;
  const aRatio = Number(left.documentRatio);
  const bRatio = Number(right.documentRatio);
  if (Number.isFinite(aRatio) && Number.isFinite(bRatio)) return Math.abs(aRatio - bRatio) <= 0.001;
  return Number(left.chunk) === Number(right.chunk) && Math.abs(Number(left.ratio || 0) - Number(right.ratio || 0)) <= 0.01;
}

function addCurrentBookmark(app) {
  const bm = currentSnapshot(app);
  if (!bm) return toast(app, 'info', '북마크', '먼저 작품을 열어주세요.');
  const list = Array.isArray(app.state.bookmarks) ? app.state.bookmarks : [];
  const duplicate = list.find(item => sameBookmarkPosition(item, bm));
  if (duplicate) {
    return actionToast(app, 'info', '이미 저장된 위치', '같거나 매우 가까운 위치의 북마크가 있습니다. 기존 항목을 갱신하거나 별도 북마크로 저장할 수 있습니다.', {
      timeout:12000,
      dismissible:true,
      actions:[
        {
          label:'기존 북마크 갱신',
          onAction:() => {
            app.state.bookmarks = [{ ...duplicate, ...bm, id:duplicate.id, note:duplicate.note || '', ts:Date.now(), updatedAt:Date.now() }, ...list.filter(item => item.id !== duplicate.id)];
            persistAndSync(app); renderBookmarks(app);
          }
        },
        {
          label:'그래도 새로 저장',
          onAction:() => saveNewBookmark(app, bm, list)
        }
      ]
    });
  }
  return saveNewBookmark(app, bm, list);
}


function saveNewBookmark(app, bm, list = []) {
  const current = Array.isArray(app.state.bookmarks) ? app.state.bookmarks : list;
  if (current.length >= MAX_BOOKMARKS) {
    return actionToast(app, 'error', '북마크 한도 도달', `북마크가 ${MAX_BOOKMARKS.toLocaleString()}개입니다. 정리하거나 내보낸 뒤 다시 저장하세요.`, {
      timeout:0,
      dismissible:true,
      actions:[
        { label:'북마크 열기', closeOnSuccess:true, onAction:() => { renderBookmarks(app); app.openLayer?.('bookmarkOverlay'); } },
        { label:'내보내기', closeOnSuccess:false, onAction:() => { exportBookmarks(app); toast(app, 'success', '북마크 내보내기', '북마크 JSON 파일을 저장했습니다.'); } }
      ]
    });
  }
  app.state.bookmarks = [bm, ...current];
  persistAndSync(app);
  renderBookmarks(app);
  toast(app, 'success', '북마크 저장', `${bm.title || '현재 위치'} · ${app.state.bookmarks.length}/${MAX_BOOKMARKS}`);
  return true;
}

function renderBookmarks(app) {
  renderBookmarkList(app, {
    gotoBookmark: bm => gotoBookmark(app, bm),
    removeBookmark: id => removeBookmark(app, id),
    editBookmarkNote: bm => editBookmarkNote(app, bm)
  });
}

function removeBookmark(app, id) {
  const before = Array.isArray(app.state.bookmarks) ? app.state.bookmarks : [];
  const index = before.findIndex(item => item.id === id);
  if (index < 0) return;
  const removed = before[index];
  app.state.bookmarks = before.filter(x => x.id !== id);
  persistAndSync(app);
  renderBookmarks(app);
  actionToast(app, 'info', '북마크 삭제', removed.title || '북마크를 삭제했습니다.', {
    label:'실행 취소', timeout:8000,
    onAction:() => {
      const current = Array.isArray(app.state.bookmarks) ? app.state.bookmarks : [];
      if (current.length >= MAX_BOOKMARKS) {
        toast(app, 'error', '실행 취소 불가', `북마크가 이미 ${MAX_BOOKMARKS.toLocaleString()}개라 삭제한 항목을 자동으로 되돌리지 않았습니다.`);
        return;
      }
      const next = [...current];
      next.splice(Math.min(index, next.length), 0, removed);
      app.state.bookmarks = next;
      persistAndSync(app); renderBookmarks(app);
    }
  });
}

async function editBookmarkNote(app, bm) {
  if (!bm?.id) return;
  const note = await showPromptDialog({ title:'북마크 메모', message:bm.title || '북마크', value:String(bm.note || ''), placeholder:'메모를 입력하세요.', confirmLabel:'저장' });
  if (note == null) return;
  app.state.bookmarks = (app.state.bookmarks || []).map(item => item.id === bm.id ? { ...item, note:String(note).trim().slice(0, 500), updatedAt:Date.now() } : item);
  persistAndSync(app); renderBookmarks(app);
}

async function gotoBookmark(app, bm) {
  const novel = app.state.novelById.get(bm.novelId);
  if (!novel) return toast(app, 'error', '북마크 이동 실패', '목록에서 작품을 찾지 못했습니다.');
  await app.reader.openNovel(novel, openOptionsFromSnapshot({ episodeId: bm.episodeId || null }, bm));
  app.closeLayer('bookmarkOverlay');
}

async function stepBookmark(app, dir) {
  const c = app.state.current;
  if (!c) return;
  const list = app.state.bookmarks
    .filter(bm => bm.novelId === c.novel.id && (bm.episodeId || null) === (c.episode?.id || null))
    .sort((a,b) => bookmarkOrder(a) - bookmarkOrder(b));
  if (!list.length) return toast(app, 'info', '북마크', '현재 작품의 북마크가 없습니다.');
  const address = app.reader.getViewportAddress?.();
  const cur = Number.isFinite(Number(address?.globalBlockIndex)) ? Number(address.globalBlockIndex) : c.chunk + (c.ratio || 0);
  const target = dir > 0 ? list.find(b => bookmarkOrder(b) > cur) || list[0] : [...list].reverse().find(b => bookmarkOrder(b) < cur) || list[list.length - 1];
  await gotoBookmark(app, target);
}

export function exportBookmarks(app) {
  downloadTextFile('txt-reader-bookmarks.json', JSON.stringify(app.state.bookmarks || [], null, 2));
}

function bookmarkOrder(bm) {
  if (Number.isFinite(Number(bm.globalBlockIndex))) return Number(bm.globalBlockIndex);
  return (Number(bm.chunk) || 1) + (Number(bm.ratio) || 0);
}
