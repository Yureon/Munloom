#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const languageDir = path.join(root, 'server/resources/language-packs');
const languageFiles = fs.readdirSync(languageDir).filter(name => name.endsWith('.json')).sort();

const keys = [
  '설정 동기화',
  '동기화 완료',
  '대기 중인 변경사항이 없습니다.',
  '다시 시도',
  '재시도 중…',
  '설정 동기화 완료',
  '설정 동기화 재시도 실패',
  '{count}개 변경 대기',
  '이 기기에 보관됨',
  '{count}개 공유 설정 변경이 대기 중입니다.',
  '네트워크가 복구되면 자동 재시도합니다.',
  '{count}개 변경사항을 서버에 반영했습니다.',
  '{count}개 변경사항은 이 기기에 계속 보관됩니다.',
  '모든 변경사항이 서버와 동기화되었습니다.',
  '방금',
  '{count}분 전',
  '{count}시간 전',
];

assert.equal(languageFiles.length, 23, 'bundled site-language pack count must remain 23');
for (const file of languageFiles) {
  const pack = JSON.parse(fs.readFileSync(path.join(languageDir, file), 'utf8'));
  assert.equal(pack.pass, 'v755-bundled-language-expansion-pass', `${file}: existing v755 language marker must remain intact`);
  assert.equal(pack.pendingSyncPass, 'v768-pending-sync-language-pass', `${file}: v768 pending-sync language marker`);
  for (const key of keys) {
    const translated = String(pack.map?.[key] || '').trim();
    assert(translated, `${file}: missing translation for ${key}`);
    if (key.includes('{count}')) assert(translated.includes('{count}'), `${file}: count placeholder lost for ${key}`);
  }
}

const en = await import('../../public/scripts/rebuild/features/settings/site-language-en.mjs');
assert.equal(en.SITE_LANGUAGE_EN_PENDING_SYNC_PASS, 'v768-pending-sync-language-pass');
for (const key of keys) {
  const translated = String(en.EN?.[key] || '').trim();
  assert(translated, `English runtime map missing ${key}`);
  if (key.includes('{count}')) assert(translated.includes('{count}'), `English runtime placeholder lost for ${key}`);
}

const runtime = read('public/scripts/rebuild/features/settings/site-language-runtime.mjs');
assert(runtime.includes("SITE_LANGUAGE_TEMPLATE_PASS = 'v768-site-language-template-pass'"));
assert(runtime.includes('export function tf(text, values = {}, lang = resolveSiteLanguage())'));
const formatter = read('public/scripts/rebuild/features/sync/sync-formatters.mjs');
assert(formatter.includes("SYNC_RELATIVE_TIME_I18N_PASS = 'v768-sync-relative-time-i18n-pass'"));
assert(formatter.includes("format('{count}분 전'"));
assert(formatter.includes("format('{count}시간 전'"));

const dataTools = read('public/scripts/rebuild/features/settings/data-tools.mjs');
assert(dataTools.includes("SETTINGS_PENDING_SYNC_I18N_PASS = 'v768-settings-pending-sync-i18n-pass'"));
assert(/import\s*\{[^}]*\bt\b[^}]*\btf\b[^}]*\}\s*from\s*['"]\.\/site-language-runtime\.mjs['"]/.test(dataTools));
assert(dataTools.includes("tf('{count}개 변경 대기'"));
assert(dataTools.includes('formatRelativeTime(status.updatedAt, tf)'));

const device = read('public/scripts/rebuild/features/sync/device-management.mjs');
assert(device.includes("DEVICE_PENDING_SYNC_I18N_PASS = 'v768-device-pending-sync-i18n-pass'"));
assert(device.includes("tf('{count}개 공유 설정 변경이 대기 중입니다.'"));
assert(device.includes('formatRelativeTime(status.updatedAt, tf)'));

const deferred = read('public/fragments/deferred-ui.html');
assert(deferred.includes('id="settings-pending-sync-retry"'));
assert(deferred.includes('>다시 시도</button>'));
assert(deferred.includes('id="sync-pending-overview-summary">대기 중인 변경사항이 없습니다.</span>'));

const appCss = read('public/styles/app.css');
assert(appCss.includes('rebuild-v768: reader top-toolbar touch targets match the 44px bottom-navigation contract.'));
assert(/@media\(max-width:760px\),\(pointer:coarse\)[\s\S]*?body\[data-client-profile="mobile"\] \.tbtn\{[^}]*min-width:44px;min-height:44px/.test(appCss));
const libraryCss = read('public/styles/library-core.css');
assert(libraryCss.includes('rebuild-v768: filter controls remain finger-sized inside the mobile bottom sheet.'));
for (const selector of ['.library-filter-option','.library-active-filter-chip','.library-tag-threshold-label select','.library-density-select','.library-facet-load-more']) {
  assert(libraryCss.includes(selector), `missing filter target selector ${selector}`);
}
assert(/\.library-facet-load-more\{min-height:44px;\}/.test(libraryCss), 'filter touch targets must resolve to 44px');

const { formatRelativeTime } = await import('../../public/scripts/rebuild/features/sync/sync-formatters.mjs');
const originalNow = Date.now;
try {
  Date.now = () => 1_800_000;
  const translated = formatRelativeTime(0 + 60_000, (template, values = {}) => `T:${template.replace('{count}', String(values.count ?? ''))}`);
  assert.equal(translated, 'T:29분 전');
} finally {
  Date.now = originalNow;
}

console.log(JSON.stringify({ pass:'v768-pending-sync-language-mobile-pass', languagePacks:languageFiles.length, translatedKeys:keys.length, mobileTargets:true }));
