(function(global){
  'use strict';
  var PASS = 'v740-owner-themed-dialog-bridge-pass';
  var modulePromise = null;
  function load(){
    if (!modulePromise) modulePromise = import('/scripts/rebuild/features/ui/dialog-prompts.mjs?v=rebuild-v745');
    return modulePromise;
  }
  function confirm(options){ return load().then(function(mod){ return mod.showConfirmDialog(options || {}); }); }
  function prompt(options){ return load().then(function(mod){ return mod.showPromptDialog(options || {}); }); }
  function copy(options){ return load().then(function(mod){ return mod.showCopyDialog(options || {}); }); }
  function choice(options){ return load().then(function(mod){ return mod.showChoiceDialog(options || {}); }); }
  function copyText(text, options){
    var value = String(text == null ? '' : text);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(value).then(function(){ return true; }).catch(function(){ return copy(Object.assign({ title:'텍스트 복사', text:value }, options || {})); });
    }
    return copy(Object.assign({ title:'텍스트 복사', text:value }, options || {}));
  }
  global.AdminDialogs = { PASS:PASS, confirm:confirm, prompt:prompt, choice:choice, copy:copy, copyText:copyText };
})(window);
