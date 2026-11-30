#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function arg(name, fallback='') {
  const prefix = `--${name}=`;
  const hit = process.argv.find(v => v.startsWith(prefix));
  return hit ? hit.slice(prefix.length) : fallback;
}
function walk(root, out=[], rel='') {
  for (const entry of fs.readdirSync(path.join(root, rel), { withFileTypes:true })) {
    const next = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(root, out, next);
    else if (entry.isFile() && !next.endsWith('.br') && !next.endsWith('.gz')) out.push(next);
  }
  return out;
}
function sha256(file) {
  const h = crypto.createHash('sha256'); h.update(fs.readFileSync(file)); return h.digest('hex');
}
function copy(source, target) { fs.mkdirSync(path.dirname(target), { recursive:true }); fs.copyFileSync(source, target); }

const oldRoot = path.resolve(arg('old-public'));
const currentRoot = path.resolve(arg('current-public'));
const outRoot = path.resolve(arg('out'));
const build = String(arg('build')).trim();
const baseBuild = String(arg('base-build')).trim();
if (!oldRoot || !currentRoot || !outRoot || !/^rebuild-v\d+$/.test(build) || !/^rebuild-v\d+$/.test(baseBuild)) {
  console.error('usage: node tools/generate_release_delta_baseline.js --old-public=... --current-public=... --out=... --build=rebuild-vNNN --base-build=rebuild-vNNN');
  process.exit(2);
}
if (!fs.existsSync(oldRoot) || !fs.existsSync(currentRoot)) throw new Error('public root missing');
fs.rmSync(outRoot, { recursive:true, force:true }); fs.mkdirSync(path.join(outRoot, 'delta'), { recursive:true });
const oldFiles = walk(oldRoot).sort();
const entries=[]; let deltaCount=0; let deltaBytes=0;
for (const rel of oldFiles) {
  const oldFile=path.join(oldRoot, ...rel.split('/'));
  const currentFile=path.join(currentRoot, ...rel.split('/'));
  const oldSize=fs.statSync(oldFile).size; const oldSha=sha256(oldFile);
  let source='delta';
  if (fs.existsSync(currentFile) && fs.statSync(currentFile).isFile() && fs.statSync(currentFile).size===oldSize && sha256(currentFile)===oldSha) source='package';
  if (source==='delta') { copy(oldFile, path.join(outRoot,'delta',...rel.split('/'))); deltaCount++; deltaBytes += oldSize; }
  entries.push({ path:rel, size:oldSize, sha256:oldSha, source });
}
const manifest={ schemaVersion:1, format:'delta-overlay-v1', build, baseBuild, fileCount:entries.length, deltaCount, deltaBytes, files:entries, pass:'v733-release-delta-baseline-pass' };
fs.writeFileSync(path.join(outRoot,'baseline.json'), JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({ok:true, build, baseBuild, fileCount:entries.length, deltaCount, deltaBytes, outRoot},null,2));
