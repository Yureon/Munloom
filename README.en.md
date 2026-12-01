# Munloom

> Munloom (문룸) — 문(文) + Loom. **Read. Keep. Connect.** Formerly TXT Reader Multi.

**A self-hosted web novel and comic library with a browser-based reader, server library and on-device offline library.**

[한국어](README.md) · [Installation](docs/INSTALL.md) · [Updates](docs/UPDATE.md) · [Configuration](docs/environment.md) · [Architecture](docs/ARCHITECTURE.md)

Source version: **v1222 / 12.22.0 / rebuild-v1222**.

> **v1222 — prior commit qualified (Linux AMD64); fresh CI required for this revision.** This edition shares the private edition’s common source and pinned dependencies. Installation and update checks remain mandatory. Source distribution and prebuilt-image redistribution are reviewed separately. Complete the remaining WASM notice and private-data review before public release. GHCR publication remains blocked. Site-specific metadata presets and the browser extension are excluded; custom providers, server browser login and manual editing remain. Install separately from the private edition.

## Deployment qualification

GitHub Actions run [125621339185](https://github.com/Yureon/Rebuild_txt_reader/actions/runs/125621339185) passed on November 30, 2026, for branch `v1222`, commit `cbfaea193a06f684835a926379fe3016c5f02540` (Ubuntu 24.04, Linux AMD64). All 192 release regression checks, 49 installer and 17 updater mock scenarios, real Docker installation/update, and final health checks passed. The npm audit reported zero vulnerabilities at the time of that run. This is evidence for that commit and environment, not a guarantee for every browser, platform, future dependency, or production migration. The inventory check is not legal approval.

## Features

| Area | Features |
| --- | --- |
| Library | Cards, folder tree, explorer view, filters, favorites, recent books, variant grouping |
| Text reader | TXT and EPUB; scrolling, single-page and spread modes; TOC, search, bookmarks and typography |
| Image reader | CBZ/image ZIP; reading direction, brightness, contrast, gamma, inversion and crop controls |
| Illustrated books | TXT and images in ZIP; UTF-16 offsets, markers and configurable format presets |
| Offline | PWA and IndexedDB local library; import, export and backup |
| Accounts | Owner and scoped user permissions; reading-position and preference sync |
| Metadata | Manual editing, custom providers and server browser login where supported |
| Input | Touch, keyboard and gamepad preferences |

Local browser data and server data have separate lifecycles. Keep a separate backup of local books. Browser storage, offline and format limitations are described in the [user guide](docs/USER-GUIDE.md) (Korean).

## Requirements and installation

Use a Linux host with Docker Engine, Compose v2 and Buildx. The installer supports APT-based Docker and update-tool setup on Ubuntu/Debian. Prepare an existing library directory and local persistent data storage. The first build needs network access for dependencies and adequate free disk space. Host Node.js `>=24.22.1 <25`, npm, rsync and other host helpers are needed for later updates; the installer can prepare them. Rust is built within the image for initial installation.

To install the matching source edition, extract `munloom/` from its ZIP under `/opt` and run:

```bash
cd /opt/munloom
sudo bash install.sh
```

Choose Korean or English, the library path, owner ID/password, deployment mode, bind address/port, exact origin, mount mode and image engine. Password input is hidden and confirmed; Enter generates a random password. Credentials stay in `.env` (mode 0600). Default installation: owner `owner_admin`, loopback HTTP at port 3000, read-only library and Sharp with ImageMagick fallback. The installer does not configure an external proxy or firewall for you.

| Deployment mode | Purpose | Runtime setting |
| --- | --- | --- |
| `direct` | Trusted local HTTP | `NODE_ENV=development` |
| `trusted-proxy` | HTTPS reverse proxy, e.g. NPM | `NODE_ENV=production`; explicit trusted immediate proxy CIDRs |
| `cloudflare-tunnel` | HTTPS through a trusted immediate cloudflared peer | `NODE_ENV=production`; explicit proxy CIDRs |

For LAN access select `0.0.0.0` and your actual LAN origin. Do not expose direct HTTP to the Internet. Use `--resume` only to retry a pre-container installation with unchanged saved settings. See [installation options](docs/INSTALL.md).

A matching prebuilt GHCR image may be used with `--image` only when an approved digest has actually been published. Keep the matching source ZIP. No prebuilt image is included here; the installer validates the source/image relationship. See [installation](docs/INSTALL.md).

## Update

Overlay the matching edition's new deployment source; preserve `.env`, `data/`, original books and custom Compose configuration. Check host tools before updating:

```bash
bash tools/check-update-host.sh
bash update.sh
```

The root script defaults to full regression, staged build and deployment with backup and health check. It preserves the image engine unless explicitly changed. Watch for `DEPLOY_OK` and the final status.

| Argument | Effect |
| --- | --- |
| none | Full checks and deployment |
| `--plain` / `--verbose` | Raw detailed output instead of a live dashboard |
| `--pretty` | Request dashboard output; normally automatic on a supported terminal |
| `--build-only` | Do not replace the running container; configuration/build outputs can still change |
| `--sharp` / `--imagemagick` | Select one image engine; rebuild accordingly |
| `--core` | Reduced regression suite, for controlled troubleshooting only |
| `--keep-failed-stage` | Retain eligible failed build staging for diagnosis; not a resume command |
| `--deploy` / `--regression` | Explicit legacy flags for the root defaults |
| `-h` / `--help` | Show usage |

The legacy `tools/update.sh` wrapper retains build-only/core defaults. Backups and logs default to `/opt/munloom-backups/`. See the [update guide](docs/UPDATE.md) for environment overrides and failure recovery. Changing `.env` alone does not inject new values into a running Compose container.

## Configuration quick reference

`.env.example` lists runtime and build settings with Korean comments. Core values:

- `DEPLOYMENT_MODE`: `direct`, `trusted-proxy`, `cloudflare-tunnel`.
- `NODE_ENV`: `development` for trusted local HTTP, `production` for HTTPS; blank uses the standard Compose production default.
- `LIBRARY_MOUNT_MODE`: `ro`, `rw`; `LIBRARY_CATALOG_STORAGE`: `sqlite`, `json` (switching to JSON requires an offline catalog reset).
- `IMAGE_NATIVE_ENGINE`: `sharp`, `imagemagick`; `MUNLOOM_INSTALL_SHARP`: `1`, `0`. Use matching build/runtime settings.
- `SEARCH_PERFORMANCE_PROFILE`: `auto`, `safe`, `balanced`, `fast`, `aggressive`, `n100_2core`.
- `SEARCH_STORAGE_PROFILE`: `auto`, `local`, `network`, `slow` (choose `network` explicitly for SMB/NFS as appropriate).
- `TEXT_FILE_ENCODING`: `auto` or an encoding supported by the bundled iconv-lite, e.g. `utf8`, `cp949`, `shift_jis`, `gb18030`.

Keep the secret values private. Use 0/1 for boolean settings. See [configuration examples and value explanations](docs/environment.md) (Korean).

## Technology and license

Node.js/Express, vanilla JavaScript ESM, esbuild, SQLite, Rust/WASM, IndexedDB, Service Worker, Playwright Chromium, Sharp and ImageMagick. The [architecture overview](docs/ARCHITECTURE.md) describes data and deployment boundaries. The [documentation index](docs/README.md), [contribution guide](CONTRIBUTING.md), [security policy](SECURITY.md) and [publication checklist](docs/PUBLICATION.md) provide further context.

Project-authored material is licensed under [0BSD](LICENSE.md), allowing commercial/noncommercial use, modification and distribution without warranty. Third-party licenses and rights to book content remain separate. See [NOTICE](NOTICE.md) and [third-party notices](THIRD-PARTY-NOTICES.md). See the [publication policy](docs/PUBLICATION.md) for the remaining source checks and separate image-specific obligations. No published GHCR image is implied by this archive. Use the [dependency refresh process](docs/DEPENDENCY-REFRESH.md) for future upgrades.

English environment template: [`.env.example.en`](.env.example.en). To migrate comments while preserving existing values, use `node tools/migrate_env.js --template .env.example.en --apply`. See [environment configuration](docs/environment.md) for the proxy trust policy.

### Environment template language and advanced defaults

`install.sh --lang en` writes `.env` from `.env.example.en`; `--lang ko` uses `.env.example`. Updates detect the language marker and preserve configured values. Advanced settings with audited defaults are commented out in both templates; uncomment only for overrides. Existing configurations are not silently pruned. For standard Compose only, preview `node tools/migrate_env.js --prune-defaults --check`, then optionally run `node tools/migrate_env.js --prune-defaults --apply` (private backup). Review custom Compose/environment overrides first.

Follow-up qualification: see [quality validation](docs/QUALITY-VALIDATION.md) for real HTTP authorization, sustained workload and private Git history review. Fresh CI is required for this revision.

### Language coverage

The 23 bundled native dictionaries now cover all 6,298 English catalog keys (3,335 formerly absent translations added). JSON import and runtime dictionaries are synchronized. Automated structural checks do not replace native-speaker review. Fresh integration CI is required.

### Server default and login language

The language selected in a fresh installer (Korean or English) seeds the server default. Changing the server default language in the Owner console persists it and changes subsequent login pages, including on new devices. Login ignores the last account language. Users following the server default inherit it; explicit personal choices and offline overrides remain. The Owner may choose the browser language instead. Existing saved defaults remain; an older installation without a saved default follows browser language until the Owner selects one. The selected enabled shared dictionary can be read before login, so do not put secrets in translation values. Network failures fall back to the cached server locale.

## Munloom operational identity and existing installations

For a fresh installation, extract the `munloom/` directory under `/opt`, then run `bash install.sh` in `/opt/munloom`. For an existing TXT Reader server, do not overwrite the old installation. Run `bash migrate.sh` for a read-only preflight, then `bash migrate.sh --apply` only after reviewing the result. See [migration guide](docs/MIGRATE-MUNLOOM.md) for supported configurations and failure recovery. IndexedDB, localStorage, cookies, library markers/trash and backup formats retain their legacy identities for compatibility.

The historical verified npm snapshot retains its original root package identity. Manual dependency refresh using `--reuse-verified-locks` may reject that snapshot until it is freshly qualified for Munloom. Do not bypass the verification gate.
