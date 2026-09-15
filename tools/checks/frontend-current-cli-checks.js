'use strict';

const path = require('path');
const { spawnSync } = require('child_process');
const { CURRENT_CLI_FRONTEND_CHECKS } = require('./frontend-contract-partition.js');

const FRONTEND_CURRENT_CLI_CONTRACT_PASS = 'v758-frontend-current-cli-contract-pass';

function runFrontendCurrentCliChecks(projectRoot) {
  const root = path.resolve(String(projectRoot || path.join(__dirname, '..', '..')));
  const results = [];
  for (const check of CURRENT_CLI_FRONTEND_CHECKS) {
    const run = spawnSync(process.execPath, [check.script], { cwd:root, encoding:'utf8', env:{...process.env, TERM:process.env.TERM || 'dumb'} });
    if (run.error || run.status !== 0) {
      const detail = String(run.stderr || run.stdout || (run.error && run.error.message) || '').trim();
      const error = new Error(`current frontend CLI contract failed: ${check.label}${detail ? ` :: ${detail}` : ''}`);
      error.check = check;
      error.status = run.status;
      throw error;
    }
    results.push({ label:check.label, script:check.script });
  }
  return { pass:FRONTEND_CURRENT_CLI_CONTRACT_PASS, checks:results.length, results };
}

if (require.main === module) console.log(JSON.stringify(runFrontendCurrentCliChecks(path.resolve(__dirname, '..', '..'))));
module.exports = { FRONTEND_CURRENT_CLI_CONTRACT_PASS, runFrontendCurrentCliChecks };
