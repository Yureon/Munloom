# Third-party notices and redistribution review / 제3자 고지 및 재배포 검토

**Status: PUBLICATION NOT APPROVED.** This is an evidence inventory, not legal clearance. The 0BSD terms apply only to project-authored material the maintainer has rights to license; they do not replace third-party licenses. Preserve upstream notices and permissions, including commercial-use permissions in those licenses.

## Bundled browser code

The exact checked-in notice is preserved in [third-party/book-markup-embedded-notice.txt](third-party/book-markup-embedded-notice.txt). It was extracted verbatim (including comment delimiters) from `public/scripts/rebuild/vendor/book-markup.mjs`; the matching notice also appears in a generated browser chunk. The vendor header identifies:

| Component | Version | License indicated by embedded text |
|---|---|---|
| parse5 | 8.1.1 | MIT |
| entities | 9.0.0 | BSD-style two-condition notice |
| marked | 18.1.3 | MIT and separately retained Markdown BSD-style notice |

The header identifies esbuild 0.28.2 for this vendor artifact, the same version as the refreshed frontend compiler pin. The exact vendor build recipe, package tarballs, and provenance still need to be recovered and compared; a notice alone does not establish complete attribution. No generated browser assets were edited.

## npm and Rust (verified lock snapshot)

The exact npm lock snapshot was installed and qualified in prior public CI run 125404895322. The main and optional native locks contain 128 entries. All 128 package manifests were collected; 92 entries contain separately collected notice files. The original evidence files and hash index are retained under `third-party/npm-notice-evidence/`. jschardet 4.1.0 declares 0BSD and its original license is included. Express 5.3.0, iconv-lite 0.7.3, Playwright Chromium 1.65.1, esbuild 0.28.2 and Sharp 0.35.6 are the exact pins. The 26 esbuild platform packages lack standalone notices; same-version parent MIT notice is retained and linked for review, not treated as clearance. Ten libvips platform packages lack standalone notices; exact corresponding source and notices remain pending. Rust toolchain/runtime notices remain pending. The private edition and changed base images are not covered by the prior public integration proof.

## Assets, fixtures and translation resources

The inventory lists 8 public binary icon files, 23 site-language JSON packs, 3 WASM files and no external metadata fixture files, with SHA-256 hashes. No standalone font files with the scanned standard font extensions occur under `public/`. The supplied icon and translation provenance has not been established. Inline icons, HTML/CSS, generated language modules, offline JSON packs and Brotli sidecars still need semantic/provenance review; hashes are not proof of authorship.

The public edition excludes built-in site presets, their adapter modules, captured fixture files and browser extension. Generic custom providers and server-side browser collection remain. Other third-party rights remain under review.

## Runtime image

The Dockerfile uses the exact Node and Rust tags pinned in Dockerfile, Playwright Chromium, Debian libraries and ImageMagick. Actual apt package versions, browser binaries, embedded codec notices, runtime libraries and corresponding-source requirements depend on the exact built image. A source ZIP does not contain the installed runtime closure. Do not treat a base-image link or SBOM alone as satisfying source distribution obligations. Collect evidence from the qualified image; review licenses and arrange matching source access where required. Do not publish GHCR images until this review is completed for the specific image.

## Evidence and next steps

- Regenerate inventory: `python3 tools/audit-third-party.py --output third-party` (Python 3.11+).
- Verify checked-in inventory: `python3 tools/audit-third-party.py --output third-party --check`.
- Collect exact npm tarballs and notices into a private directory on a network-enabled machine: `python3 tools/audit-third-party.py --output /tmp/txt-reader-license-evidence --collect-npm`. No install scripts run; tarball SRI is verified. Review all results, including missing notices and supplemental licenses; do not ship the evidence directory wholesale without review.
- Collect runtime evidence from the exact qualified Docker image using `tools/collect-image-license-evidence.sh`. Review corresponding source and upstream notices manually; no automatic permission grant.
- [Publication process](docs/PUBLICATION.md) / [review status](third-party/review-status.json).

References: [SPDX 0BSD text](https://spdx.org/licenses/0BSD.html), [SPDX license list](https://spdx.org/licenses/), [jschardet 3.1.4 manifest](https://app.unpkg.com/jschardet@3.1.4/files/package.json), [bytes 3.1.2 manifest](https://app.unpkg.com/bytes@3.1.2/files/package.json), [send 0.19.2 manifest](https://app.unpkg.com/send@0.19.2/files/package.json), [Debian distribution license guidance](https://www.debian.org/CD/vendors/legal), [Linux Foundation container licensing guidance](https://www.linuxfoundation.org/resources/publications/docker-containers-what-are-the-open-source-licensing-considerations), [Sharp installation](https://sharp.pixelplumbing.com/install/). This is a technical inventory, not legal advice.
