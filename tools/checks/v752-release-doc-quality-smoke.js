const assert = require('assert');

const fs = require('fs');
const path = require('path');
const packageSource = fs.readFileSync(path.join(__dirname, '..', 'package_rebuild.js'), 'utf8');
const runStart = packageSource.indexOf('function runPackageRebuild');
const runSource = runStart >= 0 ? packageSource.slice(runStart) : packageSource;
const diffIndex = runSource.indexOf('manifest.manifestDiff = buildPackageManifestDiffSummary(preview, previousManifest)');
const releaseWriteIndex = runSource.indexOf("writeReleaseNotesFromPackageManifest(projectRoot, manifest");
assert(diffIndex >= 0 && releaseWriteIndex > diffIndex, 'release notes must be written after the inventory-backed manifest diff is computed');
assert(runSource.includes("fs.writeFileSync(releaseNotePlan.outputPath, '')"), 'new release-note path must be reserved before inventory diff');
const { buildReleaseNotesFromPackageManifest, buildReleaseHandoffSummary } = require('../release_notes_from_package');
const manifest = {
  version:752,
  fileName:'txt_reader_v752.zip',
  cacheVersion:'rebuild-v752',
  docs:[],
  changedFileGroups:{groups:{server:['server/a.js'],tests:['tools/checks/a.js']}},
  manifestDiff:{}
};
const options = { summary:['a','b'], candidates:['x'] };
const text = buildReleaseNotesFromPackageManifest(manifest, options);
const handoff = buildReleaseHandoffSummary(manifest, options);
assert(!/^\s*-\s+(?:a|b|x)\s*$/mi.test(text), 'placeholder release note item leaked');
assert(text.includes('Stability and performance consolidation backed by the package manifest.'), 'summary fallback missing');
assert(text.includes('No deferred release candidate recorded.'), 'candidate fallback missing');
assert.deepStrictEqual(handoff.changedFocus, ['Stability and performance consolidation backed by the package manifest.']);
assert.deepStrictEqual(handoff.nextCandidates, ['No deferred release candidate recorded.']);
console.log(JSON.stringify({ pass:'v752-release-doc-quality-smoke-pass' }));
