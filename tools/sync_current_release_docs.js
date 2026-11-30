#!/usr/bin/env node
'use strict';
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const current = require('./checks/current-rebuild-version');
const version = current.CURRENT_REBUILD_VERSION_NUMBER;
const packageVersion = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version;
const sourceRel = `txt_reader_v${version}_change_report.md`;
const source = fs.readFileSync(path.join(root, sourceRel), 'utf8');
const start = '<!-- CURRENT_RELEASE_SUMMARY_START -->';
const end = '<!-- CURRENT_RELEASE_SUMMARY_END -->';
const a = source.indexOf(start);
const b = source.indexOf(end, a + start.length);
if (a < 0 || b < 0) throw new Error(`${sourceRel}: current release summary markers missing`);
const block = source.slice(a, b + end.length);
const targets = [
  ['README.md', `# v${version} — TXT Reader Multi`],
  ['docs/README.md', `# v${version} — 개발 문서 인덱스`],
  ['docs/api-contract.md', `# v${version} — API Contract — current contract`],
  ['docs/deployment-guide.md', `# v${version} — Deployment Guide — current contract`],
  ['docs/handoff.md', `# v${version} — TXT Reader Multi 인수인계`],
  ['docs/next-session-handoff-prompt.md', `# v${version} — 다음 세션 작업 프롬프트 — TXT Reader Multi`],
  ['docs/operations-checklist.md', `# v${version} — Operations Checklist — current contract`],
  ['docs/performance-cache.md', `# v${version} — Performance Cache — current contract`],
  ['docs/production-diagnostics.md', `# v${version} — Production Diagnostics — current contract`],
  ['docs/project-status-roadmap.md', `# v${version} — TXT Reader Multi 현재 상태`],
  ['docs/pwa-offline.md', `# v${version} — PWA Offline — current contract`],
  ['docs/release-notes.md', `# v${version} — TXT Reader Multi`],
  ['docs/security.md', `# v${version} — Security — current contract`],
  ['docs/storage-architecture.md', `# v${version} — Storage Architecture — current contract`],
  ['docs/user-data-isolation.md', `# v${version} — User Data Isolation — current contract`],
  ['docs/web-metadata.md', `# v${version} — Web Metadata — current contract`],
  ['docs/release-history.md', `# v${version} — TXT Reader Multi 릴리스 기록`],
  ['docs/audit-resolution.md', `# Audit Resolution — v${version} current contract`]
];
const checkOnly = process.argv.includes('--check');
const changed = [];
for (const [rel, heading] of targets) {
  const file = path.join(root, rel);
  let text = fs.readFileSync(file, 'utf8');
  const oldA = text.indexOf(start);
  const oldB = text.indexOf(end, oldA + start.length);
  if (oldA >= 0 && oldB >= 0) {
    text = text.slice(0, oldA) + block + text.slice(oldB + end.length);
  } else {
    const firstNl = text.indexOf('\n');
    const rest = firstNl >= 0 ? text.slice(firstNl + 1).replace(/^\s+/, '') : '';
    text = `${heading}\n\n현재 배포 기준: \`v${version}\` / \`${packageVersion}\` / \`rebuild-v${version}\`.\n\n${block}\n\n---\n\n${rest}`;
  }
  text = text.replace(/^# .*$/m, heading);
  // Keep a machine-checkable deployment line directly under the first heading.
  const lines = text.split('\n');
  const deploy = `현재 배포 기준: \`v${version}\` / \`${packageVersion}\` / \`rebuild-v${version}\`.`;
  const existingIdx = lines.findIndex((line, idx) => idx > 0 && idx < 8 && line.startsWith('현재 배포 기준:'));
  if (existingIdx >= 0) lines[existingIdx] = deploy;
  else lines.splice(1, 0, '', deploy);
  const next = lines.join('\n').replace(/\n{4,}/g, '\n\n\n');
  const original = fs.readFileSync(file, 'utf8');
  if (checkOnly) {
    if (next !== original) throw new Error(`${rel}: current release docs are not synchronized; run npm run docs:current-release`);
  } else if (next !== original) {
    fs.writeFileSync(file, next);
    changed.push(rel);
  }
}
console.log(JSON.stringify({pass:`v${version}-current-release-doc-sync-pass`, source:sourceRel, checkOnly, changed}));
