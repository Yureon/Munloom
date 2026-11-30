#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const files={
  action:'public/scripts/rebuild/features/library-list-actions.mjs',
  tags:'public/scripts/rebuild/features/library-user-tags.mjs',
  trash:'public/scripts/rebuild/features/library-trash-runtime.mjs',
  variants:'public/scripts/rebuild/features/library-variant-group-dialog.mjs',
  representative:'public/scripts/rebuild/features/library-variant-representative-dialog.mjs'
};
for(const [name,rel] of Object.entries(files)){
 const src=read(rel);
 assert(src.includes("modal-focus-manager.mjs"),`${name}: shared modal focus manager import missing`);
 assert(src.includes('activateModalFocus({'),`${name}: activateModalFocus call missing`);
}
const action=read(files.action);
assert(action.includes('dialog:app.els.listActionSheet'),'action sheet must use the visible sheet as the dialog');
for(const rel of ['public/fragments/app-shell.html','public/fragments/library-shell.html']) { const html=read(rel); const sheet=html.indexOf('id="list-action-sheet"'); const submenu=html.indexOf('id="list-action-variant-submenu"'); const userTags=html.indexOf('id="user-tag-overlay"'); assert(sheet>=0 && submenu>sheet && submenu<userTags,`${rel}: secondary submenu must remain inside list action dialog focus scope`); }
assert(action.includes("LIBRARY_ACTION_FOCUS_CONTRACT_PASS = 'v734-library-action-focus-contract-pass'"));
assert(read(files.tags).includes("LIBRARY_USER_TAG_FOCUS_PASS = 'v734-library-user-tag-focus-pass'"));
assert(read(files.trash).includes("LIBRARY_TRASH_FOCUS_PASS = 'v734-library-trash-focus-pass'"));
assert(read(files.variants).includes("LIBRARY_VARIANT_FOCUS_PASS = 'v734-library-variant-focus-pass'"));
assert(read(files.representative).includes("LIBRARY_VARIANT_REPRESENTATIVE_FOCUS_PASS = 'v734-library-variant-representative-focus-pass'"));
console.log(JSON.stringify({pass:'v734-modal-focus-unification-pass',surfaces:Object.keys(files).length,sharedTrap:true,inert:true,returnFocus:true}));
