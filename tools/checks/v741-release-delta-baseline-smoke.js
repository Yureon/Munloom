#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'../..');
const {createReleaseStateService}=require('../../server/services/release-state-service');
const baselineRoot=path.join(root,'release-baselines/rebuild-v731');
const manifest=JSON.parse(fs.readFileSync(path.join(baselineRoot,'baseline.json'),'utf8'));
assert.equal(manifest.build,'rebuild-v731');
assert.equal(manifest.baseBuild,'rebuild-v741');
assert.equal(manifest.fileCount,353);
assert(manifest.deltaCount > 0 && manifest.deltaCount < 100,'delta baseline must remain compact');
assert(!fs.existsSync(path.join(baselineRoot,'public')),'full public baseline must not be bundled');
const deltaFiles=[];
(function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())walk(p);else deltaFiles.push(p)}})(path.join(baselineRoot,'delta'));
assert.equal(deltaFiles.length,manifest.deltaCount);
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'txt-reader-v741-delta-'));
const accounts=path.join(tmp,'accounts.json'); fs.writeFileSync(accounts,'{"owner":{}}\n');
const svc=createReleaseStateService({dataDir:tmp,packageBuild:'rebuild-v741',packagePublicDir:path.join(root,'public'),bundledBaselinesDir:path.join(root,'release-baselines'),existingInstallSignals:[accounts],logger:{info(){}}});
let status=svc.initialize();
assert.equal(status.activeBuild,'rebuild-v731');
assert.equal(status.pendingBuild,'rebuild-v741');
const snapshot=svc.getPublicDirForBuild('rebuild-v731');
function sha(file){const h=crypto.createHash('sha256');h.update(fs.readFileSync(file));return h.digest('hex')}
for(const entry of manifest.files){const f=path.join(snapshot,...entry.path.split('/'));assert(fs.existsSync(f),`missing materialized file ${entry.path}`);assert.equal(fs.statSync(f).size,entry.size,`size mismatch ${entry.path}`);assert.equal(sha(f),entry.sha256,`sha mismatch ${entry.path}`)}
const activation=svc.activatePending({targetBuild:'rebuild-v741',actor:'owner'});
assert.equal(activation.activeBuild,'rebuild-v741');
console.log(JSON.stringify({pass:'v741-release-delta-baseline-pass',fileCount:manifest.fileCount,deltaCount:manifest.deltaCount,deltaBytes:manifest.deltaBytes,activeBefore:'rebuild-v731',pendingBefore:'rebuild-v741',activeAfter:'rebuild-v741'}));
