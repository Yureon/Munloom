'use strict';

// v763 historical audit classification.
// Archived checks were executed against v762/v763 source and failed because their
// assertions target retired file/DOM/runner layouts that are covered by newer contracts.
// Their executable files are removed from the release package; this manifest remains only
// for forensic traceability and to prevent retired contracts from being re-registered.

const HISTORICAL_ARCHIVED_CHECKS = Object.freeze([
  Object.freeze({ script:'tools/checks/deployment-state-boot-v610-smoke.js', reason:'superseded-state-persistence-contract' }),
  Object.freeze({ script:'tools/checks/metadata-auth-ui-v585-smoke.js', reason:'stale-source-marker' }),
  Object.freeze({ script:'tools/checks/metadata-helper-v584-smoke.js', reason:'superseded-provider-parser-contract' }),
  Object.freeze({ script:'tools/checks/package-archive-fallback-v610-smoke.js', reason:'legacy-packaging-fixture-layout' }),
  Object.freeze({ script:'tools/checks/reader-multi-file-slider-manifest-smoke.js', reason:'legacy-runner-registration-marker' }),
  Object.freeze({ script:'tools/checks/smoke-runner-orphan-coverage-v609-smoke.js', reason:'superseded-runner-registry-layout' }),
  Object.freeze({ script:'tools/checks/v685-library-filter-mobile-smoke.mjs', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v686-library-metadata-mobile-no-cover-smoke.mjs', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v687-metadata-composition-ui-smoke.mjs', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v688-metadata-full-refresh-composition-smoke.js', reason:'superseded-metadata-refresh-contract' }),
  Object.freeze({ script:'tools/checks/v699-library-filter-mobile-viewport-smoke.mjs', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v711-library-trash-admin-permission-ui-smoke.mjs', reason:'superseded-trash-ui-contract' }),
  Object.freeze({ script:'tools/checks/v712-library-action-trash-ui-smoke.mjs', reason:'superseded-action-sheet-contract' }),
  Object.freeze({ script:'tools/checks/v722-library-bulk-selection-smoke.mjs', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v723-action-scrollbar-theme-smoke.js', reason:'stale-css-dom-marker' }),
  Object.freeze({ script:'tools/checks/v726-theme-contract-smoke.js', reason:'superseded-theme-contract' }),
  Object.freeze({ script:'tools/checks/v729-library-card-density-height-smoke.js', reason:'superseded-card-density-contract' }),
  Object.freeze({ script:'tools/checks/v732-active-pending-release-state-smoke.js', reason:'superseded-release-state-contract' }),
  Object.freeze({ script:'tools/checks/v736-ux-contract-closure-smoke.mjs', reason:'superseded-mobile-ux-contract' }),
  Object.freeze({ script:'tools/checks/v745-ui-ux-contract-smoke.mjs', reason:'superseded-admin-css-contract' }),
  Object.freeze({ script:'tools/checks/v747-library-bulk-token-service-smoke.js', reason:'superseded-bulk-job-state-contract' }),
  Object.freeze({ script:'tools/checks/v747-ui-ux-contract-smoke.mjs', reason:'superseded-bulk-token-ui-contract' }),
  Object.freeze({ script:'tools/checks/v749-library-action-submenu-smoke.mjs', reason:'superseded-action-submenu-contract' }),
  Object.freeze({ script:'tools/checks/v752-release-partition-smoke.js', reason:'superseded-by-v762-registry-contract' }),
  Object.freeze({ script:'tools/checks/v752-settings-persistence-smoke.mjs', reason:'superseded-by-v753-account-sync-contract' }),
]);

const HISTORICAL_ENVIRONMENT_SENSITIVE_PATHS = Object.freeze([
  'tools/checks/api-boundary-v611-smoke.js',
  'tools/checks/async-route-v610-smoke.js',
  'tools/checks/initial-load-browser-v599-smoke.js',
  'tools/checks/metadata-playwright-v584-smoke.js',
  'tools/checks/metadata-ssn-live-contract-v641.js',
  'tools/checks/mobile-library-browser-v598-smoke.js',
  'tools/checks/server-text-encoding-autodetect-smoke.js',
  'tools/checks/ux-browser-v596-smoke.js',
  'tools/checks/ux-browser-v597-smoke.js',
  'tools/checks/v674-metadata-playwright-dns-pinning-smoke.js',
  'tools/checks/v677-runtime-dependency-install-smoke.js',
  'tools/checks/v714-novelpia-authenticated-direct-smoke.js',
  'tools/checks/v715-novelpia-auth-state-smoke.js',
]);

module.exports = { HISTORICAL_ARCHIVED_CHECKS, HISTORICAL_ENVIRONMENT_SENSITIVE_PATHS };
