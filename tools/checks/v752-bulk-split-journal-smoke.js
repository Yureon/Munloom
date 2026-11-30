'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.resolve(__dirname, '../..');
const source = fs.readFileSync(path.join(root,'server/services/library-bulk-selection-token-service.js'),'utf8');
assert(!source.includes('atomicWriteJsonSync'), 'bulk hot path must not use synchronous atomic JSON writes');
assert(source.includes("path.join(LIBRARY_BULK_JOBS_DIR, `${safeEntityId(id)}.json`)"), 'job-per-file journal path missing');
assert(source.includes('JOURNAL_COALESCE_MS'), 'coalesced journal persistence missing');
assert(source.includes('MAX_JOURNAL_BYTES'), 'journal byte quota missing');
assert(source.includes("durabilityStatus:'pending'"), 'durability state missing');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'txt-reader-v752-bulk-'));
const script = String.raw`
const fs=require('fs'); const path=require('path');
const svc=require(${JSON.stringify(path.join(root,'server/services/library-bulk-selection-token-service.js'))});
(async()=>{
  const ids=Array.from({length:250},(_,i)=>'novel-'+i);
  const selection=svc.createSelection({authKey:'user:v752',ids});
  let updates=0;
  const job=svc.createJob({authKey:'user:v752',selectionToken:selection.token,action:'delete',total:ids.length,runner:async(state,update)=>{
    for(let i=1;i<=ids.length;i+=1){ state.completed=i; state.succeeded=i; update({completed:i,succeeded:i}); updates+=1; }
  }});
  const ready=await svc.waitForJobDurability(job); if(!ready.ok) throw ready.error;
  const deadline=Date.now()+5000; while(!['completed','completed_with_errors','failed','cancelled'].includes(job.status)&&Date.now()<deadline) await new Promise(r=>setTimeout(r,20));
  let cancelledRunnerIterations=0;
  const cancelSelection=svc.createSelection({authKey:'user:v752',ids:['cancel-me']});
  const cancelJob=svc.createJob({authKey:'user:v752',selectionToken:cancelSelection.token,action:'delete',total:1,runner:async()=>{cancelledRunnerIterations+=1;}});
  svc.cancelJob(cancelJob.id,'user:v752');
  const cancelReady=await svc.waitForJobDurability(cancelJob); if(!cancelReady.ok) throw cancelReady.error;
  const cancelDeadline=Date.now()+3000; while(!['cancelled','failed'].includes(cancelJob.status)&&Date.now()<cancelDeadline) await new Promise(r=>setTimeout(r,20));
  const oversized=svc.createSelection({authKey:'user:v752',ids:['oversized'],metadata:{blob:'x'.repeat(1200000)}});
  let oversizedRunnerIterations=0;
  const oversizedJob=svc.createJob({authKey:'user:v752',selectionToken:oversized.token,action:'delete',total:1,runner:async()=>{oversizedRunnerIterations+=1;}});
  const oversizedReady=await svc.waitForJobDurability(oversizedJob);
  await svc.flushBulkJournal();
  const base=path.join(process.env.TXT_READER_DATA_DIR,'bulk-journal');
  const jobFile=path.join(base,'jobs',job.id+'.json');
  const selectionFile=path.join(base,'selections',selection.token+'.json');
  const persisted=JSON.parse(fs.readFileSync(jobFile,'utf8'));
  const index=JSON.parse(fs.readFileSync(path.join(base,'index.json'),'utf8'));
  console.log(JSON.stringify({status:job.status,completed:job.completed,updates,jobFile:fs.existsSync(jobFile),selectionFile:fs.existsSync(selectionFile),legacyJobs:fs.existsSync(path.join(process.env.TXT_READER_DATA_DIR,'library-bulk-jobs.json')),durable:svc.publicJob(job).durableJournal,indexPass:index.pass,persistedCompleted:persisted.completed,health:svc.getJournalHealth(),cancelStatus:cancelJob.status,cancelledRunnerIterations,oversizedReady:oversizedReady.ok,oversizedStatus:oversizedJob.status,oversizedRunnerIterations,oversizedDurability:svc.publicJob(oversizedJob).durability}));
})().catch(e=>{console.error(e);process.exit(1)});
`;
const run=spawnSync(process.execPath,['-e',script],{cwd:root,env:{...process.env,TXT_READER_DATA_DIR:tmp,LIBRARY_BULK_JOURNAL_COALESCE_MS:'250',LIBRARY_BULK_SELECTION_MAX_BYTES:'1048576'},encoding:'utf8',timeout:15000});
if(run.stderr) process.stderr.write(run.stderr);
assert.strictEqual(run.status,0,run.stdout||run.stderr);
const line=run.stdout.trim().split(/\r?\n/).filter(Boolean).pop(); const result=JSON.parse(line);
assert.strictEqual(result.status,'completed');
assert.strictEqual(result.completed,250);
assert.strictEqual(result.jobFile,true); assert.strictEqual(result.selectionFile,true);
assert.strictEqual(result.legacyJobs,false,'v752 must not rewrite the legacy monolithic jobs file');
assert.strictEqual(result.durable,true); assert.strictEqual(result.persistedCompleted,250);
assert.strictEqual(result.indexPass,'v752-library-bulk-split-async-journal-pass');
assert.strictEqual(result.cancelStatus,'cancelled','cancel during initial durable write must be preserved');
assert.strictEqual(result.cancelledRunnerIterations,0,'cancelled-before-start runner must not execute');
assert.strictEqual(result.oversizedReady,false,'oversized durable selection must reject the initial write');
assert.strictEqual(result.oversizedStatus,'failed','destructive job must not start when the first durable write fails');
assert.strictEqual(result.oversizedRunnerIterations,0,'runner must not execute after durable write failure');
assert.strictEqual(result.oversizedDurability.degraded,true,'durability degradation must be surfaced');
assert(result.health.bytes > 0 && result.health.bytes < result.health.quotaBytes);
fs.rmSync(tmp,{recursive:true,force:true});
console.log(JSON.stringify({pass:'v752-bulk-split-journal-smoke-pass',updates:result.updates,bytes:result.health.bytes,quotaBytes:result.health.quotaBytes}));
