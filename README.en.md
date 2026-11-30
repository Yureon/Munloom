# TXT Reader Multi

**A self-hosted web novel and comic library with a browser-based reader, server library and on-device offline library.**

[한국어](README.md) · [Installation](docs/INSTALL.md) · [Updates](docs/UPDATE.md) · [Configuration](docs/environment.md) · [Architecture](docs/ARCHITECTURE.md)

Source version: **v1222 / 12.22.0 / rebuild-v1222**.

> **GitHub source edition — installation and updates enabled; fresh integration CI required.** This edition shares the private edition’s common source and pinned dependencies. Installation and update checks remain mandatory. Third-party redistribution review is pending; keep the repository private until cleared. No GHCR publication is approved. Site-specific metadata presets and the browser extension are excluded; custom providers, server browser login and manual editing remain. Install separately from the private edition.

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

Once the corresponding deployment source has been approved for your edition, extract `txt-reader/` from its ZIP under `/opt` and run:

```bash
cd /opt/txt-reader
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

The legacy `tools/update.sh` wrapper retains build-only/core defaults. Backups and logs default to `/opt/txt-reader-backups/`. See the [update guide](docs/UPDATE.md) for environment overrides and failure recovery. Changing `.env` alone does not inject new values into a running Compose container.

## Configuration quick reference

`.env.example` lists runtime and build settings with Korean comments. Core values:

- `DEPLOYMENT_MODE`: `direct`, `trusted-proxy`, `cloudflare-tunnel`.
- `NODE_ENV`: `development` for trusted local HTTP, `production` for HTTPS; blank uses the standard Compose production default.
- `LIBRARY_MOUNT_MODE`: `ro`, `rw`; `LIBRARY_CATALOG_STORAGE`: `sqlite`, `json` (switching to JSON requires an offline catalog reset).
- `IMAGE_NATIVE_ENGINE`: `sharp`, `imagemagick`; `TXT_READER_INSTALL_SHARP`: `1`, `0`. Use matching build/runtime settings.
- `SEARCH_PERFORMANCE_PROFILE`: `auto`, `safe`, `balanced`, `fast`, `aggressive`, `n100_2core`.
- `SEARCH_STORAGE_PROFILE`: `auto`, `local`, `network`, `slow` (choose `network` explicitly for SMB/NFS as appropriate).
- `TEXT_FILE_ENCODING`: `auto` or an encoding supported by the bundled iconv-lite, e.g. `utf8`, `cp949`, `shift_jis`, `gb18030`.

Keep the secret values private. Use 0/1 for boolean settings. See [configuration examples and value explanations](docs/environment.md) (Korean).

## Technology and license

Node.js/Express, vanilla JavaScript ESM, esbuild, SQLite, Rust/WASM, IndexedDB, Service Worker, Playwright Chromium, Sharp and ImageMagick. The [architecture overview](docs/ARCHITECTURE.md) describes data and deployment boundaries. The [documentation index](docs/README.md), [contribution guide](CONTRIBUTING.md), [security policy](SECURITY.md) and [publication checklist](docs/PUBLICATION.md) provide further context.

Project-authored material is licensed under [0BSD](LICENSE.md), allowing commercial/noncommercial use, modification and distribution without warranty. Third-party licenses and rights to book content remain separate. See [NOTICE](NOTICE.md) and [third-party notices](THIRD-PARTY-NOTICES.md). Publication review and fresh integration evidence are required before publishing this candidate. No published GHCR image is implied by this archive. Use the [dependency refresh process](docs/DEPENDENCY-REFRESH.md) for future upgrades.
