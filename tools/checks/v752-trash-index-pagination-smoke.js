'use strict';
const assert=require('assert');
const fs=require('fs');
const os=require('os');
const path=require('path');
const {createLibraryTrashStore,LIBRARY_TRASH_INDEX_PASS}=require('../../server/services/library-trash-store');
(async()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'txt-reader-v752-trash-'));
  const first=createLibraryTrashStore({libraryRoot:root,logger:{warn(){}}});
  for(let i=0;i<4;i+=1){
    const prepared=await first.prepareEntry({type:'novel-file',title:'작품 '+i,sourceName:'n'+i+'.txt',originalRelativePath:'A/n'+i+'.txt',originalCategoryPath:'A',permissionPath:'A'});
    await fs.promises.writeFile(prepared.payloadPath,'payload-'+i);
    await first.commitEntry(prepared.id);
  }
  await first.flushIndex();
  const indexPath=path.join(root,'.txt-reader-trash','trash-index.json');
  assert(fs.existsSync(indexPath),'trash index missing');
  const indexDoc=JSON.parse(fs.readFileSync(indexPath,'utf8'));
  assert.strictEqual(indexDoc.pass,LIBRARY_TRASH_INDEX_PASS);
  assert.strictEqual(indexDoc.entries.length,4);

  let metaReads=0;
  const originalReadFile=fs.promises.readFile;
  fs.promises.readFile=async function(file,...args){ if(String(file).endsWith(path.sep+'meta.json')) metaReads+=1; return originalReadFile.call(this,file,...args); };
  try {
    const second=createLibraryTrashStore({libraryRoot:root,logger:{warn(){}}});
    const listed=await second.listEntries();
    assert.strictEqual(listed.length,4);
    assert.strictEqual(metaReads,0,'warm listEntries must use trash-index.json instead of reading every meta.json');
  } finally { fs.promises.readFile=originalReadFile; fs.rmSync(root,{recursive:true,force:true}); }
  console.log(JSON.stringify({pass:'v752-trash-index-pagination-smoke-pass',entries:4,metaReads}));
})().catch(e=>{console.error(e);process.exit(1)});
