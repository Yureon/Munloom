#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const root = path.resolve(__dirname, '../..');
const { CURRENT_REBUILD_VERSION } = require('./current-rebuild-version.js');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(root, rel));

const appRel = 'public/styles/app.css';
const libraryRel = 'public/styles/library-core.css';
const adminRel = 'public/styles/admin-users.css';
const app = read(appRel);
const library = read(libraryRel);
const admin = read(adminRel);

assert(Buffer.byteLength(app, 'utf8') <= 170000, 'app.css must stay below the v760 core budget');
assert(Buffer.byteLength(library, 'utf8') <= 80000, 'library-core.css must stay below the v760 library budget');
assert(app.includes('v760-library-css-split-pass'), 'app.css split marker missing');
assert(library.includes('v760-library-css-split-pass'), 'library-core.css ownership marker missing');
for (const token of ['.library-shelf-grid', '.library-explorer-shell', '.metadata-manual-editor', '#list-action-sheet .las-actions-scroll', '.library-bulk-selection-bar']) {
  assert(library.includes(token), `library-core.css missing moved selector ${token}`);
}
for (const token of ['.library-shelf-grid', '.library-explorer-shell', '.metadata-manual-editor', '.library-bulk-selection-bar']) {
  assert(!app.includes(token), `app.css still owns moved selector ${token}`);
}

for (const page of ['public/library.html','public/site.html','public/mobile.html']) {
  const html = read(page);
  const appHref = `styles/app.css?v=${CURRENT_REBUILD_VERSION}`;
  const libraryHref = `styles/library-core.css?v=${CURRENT_REBUILD_VERSION}`;
  assert(html.includes(appHref), `${page} app.css cachebuster missing`);
  assert(html.includes(libraryHref), `${page} library-core.css cachebuster missing`);
  assert(html.indexOf(appHref) < html.indexOf(libraryHref), `${page} must load app.css before library-core.css`);
}
assert(!read('public/metadata.html').includes('library-core.css'), 'metadata page must not load library-only CSS');

const retired = [
  'admin-users-v643.css','admin-users-v649.css','admin-users-v651.css','admin-users-v652.css','admin-users-v711.css','admin-metadata-v667.css','admin-users-v746.css'
];
for (const name of retired) {
  for (const suffix of ['', '.br', '.gz']) assert(!exists(`public/styles/${name}${suffix}`), `retired public CSS still present: ${name}${suffix}`);
  if (name !== 'admin-users-v746.css') assert(admin.includes(`/* ---- ${name} ---- */`), `consolidated admin stylesheet lost source section ${name}`);
}
const adminHtml = read('public/admin/users.html');
assert(adminHtml.includes(`/styles/admin-users.css?v=${CURRENT_REBUILD_VERSION}`), 'owner page must load canonical consolidated admin stylesheet');
for (const name of retired) assert(!adminHtml.includes(`/styles/${name}`), `owner page still references retired stylesheet ${name}`);

function cssMetrics(pageRel) {
  const html = read(pageRel);
  const refs = [...html.matchAll(/<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+\.css(?:\?[^"']*)?)["'][^>]*>/giu),
                ...html.matchAll(/<link\b[^>]*href=["']([^"']+\.css(?:\?[^"']*)?)["'][^>]*rel=["']stylesheet["'][^>]*>/giu)]
    .map(match => match[1].split('?')[0])
    .map(href => href.replace(/^\//u, ''));
  const unique = [...new Set(refs)];
  let raw = 0, br = 0;
  for (const ref of unique) {
    const rel = `public/${ref.replace(/^public\//u, '')}`;
    const body = fs.readFileSync(path.join(root, rel));
    raw += body.length;
    br += zlib.brotliCompressSync(body, { params:{ [zlib.constants.BROTLI_PARAM_QUALITY]:11 } }).length;
  }
  return { page:pageRel, refs:unique.length, raw, br };
}
const pages = ['public/library.html','public/site.html','public/mobile.html','public/metadata.html','public/admin/users.html'].map(cssMetrics);
for (const metric of pages) {
  assert(metric.raw <= 320000, `${metric.page} CSS raw budget exceeded: ${metric.raw}`);
  assert(metric.br <= 60000, `${metric.page} CSS Brotli budget exceeded: ${metric.br}`);
}
console.log(JSON.stringify({ pass:'v760-css-asset-consolidation-smoke-pass', appBytes:Buffer.byteLength(app), libraryBytes:Buffer.byteLength(library), pages, retired:retired.length }));
