#!/usr/bin/env node
'use strict';
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const root=path.resolve(__dirname,'../..');
const source=fs.readFileSync(path.join(root,'public/scripts/rebuild/features/library-explorer-renderer.mjs'),'utf8');
assert(source.includes("novel.isMultiFile && app.state.expandedEpisodeNovels?.has?.(novel.id)"), 'Explorer must only materialize episode DOM for expanded works');
assert(source.includes("cachedTree?.folderIndexLength === (folderIndex?.length || 0)"), 'Explorer tree cache must invalidate when the effective folder-index grows');
assert(source.includes("cachedTree.folderIndexLength !== (folderIndex?.length || 0)"), 'Explorer tree cache rebuild guard missing effective folder-index length');
console.log(JSON.stringify({pass:'v702-library-explorer-dom-smoke-pass',collapsedEpisodeDomLazy:true,stableFolderIndexInvalidation:true}));
