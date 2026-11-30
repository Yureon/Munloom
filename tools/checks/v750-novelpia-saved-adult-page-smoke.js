#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');

const adapter = getMetadataSiteAdapter('novelpia-webnovel-v1');
assert(adapter && adapter.revision >= 15, 'NovelPia adapter revision must include saved-page adult-cover recovery');

const savedPage = `<!doctype html><html><head>
<meta property="og:url" content="https://novelpia.com/novel/121157">
<meta property="og:image" content="//images.novelpia.com/img/2025-novelpia2.jpg">
<title>노벨피아 - 웹소설로 꿈꾸는 세상! - 성인 표지 검증작</title>
</head><body>
<div class="epnew-wrapper"><div class="epnew-cover-box">
<a class="venobox vbox-item" href="https://images.novelpia.com/imagebox/cover/full_q_ori.file">
<img class="cover_img s_inv" src="./노벨피아 - 저장본_files/local_403405_ori.file">
</a></div>
<div class="epnew-novel-info"><div class="epnew-novel-title">성인 표지 검증작</div><div class="epnew-writer"><a>검증작가</a></div></div></div>
<script>var ENP_VAR={collect:{},conversion:{product:[]}}; ENP_VAR.collect.imageUrl='//images.novelpia.com/imagebox/cover/visible_403405_ori.file';</script>
</body></html>`;
const parsed = adapter.parseDetail(savedPage, 'https://novelpia.com/novel/121157', 8000);
assert.equal(parsed.coverUrl, 'https://images.novelpia.com/imagebox/cover/visible_403405_ori.file', 'browser-saved *_files path must not outrank ENP cover');
assert(!/_files\//i.test(parsed.coverUrl), 'browser-saved local resource path must be rejected');
assert(!/2025-novelpia/i.test(parsed.coverUrl), 'generic social image must be rejected');

const anchorFallback = savedPage.replace(/ENP_VAR\.collect\.imageUrl='[^']+';/, '');
const parsedAnchor = adapter.parseDetail(anchorFallback, 'https://novelpia.com/novel/121157', 8000);
assert.equal(parsedAnchor.coverUrl, 'https://images.novelpia.com/imagebox/cover/full_q_ori.file', 'remote cover anchor must recover when ENP image is absent');

console.log(JSON.stringify({ pass:'v750-novelpia-saved-adult-page-pass', savedArtifactRejected:true, enpCoverPreferred:true, anchorFallback:true }));
