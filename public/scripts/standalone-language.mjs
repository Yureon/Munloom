import {CHINESE_STANDALONE_PACKS} from './standalone-language-zh.mjs';
import {JAPANESE_STANDALONE_PACK} from './standalone-language-ja.mjs';
import {applySiteLanguage,installSiteLanguageRuntime,normalizeSiteLanguage,t} from './rebuild/features/settings/site-language-runtime.mjs';
// Standalone/login pages can start without network. Local explicit override wins;
// otherwise use last authenticated account, then the owner's public server
// setting (cached for offline launches), finally the browser locale.
const offline=location.pathname.startsWith('/local-');
let pref='auto';
try {
 const choice=offline?localStorage.getItem('txtReaderOfflineLanguage'):null;
 const last=localStorage.getItem('txtReaderLastAccountLanguage')||localStorage.getItem('txtReaderSiteLanguageResolved');
 const cachedServer=localStorage.getItem('txtReaderServerDefaultLanguage');
 pref=normalizeSiteLanguage(choice&&choice!=='follow'?choice:last||cachedServer||'auto');
 // A fresh setting is fetched only when there is no personal preference; it
 // never stalls offline navigation and doesn't cache confidential user data.
 if(!last&&(!choice||choice==='follow')&&navigator.onLine!==false){
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),1200);
  try{const response=await fetch('/api/public/site-language-default',{credentials:'omit',cache:'no-store',signal:controller.signal});
   if(response.ok){const data=await response.json();const server=normalizeSiteLanguage(data.language||'auto');localStorage.setItem('txtReaderServerDefaultLanguage',server);pref=server;}
  }catch{}finally{clearTimeout(timeout);}
 }
}catch{}
if(pref!=='ko'&&pref!=='en'&&!pref.startsWith('site:'))pref='auto';
const publicPacks=[JAPANESE_STANDALONE_PACK,...CHINESE_STANDALONE_PACKS];
// Small, source-matched offline UI translations accompany the login bootstrap.
// They are part of the local-library critical cache, not downloaded per launch.
const bundledCodes=new Set(['ja','zh-cn','zh-tw','ar','cs','de','el','es','fr','hi','id','it','ms','nl','pl','pt-br','ro','ru','sv','th','tr','uk','vi']);
if(pref.startsWith('site:')&&bundledCodes.has(pref.slice(5))){
 try{
  const {default:subset}=await import(`./offline-language/${pref.slice(5)}.mjs`);
  const previous=publicPacks.find(pack=>pack.id===subset.id);
  if(previous)publicPacks.splice(publicPacks.indexOf(previous),1);
  publicPacks.push({...subset,map:{...(previous?.map||{}),...subset.map}});
 }catch{}
}

const extraCodes=new Set(['ar','cs','de','el','es','fr','hi','id','it','ms','nl','pl','pt-br','ro','ru','sv','th','tr','uk','vi']);
if(pref.startsWith('site:')&&extraCodes.has(pref.slice(5))&&!publicPacks.some(pack=>pack.id===pref.slice(5))){
 try{const {default:pack}=await import(`./language-bootstrap/${pref.slice(5)}.mjs`);publicPacks.push(pack);}catch{}
}
const app={state:{prefs:{siteLanguage:pref},siteLanguages:publicPacks,siteLanguagesLoaded:false},els:{}};
applySiteLanguage(app);installSiteLanguageRuntime(app);
globalThis.txtReaderTranslateUiMessage=text=>t(text);
