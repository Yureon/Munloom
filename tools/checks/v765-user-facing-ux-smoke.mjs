import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');

// 1) Provider candidates: UI chrome must not survive as an author at the
//    default auto-apply boundary. Exercise all five built-in Korean providers.
const { getMetadataSiteAdapter } = require(path.join(root, 'server/services/metadata-site-adapters.js'));
const terms = { title:'테스트 작품', author:'홍길동' };
const providerFixtures = [
  ['novelpia-webnovel-v1', JSON.stringify({status:200,data:[{novel_no:'12345',novel_name:'테스트 작품',writer_nick:'홍길동 선호작 알림 작품정보'}]}), 'https://novelpia.com/proc/novel'],
  ['munpia-webnovel-v1', JSON.stringify({items:[{novelId:'12345',novelTitle:'테스트 작품',authorName:'홍길동 작품정보 선호작 알림'}]}), 'https://mm.munpia.com/?menu=search'],
  ['joara-search-card-v1', '<a href="https://www.joara.com/book/12345"><div class="highlight-title">테스트 작품</div><div class="nickname"><button>홍길동 관심작품 공유 작품정보</button></div></a>', 'https://www.joara.com/search'],
  ['naver-series-webnovel-v1', '<ul class="lst_list"><li><h3><a href="/novel/detail.series?productNo=12345">테스트 작품</a></h3><span class="author">홍길동 연재본 보기 관심 공유</span></li></ul>', 'https://series.naver.com/novel/home.series'],
  ['kakaopage-webnovel-v1', JSON.stringify({result:{list:[{series_id:'12345',title:'테스트 작품',authors:'홍길동 작품정보 공유',category_uid:'11'}]}}), 'https://bff-page.kakao.com/api/gateway/api/v2/search/series']
];
for (const [key, body, url] of providerFixtures) {
  const rows = getMetadataSiteAdapter(key).parseSearchResults(body, url, terms, 10);
  assert.equal(rows.length, 1, `${key}: fixture should produce one candidate`);
  assert.equal(rows[0].author, '홍길동', `${key}: UI text leaked into author`);
  assert.equal(rows[0].matchScore, 1, `${key}: sanitized author should retain full match confidence`);
}
const metadataService = read('server/services/metadata-service.js');
assert(metadataService.includes('cleanAutoCompositionAuthor'));
assert(metadataService.includes('작품\\s*정보'));

// 2) A request that resolves but was not synced must be treated as a failure by
//    user-facing settings code.
const { putSharedPatch } = await import(path.join(root, 'public/scripts/rebuild/features/sync/shared-state-write.mjs'));
const { requireSuccessfulSync } = await import(path.join(root, 'public/scripts/rebuild/features/sync/sync-result.mjs'));
let attempts = 0;
const syncApp = {
  api:{ putShared:async () => { attempts += 1; throw new Error('offline'); } },
  state:{ shared:{viewerPrefs:{}}, sharedConfirmed:{viewerPrefs:{}}, sharedPendingPatches:[], sharedVersion:0 }
};
const failedSync = await putSharedPatch(syncApp, { viewerPrefs:{ customCssShared:'body{}' } });
assert.equal(attempts, 3);
assert.equal(failedSync.synced, false);
assert.throws(() => requireSuccessfulSync(failedSync, '테스트 동기화'), error => error?.code === 'SYNC_RESULT_NOT_SYNCED');
for (const rel of [
  'public/scripts/rebuild/features/settings/preprocess.mjs',
  'public/scripts/rebuild/features/settings/custom-css.mjs',
  'public/scripts/rebuild/features/settings/fonts.mjs',
  'public/scripts/rebuild/features/settings/theme-editor.mjs'
]) assert(read(rel).includes('requireSuccessfulSync'), `${rel}: missing resolved-failure guard`);

// 3) Reader navigation must preflight first content before destructive context
//    reset, and library chrome must close only after a successful reader open.
const reader = read('public/scripts/rebuild/features/reader.mjs');
const preflightAt = reader.indexOf('await loadChunkPayload(app, openState.current, preflightTargetChunk');
const resetAt = reader.indexOf('const openSessionId = resetReaderRequestScope(app);', preflightAt);
const currentCommitAt = reader.indexOf('app.state.current = openState.current;', preflightAt);
assert(preflightAt >= 0 && resetAt > preflightAt && currentCommitAt > preflightAt, 'reader open must preflight before destructive commit');
assert(reader.includes("phase: 'preflight-failed-preserved'"));
assert(reader.includes('options?.prefetchedData'));
const { openNovelFromElementRuntime } = await import(path.join(root, 'public/scripts/rebuild/features/library-navigation-actions.mjs'));
let sidebarCloses = 0;
const navApp = {
  profile:'mobile',
  state:{ novelById:new Map([['n1',{id:'n1',title:'N',isMultiFile:false}]]), progress:{byNovel:{},readMeta:{}} },
  reader:{ openNovel:async () => null }
};
const deps = { closeSidebarAfterLibraryOpen:() => { sidebarCloses += 1; }, openOptionsFromSnapshot:() => ({}) };
const failedOpen = await openNovelFromElementRuntime(navApp, {dataset:{novelId:'n1'}}, deps);
assert.equal(failedOpen.opened, false);
assert.equal(sidebarCloses, 0, 'failed reader open must keep library chrome open');
navApp.reader.openNovel = async () => ({novel:{id:'n1'}});
const successfulOpen = await openNovelFromElementRuntime(navApp, {dataset:{novelId:'n1'}}, deps);
assert.equal(successfulOpen.opened, true);
assert.equal(sidebarCloses, 1, 'successful reader open should close library chrome once');

// 4) Bulk mode must not expose action controls that are intercepted as card
//    selection. Keep card geometry stable while removing them from focus/a11y.
const bulk = read('public/scripts/rebuild/features/library-bulk-selection.mjs');
const libraryCss = read('public/styles/library-core.css');
assert(bulk.includes('v765-library-bulk-action-visibility-pass'));
assert(bulk.includes("control.setAttribute?.('tabindex', '-1')"));
assert(bulk.includes("control.setAttribute?.('aria-hidden', 'true')"));
assert(libraryCss.includes('visibility:hidden;opacity:0;pointer-events:none'));
assert(libraryCss.includes('.library-bulk-selection-actions button{min-height:44px'));

// P2 UX/accessibility closure.
const ownerMetadata = read('public/scripts/admin/metadata.mjs');
assert(ownerMetadata.includes('v765-owner-metadata-dirty-guard-pass'));
assert(ownerMetadata.includes("window.addEventListener('beforeunload'"));
assert(ownerMetadata.includes('confirmDiscardProviderChanges'));
assert(read('public/scripts/admin/form-workflow.js').includes("tab.setAttribute('role', 'tab')"));
const cleanup = read('public/scripts/admin/library-organization.js');
assert(cleanup.includes("button.setAttribute('aria-controls', panel.id)"));
assert(cleanup.includes("panel.setAttribute('role', 'tabpanel')"));
const deferred = read('public/fragments/deferred-ui.html');
assert(deferred.includes('aria-controls="css-editor-pane"'));
assert(deferred.includes('Shift+Tab으로 이전 컨트롤 이동'));
const customCss = read('public/scripts/rebuild/features/settings/custom-css.mjs');
assert(customCss.includes('if (ev.shiftKey) return;'));
assert(customCss.includes('bindRovingTabs'));
const appearance = read('public/scripts/rebuild/features/settings/appearance.mjs');
assert(appearance.includes('v765-reader-swatch-accessibility-pass'));
assert(appearance.includes("button.setAttribute('aria-pressed', 'false')"));
assert(read('public/styles/app.css').includes('@media (hover:none),(pointer:coarse){.swatch,.swatch-custom{width:44px;height:44px}'));
const adminCss = read('public/styles/admin-users.css');
assert(!adminCss.includes('100vh'), 'owner/admin UI should use dynamic viewport units');
assert(adminCss.includes('100dvh'));
const extensionCss = read('extensions/metadata-login-helper/popup.css');
assert(/\.shortcut-settings-link\s*\{[\s\S]*?min-height:\s*34px/.test(extensionCss));

console.log(JSON.stringify({ pass:'v765-user-facing-ux-pass', providers:providerFixtures.length, facets:10 }));
