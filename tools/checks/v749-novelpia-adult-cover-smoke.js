#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { getMetadataSiteAdapter } = require('../../server/services/metadata-site-adapters');
const { createMetadataCoverService } = require('../../server/services/metadata-cover-service');

(async () => {
  const adapter = getMetadataSiteAdapter('novelpia-webnovel-v1');
  assert(adapter && adapter.revision >= 14, 'NovelPia adapter revision must include v749 adult-cover recovery');
  const html = `<!doctype html><html><head>
    <meta name="txt-reader-novelpia-cover" content="https://images.novelpia.com/imagebox/cover/749_q_ori.file">
    <meta property="og:image" content="https://images.novelpia.com/img/novel/adult_cover_img.jpg">
    </head><body><div class="epnew-cover-box"><img src="https://images.novelpia.com/img/novel/adult_cover_img.jpg"></div>
    <div class="epnew-novel-title">성인 표지 검증작</div><a class="writer-name">검증작가</a></body></html>`;
  const parsed = adapter.parseDetail(html, 'https://novelpia.com/novel/749001', 8000);
  assert.equal(parsed.coverUrl, 'https://images.novelpia.com/imagebox/cover/749_q_ori.file');

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'v749-novelpia-cover-'));
  let browserCalls = 0;
  const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const service = createMetadataCoverService({
    coverDir:root,
    transport:{ fetchProvider:async () => ({ statusCode:200, body:Buffer.from('<html>login</html>'), contentType:'text/html' }) },
    playwrightService:{
      canFetch:id => id === 'builtin-novelpia',
      fetchProviderBinary:async (_provider, url, options) => {
        browserCalls += 1;
        assert.equal(url, 'https://images.novelpia.com/imagebox/cover/749_q_ori.file');
        assert.equal(options.referer, 'https://novelpia.com/novel/749001');
        return { statusCode:200, body:png, contentType:'image/png', pass:'v749-novelpia-authenticated-cover-fetch-pass' };
      }
    },
    minOrphanAgeMs:60_000,
    pruneIntervalMs:60_000
  });
  try {
    const cached = await service.cacheRemoteCover({ id:'builtin-novelpia' }, 'https://images.novelpia.com/imagebox/cover/749_q_ori.file', { referer:'https://novelpia.com/novel/749001' });
    assert.equal(cached?.mime, 'image/png');
    assert.equal(browserCalls, 1, 'invalid public payload must retry through authenticated browser profile');
  } finally {
    await service.stop();
    fs.rmSync(root, { recursive:true, force:true });
  }
  const playwrightSource = fs.readFileSync(path.resolve(__dirname, '../../server/services/metadata-playwright-service.js'), 'utf8');
  assert(playwrightSource.includes('currentSrc'));
  assert(playwrightSource.includes('txt-reader-novelpia-cover'));
  assert(playwrightSource.includes('v749-novelpia-authenticated-cover-fetch-pass'));
  console.log(JSON.stringify({ pass:'v749-novelpia-adult-cover-pass', liveDomHint:true, authenticatedBinaryFallback:true }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
