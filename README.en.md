# TXT Reader Multi

Public edition ships no site presets or browser extension. Custom provider creation, preview, collection, server-side browser login and manual editing remain. Install separately from the private edition.

[한국어](README.md) | English

A self-hosted web novel library and reader for desktop, tablet and mobile. Supports TXT/EPUB, image archives, illustrated TXT bundles, page/scroll reading, local offline PWA libraries, multi-user accounts, and configurable touch, keyboard and gamepad input.

## Install

Use the matching deployment source archive from the maintainer. Unpack the `txt-reader/` directory on a Linux host with Docker, then run:

```sh
cd /opt/txt-reader
sudo bash install.sh --lang en
```

The installer defaults to loopback HTTP and read-only library access. Use HTTPS via a configured reverse proxy for external access. It checks Docker runtime and library permissions before building; it never weakens host security. Initial credentials are stored in the private `.env`. See [installation](docs/INSTALL.md).

A verified GHCR digest can optionally be passed using `--image ghcr.io/OWNER/REPO@sha256:DIGEST` (replace with the actual lowercase published reference and digest). No image is published by this source package itself. Keep the matching source archive for upgrades.

## Update

Preserve `.env`, `data/`, the library and customized Compose configuration. Run `bash tools/check-update-host.sh` first. Node >=24.22.1 <25, npm, rsync and Docker are required. After overlaying the new matching deployment source:

```sh
bash tools/update.sh --deploy --regression --pretty
```

See [updates](docs/UPDATE.md), [user guide](docs/USER-GUIDE.md), [contribution guide](CONTRIBUTING.md), and [security policy](SECURITY.md). Project-authored material is licensed under [BSD Zero Clause License (0BSD)](LICENSE.md). Commercial and noncommercial use, modification and distribution are permitted, with no warranty under the license terms. Third-party licenses remain independent. See [license scope and notices](NOTICE.md); third-party redistribution review remains pending. CI/publishing workflow configuration is provided, but actual hosted-run results and an image digest must be confirmed separately.

[Third-party notices / 제3자 고지 및 재배포 검토](THIRD-PARTY-NOTICES.md) — publication review remains pending.

For dependency refresh use the [private QA procedure](docs/DEPENDENCY-REFRESH.md); unqualified candidates are not releases.
