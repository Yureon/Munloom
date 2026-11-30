#!/usr/bin/env node
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const root = path.resolve(__dirname, '..');
const runtime = String(process.env.CONTAINER_RUNTIME || 'docker').trim() || 'docker';
const version = require('./checks/current-rebuild-version');
const PASS = `v${version.CURRENT_REBUILD_VERSION_NUMBER}-docker-release-boot-restart-pass`;
const BLOCKED = `v${version.CURRENT_REBUILD_VERSION_NUMBER}-docker-release-verify-capability-blocked`;
function run(args, opts = {}) {
  const res = spawnSync(runtime, args, {cwd:root,encoding:'utf8',stdio:'pipe',timeout:opts.timeout || 20 * 60 * 1000,maxBuffer:16*1024*1024});
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.error || res.status !== 0) throw new Error(`${runtime} ${args.join(' ')} failed: ${res.error?.message || res.status}`);
  return String(res.stdout || '').trim();
}
const probe = spawnSync(runtime, ['version'], {encoding:'utf8',stdio:'pipe',timeout:15000});
if (probe.error || probe.status !== 0) {
  console.log(JSON.stringify({blocked:true, staticOnly:true, pass:BLOCKED, runtime, reason:'container runtime unavailable'}));
  process.exit(77);
}
const token = `${process.pid}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
const image = `txt-reader-release-verify:${token}`;
const name = `txt-reader-release-verify-${token}`.replace(/[^a-zA-Z0-9_.-]/g,'-');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-docker-verify-'));
const data = path.join(tmp,'data');
const library = path.join(tmp,'library');
fs.mkdirSync(path.join(data,'user-data'),{recursive:true});
fs.mkdirSync(library,{recursive:true});
try { fs.chmodSync(data,0o777); fs.chmodSync(path.join(data,'user-data'),0o777); fs.chmodSync(library,0o755); } catch {}
function health() {
  const code = "fetch('http://127.0.0.1:3000/healthz').then(async r=>{const j=await r.json();if(!r.ok||!j.ok||j.build!=='rebuild-v"+version.CURRENT_REBUILD_VERSION_NUMBER+"')process.exit(2)}).catch(()=>process.exit(3))";
  for (let i=0;i<40;i+=1) {
    const res=spawnSync(runtime,['exec',name,'node','-e',code],{encoding:'utf8',stdio:'pipe',timeout:10000});
    if (!res.error && res.status===0) return true;
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500);
  }
  return false;
}
try {
  run(['build','-f','Dockerfile','-t',image,'.']);
  run(['run','-d','--name',name,
    '-e','APP_ORIGIN=http://127.0.0.1:3000',
    '-e','URL=http://127.0.0.1:3000',
    '-e','SESSION_STORE_SECRET=v701-release-verifier-secret-rotate',
    '-e','METADATA_PLAYWRIGHT_ENABLED=0',
    '-v',`${data}:/app/data`, '-v',`${library}:/library:ro`, image]);
  if (!health()) throw new Error('container did not become healthy after initial boot');
  run(['exec',name,'node','-e',"require('express');require('iconv-lite');process.stdout.write('runtime-dependencies-ok\n')"]);
  run(['restart',name],{timeout:120000});
  if (!health()) throw new Error('container did not become healthy after restart');
  console.log(JSON.stringify({pass:PASS, runtime, initialBoot:true, restart:true, healthz:true, runtimeDependencies:['express','iconv-lite'], build:`rebuild-v${version.CURRENT_REBUILD_VERSION_NUMBER}`}));
} finally {
  spawnSync(runtime,['rm','-f',name],{encoding:'utf8',stdio:'pipe',timeout:60000});
  spawnSync(runtime,['image','rm','-f',image],{encoding:'utf8',stdio:'pipe',timeout:60000});
  fs.rmSync(tmp,{recursive:true,force:true});
}
