#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {createLibraryVariantPreferenceService}=require('../../server/services/library-variant-preference-service');
const {buildLibraryVariantPresentation}=require('../../server/services/library-variant-service');

(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'v721-variant-group-'));
  const store=path.join(dir,'preferences.json');
  const novels=[
    {id:'a',title:'서로 다른 제목 A',singlePath:'A/서로 다른 제목 A.txt',categoryPath:'A',isMultiFile:false,episodes:[]},
    {id:'b',title:'서로 다른 제목 B',singlePath:'B/서로 다른 제목 B.txt',categoryPath:'B',isMultiFile:false,episodes:[]},
    {id:'m',title:'폴더형 작품',categoryPath:'C',isMultiFile:true,episodes:[{id:'m1',path:'C/폴더형 작품/001.txt'}]}
  ];
  let service=createLibraryVariantPreferenceService({storePath:store,logger:{warn(){}}});
  let result=buildLibraryVariantPresentation(novels,{preferenceService:service,queueFingerprintWork:false});
  assert.equal(result.items.length,3,'unrelated works should begin as separate cards');
  await service.setManualGroup(['a','b']);
  result=buildLibraryVariantPresentation(novels,{preferenceService:service,queueFingerprintWork:false});
  const ab=result.byAlias.get('a');
  assert.equal(ab, result.byAlias.get('b'));
  assert.equal(ab.variantGroupMode,'manual');
  assert.deepEqual(new Set(ab.variantMemberIds),new Set(['a','b']));
  assert.equal(ab.variants.find(item=>item.id==='b').similarity.manualIncluded,true,'manual group must override automatic similarity gates');
  await service.setManualGroup(['a','m']);
  result=buildLibraryVariantPresentation(novels,{preferenceService:service,queueFingerprintWork:false});
  const abm=result.byAlias.get('m');
  assert.equal(abm.variantCount,3,'manual grouping must support folder/multi-file shelf cards');
  assert.equal(abm.variantGroupMode,'manual');
  await service.stop();

  service=createLibraryVariantPreferenceService({storePath:store,logger:{warn(){}}});
  assert.ok(service.getManualGroupForNovel('m')?.memberIds.includes('a'),'manual group must persist across restart');
  await service.excludeGroups(['b'],['a','m']);
  result=buildLibraryVariantPresentation(novels,{preferenceService:service,queueFingerprintWork:false});
  assert.equal(result.byAlias.get('b').variantCount,1,'separated member must become standalone');
  assert.equal(result.byAlias.get('a'),result.byAlias.get('m'),'remaining manual members stay grouped');
  assert.equal(service.isExcluded('a','b'),true,'separation must persist a negative preference');
  assert.equal(service.isExcluded('m','b'),true,'all remaining members must be excluded from separated member');
  await service.stop();
  fs.rmSync(dir,{recursive:true,force:true});
  console.log(JSON.stringify({pass:'v721-library-manual-variant-group-pass',manualMerge:true,multiFile:true,persistent:true,separation:true}));
})().catch(error=>{console.error(error&&error.stack||error);process.exit(1);});
