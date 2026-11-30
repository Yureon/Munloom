#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createLibraryVariantPreferenceService } = require('../../server/services/library-variant-preference-service');
const { buildLibraryVariantPresentation, LIBRARY_VARIANT_MANUAL_STABILITY_PASS } = require('../../server/services/library-variant-service');

(async()=>{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v724-manual-stability-'));
  const service = createLibraryVariantPreferenceService({ storePath:path.join(dir, 'prefs.json'), logger:{ warn(){} } });
  const novels = [
    { id:'a', title:'같은 제목', singlePath:'A/같은 제목.txt', categoryPath:'A', author:'작가A', metadata:{ title:'같은 제목', author:'작가A' } },
    { id:'a2', title:'같은 제목', singlePath:'A2/같은 제목.txt', categoryPath:'A2', author:'작가A', metadata:{ title:'같은 제목', author:'작가A' } },
    { id:'b', title:'같은 제목', singlePath:'B/같은 제목.txt', categoryPath:'B', author:'작가B', metadata:{ title:'같은 제목', author:'작가B' } }
  ];
  await service.setManualGroup(['a','b']);
  const result = buildLibraryVariantPresentation(novels, { preferenceService:service, queueFingerprintWork:false });
  const grouped = result.byAlias.get('a');
  assert.equal(result.manualStabilityPass, LIBRARY_VARIANT_MANUAL_STABILITY_PASS);
  assert.equal(grouped, result.byAlias.get('b'), 'manual pair must remain one presentation card even when an automatic neighbor is visited first');
  assert.equal(grouped.variantGroupMode, 'manual');
  assert.deepEqual(new Set(grouped.variantMemberIds), new Set(['a','b']));
  assert.notEqual(grouped, result.byAlias.get('a2'), 'automatic neighbor that conflicts with a manual member must not split or absorb the manual seed');
  assert.equal(result.items.length, 2);
  await service.stop();
  fs.rmSync(dir, { recursive:true, force:true });
  console.log(JSON.stringify({ pass:LIBRARY_VARIANT_MANUAL_STABILITY_PASS, atomicManualSeed:true, automaticNeighborIsolation:true }));
})().catch(error=>{ console.error(error?.stack || error); process.exit(1); });
