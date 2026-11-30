#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'../..');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'txt-reader-v751-bulk-'));
const env={...process.env,TXT_READER_DATA_DIR:temp};
function run(code){
  const result=spawnSync(process.execPath,['-e',code],{cwd:root,env,encoding:'utf8',timeout:15000});
  if(result.status!==0){console.error(result.stdout);console.error(result.stderr);throw new Error(`child failed ${result.status}`)}
  return result.stdout.trim();
}
try{
  const first=run(`
    const svc=require('./server/services/library-bulk-selection-token-service');
    const sel=svc.createSelection({authKey:'user:v751',ids:['a','b','c','d','e','f'],metadata:{scope:'test'}});
    svc.createJob({authKey:'user:v751',selectionToken:sel.token,action:'delete',total:6,metadata:{targetCategoryPath:'',excludedNovelIds:[]},runner:async(state,update)=>{
      state.completed=5;state.succeeded=5;update({completed:5,succeeded:5,message:'checkpoint'});
      console.log(JSON.stringify({token:sel.token,job:state.id}));
      process.exit(0);
    }});
    setTimeout(()=>process.exit(2),1000);
  `);
  const created=JSON.parse(first.split(/\n/).filter(Boolean).at(-1));
  assert(fs.existsSync(path.join(temp,'library-bulk-selections.json')),'selection journal missing');
  assert(fs.existsSync(path.join(temp,'library-bulk-jobs.json')),'job journal missing');
  const second=run(`
    const svc=require('./server/services/library-bulk-selection-token-service');
    const interrupted=svc.listInterruptedJobs();
    if(interrupted.length!==1) throw new Error('interrupted job not restored');
    const job=interrupted[0];
    const sel=svc.getSelection(job.selectionToken,'user:v751');
    if(!sel||sel.ids.length!==6) throw new Error('selection not restored');
    svc.resumeJob(job.id,'user:v751',async(state,update)=>{state.completed=6;state.succeeded=6;update({completed:6,succeeded:6,message:'resumed'});});
    setTimeout(()=>{const final=svc.getJob(job.id,'user:v751');if(final.status!=='completed') throw new Error('job did not complete after resume');console.log(JSON.stringify({status:final.status,recoveryCount:final.recoveryCount,completed:final.completed,durable:svc.publicJob(final).durableJournal}));process.exit(0);},40);
    setTimeout(()=>process.exit(2),1000);
  `);
  const recovered=JSON.parse(second.split(/\n/).filter(Boolean).at(-1));
  assert.equal(recovered.status,'completed');
  assert.equal(recovered.completed,6);
  assert(recovered.recoveryCount>=1);
  assert.equal(recovered.durable,true);
  console.log(JSON.stringify({pass:'v751-bulk-durable-journal-pass',selectionRestored:true,jobRestored:true,resumed:true}));
} finally { fs.rmSync(temp,{recursive:true,force:true}); }
