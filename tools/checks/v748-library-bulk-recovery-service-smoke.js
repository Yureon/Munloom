#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict');
const svc=require('../../server/services/library-bulk-selection-token-service');
(async()=>{
  const auth='user:v748';
  const selection=svc.createSelection({authKey:auth,ids:['a','b','c']});
  const oldExpiry=selection.expiresAt; await new Promise(r=>setTimeout(r,2));
  const refreshed=svc.refreshSelection(selection.token,auth); assert(refreshed && refreshed.expiresAt>oldExpiry);
  let release;
  const gate=new Promise(r=>{release=r});
  const job=svc.createJob({authKey:auth,selectionToken:selection.token,action:'delete',total:2,runner:async(state,update)=>{svc.addJobFailure(state,{novelId:'a',ok:false,error:'x'}); state.failed=1; state.completed=1; update({failed:1,completed:1,recentFailures:state.recentFailures}); await gate; state.completed=2; state.succeeded=1; update({completed:2,succeeded:1});}});
  const durable=await svc.waitForJobDurability(job); assert(durable.ok,'destructive bulk job must reach durable-ready before execution');
  await new Promise(r=>setTimeout(r,5));
  assert(svc.listJobs(auth,{activeOnly:true}).some(item=>item.id===job.id),'active job must remain discoverable');
  const failurePage=svc.pageJobFailures(job.id,auth,{offset:0,limit:10}); assert.equal(failurePage.total,1); assert.equal(failurePage.items[0].novelId,'a');
  release(); await new Promise(r=>setTimeout(r,10));
  const final=svc.getJob(job.id,auth); assert(['completed_with_errors','completed'].includes(final.status));
  assert.equal(svc.listJobs('user:other',{activeOnly:false}).length,0,'jobs must remain session-bound');
  const pub=svc.publicJob(final); assert.equal(pub.failureReportTotal,1); assert(pub.expiresAt,'finished job must have result retention expiry');
  console.log(JSON.stringify({pass:'v748-library-bulk-recovery-service-pass',activeReconnect:true,selectionRefresh:true,failureReport:true,resultRetention:true}));
})().catch(error=>{console.error(error);process.exit(1)});
