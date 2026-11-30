#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { RELEASE_BASELINE_PACK_FORMAT, RELEASE_BASELINE_PACK_SCHEMA_VERSION, verifyReleaseBaselinePack } = require('../server/release/release-baseline-pack');

function argValue(name) {
  const prefix = `--${name}=`;
  const arg = process.argv.find(item => String(item).startsWith(prefix));
  return arg ? String(arg).slice(prefix.length) : '';
}

function sha256(body) { return crypto.createHash('sha256').update(body).digest('hex'); }
function normalizeBuild(value) { const v = String(value || '').trim(); return /^rebuild-v\d+$/u.test(v) ? v : ''; }

function walkFiles(root) {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes:true }).sort((a,b)=>a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (entry.isDirectory()) { walk(full); continue; }
      if (!entry.isFile()) continue;
      files.push(rel);
    }
  }
  walk(root);
  return files.sort();
}

function main() {
  const oldPublic = path.resolve(argValue('old-public'));
  const currentPublic = path.resolve(argValue('current-public'));
  const outFile = path.resolve(argValue('out'));
  const build = normalizeBuild(argValue('build'));
  const baseBuild = normalizeBuild(argValue('base-build'));
  if (!oldPublic || !currentPublic || !outFile || !build || !baseBuild) {
    console.error('usage: node tools/generate_release_baseline_pack.js --old-public=... --current-public=... --out=server/release/baseline-vNNN.pack.gz --build=rebuild-vNNN --base-build=rebuild-vNNN');
    process.exit(2);
  }
  if (!fs.existsSync(oldPublic) || !fs.statSync(oldPublic).isDirectory()) throw new Error(`old public missing: ${oldPublic}`);
  if (!fs.existsSync(currentPublic) || !fs.statSync(currentPublic).isDirectory()) throw new Error(`current public missing: ${currentPublic}`);

  const files = [];
  const payloads = [];
  let packageCount = 0;
  let packedCount = 0;
  let packedBytes = 0;
  let totalBytes = 0;

  for (const rel of walkFiles(oldPublic)) {
    const oldBody = fs.readFileSync(path.join(oldPublic, ...rel.split('/')));
    const expectedSha = sha256(oldBody);
    const currentPath = path.join(currentPublic, ...rel.split('/'));
    let source = 'pack';
    if (fs.existsSync(currentPath) && fs.statSync(currentPath).isFile()) {
      const currentBody = fs.readFileSync(currentPath);
      if (currentBody.length === oldBody.length && sha256(currentBody) === expectedSha) source = 'package';
    }
    files.push({ path:rel, size:oldBody.length, sha256:expectedSha, source });
    totalBytes += oldBody.length;
    if (source === 'package') {
      packageCount += 1;
    } else {
      packedCount += 1;
      packedBytes += oldBody.length;
      payloads.push({ path:rel, encoding:'base64', data:oldBody.toString('base64') });
    }
  }

  const pack = {
    schemaVersion: RELEASE_BASELINE_PACK_SCHEMA_VERSION,
    format: RELEASE_BASELINE_PACK_FORMAT,
    build,
    baseBuild,
    fileCount: files.length,
    packageCount,
    packedCount,
    packedBytes,
    totalBytes,
    generatedAt: new Date(0).toISOString(),
    files,
    payloads
  };
  const raw = Buffer.from(`${JSON.stringify(pack)}\n`, 'utf8');
  const compressed = zlib.gzipSync(raw, { level:9, mtime:0 });
  fs.mkdirSync(path.dirname(outFile), { recursive:true });
  const tmp = `${outFile}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, compressed, { mode:0o644 });
  fs.renameSync(tmp, outFile);
  const verified = verifyReleaseBaselinePack(outFile, currentPublic);
  console.log(JSON.stringify({
    ok:true,
    output:outFile,
    build,
    baseBuild,
    fileCount:files.length,
    packageCount,
    packedCount,
    totalBytes,
    packedBytes,
    compressedBytes:compressed.length,
    packSha256:verified.audit.packSha256
  }, null, 2));
}

if (require.main === module) main();
module.exports = { main, walkFiles };
