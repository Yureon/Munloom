#!/usr/bin/env python3
"""Chromium, real local IndexedDB, fixture origin mapped to unmodified source files.
No server API, service worker or authenticated app boot. Compare exact baseline with --observe.
"""
import json, os, shutil, sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright
root=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else Path(__file__).resolve().parents[2]
public=root/'public'; observe='--observe' in sys.argv
with sync_playwright() as p:
    engine=os.environ.get('TXT_READER_QA_BROWSER','chromium');assert engine in ('chromium','firefox','webkit')
    kwargs={}
    if engine=='chromium':
        kwargs={'args':['--no-sandbox','--disable-dev-shm-usage']}
        if os.environ.get('CHROMIUM_PATH'):kwargs['executable_path']=os.environ['CHROMIUM_PATH']
    b=getattr(p,engine).launch(**kwargs)
    page=b.new_page(viewport={'width':820,'height':1100}); api_calls=[]; unexpected=[]
    def route(r):
        u=urlsplit(r.request.url)
        if u.hostname!='local-reader.test': unexpected.append(r.request.url);r.abort();return
        if u.path.startswith('/api/'):api_calls.append(u.path);r.abort();return
        if u.path=='/':r.fulfill(status=200,content_type='text/html',body='<html><body></body></html>');return
        f=(public/unquote(u.path).lstrip('/')).resolve()
        if public not in f.parents or not f.is_file():unexpected.append(u.path);r.abort();return
        r.fulfill(status=200,content_type='application/javascript' if f.suffix in ('.js','.mjs') else 'text/html',body=f.read_bytes())
    page.route('**/*',route);page.goto('https://local-reader.test/');
    out=page.evaluate('''async ({observe,settings})=>{
      const base='/scripts/rebuild/',store=await import(base+'local/library-store.mjs'), {LocalReaderApi}=await import(base+'local/reader-api.mjs'),prefs=await import(base+'local/device-preferences-bridge.mjs'),scope=await import(base+'features/settings/reader-settings-scope.mjs'),cap=await import(base+'features/settings/local-capabilities.mjs'),quality=await import(base+'features/reader/illustration-quality.mjs');
      const canvas=document.createElement('canvas'),png=async(w,h)=>{canvas.width=w;canvas.height=h;canvas.getContext('2d').fillRect(0,0,w,h);return new Promise(r=>canvas.toBlob(r,'image/png'))};
      const txt='1화 : 시작\\n\\n'+('검색어 본문. 가나다라\\n\\n'.repeat(1000))+'2화 : 다음\\n\\n'+('뒤쪽 검색어. 끝\\n\\n'.repeat(2000));
      const file=new File([txt],'fixture.txt',{type:'text/plain'}),blob=await png(800,400),placements=[{offset:10,index:0},{offset:30,index:0},{offset:100,index:1}],assets=[blob,await png(400,600)];
      const imported=await store.importLocalFile(file,'utf-8',{illustrations:placements,assets,sourceExtension:'epub'}),book=imported.book,id=book.id;
      const api=new LocalReaderApi({deviceId:'local-test'}),args={novelId:id,chunk:1};let reads=0;const get=api.readIllustration?.bind(api);if(get)api.readIllustration=(...a)=>{reads++;return get(...a)};
      const scan=await api.content(args,{headers:{'X-Search-Scan':'1'}}),scanUrls=api.imageUrls.size,scanIllustrations=scan.illustrations.length;
      const measured=await api.measurementContent(args);const measurementUrls=api.imageUrls.size;
      if(measurementUrls!==0||!measured.measurementOnly||measured.illustrations.length!==3||measured.illustrations.some(x=>x.src))throw Error('measurement URL/placement contract');
      const data=await api.content(args),original=data.illustrations[0];
      if(JSON.stringify(measured.illustrations)!==JSON.stringify(data.illustrations.map(({src,...x})=>x)))throw Error('measurement dimension mismatch');const img=new Image();img.src=original.src;await img.decode();
      const known=original.width===800&&original.height===400,app={state:{current:{novel:book,contentHash:book.contentHash},prefs:{}},els:{}},reserved=quality.estimateSpreadIllustrationHeight(app,original,400,993,36,100);
      const last=await api.content({novelId:id,chunk:-1},{headers:{'X-Search-Scan':'1'}}),manifest=await api.blockManifest({novelId:id});
      const ch=await api.chapters({novelId:id}),again=await api.chapters({novelId:id}),rebuild=await api.chapters({novelId:id,rebuild:true});
      const marker={id:'bm-test',novelId:id,chunk:1,charIndex:10,blockIndex:1,note:'local'};await api.putShared({bookmarks:[marker]});
      const api2=new LocalReaderApi({deviceId:'local-test'}),shared=await api2.request('/api/user-state');const bookmarkStored=shared.shared?.bookmarks?.some(x=>x.id===marker.id)===true;
      prefs.publishBridgedDeviceSettings({readerPageCount:2,readerReadingMode:'paged',readerIllustrationWidthPercent:50,imageReaderControls:{readerReadingMode:'scroll',readerPageCount:1},lineHeight:1.8},{accountId:'account-fixture'});const bridge=prefs.readBridgedDeviceSettings();
      const panel=document.createElement('div');panel.innerHTML=settings;document.body.append(panel);panel.dataset.settingsContext='reader';const a={isLocalLibrary:true,api,state:{current:{novel:book},prefs:bridge},els:{settingsPanel:panel}};cap.applyLocalSettingsCapabilities(a);scope.syncReaderSettingsScope(a);const controls={device:panel.querySelector('#open-device-management-advanced-btn').closest('.advanced-management-card').hidden,logout:panel.querySelector('#settings-logout-btn').closest('.settings-bottom-action-card').hidden,preprocess:panel.querySelector('#open-preprocess-editor-btn').closest('.sp-section').hidden,illustrations:!panel.querySelector('#reader-illustrations-toggle')?.closest('.sp-section')?.hidden};
      await store.deleteLocalBook(id);const fresh=await store.importLocalFile(file,'utf-8',{illustrations:placements,assets:[await png(320,640),assets[1]],sourceExtension:'epub'});const replaced=await api.content(args);const staleRevisionRejected=typeof store.localIllustrationRevision==='function'?await store.readLocalIllustration(id,0,store.localIllustrationRevision(book)).then(()=>false,e=>e.code==='LOCAL_ILLUSTRATION_CHANGED'):false;
      const sameText=scan.content===data.content&&manifest.totalChars===txt.length&&last.fileCharEnd===txt.length&&last.currentChunk===manifest.totalChunks;
      const result={measurementUrls,scanUrls,scanIllustrations,known,reserved,decoded:[img.naturalWidth,img.naturalHeight],sameText,chunkCount:manifest.totalChunks,chapterCount:ch.chapters.length,chapterCache:ch===again,chapterRebuilt:ch!==rebuild,chapterRebuildEqual:JSON.stringify(ch)===JSON.stringify(rebuild),bookmarkStored,bridge,controls,reimportSameId:fresh.book.id===id,replacementWidth:replaced.illustrations[0].width||0,replacementUrlChanged:replaced.illustrations[0].src!==original.src,staleRevisionRejected,reads};
      api.dispose();api2.dispose();result.disposed=await fetch(original.src).then(()=>false,()=>true);return result;
    }''',{'observe':observe,'settings':(public/'fragments/deferred/settings.html').read_text()});b.close()
    print(json.dumps({'fixtureOnly':True,'browser':engine,'version':json.loads((root/'package.json').read_text())['version'],'apiNetworkRequests':api_calls,'unexpected':unexpected,'result':out},ensure_ascii=False),flush=True)
    assert not api_calls and not unexpected
    assert out['sameText'] and out['chapterCount']==2 and out['bookmarkStored'] and out['bridge']['readerIllustrationWidthPercent']==50 and out['reimportSameId'] and out['disposed']
    if not observe:
        assert out['scanUrls']==out['scanIllustrations']==0 and out['known'] and out['reserved']==224
        assert out['decoded']==[800,400] and out['chapterCache'] and out['chapterRebuilt'] and out['chapterRebuildEqual']
        assert out['controls']['device'] and out['controls']['logout'] and out['controls']['preprocess']
        assert out['replacementWidth']==320 and out['replacementUrlChanged'] and out['staleRevisionRejected']
