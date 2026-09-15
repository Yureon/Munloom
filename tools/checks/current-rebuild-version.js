const CURRENT_REBUILD_VERSION_NUMBER = 769;
const CURRENT_REBUILD_VERSION = `rebuild-v${CURRENT_REBUILD_VERSION_NUMBER}`;
const CURRENT_REBUILD_PACKAGE = `txt_reader_v${CURRENT_REBUILD_VERSION_NUMBER}.zip`;
const CURRENT_REBUILD_MANIFEST = `package-manifest-v${CURRENT_REBUILD_VERSION_NUMBER}.json`;
const CURRENT_REBUILD_RELEASE_NOTES = `txt_reader_v${CURRENT_REBUILD_VERSION_NUMBER}_change_report.md`;
const CURRENT_REBUILD_MANIFEST_DIFF = `package-manifest-diff-v${CURRENT_REBUILD_VERSION_NUMBER}.md`;
const CURRENT_REBUILD_DOCS = Object.freeze({
  projectStatus: 'docs/project-status-roadmap.md',
  storageArchitecture: 'docs/storage-architecture.md',
  pwaOffline: 'docs/pwa-offline.md',
  readme: 'docs/README.md',
  deployment: 'docs/deployment-guide.md',
  security: 'docs/security.md',
  performance: 'docs/performance-cache.md',
  readerSearch: 'docs/reader-search-baseline.md',
  anchorStability: 'docs/reader-anchoring-stability-contract.md',
  smoke: 'docs/smoke-tests.md',
  handoff: 'docs/handoff.md',
  nextSessionHandoff: 'docs/next-session-handoff-prompt.md',
  api: 'docs/api-contract.md',
  releaseHistory: 'docs/release-history.md',
  operations: 'docs/operations-checklist.md',
  diagnostics: 'docs/production-diagnostics.md',
  userDataIsolation: 'docs/user-data-isolation.md',
  releaseFeature: 'docs/release-notes.md',
  auditResolution: 'docs/audit-resolution.md',
  similarityStorage: 'docs/library-metadata-grouping.md'
});
const CURRENT_REBUILD_DOC_PATHS = Object.freeze(Object.values(CURRENT_REBUILD_DOCS));
const HISTORICAL_PACKAGE_MANIFEST_VERSIONS = Object.freeze([568, 567]);
const CURRENT_REBUILD_SMOKE_CHANGED_FILES = Object.freeze([
  'README.md',
  'docs/README.md',
  'docs/api-contract.md',
  'docs/audit-resolution.md',
  'docs/deployment-guide.md',
  'docs/handoff.md',
  'docs/next-session-handoff-prompt.md',
  'docs/operations-checklist.md',
  'docs/performance-cache.md',
  'docs/production-diagnostics.md',
  'docs/project-status-roadmap.md',
  'docs/pwa-offline.md',
  'docs/release-history.md',
  'docs/release-notes.md',
  'docs/security.md',
  'docs/storage-architecture.md',
  'docs/user-data-isolation.md',
  'docs/web-metadata.md',
  'extensions/metadata-login-helper/manifest.json',
  'package-lock.json',
  'package.json',
  'public/admin/users.html',
  'public/index.html',
  'public/library.html',
  'public/login.html',
  'public/manifest.json',
  'public/metadata.html',
  'public/mobile.html',
  'public/offline.html',
  'public/scripts/rebuild/core/app-shell.mjs',
  'public/scripts/rebuild/core/feature-fragments.mjs',
  'public/scripts/rebuild/core/performance-metrics.mjs',
  'public/scripts/rebuild/core/utils.mjs',
  'public/scripts/rebuild/features/devtools/report.mjs',
  'public/scripts/rebuild/features/owner-style-loader.mjs',
  'public/scripts/rebuild/features/recovery/dom-smoke-markers.mjs',
  'public/scripts/rebuild/features/search/matcher.mjs',
  'public/scripts/rebuild/features/sync-devtools.mjs',
  'public/scripts/rebuild/library-page.mjs',
  'public/scripts/rebuild/metadata-page.mjs',
  'public/scripts/rebuild/mobile.mjs',
  'public/scripts/rebuild/site.mjs',
  'public/scripts/rebuild/state/app-state.mjs',
  'public/scripts/rebuild/version.mjs',
  'public/scripts/service-worker-register.js',
  'public/site.html',
  'public/sw.js',
  'public/version.json',
  'server/release/baseline-v731.pack.gz',
  'tools/checks/current-rebuild-version.js',
  'tools/checks/v759-frontend-contract-partition-smoke.js',
  'tools/checks/v762-test-registry-consolidation-smoke.js',
  'tools/release_verify.js',
  'tools/run_smoke_tests.js',
  'tools/smoke-registry.js',
  'txt_reader_v762_change_report.md',
]);

function buildCurrentRebuildPackageArgs(extraArgs = []) {
  return [
    `--version=${CURRENT_REBUILD_VERSION_NUMBER}`,
    `--cache=${CURRENT_REBUILD_VERSION}`,
    ...extraArgs
  ];
}

function buildCurrentRebuildPackageDryRunArgs(changedFiles = CURRENT_REBUILD_SMOKE_CHANGED_FILES) {
  return buildCurrentRebuildPackageArgs([
    '--summary=a|b',
    '--candidate=x',
    '--progress=96~98%',
    '--consolidated-release',
    '--dry-run',
    '--zip',
    `--manifest=${CURRENT_REBUILD_MANIFEST}`,
    `--release-notes=${CURRENT_REBUILD_RELEASE_NOTES}`,
    `--manifest-diff=${CURRENT_REBUILD_MANIFEST_DIFF}`,
    ...CURRENT_REBUILD_DOC_PATHS.map(file => `--doc=${file}`),
    ...changedFiles.map(file => `--changed-file=${file}`)
  ]);
}

module.exports = {
  CURRENT_REBUILD_VERSION_NUMBER,
  CURRENT_REBUILD_VERSION,
  CURRENT_REBUILD_PACKAGE,
  CURRENT_REBUILD_MANIFEST,
  CURRENT_REBUILD_RELEASE_NOTES,
  CURRENT_REBUILD_MANIFEST_DIFF,
  CURRENT_REBUILD_DOCS,
  CURRENT_REBUILD_DOC_PATHS,
  HISTORICAL_PACKAGE_MANIFEST_VERSIONS,
  CURRENT_REBUILD_SMOKE_CHANGED_FILES,
  buildCurrentRebuildPackageArgs,
  buildCurrentRebuildPackageDryRunArgs
};
