'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const required = [
  'demo/index.html','demo/demo.html','demo/styles.css','demo/demo.js','demo/sample-data.js','demo/config.js','demo/build-pages.mjs',
  '.github/workflows/pages-demo.yml','docs/github-demo.md','.gitignore','README_GITHUB.md'
];
for (const rel of required) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error(`missing ${rel}`);
}
for (const rel of ['demo/index.html','demo/demo.html']) {
  const src = read(rel);
  const rootRelative = [...src.matchAll(/(?:href|src)=["']\/(?!\/)/g)];
  if (rootRelative.length) throw new Error(`${rel}: root-relative asset path found`);
  if (src.includes('/api/')) throw new Error(`${rel}: production API path found`);
}
const js = read('demo/demo.js');
if (/\bfetch\s*\(/.test(js)) throw new Error('demo/demo.js: network fetch is not allowed');
if (/WebSocket|EventSource/.test(js)) throw new Error('demo/demo.js: live network transport is not allowed');
const workflow = read('.github/workflows/pages-demo.yml');
for (const token of ['actions/checkout@v6','actions/configure-pages@v5','actions/upload-pages-artifact@v4','actions/deploy-pages@v4','path: ./.pages-demo']) {
  if (!workflow.includes(token)) throw new Error(`workflow missing ${token}`);
}
const gitignore = read('.gitignore');
for (const token of ['.env','data/','library/','metadata-browser-profiles/']) {
  if (!gitignore.includes(token)) throw new Error(`.gitignore missing ${token}`);
}
const sample = read('demo/sample-data.js');
for (const dangerous of ['accounts.json','sessions.json','metadata-browser-profiles','csrfToken']) {
  if (sample.includes(dangerous)) throw new Error(`sample data contains forbidden marker ${dangerous}`);
}
console.log('github demo static smoke PASS');
