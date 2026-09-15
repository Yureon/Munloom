'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
  configureReleaseRuntimeContext,
  normalizeBuild
} = require('./release-runtime-context');
const {
  verifyReleaseBaselinePack,
  listReleaseBaselinePackFiles
} = require('../release/release-baseline-pack');

const RELEASE_STATE_SCHEMA_VERSION = 1;
const RELEASE_STATE_SERVICE_PASS = 'v732-active-pending-release-state-pass';
const RELEASE_ATOMIC_ACTIVATION_PASS = 'v732-atomic-release-activation-pass';
const RELEASE_HEALTH_ROLLBACK_PASS = 'v732-release-health-rollback-pass';
const RELEASE_SNAPSHOT_PASS = 'v732-persistent-release-snapshot-pass';
const RELEASE_DELTA_BASELINE_PASS = 'v733-release-delta-baseline-pass';

function buildNumber(build) {
  const match = String(build || '').match(/^rebuild-v(\d+)$/);
  return match ? Number(match[1]) : 0;
}

function nowIso() { return new Date().toISOString(); }

function safeJsonRead(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (_error) { return null; }
}

function fsyncFile(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, 'r');
    fs.fsyncSync(fd);
  } finally {
    if (fd != null) fs.closeSync(fd);
  }
}

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive:true });
  const tmp = `${file}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, { mode:0o600 });
  fsyncFile(tmp);
  fs.renameSync(tmp, file);
  try {
    const dirFd = fs.openSync(path.dirname(file), 'r');
    try { fs.fsyncSync(dirFd); } finally { fs.closeSync(dirFd); }
  } catch (_error) {}
}

function copyTreeAtomic(sourceDir, targetDir, metadata) {
  if (!sourceDir || !fs.existsSync(sourceDir)) return false;
  const parent = path.dirname(targetDir);
  fs.mkdirSync(parent, { recursive:true });
  const tmp = `${targetDir}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
  fs.rmSync(tmp, { recursive:true, force:true });
  fs.mkdirSync(tmp, { recursive:true });
  fs.cpSync(sourceDir, tmp, { recursive:true, dereference:true, errorOnExist:false, force:true });
  writeJsonAtomic(path.join(tmp, '.release-snapshot.json'), metadata);
  fs.rmSync(targetDir, { recursive:true, force:true });
  fs.renameSync(tmp, targetDir);
  return true;
}


function sha256File(file) {
  const hash = crypto.createHash('sha256');
  const fd = fs.openSync(file, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytes = 0;
    do {
      bytes = fs.readSync(fd, buffer, 0, buffer.length, null);
      if (bytes > 0) hash.update(buffer.subarray(0, bytes));
    } while (bytes > 0);
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function releaseVersionFile(publicDir) {
  return path.join(publicDir, 'version.json');
}

function inspectReleaseDir(publicDir, expectedBuild = '') {
  const required = [
    'version.json',
    'sw.js',
    'index.html',
    'login.html',
    'library.html',
    'offline.html',
    path.join('scripts', 'service-worker-register.js')
  ];
  const missing = required.filter(rel => !fs.existsSync(path.join(publicDir, rel)));
  const version = safeJsonRead(releaseVersionFile(publicDir));
  const build = normalizeBuild(version && version.buildId);
  const expected = normalizeBuild(expectedBuild);
  const ok = missing.length === 0 && !!build && (!expected || build === expected);
  return {
    ok,
    build,
    expectedBuild:expected,
    missing,
    version:version || null,
    pass:RELEASE_SNAPSHOT_PASS
  };
}

function createReleaseStateService(options = {}) {
  const dataDir = path.resolve(String(options.dataDir || ''));
  const packageBuild = normalizeBuild(options.packageBuild);
  const packagePublicDir = path.resolve(String(options.packagePublicDir || ''));
  const bundledBaselinePacksDir = path.resolve(String(options.bundledBaselinePacksDir || path.join(path.dirname(packagePublicDir), 'server', 'release')));
  const logger = options.logger || console;
  const postActivationHealthCheck = typeof options.postActivationHealthCheck === 'function' ? options.postActivationHealthCheck : null;
  const statePath = path.join(dataDir, 'system-update-state.json');
  const releasesRoot = path.join(dataDir, 'system-releases');
  const existingInstallSignals = Array.isArray(options.existingInstallSignals) ? options.existingInstallSignals.map(String) : [];
  let state = null;
  const buildDirs = new Map();
  const bundledBaselinePacks = new Map();

  if (!packageBuild) throw new Error('createReleaseStateService requires packageBuild');
  if (!packagePublicDir || !fs.existsSync(packagePublicDir)) throw new Error('createReleaseStateService requires packagePublicDir');

  function persistedPublicDir(build) {
    return path.join(releasesRoot, normalizeBuild(build), 'public');
  }

  function registerPersistedSnapshots() {
    if (!fs.existsSync(releasesRoot)) return;
    for (const entry of fs.readdirSync(releasesRoot, { withFileTypes:true })) {
      if (!entry.isDirectory()) continue;
      const build = normalizeBuild(entry.name);
      if (!build) continue;
      const publicDir = path.join(releasesRoot, entry.name, 'public');
      const inspected = inspectReleaseDir(publicDir, build);
      if (inspected.ok) buildDirs.set(build, publicDir);
    }
  }

  function persistSnapshot(build, sourcePublicDir, source = 'package') {
    const normalized = normalizeBuild(build);
    if (!normalized) throw new Error('invalid snapshot build');
    const target = persistedPublicDir(normalized);
    const existing = inspectReleaseDir(target, normalized);
    if (existing.ok) {
      buildDirs.set(normalized, target);
      return target;
    }
    copyTreeAtomic(sourcePublicDir, target, {
      schemaVersion:1,
      build:normalized,
      source,
      createdAt:nowIso(),
      pass:RELEASE_SNAPSHOT_PASS
    });
    const verified = inspectReleaseDir(target, normalized);
    if (!verified.ok) throw new Error(`release snapshot verification failed for ${normalized}`);
    buildDirs.set(normalized, target);
    return target;
  }

  function buildFromBaselinePackPath(packPath) {
    const match = path.basename(String(packPath || '')).match(/^baseline-v(\d+)\.pack\.gz$/u);
    return match ? normalizeBuild(`rebuild-v${match[1]}`) : '';
  }

  function registerBundledBaselinePacks() {
    bundledBaselinePacks.clear();
    for (const packPath of listReleaseBaselinePackFiles(bundledBaselinePacksDir)) {
      const build = buildFromBaselinePackPath(packPath);
      if (!build) continue;
      if (bundledBaselinePacks.has(build)) throw new Error(`duplicate release baseline pack: ${build}`);
      bundledBaselinePacks.set(build, packPath);
    }
    return Array.from(bundledBaselinePacks.keys()).sort((a, b) => buildNumber(a) - buildNumber(b));
  }

  function hasAvailableBuild(build) {
    const normalized = normalizeBuild(build);
    return !!(normalized && (buildDirs.has(normalized) || bundledBaselinePacks.has(normalized)));
  }

  function materializeBundledBaselinePack(packPath) {
    const loaded = verifyReleaseBaselinePack(packPath, packagePublicDir, { includePayloads:true });
    const manifest = loaded.pack;
    const normalized = normalizeBuild(manifest.build);
    if (!normalized) return '';
    const target = persistedPublicDir(normalized);
    const existing = inspectReleaseDir(target, normalized);
    if (existing.ok) {
      buildDirs.set(normalized, target);
      return target;
    }
    const parent = path.dirname(target);
    fs.mkdirSync(parent, { recursive:true });
    const tmp = `${target}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
    fs.rmSync(tmp, { recursive:true, force:true });
    fs.mkdirSync(tmp, { recursive:true });
    try {
      for (const entry of manifest.files) {
        const rel = String(entry.path || '');
        const dest = path.join(tmp, ...rel.split('/'));
        fs.mkdirSync(path.dirname(dest), { recursive:true });
        if (entry.source === 'pack') {
          const body = loaded.payloads.get(rel);
          if (!body) throw new Error(`release baseline pack payload missing: ${rel}`);
          fs.writeFileSync(dest, body);
        } else {
          fs.copyFileSync(path.join(packagePublicDir, ...rel.split('/')), dest);
        }
        const actualSize = fs.statSync(dest).size;
        const actualSha = sha256File(dest);
        if (actualSize !== Number(entry.size) || actualSha !== String(entry.sha256 || '').toLowerCase()) {
          throw new Error(`release baseline materialization mismatch: ${rel}`);
        }
      }
      writeJsonAtomic(path.join(tmp, '.release-snapshot.json'), {
        schemaVersion:1,
        build:normalized,
        source:'bundled-baseline-pack',
        baseBuild:packageBuild,
        packBaseBuild:normalizeBuild(manifest.baseBuild),
        packSha256:loaded.audit.packSha256,
        createdAt:nowIso(),
        pass:RELEASE_DELTA_BASELINE_PASS
      });
      const verified = inspectReleaseDir(tmp, normalized);
      if (!verified.ok) throw new Error(`packed release snapshot verification failed for ${normalized}`);
      fs.rmSync(target, { recursive:true, force:true });
      fs.renameSync(tmp, target);
      buildDirs.set(normalized, target);
      return target;
    } catch (error) {
      fs.rmSync(tmp, { recursive:true, force:true });
      throw error;
    }
  }

  function ensureBuildMaterialized(build) {
    const normalized = normalizeBuild(build);
    if (!normalized) return '';
    if (buildDirs.has(normalized)) return buildDirs.get(normalized) || '';
    const packPath = bundledBaselinePacks.get(normalized);
    if (!packPath) return '';
    return materializeBundledBaselinePack(packPath);
  }

  function isExistingInstallation() {
    return existingInstallSignals.some(file => {
      try { return fs.existsSync(file) && fs.statSync(file).isFile() && fs.statSync(file).size > 2; }
      catch (_error) { return false; }
    });
  }

  function choosePreviousBaseline() {
    const packageNumber = buildNumber(packageBuild);
    return Array.from(new Set([...buildDirs.keys(), ...bundledBaselinePacks.keys()]))
      .filter(build => buildNumber(build) > 0 && buildNumber(build) < packageNumber)
      .sort((a, b) => buildNumber(b) - buildNumber(a))[0] || '';
  }

  function normalizeState(raw = {}) {
    const activeBuild = normalizeBuild(raw.activeBuild);
    const pendingBuild = normalizeBuild(raw.pendingBuild);
    const previousBuild = normalizeBuild(raw.previousBuild);
    return {
      schemaVersion:RELEASE_STATE_SCHEMA_VERSION,
      activeBuild,
      pendingBuild,
      previousBuild,
      packageBuild,
      updatedAt:String(raw.updatedAt || nowIso()),
      activatedAt:String(raw.activatedAt || ''),
      activatedBy:String(raw.activatedBy || ''),
      lastRollbackAt:String(raw.lastRollbackAt || ''),
      lastRollbackReason:String(raw.lastRollbackReason || ''),
      pass:RELEASE_STATE_SERVICE_PASS
    };
  }

  function persistState(next) {
    state = normalizeState(next);
    writeJsonAtomic(statePath, state);
    configureReleaseRuntimeContext(state);
    return state;
  }

  function initialize() {
    fs.mkdirSync(releasesRoot, { recursive:true });
    registerPersistedSnapshots();
    registerBundledBaselinePacks();
    persistSnapshot(packageBuild, packagePublicDir, 'package');

    const raw = safeJsonRead(statePath);
    if (raw && Number(raw.schemaVersion) === RELEASE_STATE_SCHEMA_VERSION) {
      state = normalizeState(raw);
      if (!hasAvailableBuild(state.activeBuild)) state.activeBuild = '';
      if (state.pendingBuild && !hasAvailableBuild(state.pendingBuild)) state.pendingBuild = '';
    } else {
      state = normalizeState({});
    }

    if (!state.activeBuild) {
      const previous = choosePreviousBaseline();
      if (previous && isExistingInstallation()) {
        state.activeBuild = previous;
        state.pendingBuild = packageBuild;
      } else {
        state.activeBuild = packageBuild;
        state.pendingBuild = '';
      }
    } else if (state.activeBuild !== packageBuild && buildNumber(packageBuild) > buildNumber(state.activeBuild)) {
      state.pendingBuild = packageBuild;
    } else if (state.activeBuild === packageBuild) {
      state.pendingBuild = '';
    }

    // Only an actually active bundled baseline is materialized during startup.
    // Rollback-only baselines stay compressed until health/serve/rollback needs them.
    if (state.activeBuild && !buildDirs.has(state.activeBuild)) ensureBuildMaterialized(state.activeBuild);

    state.packageBuild = packageBuild;
    state.updatedAt = nowIso();
    persistState(state);
    pruneSnapshots();
    return status();
  }

  function pruneSnapshots(maxSnapshots = 4) {
    const keep = new Set([packageBuild, state && state.activeBuild, state && state.pendingBuild, state && state.previousBuild].filter(Boolean));
    const builds = Array.from(buildDirs.keys()).sort((a, b) => buildNumber(b) - buildNumber(a));
    for (const build of builds) {
      if (keep.has(build)) continue;
      if (keep.size < Math.max(1, Number(maxSnapshots) || 4)) { keep.add(build); continue; }
      const target = persistedPublicDir(build);
      try { fs.rmSync(path.dirname(target), { recursive:true, force:true }); } catch (_error) {}
      buildDirs.delete(build);
    }
    return Array.from(buildDirs.keys()).sort((a, b) => buildNumber(b) - buildNumber(a));
  }

  function getPublicDirForBuild(build) {
    const normalized = normalizeBuild(build);
    if (!normalized) return '';
    return buildDirs.get(normalized) || ensureBuildMaterialized(normalized) || '';
  }

  function getActivePublicDir() {
    const active = state && state.activeBuild;
    return getPublicDirForBuild(active) || packagePublicDir;
  }

  function getPendingPublicDir() {
    return getPublicDirForBuild(state && state.pendingBuild);
  }

  function canServeBuild(build) {
    const normalized = normalizeBuild(build);
    return !!(normalized && state && (normalized === state.activeBuild || normalized === state.pendingBuild) && hasAvailableBuild(normalized));
  }

  function resolveVersionedBuildFromRequest(req) {
    const raw = String(req && (req.originalUrl || req.url) || '');
    let url;
    try { url = new URL(raw, 'http://local.invalid'); } catch (_error) { return ''; }
    const build = normalizeBuild(url.searchParams.get('v'));
    if (!build || !canServeBuild(build)) return '';
    const pathname = String(url.pathname || '');
    const versionSelectable = pathname.startsWith('/scripts/')
      || pathname.startsWith('/styles/')
      || pathname.startsWith('/fragments/')
      || pathname.startsWith('/workers/')
      || pathname.startsWith('/icon/')
      || pathname === '/manifest.json'
      || pathname === '/offline.html';
    return versionSelectable ? build : '';
  }

  function resolvePublicDirForRequest(req) {
    const requestedBuild = resolveVersionedBuildFromRequest(req);
    if (requestedBuild) return { build:requestedBuild, publicDir:getPublicDirForBuild(requestedBuild), versioned:true };
    return { build:state.activeBuild, publicDir:getActivePublicDir(), versioned:false };
  }

  function health(build) {
    const normalized = normalizeBuild(build);
    const publicDir = getPublicDirForBuild(normalized);
    if (!publicDir) return { ok:false, build:normalized, error:'release_not_found', pass:RELEASE_HEALTH_ROLLBACK_PASS };
    const inspected = inspectReleaseDir(publicDir, normalized);
    return {
      ok:inspected.ok,
      build:normalized,
      publicDir,
      missing:inspected.missing,
      version:inspected.version,
      pass:RELEASE_HEALTH_ROLLBACK_PASS
    };
  }

  function status() {
    const snapshot = state || normalizeState({ activeBuild:packageBuild });
    return {
      ok:true,
      schemaVersion:RELEASE_STATE_SCHEMA_VERSION,
      activeBuild:snapshot.activeBuild,
      pendingBuild:snapshot.pendingBuild,
      previousBuild:snapshot.previousBuild,
      packageBuild,
      updateAvailable:!!(snapshot.pendingBuild && snapshot.pendingBuild !== snapshot.activeBuild),
      bundledBaselineBuilds:Array.from(bundledBaselinePacks.keys()).sort((a, b) => buildNumber(a) - buildNumber(b)),
      materializedBuilds:Array.from(buildDirs.keys()).sort((a, b) => buildNumber(a) - buildNumber(b)),
      activeHealth:health(snapshot.activeBuild),
      pendingHealth:snapshot.pendingBuild ? health(snapshot.pendingBuild) : null,
      pass:RELEASE_STATE_SERVICE_PASS,
      activationPass:RELEASE_ATOMIC_ACTIVATION_PASS,
      rollbackPass:RELEASE_HEALTH_ROLLBACK_PASS
    };
  }

  function activatePending({ targetBuild, actor = '' } = {}) {
    const target = normalizeBuild(targetBuild);
    if (!target || !state || target !== state.pendingBuild) {
      const error = new Error('pending release mismatch');
      error.code = 'PENDING_RELEASE_MISMATCH';
      throw error;
    }
    const preHealth = health(target);
    if (!preHealth.ok) {
      const error = new Error('pending release health check failed');
      error.code = 'PENDING_RELEASE_HEALTH_FAILED';
      error.health = preHealth;
      throw error;
    }

    const before = { ...state };
    const next = {
      ...state,
      previousBuild:state.activeBuild,
      activeBuild:target,
      pendingBuild:'',
      packageBuild,
      activatedAt:nowIso(),
      activatedBy:String(actor || ''),
      updatedAt:nowIso(),
      lastRollbackAt:'',
      lastRollbackReason:''
    };
    persistState(next);

    let postHealth;
    try {
      postHealth = postActivationHealthCheck ? postActivationHealthCheck({ build:target, publicDir:getPublicDirForBuild(target), defaultHealth:health(target) }) : health(target);
    } catch (error) {
      postHealth = { ok:false, build:target, error:String(error && error.message || error || 'post activation health check failed') };
    }
    if (!postHealth || !postHealth.ok) {
      const rollback = {
        ...before,
        packageBuild,
        lastRollbackAt:nowIso(),
        lastRollbackReason:'post_activation_health_failed',
        updatedAt:nowIso()
      };
      persistState(rollback);
      const error = new Error('release activation rolled back after health check failure');
      error.code = 'RELEASE_ACTIVATION_ROLLED_BACK';
      error.health = postHealth;
      throw error;
    }

    pruneSnapshots();
    if (logger && typeof logger.info === 'function') {
      logger.info(`[system-update] activated ${target}; previous=${before.activeBuild || 'none'}`);
    }
    return {
      ok:true,
      activeBuild:state.activeBuild,
      previousBuild:state.previousBuild,
      packageBuild,
      health:postHealth,
      pass:RELEASE_ATOMIC_ACTIVATION_PASS,
      rollbackPass:RELEASE_HEALTH_ROLLBACK_PASS
    };
  }

  return {
    initialize,
    status,
    health,
    activatePending,
    getPublicDirForBuild,
    getActivePublicDir,
    getPendingPublicDir,
    canServeBuild,
    resolveVersionedBuildFromRequest,
    resolvePublicDirForRequest,
    pruneSnapshots,
    ensureBuildMaterialized,
    statePath,
    releasesRoot,
    pass:RELEASE_STATE_SERVICE_PASS
  };
}

module.exports = {
  RELEASE_STATE_SCHEMA_VERSION,
  RELEASE_STATE_SERVICE_PASS,
  RELEASE_ATOMIC_ACTIVATION_PASS,
  RELEASE_HEALTH_ROLLBACK_PASS,
  RELEASE_SNAPSHOT_PASS,
  RELEASE_DELTA_BASELINE_PASS,
  buildNumber,
  inspectReleaseDir,
  createReleaseStateService
};
