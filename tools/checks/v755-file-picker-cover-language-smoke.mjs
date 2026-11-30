#!/usr/bin/env node
import fs from 'fs';
import os from 'os';
import path from 'path';
import assert from 'assert';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

const settingsCss = read('public/styles/deferred-ui.css');
assert(settingsCss.includes('rebuild-v755: themed native file picker'), 'standalone settings file picker v755 marker missing');
assert(settingsCss.includes('.settings-panel.settings-page .settings-file-input-hidden::file-selector-button'), 'settings file selector theme rule missing');
for (const token of ['var(--bg2)', 'var(--border)', 'var(--text)', 'var(--accent2)']) assert(settingsCss.includes(token), `settings file selector theme token missing: ${token}`);

for (const rel of ['public/styles/metadata-page.css','public/styles/ux-v751.css']) {
  const css = read(rel);
  assert(css.includes('rebuild-v755: keep manual metadata cover file controls'), `${rel}: v755 cover picker marker missing`);
  assert(css.includes('.metadata-manual-cover-upload input[type=file]::file-selector-button'), `${rel}: themed cover file selector missing`);
  for (const token of ['var(--bg2)', 'var(--border)', 'var(--text)']) assert(css.includes(token), `${rel}: theme token missing ${token}`);
}

for (const rel of ['public/scripts/rebuild/metadata-page.mjs','public/scripts/rebuild/features/library-metadata-runtime.mjs']) {
  const src = read(rel);
  assert(src.includes(".bmp,.file"), `${rel}: .file accept extension missing`);
  assert(src.includes('JPEG, PNG, WebP, GIF, AVIF, BMP, .file'), `${rel}: .file helper copy missing`);
}
const api = read('public/scripts/rebuild/core/api.mjs');
assert(api.includes("headers.set('Content-Type', 'application/octet-stream')"), 'manual cover upload must use binary transport for .file/empty MIME');
assert(api.includes("headers.set('X-Cover-Filename'"), 'manual cover upload must retain original .file name for diagnostics');

const { detectImage, createMetadataCoverService } = require(path.join(root, 'server/services/metadata-cover-service.js'));
const jpeg = Buffer.from([0xff,0xd8,0xff,0xe0,0x00,0x10,0x4a,0x46,0x49,0x46,0x00,0x01,0xff,0xd9]);
assert.deepStrictEqual(detectImage(jpeg, 'application/octet-stream'), { ext:'jpg', mime:'image/jpeg' }, '.file image must be recognized by signature, not extension');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v755-cover-file-'));
const coverDir = path.join(tmp, 'covers');
const transport = { fetchProvider: async () => { throw new Error('not used'); } };
const service = createMetadataCoverService({ coverDir, transport, minOrphanAgeMs:0, pruneIntervalMs:60000, maxCacheBytes:16*1024*1024 });
try {
  const stored = await service.cacheUploadedCover(jpeg, { filename:'novelpia-cover.file', contentType:'application/octet-stream' });
  assert.equal(stored.ext, 'jpg');
  assert.equal(stored.mime, 'image/jpeg');
  assert(fs.existsSync(path.join(coverDir, `${stored.assetId}.jpg`)), '.file upload should persist by detected image extension');
} finally {
  await service.stop();
  fs.rmSync(tmp, { recursive:true, force:true });
}

const requiredLanguageKeys = [
  '환경설정','리더 환경설정','데이터 · 계정','읽기 화면','조작 · 표시','기기 관리 열기','독서 데이터 관리','CSS 수정',
  '화면 설정 초기화','조작 설정 초기화','기기 · 동기화 초기화','공유 설정만 초기화','이 기기 설정만 초기화','전체 설정 초기화','비밀번호 변경 열기',
  '표지 이미지 업로드','직접 입력','제목','작가','소개글','중복 · 판본 관리','휴지통','최근'
];
const packDir = path.join(root, 'server', 'resources', 'language-packs');
const packFiles = fs.readdirSync(packDir).filter(name => name.endsWith('.json')).sort();
assert.equal(packFiles.length, 23, `expected 23 bundled language packs, got ${packFiles.length}`);
const coverage = {};
for (const name of packFiles) {
  const payload = JSON.parse(fs.readFileSync(path.join(packDir, name), 'utf8'));
  assert.equal(payload.pass, 'v755-bundled-language-expansion-pass', `${name}: v755 language expansion marker missing`);
  for (const key of requiredLanguageKeys) assert(String(payload.map?.[key] || '').trim(), `${name}: missing expanded translation for ${key}`);
  coverage[payload.id] = Object.keys(payload.map || {}).length;
}
assert(Math.min(...Object.values(coverage)) >= 134, 'bundled language translation coverage did not increase as expected');

console.log(JSON.stringify({
  pass:'v755-file-picker-cover-language-pass',
  settingsFilePicker:'themed',
  metadataCoverPicker:'themed',
  dotFileUpload:'signature-validated',
  languagePacks:packFiles.length,
  addedHighUseKeys:requiredLanguageKeys.length,
  minTranslations:Math.min(...Object.values(coverage)),
  maxTranslations:Math.max(...Object.values(coverage))
}, null, 2));
