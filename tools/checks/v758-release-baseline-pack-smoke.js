#!/usr/bin/env node
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const root = path.resolve(__dirname, '../..');
const { assertBundledReleaseBaselineIntegrity, RELEASE_BASELINE_PACKAGE_INTEGRITY_PASS } = require('../package_rebuild');
const { createReleaseStateService } = require('../../server/services/release-state-service');
const { verifyReleaseBaselinePack, listReleaseBaselinePackFiles } = require('../../server/release/release-baseline-pack');
const { CURRENT_REBUILD_VERSION } = require('./current-rebuild-version');

assert.equal(CURRENT_REBUILD_VERSION, 'rebuild-v758');
assert(!fs.existsSync(path.join(root, 'release-baselines')), 'legacy root release-baselines directory must be removed');
const dockerfile = fs.readFileSync(path.join(root, 'Dockerfile'), 'utf8');
assert(dockerfile.includes('COPY --chown=node:node server ./server'), 'Docker image must copy server tree containing the baseline pack');
assert(!dockerfile.includes('COPY --chown=node:node release-baselines'), 'Docker image must not depend on legacy release-baselines copy');
const appSource = fs.readFileSync(path.join(root, 'server/app.js'), 'utf8');
assert(appSource.includes("bundledBaselinePacksDir:path.join(paths.ROOT_DIR, 'server', 'release')"), 'runtime must resolve bundled packs from server/release');
assert(!appSource.includes("path.join(paths.ROOT_DIR, 'release-baselines')"), 'runtime must not resolve legacy root baseline directory');
const packFiles = listReleaseBaselinePackFiles(path.join(root, 'server', 'release'));
assert.equal(packFiles.length, 1, 'exactly one bundled baseline pack expected');
const packFile = packFiles[0];
assert.equal(path.basename(packFile), 'baseline-v731.pack.gz');
const verified = verifyReleaseBaselinePack(packFile, path.join(root, 'public'), { includePayloads:true });
assert.equal(verified.pack.build, 'rebuild-v731');
assert.equal(verified.pack.baseBuild, 'rebuild-v758');
assert.equal(verified.audit.files, 353);
assert(verified.audit.packedFiles > 0, 'baseline pack must contain changed v731 payloads');
assert(verified.audit.packageFiles > 0, 'baseline pack should reuse unchanged package files');
const audit = assertBundledReleaseBaselineIntegrity(root);
assert.equal(audit.pass, RELEASE_BASELINE_PACKAGE_INTEGRITY_PASS);
assert.equal(audit.baselines, 1);
assert.equal(audit.files, 353);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v758-release-pack-'));
try {
  const signal = path.join(tmp, 'accounts.json');
  fs.writeFileSync(signal, '{"existing":true}');
  const service = createReleaseStateService({
    dataDir:tmp,
    packageBuild:CURRENT_REBUILD_VERSION,
    packagePublicDir:path.join(root, 'public'),
    bundledBaselinePacksDir:path.join(root, 'server', 'release'),
    existingInstallSignals:[signal],
    logger:{ info(){}, warn(){}, error(){} }
  });
  const status = service.initialize();
  assert.equal(status.activeBuild, 'rebuild-v731', 'existing installation should start from preserved rollback baseline');
  assert.equal(status.pendingBuild, 'rebuild-v758');
  const baselinePublic = path.join(tmp, 'system-releases', 'rebuild-v731', 'public');
  const baselineVersion = JSON.parse(fs.readFileSync(path.join(baselinePublic, 'version.json'), 'utf8'));
  assert.equal(baselineVersion.buildId, 'rebuild-v731');
  for (const item of verified.pack.files) {
    const target = path.join(baselinePublic, ...item.path.split('/'));
    assert(fs.existsSync(target), `materialized baseline missing ${item.path}`);
    const body = fs.readFileSync(target);
    assert.equal(body.length, item.size, `materialized size mismatch ${item.path}`);
    assert.equal(crypto.createHash('sha256').update(body).digest('hex'), item.sha256, `materialized hash mismatch ${item.path}`);
  }

  const damaged = path.join(tmp, 'damaged.pack.gz');
  const body = fs.readFileSync(packFile);
  const mutated = Buffer.from(body);
  mutated[Math.max(0, Math.floor(mutated.length / 2))] ^= 0x01;
  fs.writeFileSync(damaged, mutated);
  assert.throws(() => verifyReleaseBaselinePack(damaged, path.join(root, 'public')), /release baseline pack|integrity|gzip/i, 'damaged pack must fail closed');

  console.log(JSON.stringify({
    ok:true,
    pass:'v758-release-baseline-pack-pass',
    files:verified.audit.files,
    packageFiles:verified.audit.packageFiles,
    packedFiles:verified.audit.packedFiles,
    packedBytes:verified.audit.packedBytes,
    compressedBytes:verified.audit.compressedBytes,
    packSha256:verified.audit.packSha256
  }, null, 2));
} finally {
  fs.rmSync(tmp, { recursive:true, force:true });
}
