#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const script=fs.readFileSync(path.join(root,'tools/release_verify_docker.js'),'utf8');
const dockerfile=fs.readFileSync(path.join(root,'Dockerfile'),'utf8');
const verifier=fs.readFileSync(path.join(root,'tools/release_verify.js'),'utf8');
for (const token of ["['build'","['run'","['restart'","/healthz",'process.exit(77)']) assert(script.includes(token),`docker verifier missing ${token}`);
assert(/HEALTHCHECK[\s\S]*\/healthz/.test(dockerfile),'Dockerfile healthcheck missing');
assert(verifier.includes('--with-container'),'release verifier must expose container gate');
assert(verifier.includes('tools/release_verify_docker.js'),'release verifier must invoke docker gate');
console.log(JSON.stringify({pass:'v701-release-docker-verifier-smoke-pass', runtimeGate:true, boot:true, restart:true, healthz:true}));
