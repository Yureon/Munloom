# v1222 quality validation / 품질 검증

The current source revision requires fresh CI qualification; the previous successful run is historical evidence only.

- Release qualification: actual Docker install/update, regression and negative proxy tests, English `.env` generation and migration.
- Browser and performance qualification: Chromium, Firefox and WebKit source-module fixtures at desktop/tablet/mobile widths, local IndexedDB fixture, and synthetic shelf/chapter index performance. Browser fixtures do not emulate every physical device, native Safari, or battery consumption. Performance results are observations, not a production SLA.
- License evidence collection: exact qualified runtime image, checked-in WASM revision markers, compiler identity/sysroot notices, and independently pinned vendor source tarballs with a candidate bundle comparison. A matching fixture is not necessarily a byte-identical original build. No automatic source clearance or GHCR publishing.

## Commands (development host)

```bash
node tools/checks/v1222-env-english-smoke.js
node tools/checks/v1222-anchor-geometry-smoke.mjs
node tools/checks/v1222-proxy-boundary-smoke.js
TXT_READER_QA_PERF_ROUNDS=600 node --expose-gc tools/checks/v1222-perf-observation.mjs
# Browser tools: install Playwright and its corresponding browsers first.
TXT_READER_QA_BROWSER=chromium python3 tools/checks/v1222-independent-measurement-browser.py
TXT_READER_QA_BROWSER=chromium python3 tools/checks/v1222-local-measurement-idb-browser.py
# Network-enabled isolated build host, new output directories only:
bash tools/collect-rust-license-evidence.sh /tmp/rust-evidence
bash tools/checks/v1222-vendor-provenance.sh /tmp/vendor-evidence
```

Review the environment audit in [ENVIRONMENT-AUDIT.md](ENVIRONMENT-AUDIT.md). Preserve custom values and data when updating. Run the optional prune only with standard Compose defaults, after reviewing its check output. Independent penetration testing, real-device energy measurements, full service load/soak tests and final redistribution-rights review remain separate tasks. Do not run disposable CI installation on a production host.

## Mobile modal bounds (same v1222)

The left chapter drawer now uses at most 78% of safe visible width (340px cap). Data/account dialogs and import-conflict details use the same measured visible viewport and safe-area bounds. Short viewports allow outer scrolling so that the list, close, search, and action controls stay reachable.

Run `TXT_READER_QA_BROWSER=chromium python3 tools/checks/v1222-mobile-modal-bounds-browser.py` (or `firefox` / `webkit`). It tests real CSS and deferred fragments with synthetic rows and visible viewport metrics, including keyboard-like height loss and offsets, portrait/landscape, large UI font and desktop. It is not physical-device or full authenticated app qualification. The browser-performance workflow runs this fixture for all three engines. The frontend receipt remains invalid until a real locked esbuild build succeeds; run the normal update/build process before deployment.

## Follow-up qualification (same v1222)

- Restored the historical chapter drawer fixture (`v931-chapter-drawer-smoke.mjs`) to the required regression suite. It exercises 20,000 chapters, bounded rendering, search, selection, focus and disposal. Deferred position correction identity checks were extracted unchanged and tested against book, session, chapter and input changes.
- The English catalog includes the three proxy diagnostic messages previously missing. Other languages use the existing explicit English fallback inventory; this is not full native translation coverage.
- Real disposable Docker install/update now checks unauthenticated access, cross-origin login, reader/owner boundaries, account identity mismatch, missing or foreign CSRF, cross-site writes, restricted library access and progress isolation. After the update, four parallel readers repeatedly request health, catalog, content and progress for 30 seconds. A manual `Release qualification` run with `extended_soak=true` requests 900 seconds. `service-observation` contains per-endpoint latency percentiles, response counts, cgroup memory/CPU samples and failure categories; requests are read-only and use synthetic credentials and content. It does not establish production capacity or replace independent penetration testing.
- `python3 tools/scan-git-history.py /path/to/full/private/clone > /path/outside/repo/history-review.json` reviews reachable local Git objects without printing matched values. Full, non-shallow local history is required. Review reports privately; never commit or publish them automatically. This is a heuristic, not legal or privacy clearance.

Physical Android/iPadOS device and battery validation remains manual: compare the same book, display mode, font, brightness, radio state, duration and starting charge on the same device, using an OS energy/CPU/memory report where available. Record device/OS/browser and cold/warm state. Do not infer energy usage from desktop timing. The current browser fixtures and synthetic HTTP workload cannot establish mobile energy consumption.

The frontend build receipt intentionally remains invalid: the locked compiler and Docker are required for current full qualification. Existing GHCR publication block stays in effect until exact notices, corresponding source and redistribution review are complete.
