#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
const appCss = read('public/styles/app.css');
const libraryCss = read('public/styles/library-page.css');
const libraryHtml = read('public/library.html');
assert(Buffer.byteLength(appCss, 'utf8') <= 220000, 'app.css must stay under legacy size budget');
assert(libraryHtml.includes('styles/library-page.css'), 'library page must load split stylesheet');
for (const marker of [
  'v653: upward scrolling restores the library command row',
  'v655: align quick Recent/Favorites',
  'v656: mobile Explorer is a vertical workspace',
  'v693: card-only variant grouping controls'
]) {
  assert(libraryCss.includes(marker), `split stylesheet missing ${marker}`);
  assert(!appCss.includes(marker), `app.css still owns moved library marker ${marker}`);
}
assert(appCss.includes('v690: immutable black Reader safe-area'), 'Reader safe-area rules must remain in app.css');
assert(appCss.includes('v700: hard-lock Reader safe-area'), 'v700 Reader hard-lock rules must remain in app.css');
console.log(JSON.stringify({pass:'v701-library-css-split-smoke-pass', appCssBytes:Buffer.byteLength(appCss), libraryCssBytes:Buffer.byteLength(libraryCss)}));
