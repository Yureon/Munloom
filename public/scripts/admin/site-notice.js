(function () {
  'use strict';
  var form = document.getElementById('site-notice-form');
  if (!form) return;
  var title = document.getElementById('site-notice-title');
  var body = document.getElementById('site-notice-body');
  var enabled = document.getElementById('site-notice-enabled');
  var status = document.getElementById('site-notice-status');
  var api = window.AdminUsersCore.createJsonApi();
  var saved = '';
  var loadedAt = '', phase = '';
  function renderLoadedStatus(){status.textContent=loadedAt ? '저장됨 · ' + new Date(loadedAt).toLocaleString(window.AdminUsersCore.uiLocale()) : '저장된 공지가 없습니다.';}
  function snapshot() { return JSON.stringify({title:title.value,body:body.value,enabled:enabled.checked}); }
  function load() {
    status.textContent = '공지 불러오는 중…';
    phase='loading';
    return api.fetchJson('/api/admin/site-notice', {cache:'no-store'}).then(function (data) {
      var notice = data.notice || {};
      title.value = notice.title || ''; body.value = notice.body || ''; enabled.checked = notice.enabled === true;
      saved = snapshot(); loadedAt=notice.updatedAt || ''; phase='loaded'; renderLoadedStatus();
    }).catch(function () { status.textContent = '공지를 불러오지 못했습니다.'; });
  }
  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var button = form.querySelector('[type="submit"]');
    button.disabled = true; status.textContent = '저장 중…';
    phase='saving';
    api.refreshCsrf().then(function () {
      return api.fetchJson('/api/admin/site-notice', {method:'PUT',body:JSON.stringify({title:title.value,body:body.value,enabled:enabled.checked})});
    }).then(function (data) {
      saved = snapshot(); status.textContent = data.notice.enabled ? '전체 공지가 공개되었습니다.' : '공지가 비공개로 저장되었습니다.';
      phase='saved';
    }).catch(function (error) { status.textContent = error.message || '저장하지 못했습니다.'; })
      .finally(function () { button.disabled = false; });
  });
  document.getElementById('site-notice-refresh').addEventListener('click', async function (event) {
    if (snapshot() !== saved) {
      var accepted=await window.AdminDialogs?.confirm?.({title:'저장하지 않은 변경사항',message:'저장하지 않은 공지를 버리고 다시 불러올까요?',confirmLabel:'변경 버리기',danger:true,returnFocus:event.currentTarget});
      if(!accepted)return;
    }
    await load();
  });
  window.addEventListener('txt-reader:site-language-changed',function(){if(phase==='loaded')renderLoadedStatus();});
  load();
})();
