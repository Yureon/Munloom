#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const css = fs.readFileSync(path.join(root, 'public/styles/admin-users-v643.css'), 'utf8');
const metadata = fs.readFileSync(path.join(root, 'public/scripts/admin/metadata.mjs'), 'utf8');
assert(metadata.includes("class:'owner-metadata-provider-title'"), 'provider title container missing');
assert(metadata.includes("type:'checkbox', checked:provider.enabled"), 'provider enabled checkbox missing');
assert(css.includes('.owner-metadata-provider-title label{display:grid!important;grid-template-columns:18px minmax(0,1fr)!important'), 'provider title row must pin checkbox next to title');
assert(css.includes('.owner-metadata-provider-title label>input[type=checkbox]{grid-column:1!important;width:18px!important;height:18px!important'), 'provider enabled checkbox must have explicit fixed geometry');
assert(css.includes('.owner-metadata-provider-title strong{grid-column:2!important;display:block!important'), 'provider name must occupy the title column next to checkbox');
assert(css.includes('text-align:left!important'), 'provider name must not drift to the far edge');
console.log(JSON.stringify({pass:'v694-owner-metadata-provider-header-layout-pass'}));
