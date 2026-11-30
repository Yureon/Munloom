#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../..');
const registry = require('../smoke-registry.js');

const counts = registry.assertRegistryIntegrity();
assert.equal(registry.HISTORICAL_AUDIT_CANDIDATES.length, 200, 'v763 must classify all 200 v762 historical candidates');
assert.equal(counts.historical, 175, 'v763 retained historical count mismatch');
assert.equal(counts.archived, 25, 'v763 archived historical count mismatch');
assert.equal(counts.environmentSensitive, 13, 'v763 environment-sensitive historical count mismatch');

const archived = new Set(registry.HISTORICAL_ARCHIVED_CHECKS.map(entry => entry.script));
for (const entry of registry.HISTORICAL_AUDIT_CHECKS) assert(!archived.has(entry.script), `archived check still executable: ${entry.script}`);
for (const entry of [...registry.RELEASE_CURRENT_CHECKS, ...registry.CRITICAL_CONTRACT_CHECKS]) assert(!archived.has(entry.script), `archived check leaked into active gate: ${entry.script}`);
assert(registry.HISTORICAL_AUDIT_CHECKS.some(entry => entry.script.endsWith('cjs-unused-destructured-require-v609-smoke.js')), 'CJS hygiene check should remain retained after source cleanup');
assert(registry.HISTORICAL_AUDIT_CHECKS.some(entry => entry.script.endsWith('esm-unused-named-import-v609-smoke.js')), 'ESM hygiene check should remain retained after source cleanup');

const legacyPackDir = path.join(root, 'site-language-packs');
const bundledPackDir = path.join(root, 'server', 'resources', 'language-packs');
assert(!fs.existsSync(legacyPackDir), 'legacy root site-language-packs directory must be removed');
assert(fs.existsSync(bundledPackDir), 'immutable language-pack resource directory missing');
const packFiles = fs.readdirSync(bundledPackDir).filter(name => name.endsWith('.json')).sort();
assert.equal(packFiles.length, 23, 'expected 23 bundled language packs');

const pathsSource = fs.readFileSync(path.join(root, 'server/config/paths.js'), 'utf8');
assert(pathsSource.includes("path.join(ROOT_DIR, 'server', 'resources', 'language-packs')"), 'bundled language pack path must live under server/resources');
const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
assert(!dockerfile.includes('COPY --chown=node:node site-language-packs ./site-language-packs'), 'Dockerfile must not copy legacy root language-pack directory');
assert(dockerfile.includes('COPY --chown=node:node server ./server'), 'Dockerfile must copy server resources with server tree');
const installer = fs.readFileSync(path.join(root, 'tools/install_site_language_packs.sh'), 'utf8');
assert(installer.includes('./server/resources/language-packs'), 'language pack installer default source path mismatch');

const novelsRoutes = fs.readFileSync(path.join(root, 'server/routes/novels-routes.js'), 'utf8');
assert(!novelsRoutes.includes('getSelection:getBulkSelectionToken'), 'unused bulk token import must stay removed');
const bulkSelection = fs.readFileSync(path.join(root, 'public/scripts/rebuild/features/library-bulk-selection.mjs'), 'utf8');
assert(!/\bparentFolderPath\b/.test(bulkSelection), 'unused parentFolderPath import must stay removed');
const metadataRuntime = fs.readFileSync(path.join(root, 'public/scripts/rebuild/features/library-metadata-runtime.mjs'), 'utf8');
assert(!metadataRuntime.includes("import { toast } from './ui.mjs'"), 'unused metadata toast import must stay removed');
const shortcuts = fs.readFileSync(path.join(root, 'public/scripts/rebuild/features/settings/shortcuts.mjs'), 'utf8');
assert(!shortcuts.includes('actionToast, toast'), 'unused shortcuts toast import must stay removed');

console.log(JSON.stringify({ pass:'v763-historical-language-resource-consolidation-pass', historicalCandidates:200, retained:175, archived:25, environmentSensitive:13, bundledLanguagePacks:packFiles.length }));
