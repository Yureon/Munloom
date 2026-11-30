#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const { createLibraryVariantPreferenceService, LIBRARY_VARIANT_UNDO_PASS }=require('../../server/services/library-variant-preference-service');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'v725-variant-undo-'));
  const service=createLibraryVariantPreferenceService({ storePath:path.join(dir,'prefs.json'), logger:{ warn(){} } });
  await service.setManualGroup(['a','b']);
  await service.setManualGroup(['c','d']);
  await service.setExcluded('a','c',true);
  const before=service.list();
  const undo=service.captureUndoState(['a','c']);
  assert.equal(undo.pass,LIBRARY_VARIANT_UNDO_PASS);
  assert.deepEqual(new Set(undo.memberIds),new Set(['a','b','c','d']),'undo scope must expand through both affected manual groups');
  await service.setManualGroup(['a','c']);
  const changed=service.list();
  assert.notDeepEqual(changed.manualGroups,before.manualGroups);
  assert.equal(service.isExcluded('a','c'),false,'merge must clear conflicting negative preference');
  const expectedRevision=service.getRevision();
  await service.restoreUndoState(undo,expectedRevision);
  const restored=service.list();
  assert.deepEqual(restored.manualGroups,before.manualGroups,'undo must restore exact affected manual groups');
  assert.deepEqual(restored.exclusions,before.exclusions,'undo must restore exact affected exclusions');

  const second=service.captureUndoState(['a','c']);
  await service.excludeGroups(['a','b'],['c','d']);
  const staleRevision=service.getRevision();
  await service.setExcluded('x','y',true);
  await assert.rejects(()=>service.restoreUndoState(second,staleRevision),error=>error && error.code==='LIBRARY_VARIANT_UNDO_CONFLICT');
  await service.stop();
  fs.rmSync(dir,{recursive:true,force:true});
  console.log(JSON.stringify({pass:LIBRARY_VARIANT_UNDO_PASS,scopedSnapshot:true,revisionGuard:true,restoresGroups:true,restoresExclusions:true}));
})().catch(error=>{console.error(error?.stack||error);process.exit(1)});
