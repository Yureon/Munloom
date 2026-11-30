#!/usr/bin/env node
'use strict';
const assert = require('assert');
const Module = require('module');

const routes = new Map();
const fakeRouter = {
  get(routePath, ...handlers) { routes.set(`GET ${routePath}`, handlers[handlers.length - 1]); return this; },
  post() { return this; }, put() { return this; }, patch() { return this; }, delete() { return this; }, use() { return this; }, param() { return this; }
};
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (parent && /server[\\/]routes[\\/]novels-routes\.js$/u.test(parent.filename || '')) {
    if (request === '../utils/async-route') return { createAsyncSafeRouter:() => fakeRouter };
    if (request === '../services/library-access-service') return {
      getUserLibraryAccessFromRequest:() => ({ ok:true, session:{ kind:'user', userId:'v697-user' }, access:{ mode:'all', folders:[] } }),
      filterLibraryByAccess:library => library,
      assertNovelAllowed(){}, assertEpisodeAllowed(){}
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};
const {
  createNovelsRouter,
  LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS,
  LIBRARY_EPISODE_BOUNDARY_PAYLOAD_PASS
} = require('../../server/routes/novels-routes');
Module._load = originalLoad;

function response() {
  const headers = new Map();
  return {
    statusCode:200, body:null, writableEnded:false,
    setHeader(name, value) { headers.set(String(name).toLowerCase(), value); },
    getHeader(name) { return headers.get(String(name).toLowerCase()); },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; this.writableEnded = true; return this; },
    end() { this.writableEnded = true; return this; }, headers
  };
}

function single(id, categoryPath) {
  const parts = categoryPath ? categoryPath.split(' > ') : [];
  return { id, title:id, singlePath:`${categoryPath.replace(/ > /g, '/')}/${id}.txt`, categoryPath, category:parts, isMultiFile:false, episodes:[], tags:[], genres:[] };
}
function series(id, categoryPath) {
  const parts = categoryPath ? categoryPath.split(' > ') : [];
  return {
    id, title:id, singlePath:null, categoryPath, category:parts, isMultiFile:true,
    episodes:[
      { id:`${id}-1`, title:'001화 시작', path:`${categoryPath.replace(/ > /g, '/')}/${id}/001.txt` },
      { id:`${id}-2`, title:'002화 다음', path:`${categoryPath.replace(/ > /g, '/')}/${id}/002.txt` }
    ], tags:[], genres:[]
  };
}

(async () => {
  const library = [];
  for (let i = 0; i < 2105; i += 1) library.push(single(`focus-${i}`, '장르 > 판타지'));
  library.push(series('focus-series', '장르 > 판타지'));
  for (let i = 0; i < 17; i += 1) library.push(single(`child-${i}`, '장르 > 판타지 > 하위'));
  for (let i = 0; i < 4; i += 1) library.push(single(`other-${i}`, '장르 > 무협'));
  library.push(single('root-one', ''));

  createNovelsRouter({
    libraryPath:'/fixture',
    libraryService:{
      getLibraryCached:() => library,
      getShelfTitleCatalog:() => library,
      setLibraryMetaHeaders(res) { res.setHeader('X-Library-Signature', 'v697-focused-folder'); }
    },
    contentService:{}, sessionStore:{},
    accountService:{ getUserAccessSnapshot:() => ({ accessVersion:1 }) },
    userStateServiceManager:{ readShelfStateForUserId:() => ({ favorites:[], recents:[], userTags:[], novelUserTags:{}, sharedVersion:1, sharedUpdatedAt:1 }) },
    setNoStore(){}
  });
  const tree = routes.get('GET /novels/tree');
  assert.equal(typeof tree, 'function');

  const first = response();
  await tree({ query:{ scope:'focus', folderPath:'장르>판타지', limit:'1000' }, headers:{} }, first);
  assert.equal(first.statusCode, 200);
  assert.equal(first.body.focusedFolderAutoloadPass, LIBRARY_FOCUSED_FOLDER_AUTOLOAD_PASS);
  assert.equal(first.body.episodeBoundaryPass, LIBRARY_EPISODE_BOUNDARY_PAYLOAD_PASS);
  assert.equal(first.body.total, 2106, 'focused folder must include only direct novels, not child-folder novels');
  assert.equal(first.body.items.length, 1000);
  assert(first.body.items.every(item => item.categoryPath === '장르 > 판타지'));
  assert(!first.body.items.some(item => item.id.startsWith('child-')));
  assert(first.body.nextCursor);

  let cursor = first.body.nextCursor;
  let seen = [...first.body.items];
  while (cursor) {
    const page = response();
    await tree({ query:{ scope:'focus', folderPath:'장르>판타지', limit:'1000', cursor }, headers:{} }, page);
    assert.equal(page.statusCode, 200);
    seen.push(...page.body.items);
    cursor = page.body.nextCursor;
  }
  assert.equal(seen.length, 2106);
  const shell = seen.find(item => item.id === 'focus-series');
  assert(shell, 'multi-episode directory shell missing');
  assert.equal(shell.isMultiFile, true);
  assert.equal(shell.episodeCount, 2);
  assert.deepEqual(shell.episodes, []);
  assert.equal(shell.episodesLoaded, false);
  assert.equal(shell.episodeSearchText, '', 'focused-folder payload must not serialize child TXT search text');
  assert.equal(shell.episodeBoundaryPass, LIBRARY_EPISODE_BOUNDARY_PAYLOAD_PASS);

  const wrongCursor = response();
  await tree({ query:{ scope:'focus', folderPath:'장르>무협', limit:'1000', cursor:first.body.nextCursor }, headers:{} }, wrongCursor);
  assert.equal(wrongCursor.body.offset, 0, 'cursor from another focus folder must reset');
  assert.equal(wrongCursor.body.total, 4);
  assert(wrongCursor.body.items.every(item => item.categoryPath === '장르 > 무협'));

  const root = response();
  await tree({ query:{ scope:'focus', folderPath:'', limit:'1000' }, headers:{} }, root);
  assert.equal(root.body.total, 1, 'root focus must load direct root files only');
  assert.deepEqual(root.body.items.map(item => item.id), ['root-one']);

  console.log(JSON.stringify({
    pass:'v697-library-focused-folder-server-smoke-pass',
    focusedTotal:seen.length,
    childFoldersSkipped:17,
    episodeShellCount:shell.episodeCount,
    rootDirect:root.body.total
  }));
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
