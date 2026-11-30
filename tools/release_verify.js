#!/usr/bin/env node
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { normalizeArchiveEntryName, inspectArchiveBeforeExtract, assertExtractedTreeHasNoLinks } = require('./archive-safety.js');
const root = path.resolve(__dirname, '..');
const PASS = 'v649-release-verify-process-tree-timeout-pass';
const TIMEOUT_PASS = 'v429-release-verify-timeout-option-pass';
const STEP_LOG_PASS = 'v429-release-verify-step-logs-pass';
const WITH_SERVER_PASS = 'v429-release-verify-with-server-pass';
const forbidden = new Set(['node_modules', 'data', 'sync_data.json', 'sync_data.json.bak', 'test_novels', '.npm-cache']);
const rawArgs = process.argv.slice(2);
const zipArg = rawArgs.find(arg => !arg.startsWith('--'));
const withServer = rawArgs.includes('--with-server');
const withContainer = rawArgs.includes('--with-container');
const timeoutArg = rawArgs.find(arg => arg.startsWith('--timeout-ms='));
const timeoutMs = timeoutArg ? Number(timeoutArg.split('=')[1]) : 120000;
let blockedCapabilityCount = 0;
if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error('--timeout-ms must be a positive number');
const { CURRENT_REBUILD_PACKAGE } = require('./checks/current-rebuild-version.js');
const zipPath = path.resolve(zipArg || path.join(root, '..', CURRENT_REBUILD_PACKAGE));
function step(label){ console.log('[release-verify] ' + label); }
function run(cmd, args, cwd, options = {}) {
  step([cmd].concat(args).join(' '));
  const effectiveTimeout = options.timeoutMs || timeoutMs;
  const runner = path.join(__dirname, 'process-tree-runner.js');
  const runnerArgs = [`--cwd=${cwd}`, `--timeout-ms=${effectiveTimeout}`, '--', cmd, ...args];
  const spawnOptions = {
    cwd,
    encoding:'utf8',
    stdio:'pipe',
    timeout:effectiveTimeout + 5000,
    maxBuffer:32 * 1024 * 1024,
    env:Object.assign({}, process.env, { CI:'true', PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD:'1' })
  };
  const res = spawnSync(process.execPath, [runner, ...runnerArgs], spawnOptions);
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.error) throw res.error;
  if (res.status === 77) {
    blockedCapabilityCount += 1;
    console.log('[release-verify] capability blocked: ' + [cmd].concat(args).join(' '));
    return res;
  }
  if (res.status === 124) {
    const error = new Error([cmd].concat(args).join(' ') + ` timed out after ${effectiveTimeout}ms`);
    error.code = 'ETIMEDOUT';
    throw error;
  }
  if (res.status !== 0) throw new Error([cmd].concat(args).join(' ') + ' failed with ' + res.status);
  return res;
}
function runArchiveExtract(args, cwd) {
  const unzipProbe = spawnSync('unzip', ['-v'], { encoding:'utf8', stdio:'pipe' });
  if (!unzipProbe.error && unzipProbe.status === 0) return run('unzip', args, cwd);
  if (args[0] === '-tq') return run('tar', ['-tf', args[1]], cwd);
  if (args[0] === '-q' && args[2] === '-d') return run('tar', ['-xf', args[1], '-C', args[3]], cwd);
  throw new Error('unsupported archive extraction arguments: ' + args.join(' '));
}
function walk(dir, out = []) { for (const ent of fs.readdirSync(dir, { withFileTypes:true })) { const full = path.join(dir, ent.name); if (ent.isDirectory()) walk(full, out); else out.push(full); } return out; }
function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}
function verifyPackageManifest(tmp) {
  const candidates = fs.readdirSync(tmp).filter(name => /^package-manifest-v\d+\.json$/.test(name)).sort();
  if (!candidates.length) throw new Error('package manifest is missing from release root');
  const manifestName = candidates[candidates.length - 1];
  const manifest = JSON.parse(fs.readFileSync(path.join(tmp, manifestName), 'utf8'));
  if (!Array.isArray(manifest.files)) throw new Error('package manifest files list is missing');
  const expected = new Map();
  for (const item of manifest.files) {
    const rel = normalizeArchiveEntryName(String(item && item.path || '').replace(/\\/g, '/')).replace(/\/$/, '');
    if (!rel || rel === manifestName || expected.has(rel)) throw new Error('invalid package manifest path: ' + rel);
    expected.set(rel, item);
  }
  const actual = walk(tmp).map(file => path.relative(tmp, file).replace(/\\/g, '/')).filter(rel => rel !== manifestName).sort();
  const missing = Array.from(expected.keys()).filter(rel => !fs.existsSync(path.join(tmp, rel)));
  const extra = actual.filter(rel => !expected.has(rel));
  if (missing.length || extra.length) throw new Error('package manifest file set mismatch; missing=' + missing.join(',') + ' extra=' + extra.join(','));
  for (const rel of actual) {
    const item = expected.get(rel);
    const filePath = path.join(tmp, rel);
    const stat = fs.statSync(filePath);
    if (Number(item.bytes) !== stat.size) throw new Error('package manifest size mismatch: ' + rel);
    if (String(item.sha256 || '') !== sha256File(filePath)) throw new Error('package manifest hash mismatch: ' + rel);
  }
  console.log('current-package-manifest-content-verify-pass files=' + actual.length);
  return manifest;
}

function runNodeScripts(tmp, scripts){
  for (const entry of scripts) {
    const script = typeof entry === 'string' ? entry : String(entry.script || entry.path || '');
    if (!script) throw new Error('invalid release verification script registration');
    const args = [script, ...((typeof entry === 'object' && Array.isArray(entry.args)) ? entry.args : [])];
    run(process.execPath, args, tmp, { timeoutMs:typeof entry === 'object' ? entry.timeoutMs : undefined });
  }
}
function uniqueScriptEntries(entries = []) {
  const seen = new Set();
  return entries.filter((entry) => {
    const script = typeof entry === 'string' ? entry : String(entry.script || entry.path || '');
    const args = typeof entry === 'object' && Array.isArray(entry.args) ? entry.args : [];
    const key = JSON.stringify([script, ...args]);
    if (!script || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
if (!fs.existsSync(zipPath)) throw new Error('ZIP not found: ' + zipPath);
step('pre-extraction archive safety');
const archiveSafety = inspectArchiveBeforeExtract(zipPath);
console.log(`${archiveSafety.pass} entries=${archiveSafety.rawEntryCount}`);
step('verify zip integrity');
runArchiveExtract(['-tq', zipPath], root);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'txt-reader-current-verify-'));
let cleaned = false;
function cleanupTemp(){ if (cleaned) return; cleaned = true; try { fs.rmSync(tmp, { recursive:true, force:true }); } catch {} }
function handleTermination(signal){ cleanupTemp(); process.exit(signal === 'SIGINT' ? 130 : 143); }
process.once('SIGINT', handleTermination);
process.once('SIGTERM', handleTermination);
try {
  step('clean extract');
  runArchiveExtract(['-q', zipPath, '-d', tmp], root);
  assertExtractedTreeHasNoLinks(tmp);
  step('forbidden entries');
  const files = walk(tmp);
  const offenders = files.map(f => path.relative(tmp, f).replace(/\\/g, '/')).filter(rel => rel.split('/').some(part => forbidden.has(part)) || forbidden.has(path.basename(rel)));
  if (offenders.length) throw new Error('forbidden entries found: ' + offenders.join(', '));
  step('package manifest content');
  verifyPackageManifest(tmp);
  step('runtime dependency install');
  const npmProbe = spawnSync('npm', ['--version'], { encoding:'utf8', stdio:'pipe' });
  if (!npmProbe.error && npmProbe.status === 0) {
    run('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], tmp, { timeoutMs });
  } else {
    step('npm unavailable; using pnpm runtime-only fallback');
    if (process.platform === 'win32') {
      run(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'pnpm.cmd import && pnpm.cmd install --prod --frozen-lockfile --ignore-scripts'], tmp, { timeoutMs });
    } else {
      run('pnpm', ['import'], tmp, { timeoutMs });
      run('pnpm', ['install', '--prod', '--frozen-lockfile', '--ignore-scripts'], tmp, { timeoutMs });
    }
  }
  step('canonical current release smoke set');
  const extractedSmokeRegistry = require(path.join(tmp, 'tools', 'smoke-registry.js'));
  const registrySummary = extractedSmokeRegistry.assertRegistryIntegrity();
  console.log('[release-verify] smoke-registry ' + JSON.stringify(registrySummary));
  runNodeScripts(tmp, uniqueScriptEntries([
    ...extractedSmokeRegistry.RELEASE_CURRENT_CHECKS,
    ...extractedSmokeRegistry.CRITICAL_CONTRACT_CHECKS
  ]));
  if (withServer) {
    step('server structure smoke');
    run(process.execPath, ['tools/check_server_structure.js'], tmp, { timeoutMs });
    step('server http smoke');
    run(process.execPath, ['tools/smoke_server_http.js'], tmp, { timeoutMs });
    console.log(WITH_SERVER_PASS);
  }
  if (withContainer) {
    step('docker/container production boot + restart gate');
    run(process.execPath, ['tools/release_verify_docker.js'], tmp, { timeoutMs:Math.max(timeoutMs, 20 * 60 * 1000) });
  }
  console.log('[release-verify] capability-blocked checks=' + blockedCapabilityCount);
  console.log(STEP_LOG_PASS);
  console.log(TIMEOUT_PASS + ' timeoutMs=' + timeoutMs);
  console.log(PASS + ' ' + path.basename(zipPath));
} finally { process.removeListener('SIGINT', handleTermination); process.removeListener('SIGTERM', handleTermination); cleanupTemp(); }
