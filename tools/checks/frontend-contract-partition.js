'use strict';

const FRONTEND_CONTRACT_PARTITION_PASS = 'v758-frontend-contract-partition-pass';

const CURRENT_CLI_FRONTEND_CHECKS = Object.freeze([
  Object.freeze({ label:"library quick list smoke", script:"tools/checks/library-quick-list-smoke.js" }),
  Object.freeze({ label:"library quick actions smoke", script:"tools/checks/library-quick-actions-smoke.js" }),
  Object.freeze({ label:"library scroll anchor smoke", script:"tools/checks/library-scroll-anchor-smoke.js" }),
  Object.freeze({ label:"library current selection smoke", script:"tools/checks/library-current-selection-smoke.js" }),
  Object.freeze({ label:"library render options smoke", script:"tools/checks/library-render-options-smoke.js" }),
  Object.freeze({ label:"library virtual runtime state smoke", script:"tools/checks/library-virtual-runtime-state-smoke.js" }),
  Object.freeze({ label:"library full renderer smoke", script:"tools/checks/library-full-renderer-smoke.js" }),
  Object.freeze({ label:"library virtual recording runtime smoke", script:"tools/checks/library-virtual-recording-runtime-smoke.js" }),
  Object.freeze({ label:"recovery library diagnostics adapter smoke", script:"tools/checks/recovery-library-diagnostics-adapter-smoke.js" }),
  Object.freeze({ label:"recovery library DOM snapshot payload smoke", script:"tools/checks/recovery-library-dom-snapshot-payload-smoke.js" }),
  Object.freeze({ label:"recovery json copy specs v296 smoke", script:"tools/checks/recovery-json-copy-specs-v296-smoke.js" }),
  Object.freeze({ label:"library virtual render runtime smoke", script:"tools/checks/library-virtual-render-runtime-smoke.js" }),
  Object.freeze({ label:"library virtual render scheduler smoke", script:"tools/checks/library-virtual-render-scheduler-smoke.js" }),
  Object.freeze({ label:"library empty renderer smoke", script:"tools/checks/library-empty-renderer-smoke.js" }),
  Object.freeze({ label:"library app api smoke", script:"tools/checks/library-app-api-smoke.js" }),
  Object.freeze({ label:"library catalog loader smoke", script:"tools/checks/library-catalog-loader-smoke.js" }),
  Object.freeze({ label:"library render orchestrator smoke", script:"tools/checks/library-render-orchestrator-smoke.js" }),
  Object.freeze({ label:"library install controls runtime smoke", script:"tools/checks/library-install-controls-runtime-smoke.js" }),
  Object.freeze({ label:"library runtime dependency bags smoke", script:"tools/checks/library-runtime-dependency-bags-smoke.js" }),
  Object.freeze({ label:"reader scroll stability cleanup smoke", script:"tools/checks/reader-scroll-stability-cleanup-smoke.js" }),
  Object.freeze({ label:"recovery json copy button factory smoke", script:"tools/checks/recovery-json-copy-button-factory-smoke.js" }),
]);

const RETIRED_FRONTEND_GUARDS = Object.freeze([
  Object.freeze({ label:"recovery center guards", script:"tools/checks/recovery-center-guards.js", reason:"marker-era recovery extraction topology no longer matches the current compact recovery orchestration", replacement:"tools/checks/recovery-action-boundary-smoke.js" }),
  Object.freeze({ label:"sync refactor guards", script:"tools/checks/sync-refactor-guards.js", reason:"contains historical v178/v244 sync markers that predate the current device/settings synchronization contract", replacement:"tools/checks/v753-settings-account-sync-smoke.mjs" }),
  Object.freeze({ label:"library load state guards", script:"tools/checks/library-load-state-guards.js", reason:"expects the retired applyLibraryCatalogState ownership path", replacement:"tools/checks/library-catalog-loader-smoke.js" }),
  Object.freeze({ label:"library mutation formatter smoke", script:"tools/checks/library-mutation-formatters-smoke.js", reason:"expects direct library.mjs imports that were replaced by the current library module graph", replacement:"tools/checks/current-library-architecture-contract.js" }),
  Object.freeze({ label:"library move/drag smoke", script:"tools/checks/library-move-drag-smoke.js", reason:"expects the pre-consolidation move picker import topology", replacement:"tools/checks/current-library-architecture-contract.js" }),
  Object.freeze({ label:"library action audit runtime smoke", script:"tools/checks/library-action-audit-runtime-smoke.js", reason:"expects a retired direct action-audit import path", replacement:"tools/checks/current-library-architecture-contract.js" }),
  Object.freeze({ label:"library action prompts smoke", script:"tools/checks/library-action-prompts-smoke.js", reason:"checks historical prompt exports removed during action orchestration consolidation", replacement:"tools/checks/library-action-orchestrator-smoke.js" }),
  Object.freeze({ label:"library mutation actions smoke", script:"tools/checks/library-mutation-actions-smoke.js", reason:"expects historical mutation helper ownership in library.mjs", replacement:"tools/checks/current-library-architecture-contract.js" }),
  Object.freeze({ label:"recovery library virtual panel guard", script:"tools/checks/recovery-library-virtual-panel-guards.js", reason:"references recovery library virtual panel modules removed from the current recovery surface", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery readiness section factory smoke", script:"tools/checks/recovery-readiness-section-factory-smoke.js", reason:"references removed recovery readiness factory modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery final summary payload smoke", script:"tools/checks/recovery-final-summary-payload-smoke.js", reason:"references removed final stabilization recovery payload modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery post-stabilization review payload smoke", script:"tools/checks/recovery-post-stabilization-review-payload-smoke.js", reason:"references removed post-stabilization recovery modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery virtual review panels smoke", script:"tools/checks/recovery-virtual-review-panels-smoke.js", reason:"references removed recovery virtual review panels", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery virtual review row renderers smoke", script:"tools/checks/recovery-virtual-review-row-renderers-smoke.js", reason:"references removed recovery virtual review row renderer modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery reader failure diagnostics smoke", script:"tools/checks/recovery-reader-failure-diagnostics-smoke.js", reason:"references removed recovery reader failure diagnostics modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery virtual review row state smoke", script:"tools/checks/recovery-virtual-review-row-state-smoke.js", reason:"references removed recovery virtual review row state modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery diagnostics row factory smoke", script:"tools/checks/recovery-diagnostics-row-factory-smoke.js", reason:"references removed recovery diagnostics row factory modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"recovery reader failure actions smoke", script:"tools/checks/recovery-reader-failure-actions-smoke.js", reason:"references removed recovery reader failure action modules", replacement:"tools/checks/removed-recovery-contract.js" }),
  Object.freeze({ label:"frontend module import smoke", script:"tools/checks/frontend-module-import-smoke.js", reason:"contains an obsolete recovery module allowlist rather than the current required module manifest", replacement:"tools/checks/module-manifest.js" }),
  Object.freeze({ label:"source loader manifest smoke", script:"tools/checks/source-loader-manifest-smoke.js", reason:"contains historical source-loader bridge markers retired from the current source manifest", replacement:"tools/checks/source-loader.js" }),
  Object.freeze({ label:"guard source manifest migration smoke", script:"tools/checks/guard-source-manifest-migration-smoke.js", reason:"validates migration-era recovery source markers that are intentionally removed", replacement:"tools/checks/module-manifest.js" }),
  Object.freeze({ label:"frontend check split guards", script:"tools/checks/frontend-check-split-guards.js", reason:"the v182-v191 split-history assertions validate retired extraction topology rather than current runtime behavior", replacement:"tools/checks/v759-frontend-contract-partition-smoke.js" }),
]);

const CURRENT_INLINE_COMPAT_STEPS = Object.freeze(["library list actions smoke", "library split v292 smoke", "library/recovery split suite smoke", "reader chunk prune anchor smoke", "rebuild package script smoke", "rebuild release notes smoke", "recovery action row DOM smoke", "recovery/search fixture coverage smoke"]);

module.exports = { FRONTEND_CONTRACT_PARTITION_PASS, CURRENT_CLI_FRONTEND_CHECKS, RETIRED_FRONTEND_GUARDS, CURRENT_INLINE_COMPAT_STEPS };
