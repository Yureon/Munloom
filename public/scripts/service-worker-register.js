(function registerTxtReaderServiceWorker() {
  'use strict';
  var PASS = 'v638-service-worker-update-coordination-pass';
  var PACKAGE_BUILD = 'rebuild-v769';
  var scriptNode = document.currentScript;
  function normalizeBuild(value) {
    value = String(value || '');
    return /^rebuild-v\d+$/.test(value) ? value : '';
  }
  function buildFromScriptNode() {
    try {
      var src = new URL(String(scriptNode && scriptNode.src || ''), location.href);
      return normalizeBuild(src.searchParams.get('v'));
    } catch (_) { return ''; }
  }
  var PAGE_BUILD = buildFromScriptNode() || normalizeBuild(document.body && document.body.dataset && document.body.dataset.buildVersion) || PACKAGE_BUILD;
  var TARGET_BUILD = PAGE_BUILD;
  var WORKER_URL = '/sw-' + TARGET_BUILD + '.js';
  var SILENT_UPDATE_UI = !!(scriptNode && scriptNode.dataset && scriptNode.dataset.updateUi === 'silent');
  if (SILENT_UPDATE_UI) document.documentElement.dataset.serviceWorkerUi = 'silent';
  if (!('serviceWorker' in navigator)) return;

  var registrationRef = null;
  var registrationPromise = null;
  var pendingWorker = null;
  var activationAttempt = null;
  var applyButtonRef = null;
  var banner = null;
  var bannerMessageRef = null;
  var reloadScheduled = false;
  var reloadRequired = false;
  var authorizationPromise = null;
  var authorizationCache = null;
  var authorizationAt = 0;
  var applyAuthorizationInFlight = false;
  var UPDATE_INTENT_KEY = 'txt-reader.system-update-intent';
  var UPDATE_INTENT_TTL_MS = 2 * 60 * 1000;
  var UPDATE_SNOOZE_PREFIX = 'txt-reader.system-update-snooze:';
  var UPDATE_SESSION_SNOOZE_PASS = 'v735-update-session-snooze-pass';

  function updateSnoozeKey(build) {
    var normalized = normalizeBuild(build || TARGET_BUILD);
    return normalized ? UPDATE_SNOOZE_PREFIX + normalized : '';
  }

  function isUpdateSnoozed(build) {
    var key = updateSnoozeKey(build);
    if (!key) return false;
    try { return sessionStorage.getItem(key) === '1'; } catch (_) { return false; }
  }

  function snoozeUpdate(build) {
    var key = updateSnoozeKey(build);
    if (!key) return;
    try { sessionStorage.setItem(key, '1'); } catch (_) {}
    document.documentElement.dataset.systemUpdateSnoozedBuild = normalizeBuild(build || TARGET_BUILD);
    document.documentElement.dataset.systemUpdateSnoozePass = UPDATE_SESSION_SNOOZE_PASS;
  }

  function clearUpdateSnooze(build) {
    var key = updateSnoozeKey(build);
    if (!key) return;
    try { sessionStorage.removeItem(key); } catch (_) {}
    if (document.documentElement.dataset.systemUpdateSnoozedBuild === normalizeBuild(build || TARGET_BUILD)) delete document.documentElement.dataset.systemUpdateSnoozedBuild;
  }

  function writeUpdateIntent() {
    try {
      sessionStorage.setItem(UPDATE_INTENT_KEY, JSON.stringify({ build:TARGET_BUILD, approvedAt:Date.now() }));
    } catch (_) {}
  }

  function hasUpdateIntent() {
    try {
      var raw = sessionStorage.getItem(UPDATE_INTENT_KEY);
      if (!raw) return false;
      var value = JSON.parse(raw);
      var approvedAt = Number(value && value.approvedAt || 0);
      var valid = String(value && value.build || '') === TARGET_BUILD && approvedAt > 0 && Date.now() - approvedAt <= UPDATE_INTENT_TTL_MS;
      if (!valid) sessionStorage.removeItem(UPDATE_INTENT_KEY);
      return valid;
    } catch (_) { return false; }
  }

  function clearUpdateIntent() {
    try { sessionStorage.removeItem(UPDATE_INTENT_KEY); } catch (_) {}
  }

  // Prune an approval token left by the previous build after the automatic reload.
  hasUpdateIntent();

  function parseAuthorization(response) {
    return response.text().then(function (text) {
      var data = {};
      try { data = text ? JSON.parse(text) : {}; } catch (_) {}
      return { ok:response.ok, status:response.status, data:data || {} };
    });
  }

  function authorizeSystemUpdate(force) {
    if (!force && authorizationCache && Date.now() - authorizationAt < 30000) return Promise.resolve(authorizationCache);
    if (authorizationPromise) return authorizationPromise;
    authorizationPromise = fetch('/api/system-update/authorization', { method:'GET', credentials:'same-origin', cache:'no-store' })
      .then(parseAuthorization)
      .then(function (result) {
        authorizationCache = {
          allowed:!!(result.ok && result.data && result.data.allowed === true),
          transient:false,
          reason:String(result.data && result.data.reason || (result.status === 401 ? 'login_required' : 'permission_required')),
          libraryAccessAllowed:!!(result.data && result.data.libraryAccessAllowed),
          metadataAccessAllowed:!!(result.data && result.data.metadataAccessAllowed),
          activeBuild:normalizeBuild(result.data && result.data.activeBuild),
          pendingBuild:normalizeBuild(result.data && result.data.pendingBuild),
          packageBuild:normalizeBuild(result.data && result.data.packageBuild),
          updateAvailable:!!(result.data && result.data.updateAvailable)
        };
        var nextTarget = authorizationCache.allowed && authorizationCache.pendingBuild ? authorizationCache.pendingBuild : (authorizationCache.activeBuild || PAGE_BUILD);
        if (nextTarget) { TARGET_BUILD = nextTarget; WORKER_URL = '/sw-' + TARGET_BUILD + '.js'; }
        document.documentElement.dataset.systemUpdateActiveBuild = authorizationCache.activeBuild || '';
        document.documentElement.dataset.systemUpdatePendingBuild = authorizationCache.pendingBuild || '';
        authorizationAt = Date.now();
        document.documentElement.dataset.systemUpdateAllowed = authorizationCache.allowed ? '1' : '0';
        return authorizationCache;
      })
      .catch(function () {
        authorizationCache = { allowed:false, transient:true, reason:'authorization_unavailable', libraryAccessAllowed:false, metadataAccessAllowed:false, activeBuild:PAGE_BUILD, pendingBuild:'', packageBuild:PACKAGE_BUILD, updateAvailable:false };
        authorizationAt = Date.now();
        document.documentElement.dataset.systemUpdateAllowed = 'unknown';
        return authorizationCache;
      })
      .finally(function () { authorizationPromise = null; });
    return authorizationPromise;
  }

  function dispatchUpdateRequired(detail) {
    document.documentElement.dataset.serviceWorkerUpdate = 'ready';
    try {
      document.dispatchEvent(new CustomEvent('txt-reader:service-worker-updated', {
        detail: Object.assign({ pass:PASS, build:TARGET_BUILD, pageBuild:PAGE_BUILD, at:Date.now() }, detail || {})
      }));
    } catch {}
  }

  function removeBanner() {
    if (applyButtonRef) applyButtonRef.onclick = null;
    if (banner) banner.remove();
    banner = null;
    bannerMessageRef = null;
    applyButtonRef = null;
  }

  function clearAttempt() {
    if (activationAttempt && activationAttempt.timer) window.clearTimeout(activationAttempt.timer);
    activationAttempt = null;
    applyAuthorizationInFlight = false;
  }

  function setButtonReady(label) {
    if (!applyButtonRef || !applyButtonRef.isConnected) return;
    applyButtonRef.disabled = false;
    applyButtonRef.textContent = label || '업데이트 적용';
  }

  function setButtonBusy(label) {
    if (!applyButtonRef || !applyButtonRef.isConnected) return;
    applyButtonRef.disabled = true;
    applyButtonRef.textContent = label || '적용 중…';
  }

  function scheduleReload() {
    if (reloadScheduled) return;
    reloadScheduled = true;
    clearAttempt();
    location.reload();
  }

  function createBanner(message, primaryLabel, primaryHandler, allowDismiss) {
    if (SILENT_UPDATE_UI) return null;
    if (banner && banner.isConnected) {
      if (bannerMessageRef) bannerMessageRef.textContent = message;
      if (applyButtonRef) {
        applyButtonRef.disabled = false;
        applyButtonRef.textContent = primaryLabel;
        applyButtonRef.onclick = primaryHandler;
      }
      return banner;
    }
    banner = document.createElement('div');
    banner.id = 'txt-reader-update-banner';
    banner.className = 'txt-reader-update-banner';
    banner.setAttribute('role', 'status');
    banner.setAttribute('aria-live', 'polite');
    var copy = document.createElement('span');
    copy.textContent = message;
    bannerMessageRef = copy;
    var primary = document.createElement('button');
    primary.type = 'button';
    primary.textContent = primaryLabel;
    applyButtonRef = primary;
    // Use one DOM event path only. Rebinding updates this property instead of
    // stacking listeners when the same banner is reused.
    primary.onclick = function (event) {
      if (primary.disabled) return;
      return primaryHandler(event);
    };
    banner.append(copy, primary);
    if (allowDismiss !== false) {
      var dismiss = document.createElement('button');
      dismiss.type = 'button';
      dismiss.className = 'secondary';
      dismiss.textContent = '나중에';
      dismiss.addEventListener('click', function () { snoozeUpdate(TARGET_BUILD); removeBanner(); });
      banner.append(dismiss);
    }
    (document.body || document.documentElement).append(banner);
    return banner;
  }

  function announceClientBuild(messageType) {
    var controller = navigator.serviceWorker.controller;
    if (!controller || typeof controller.postMessage !== 'function') return false;
    try {
      controller.postMessage({ type:messageType || 'TXT_READER_CLIENT_BUILD_READY', build:PAGE_BUILD, pass:PASS, at:Date.now() });
      return true;
    } catch (_) { return false; }
  }

  function showReloadRequiredNotice(detail) {
    reloadRequired = true;
    if (SILENT_UPDATE_UI || hasUpdateIntent()) {
      scheduleReload();
      return;
    }
    document.documentElement.dataset.serviceWorkerUpdate = 'reload-required';
    announceClientBuild('TXT_READER_RELOAD_DEFERRED');
    dispatchUpdateRequired(Object.assign({ source:'active-worker-reload-required' }, detail || {}));
    createBanner(
      '새 버전이 활성화되었습니다. 현재 읽기 위치를 저장한 뒤 새 버전으로 전환하십시오.',
      '새 버전으로 전환',
      function () { scheduleReload(); },
      true
    );
  }

  function beginAttempt() {
    if (activationAttempt) return activationAttempt;
    activationAttempt = { id:'upd_'+Date.now()+'_'+Math.random().toString(16).slice(2), startedAt:Date.now(), timer:0, skipWaitingWorker:null, skipWaitingSent:false, releaseActivated:false, releaseActivationPromise:null };
    return activationAttempt;
  }

  function parseJsonResponse(response) {
    return response.text().then(function (text) {
      var data = {};
      try { data = text ? JSON.parse(text) : {}; } catch (_) {}
      return { ok:response.ok, status:response.status, data:data || {} };
    });
  }

  function activatePendingRelease(attempt) {
    if (attempt.releaseActivated) return Promise.resolve({ ok:true, activeBuild:TARGET_BUILD, alreadyActive:true });
    if (attempt.releaseActivationPromise) return attempt.releaseActivationPromise;
    attempt.releaseActivationPromise = authorizeSystemUpdate(true).then(function (fresh) {
      if (!fresh.allowed) throw new Error(fresh.reason || 'system_update_permission_required');
      if (!fresh.pendingBuild && fresh.activeBuild === TARGET_BUILD) {
        attempt.releaseActivated = true;
        return { ok:true, activeBuild:TARGET_BUILD, alreadyActive:true };
      }
      if (fresh.pendingBuild) { TARGET_BUILD = fresh.pendingBuild; WORKER_URL = '/sw-' + TARGET_BUILD + '.js'; }
      return fetch('/api/csrf', { method:'GET', credentials:'same-origin', cache:'no-store' })
        .then(parseJsonResponse)
        .then(function (csrfResult) {
          var token = String(csrfResult.data && csrfResult.data.csrfToken || '');
          if (!csrfResult.ok || !token) throw new Error('csrf_unavailable');
          return fetch('/api/system-update/activate', {
            method:'POST',
            credentials:'same-origin',
            cache:'no-store',
            headers:{ 'Content-Type':'application/json', 'X-CSRF-Token':token },
            body:JSON.stringify({ build:TARGET_BUILD })
          });
        })
        .then(parseJsonResponse)
        .then(function (result) {
          if (!result.ok || !result.data || result.data.ok !== true) {
            var error = new Error(String(result.data && (result.data.message || result.data.error) || 'release_activation_failed'));
            error.status = result.status;
            throw error;
          }
          attempt.releaseActivated = true;
          TARGET_BUILD = normalizeBuild(result.data.activeBuild) || TARGET_BUILD;
          WORKER_URL = '/sw-' + TARGET_BUILD + '.js';
          return result.data;
        });
    }).finally(function () { attempt.releaseActivationPromise = null; });
    return attempt.releaseActivationPromise;
  }

  function sendSkipWaiting(worker, attempt) {
    setButtonBusy('새 버전으로 전환 중…');
    if (!attempt.skipWaitingSent || attempt.skipWaitingWorker !== worker) {
      attempt.skipWaitingWorker = worker;
      attempt.skipWaitingSent = true;
      writeUpdateIntent();
      worker.postMessage({ type:'TXT_READER_SKIP_WAITING', pass:PASS, build:TARGET_BUILD, requestId:attempt.id });
    }
    if (!attempt.timer) {
      attempt.timer = window.setTimeout(function () {
        if (!activationAttempt || activationAttempt.id !== attempt.id || reloadScheduled) return;
        if (bannerMessageRef && bannerMessageRef.isConnected) {
          bannerMessageRef.textContent = '업데이트 활성화가 계속 진행 중입니다. 완료되면 자동으로 새로고침됩니다.';
        }
        setButtonReady('상태 다시 확인');
      }, 15000);
    }
    return true;
  }

  function postSkipWaiting(worker) {
    if (!worker || typeof worker.postMessage !== 'function' || worker.state === 'redundant') {
      if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '설치된 업데이트 worker를 사용할 수 없습니다. 다시 확인하십시오.';
      setButtonReady('다시 확인');
      return false;
    }
    pendingWorker = worker;
    var attempt = beginAttempt();
    setButtonBusy('업데이트 검증 및 활성화 중…');
    activatePendingRelease(attempt).then(function () {
      if (!activationAttempt || activationAttempt.id !== attempt.id || reloadScheduled) return;
      sendSkipWaiting(worker, attempt);
    }).catch(function (error) {
      if (!activationAttempt || activationAttempt.id !== attempt.id || reloadScheduled) return;
      clearUpdateIntent();
      clearAttempt();
      if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '새 버전 활성화에 실패했습니다. 기존 버전은 유지됩니다. 다시 시도하십시오.';
      setButtonReady('다시 시도');
      try { console.error('[system-update] activation failed', error); } catch (_) {}
    });
    return true;
  }

  function installedWorker(registration) {
    var worker = registration && registration.waiting;
    if (worker && worker.state !== 'redundant') return worker;
    worker = pendingWorker || registration && registration.installing;
    return worker && worker.state === 'installed' ? worker : null;
  }

  function waitForInstalledWorker(registration, timeoutMs) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = 0;
      var observed = new Set();
      function finish(worker) {
        if (settled) return;
        settled = true;
        if (timer) window.clearTimeout(timer);
        resolve(worker || null);
      }
      function observe(worker) {
        if (!worker || observed.has(worker)) return;
        observed.add(worker);
        pendingWorker = worker;
        if (worker.state === 'installed') return finish(worker);
        if (worker.state === 'redundant') return;
        worker.addEventListener('statechange', function () {
          if (worker.state === 'installed') finish(worker);
          else if (worker.state === 'redundant' && observed.size === 1) finish(null);
        });
      }
      var ready = installedWorker(registration);
      if (ready) return finish(ready);
      observe(registration && registration.installing);
      if (registration && typeof registration.addEventListener === 'function') {
        registration.addEventListener('updatefound', function () { observe(registration.installing); }, { once:true });
      }
      timer = window.setTimeout(function () { finish(installedWorker(registration)); }, Math.max(1000, Number(timeoutMs) || 12000));
      Promise.resolve(registration && typeof registration.update === 'function' ? registration.update() : null)
        .then(function () {
          var after = installedWorker(registration);
          if (after) finish(after);
          else observe(registration && registration.installing);
        })
        .catch(function () { finish(installedWorker(registration)); });
    });
  }

  function requestWorkerActivation() {
    function useRegistration(registration) {
      registrationRef = registration || registrationRef;
      if (!registrationRef) {
        if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '업데이트 등록 정보를 찾을 수 없습니다.';
        return setButtonReady('다시 확인');
      }
      var ready = installedWorker(registrationRef);
      if (ready) return postSkipWaiting(ready);
      setButtonBusy('업데이트 확인 중…');
      waitForInstalledWorker(registrationRef, 12000).then(function (worker) {
        if (!activationAttempt || reloadScheduled) return;
        if (worker) return postSkipWaiting(worker);
        if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '설치할 새 버전을 찾지 못했습니다. 페이지를 새로고침한 뒤 다시 확인하십시오.';
        clearAttempt();
        setButtonReady('다시 확인');
      });
    }
    if (registrationRef) return useRegistration(registrationRef);
    startRegistration().then(useRegistration).catch(function () {
      if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '업데이트 확인에 실패했습니다. 네트워크 상태를 확인하십시오.';
      setButtonReady('다시 확인');
    });
  }

  function applyUpdate() {
    if (activationAttempt) {
      requestWorkerActivation();
      return;
    }
    if (applyAuthorizationInFlight) return;
    applyAuthorizationInFlight = true;
    setButtonBusy('권한 확인 중…');
    authorizeSystemUpdate(true).then(function (fresh) {
      applyAuthorizationInFlight = false;
      clearUpdateSnooze(fresh.pendingBuild || TARGET_BUILD);
      if (!fresh.allowed) {
        clearAttempt();
        if (fresh.transient || fresh.reason === 'authorization_unavailable') {
          if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '업데이트 권한 확인에 실패했습니다. 네트워크 상태를 확인한 뒤 다시 시도하십시오.';
          setButtonReady('권한 다시 확인');
          return;
        }
        removeBanner();
        return;
      }
      beginAttempt();
      setButtonBusy('적용 및 전환 중…');
      requestWorkerActivation();
    }).catch(function () {
      applyAuthorizationInFlight = false;
      clearAttempt();
      if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '업데이트 권한 확인에 실패했습니다. 네트워크 상태를 확인한 뒤 다시 시도하십시오.';
      setButtonReady('권한 다시 확인');
    });
  }

  function startRegistration() {
    if (registrationPromise) return registrationPromise;
    registrationPromise = authorizeSystemUpdate(false).then(function () {
      return navigator.serviceWorker.register(WORKER_URL, {
        scope: '/',
        updateViaCache: 'none'
      });
    }).then(function (registration) {
      registrationRef = registration;
      document.documentElement.dataset.serviceWorkerPass = PASS;
      announceClientBuild();
      if (registration.waiting) {
        pendingWorker = registration.waiting;
        if (activationAttempt) postSkipWaiting(registration.waiting);
        else if (TARGET_BUILD !== PAGE_BUILD) showUpdateNotice({ source:'waiting-worker', worker:registration.waiting, targetBuild:TARGET_BUILD });
      }
      registration.addEventListener('updatefound', function () {
        var worker = registration.installing;
        if (!worker) return;
        pendingWorker = worker;
        worker.addEventListener('statechange', function () {
          if (worker.state !== 'installed' || !navigator.serviceWorker.controller) return;
          if (activationAttempt) postSkipWaiting(worker);
          else if (TARGET_BUILD !== PAGE_BUILD) showUpdateNotice({ source:'update-installed', worker:worker, targetBuild:TARGET_BUILD });
        });
      });
      registration.update().catch(function () {});
      return registration;
    }).catch(function (error) {
      registrationPromise = null;
      document.documentElement.dataset.serviceWorkerPass = 'unavailable';
      throw error;
    });
    return registrationPromise;
  }

  function showUpdateNotice(detail) {
    var info = detail && typeof detail === 'object' ? detail : {};
    if (SILENT_UPDATE_UI) {
      dispatchUpdateRequired(info);
      return Promise.resolve(null);
    }
    if (info.worker) pendingWorker = info.worker;
    dispatchUpdateRequired(info);
    return authorizeSystemUpdate(false).then(function (authorization) {
      var pendingBuild = authorization.pendingBuild || normalizeBuild(info.targetBuild) || TARGET_BUILD;
      if (authorization.allowed && pendingBuild && isUpdateSnoozed(pendingBuild)) {
        document.documentElement.dataset.systemUpdateSnoozedBuild = pendingBuild;
        document.documentElement.dataset.systemUpdateSnoozePass = UPDATE_SESSION_SNOOZE_PASS;
        removeBanner();
        return null;
      }
      if (!authorization.allowed) {
        if (authorization.transient || authorization.reason === 'authorization_unavailable') {
          return createBanner(
            '새 버전이 감지됐지만 업데이트 권한을 확인하지 못했습니다. 네트워크 상태를 확인하십시오.',
            '권한 다시 확인',
            applyUpdate,
            true
          );
        }
        removeBanner();
        return null;
      }
      return createBanner(
        '새 버전이 준비되었습니다. 업데이트 적용을 누르면 활성화 후 자동으로 새 버전으로 전환됩니다.',
        '업데이트 적용',
        applyUpdate,
        true
      );
    });
  }

  globalThis.__TXT_READER_REQUIRE_UPDATE__ = function (detail) {
    return showUpdateNotice(detail || { source:'build-mismatch' });
  };
  window.addEventListener('txt-reader:build-update-required', function (event) {
    showUpdateNotice(event && event.detail || { source:'build-mismatch-event' });
  });
  navigator.serviceWorker.addEventListener('message', function (event) {
    if (!event || !event.data) return;
    if (event.data.type === 'TXT_READER_BUILD_MISMATCH') showUpdateNotice({ source:'service-worker-message', activeBuild:event.data.activeBuild, requestedBuild:event.data.requestedBuild });
    if (event.data.type === 'TXT_READER_RELOAD_REQUIRED') {
      if (activationAttempt || hasUpdateIntent()) scheduleReload();
      else showReloadRequiredNotice({ activeBuild:event.data.activeBuild || event.data.build || '' });
    }
    if (event.data.type === 'TXT_READER_SYSTEM_UPDATE_DENIED') {
      var reason = String(event.data.reason || 'permission_required');
      clearUpdateIntent();
      clearAttempt();
      if (reason === 'authorization_unavailable') {
        authorizationCache = { allowed:false, transient:true, reason:reason, libraryAccessAllowed:false, metadataAccessAllowed:false, activeBuild:PAGE_BUILD, pendingBuild:'', packageBuild:PACKAGE_BUILD, updateAvailable:false };
        authorizationAt = Date.now();
        if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '업데이트 권한 확인에 실패했습니다. 네트워크 상태를 확인하십시오.';
        setButtonReady('권한 다시 확인');
        return;
      }
      authorizationCache = { allowed:false, transient:false, reason:reason, libraryAccessAllowed:false, metadataAccessAllowed:false, activeBuild:PAGE_BUILD, pendingBuild:'', packageBuild:PACKAGE_BUILD, updateAvailable:false };
      authorizationAt = Date.now();
      if (bannerMessageRef && bannerMessageRef.isConnected) bannerMessageRef.textContent = '이 계정에는 시스템 업데이트 권한이 없습니다.';
      setButtonReady('업데이트 적용');
    }
  });
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    pendingWorker = null;
    if (activationAttempt || hasUpdateIntent()) {
      scheduleReload();
      return;
    }
    if (reloadRequired) return;
    announceClientBuild();
  });

  var protocol = String(location.protocol || '').toLowerCase();
  var host = String(location.hostname || '').toLowerCase();
  if (protocol !== 'https:' && host !== 'localhost' && host !== '127.0.0.1' && host !== '::1') return;

  // Announce synchronously so a freshly reloaded page is removed from the
  // active worker's stale-client gate before transitive ESM imports begin.
  announceClientBuild();
  startRegistration().catch(function () {});
})();
