import { putSharedPatch } from './shared-state-write.mjs';
import { createEl, setDeviceName } from '../../core/utils.mjs';
import { saveLocal } from '../../core/storage.mjs';
import { toast } from '../ui.mjs';
import { copyRecoveryTextWithFallback } from '../recovery/export-utils.mjs';
import { formatDeviceName, formatRelativeTime, shortDeviceId } from './sync-formatters.mjs';
import { getPendingPreferenceSyncStatus } from './preference-sync-pending.mjs';
import { retryPendingPreferenceSync } from './preference-change-sync.mjs';
import { requireSuccessfulSync } from './sync-result.mjs';
import { t, tf } from '../settings/site-language-runtime.mjs';

export const SYNC_DEVICE_MANAGEMENT_REFACTOR_PASS = 'v177-sync-device-management-pass';
export const REMOTE_POSITION_UI_REMOVED_PASS = 'v756-remote-position-ui-removed-pass';

export const DEFAULT_SYNC_SHARE = {
  progress: true,
  favorites: true,
  bookmarks: true,
  recents: true,
  searchHistory: true,
  lastOpenedNovelId: true,
  collapsedFolders: false,
  theme: false,
  otherDeviceConnectToast: true
};

export const DEVICE_MANAGEMENT_QUALITY_PASS = 'v140';
export const DEVICE_PENDING_SYNC_UX_PASS = 'v767-device-pending-sync-ux-pass';
export const DEVICE_PENDING_SYNC_I18N_PASS = 'v768-device-pending-sync-i18n-pass';

export const DEVICE_MANAGEMENT_STATUS_LABELS = {
  sharedPolicy: '공유 정책',
  deviceState: '이 기기 상태',
  alertToast: '알림 toast'
};

export function getSyncShare(app) {
  const fromShared = app.state.shared?.syncPolicy?.share || null;
  const fromSummary = app.state.syncPolicySummary?.share || null;
  return { ...DEFAULT_SYNC_SHARE, ...(fromShared || {}), ...(fromSummary || {}) };
}

export function getSyncDevices(app) {
  const summary = app.state.syncPolicySummary || {};
  const devices = Array.isArray(summary.devices) ? summary.devices : [];
  if (devices.some(device => device.id === app.state.deviceId)) return devices;
  return [{ id: app.state.deviceId, name: app.state.deviceName, isCurrent: true, lastSeenAt: Date.now() }, ...devices];
}

export function renderSyncDevicePanel(app) {
  const summary = app.state.syncPolicySummary || null;
  const devices = getSyncDevices(app);
  const share = getSyncShare(app);
  const currentDevice = devices.find(device => device.id === app.state.deviceId || device.isCurrent) || devices[0] || null;
  const otherCount = devices.filter(device => !device.isCurrent && device.id !== app.state.deviceId).length;
  markDeviceManagementQuality(app, { devices, share });
  const pendingSync = renderPendingPreferenceSync(app);

  if (app.els.syncDeviceSummary) {
    app.els.syncDeviceSummary.textContent = summary
      ? `등록 ${devices.length}대 · 다른 기기 ${otherCount}대 · 독서 위치는 계정 동기화에 자동 병합`
      : '서버 동기화 상태를 아직 가져오지 못했습니다. 로컬 기기 정보만 표시합니다.';
  }
  if (app.els.syncDeviceScopeSummary) app.els.syncDeviceScopeSummary.textContent = formatDeviceScopeSummary(summary, share);
  if (app.els.syncCurrentDeviceName) app.els.syncCurrentDeviceName.textContent = formatDeviceName(currentDevice, app.state.deviceName);
  if (app.els.syncDeviceNameInput && document.activeElement !== app.els.syncDeviceNameInput) app.els.syncDeviceNameInput.value = app.state.deviceName || '';

  renderSyncChips(app, devices, pendingSync);
  renderDeviceList(app, devices);

  if (app.els.syncOtherDeviceConnectToggle) app.els.syncOtherDeviceConnectToggle.checked = share.otherDeviceConnectToast !== false;
}

function markDeviceManagementQuality(app, context = {}) {
  const modal = app.els.deviceManagementModal;
  const panel = app.els.settingsSyncLivePanel;
  [modal, panel].filter(Boolean).forEach(el => {
    el.dataset.deviceQualityPass = DEVICE_MANAGEMENT_QUALITY_PASS;
    el.dataset.deviceSyncPolicy = DEVICE_MANAGEMENT_STATUS_LABELS.sharedPolicy;
    el.dataset.remotePositionUi = 'removed-v756';
  });
  if (panel) {
    panel.dataset.deviceCount = String(context.devices?.length || 0);
    panel.dataset.deviceConnectToast = context.share?.otherDeviceConnectToast === false ? 'off' : 'on';
  }
}

function formatDeviceScopeSummary(summary, share) {
  if (!summary) return '서버 상태 미수신 · 로컬 설정 기준';
  const connect = share.otherDeviceConnectToast === false ? '접속 알림 OFF' : '접속 알림 ON';
  return `${DEVICE_MANAGEMENT_STATUS_LABELS.sharedPolicy} + ${DEVICE_MANAGEMENT_STATUS_LABELS.deviceState} · 독서 위치 자동 동기화 · ${connect}`;
}

function renderSyncChips(app, devices, pendingSync = getPendingPreferenceSyncStatus()) {
  const wrap = app.els.syncDeviceChips;
  if (!wrap) return;
  wrap.innerHTML = '';
  const share = getSyncShare(app);
  const chips = [
    `현재 기기: ${app.state.deviceName}`,
    `등록 기기: ${devices.length}대`,
    '독서 위치: 자동 동기화',
    pendingSync.count ? `${t('설정 동기화')}: ${tf('{count}개 변경 대기', { count:pendingSync.count })}` : `${t('설정 동기화')}: ${t('동기화 완료')}`,
    share.otherDeviceConnectToast === false ? '접속 알림 꺼짐' : '접속 알림 켜짐'
  ];
  chips.forEach(text => wrap.append(createEl('span', { class:'settings-sync-chip', text, title:text })));
}

export function renderPendingPreferenceSync(app) {
  const status = getPendingPreferenceSyncStatus();
  const pending = status.count > 0;
  const card = app?.els?.syncPendingOverviewCard;
  const overview = app?.els?.syncPendingOverviewSummary;
  const row = app?.els?.syncPendingPreferences;
  const summary = app?.els?.syncPendingPreferencesSummary;
  const retry = app?.els?.syncPendingRetry;
  const age = status.updatedAt ? formatRelativeTime(status.updatedAt, tf) : '';
  if (card) {
    card.dataset.state = pending ? 'pending' : 'synced';
    card.dataset.devicePendingSyncUxPass = DEVICE_PENDING_SYNC_UX_PASS;
  }
  if (overview) overview.textContent = pending ? [tf('{count}개 변경 대기', { count:status.count }), age].filter(Boolean).join(' · ') : t('동기화 완료');
  if (row) {
    row.dataset.state = pending ? 'pending' : 'synced';
    row.dataset.syncPendingCount = String(status.count);
    row.dataset.devicePendingSyncUxPass = DEVICE_PENDING_SYNC_UX_PASS;
  }
  if (summary) summary.textContent = pending
    ? [tf('{count}개 공유 설정 변경이 대기 중입니다.', { count:status.count }), t('이 기기에 보관됨'), age, t('네트워크가 복구되면 자동 재시도합니다.')].filter(Boolean).join(' · ')
    : t('모든 변경사항이 서버와 동기화되었습니다.');
  if (retry) {
    retry.hidden = !pending;
    retry.disabled = !pending;
    retry.dataset.syncPendingRetryPass = DEVICE_PENDING_SYNC_UX_PASS;
  }
  return status;
}

export async function retryPendingPreferencesFromDevicePanel(app, button = app?.els?.syncPendingRetry) {
  const before = renderPendingPreferenceSync(app);
  if (!before.count) return { success:true, synced:true, skipped:true, pendingBefore:0, pendingAfter:0, pass:DEVICE_PENDING_SYNC_UX_PASS };
  const original = button?.textContent || t('다시 시도');
  if (button) { button.disabled = true; button.textContent = t('재시도 중…'); }
  try {
    const result = await retryPendingPreferenceSync(app);
    renderSyncDevicePanel(app);
    if (result?.synced === true && Number(result.pendingAfter || 0) === 0) {
      serverNotify(app, 'success', t('설정 동기화 완료'), tf('{count}개 변경사항을 서버에 반영했습니다.', { count:result.pendingBefore || before.count }));
    } else {
      serverNotify(app, 'error', t('설정 동기화 재시도 실패'), tf('{count}개 변경사항은 이 기기에 계속 보관됩니다.', { count:result?.pendingAfter ?? before.count }));
    }
    return { ...result, pass:DEVICE_PENDING_SYNC_UX_PASS };
  } finally {
    if (button) { button.textContent = original; button.disabled = getPendingPreferenceSyncStatus().count === 0; }
  }
}

export async function saveCurrentDeviceName(app) {
  const input = app.els.syncDeviceNameInput;
  const nextName = setDeviceName(input?.value || app.state.deviceName || 'Browser');
  app.state.deviceName = nextName;
  if (input) input.value = nextName;
  try {
    const devices = getSyncDevices(app).map(device => ({
      id: device.id,
      name: device.id === app.state.deviceId ? nextName : formatDeviceName(device, '이름 없는 기기'),
      lastSeenAt: Number(device.lastSeenAt) || 0
    }));
    await saveSyncPolicy(app, { devices });
    if (app.deviceSync?.push) await app.deviceSync.push();
    serverNotify(app, 'success', '기기 이름 저장', nextName);
  } catch (error) {
    renderSyncDevicePanel(app);
    serverNotify(app, 'error', '기기 이름 저장 실패', error.message || String(error));
  }
}

export async function copyDeviceId(app, id) {
  const text = String(id || '').trim();
  if (!text) return;
  try {
    await copyRecoveryTextWithFallback(app, text, { label:'debug-text', mime:'text/plain' });
    toast(app, 'success', '기기 ID 복사', shortDeviceId(text));
  } catch (error) {
    toast(app, 'error', '기기 ID 복사 실패', error.message || String(error));
  }
}

function renderDeviceList(app, devices) {
  const list = app.els.syncDeviceList;
  if (!list) return;
  list.innerHTML = '';
  if (!devices.length) {
    list.append(createEl('div', { class:'settings-sync-live-item info', text:'등록된 기기 정보가 없습니다.' }));
    return;
  }
  devices.forEach(device => {
    const tags = [];
    if (device.isCurrent || device.id === app.state.deviceId) tags.push('이 기기');
    const meta = [
      `식별자 ${shortDeviceId(device.id)}`,
      device.lastSeenAt ? `마지막 활동 ${formatRelativeTime(device.lastSeenAt)}` : '최근 활동 기록 없음',
      Number(device.syncVersion) ? `동기화 버전 ${Number(device.syncVersion)}` : ''
    ].filter(Boolean).join(' · ');
    list.append(createEl('div', {
      class:`settings-sync-live-item info${device.isCurrent || device.id === app.state.deviceId ? ' current' : ''}`,
      'data-device-quality-pass': DEVICE_MANAGEMENT_QUALITY_PASS,
      'data-device-current': device.isCurrent || device.id === app.state.deviceId ? 'true' : 'false'
    }, [
      createEl('div', { class:'settings-sync-device-main' }, [
        createEl('div', { class:'settings-sync-device-title' }, [
          createEl('span', { class:'settings-sync-device-name', text:formatDeviceName(device, '이름 없는 기기') }),
          ...tags.map(tag => createEl('span', { class:'settings-sync-device-badge', text:tag }))
        ]),
        createEl('div', { class:'settings-sync-device-meta', text:meta })
      ]),
      renderDeviceActions(app, device)
    ]));
  });
}

function renderDeviceActions(app, device) {
  const actions = createEl('div', { class:'settings-sync-device-actions' });
  const copyBtn = createEl('button', { class:'settings-sync-mini-btn', type:'button', text:'식별자 복사', title:'기기 식별자 복사', 'aria-label':`${formatDeviceName(device, '기기')} ID 복사` });
  copyBtn.addEventListener('click', () => copyDeviceId(app, device.id));
  actions.append(copyBtn);
  return actions;
}

export async function saveSyncShareSetting(app, key, value) {
  const share = getSyncShare(app);
  share[key] = !!value;
  try {
    await saveSyncPolicy(app, { share });
    serverNotify(app, 'success', '동기화 설정 저장', '기기 알림 설정을 저장했습니다.');
  } catch (e) {
    serverNotify(app, 'error', '동기화 설정 저장 실패', e.message || String(e));
    renderSyncDevicePanel(app);
  }
}

export async function saveSyncPolicy(app, patch) {
  const currentPolicy = app.state.shared?.syncPolicy || {};
  const summary = app.state.syncPolicySummary || {};
  const nextPolicy = {
    // preferredDeviceId is preserved for downgrade/rollback compatibility only.
    // v756+ no longer exposes remote-position priority or manual remote-resume UI.
    preferredDeviceId: currentPolicy.preferredDeviceId || summary.preferredDeviceId || null,
    devices: patch.devices || currentPolicy.devices || summary.devices || [],
    share: { ...DEFAULT_SYNC_SHARE, ...(currentPolicy.share || {}), ...(summary.share || {}), ...(patch.share || {}) }
  };
  const result = requireSuccessfulSync(await putSharedPatch(app, { syncPolicy:nextPolicy }), '동기화 정책 저장');
  renderSyncDevicePanel(app);
  return result;
}

export function updateKnownDeviceSeen(app, summary, options = {}) {
  const share = getSyncShare(app);
  const devices = Array.isArray(summary?.devices) ? summary.devices : [];
  const known = app.state.knownDeviceSeenAt || {};
  const toasted = app.state.knownDeviceToastAt || {};
  const now = Date.now();
  devices.forEach(device => {
    if (!device || !device.id || device.id === app.state.deviceId || device.isCurrent) return;
    const lastSeenAt = Number(device.lastSeenAt) || 0;
    const previous = Number(known[device.id]) || 0;
    const previousToast = Number(toasted[device.id]) || 0;
    const isFreshUpdate = lastSeenAt > previous && now - lastSeenAt < 180_000;
    const toastAllowed = now - previousToast > 120_000;
    if (options.notify && share.otherDeviceConnectToast !== false && isFreshUpdate && toastAllowed) {
      toast(app, 'info', '다른 기기 접속', `${formatDeviceName(device, '다른 기기')} 상태가 갱신되었습니다.`, 3600);
      toasted[device.id] = now;
    }
    known[device.id] = Math.max(previous, lastSeenAt);
  });
  app.state.knownDeviceSeenAt = known;
  app.state.knownDeviceToastAt = toasted;
  saveLocal('knownDeviceSeenAt', known);
  saveLocal('knownDeviceToastAt', toasted);
}

function serverNotify(app, type, title, message) {
  const prefs = app.state.prefs || {};
  if (prefs.serverCommNotify === false) return;
  const now = Date.now();
  const minMs = Math.max(2000, Math.min(30000, Number(prefs.serverCommNotifyInterval || 6) * 1000));
  if (type !== 'error' && now - Number(app.state.serverCommLastToastAt || 0) < minMs) return;
  app.state.serverCommLastToastAt = now;
  toast(app, type, title, message);
}
