#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { buildLibraryVariantPresentation } = require('../../server/services/library-variant-service');
const { createLibraryVariantPreferenceService } = require('../../server/services/library-variant-preference-service');

function single(id, title, categoryPath) {
  return { id, title, singlePath:`${categoryPath}/${title}.txt`, categoryPath, category:[categoryPath], isMultiFile:false, episodes:[] };
}

(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-v693-'));
  try {
    const preference = createLibraryVariantPreferenceService({ storePath:path.join(tmp, 'variant-preferences.json'), logger:{ warn(){} } });
    const library = [
      single('old', '검신 귀환 1-100', '옛날'),
      single('preferred', '검신 귀환 1-220完 @작가', '최신'),
      single('copy', '검신 귀환 1-220完 @작가-1', '복사본'),
      single('solo', '독립 작품', '기타')
    ];
    let presentation = buildLibraryVariantPresentation(library, { preferenceService:preference, queueFingerprintWork:false });
    assert.equal(library.length, 4, 'raw catalog fixture must keep every physical catalog entry');
    assert.equal(presentation.items.length, 2, 'card presentation should collapse the duplicate group');
    const group = presentation.byAlias.get('old');
    assert(group && group.isVariantGroup, 'duplicate group should be detected');
    assert.equal(group.id, 'preferred', 'quality-based default representative should win');
    assert.equal(group.variantCount, 3);
    assert.equal(group.variantPreferenceKey.length > 0, true);

    await preference.setRepresentative(group.variantPreferenceKey, 'copy');
    presentation = buildLibraryVariantPresentation(library, { preferenceService:preference, queueFingerprintWork:false });
    const manual = presentation.byAlias.get('old');
    assert.equal(manual.id, 'copy', 'manual representative must become the card representative');
    assert.equal(manual.variantManualRepresentativeId, 'copy');
    assert.deepEqual(new Set(manual.variantMemberIds), new Set(['old','preferred','copy']), 'manual representative must not remove raw members');

    await preference.clearRepresentative(manual.variantPreferenceKey);
    presentation = buildLibraryVariantPresentation(library, { preferenceService:preference, queueFingerprintWork:false });
    assert.equal(presentation.byAlias.get('old').id, 'preferred', 'automatic selection must be restored after clearing preference');

    const route = fs.readFileSync(path.join(__dirname, '../../server/routes/novels-routes.js'), 'utf8');
    assert(route.includes("LIBRARY_VARIANT_VIEW_CONTRACT_PASS = 'v693-library-variant-view-contract-pass'"));
    assert(route.includes("router.post('/novels/:novelId/variant-representative'"));
    assert(route.includes("ctx.auth.access.mode !== 'all'"), 'global representative write must require full library access');
    assert(route.includes('Tree/explorer keeps every raw catalog entry visible'));
    assert(route.includes('duplicateEstimated:!!duplicate'));
    assert(/return getTreeCatalogPage\(treeSource, offset, limit, presentation(?:, \{ includeEpisodeSearchText:!focusedScope \})?\);/u.test(route));
    assert(!route.includes('getTreeCatalogPage(presentation.items'), 'tree/explorer must never page the grouped shelf presentation');

    console.log(JSON.stringify({ pass:'v693-library-variant-view-contract-pass', raw:library.length, cards:presentation.items.length, representative:presentation.byAlias.get('old').id }));
  } finally {
    fs.rmSync(tmp, { recursive:true, force:true });
  }
})().catch(error => { console.error(error && error.stack || error); process.exitCode = 1; });
