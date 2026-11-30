# Third-party notices and redistribution review / 제3자 고지 및 재배포 검토

**Scope: v1222 (12.22.0), GitHub source edition.** Project-authored material is offered under 0BSD only to the extent the maintainer has rights to license it. Third-party materials retain their original terms. Commercial use is permitted under the identified licenses, subject to their respective conditions. This is a technical rights and notice review, not legal clearance.

## Distribution scope / 배포 범위

| Distribution | Review position |
|---|---|
| GitHub source tree / source ZIP | Conditional: preserve bundled notices, complete exact WASM runtime notices and private-data/history review before public release |
| Installation and updates from source | Enabled; dependencies are installed by the operator during build |
| Prebuilt Docker / GHCR image | Blocked pending exact-image notices, corresponding source and browser redistribution review |

A dependency reference, lockfile, or Dockerfile is not equivalent to distribution of an installed binary. The source ZIP does not ship `node_modules`, the installed browser, or the complete runtime closure. It does include generated browser code and three WASM modules.

## Bundled browser code

The verbatim checked-in notice is retained in [book-markup-embedded-notice.txt](third-party/book-markup-embedded-notice.txt) and in `public/scripts/rebuild/vendor/book-markup.mjs` and its generated bundle copies.

| Component | Version | License indicated by embedded text |
|---|---|---|
| parse5 | 8.1.1 | MIT |
| entities | 9.0.0 | BSD-2-Clause |
| marked | 18.1.3 | MIT and retained Markdown BSD-style notice |

These permissive terms allow redistribution including commercial use, with required notices retained. The embedded header identifies esbuild 0.28.2. The original vendor recipe and exact npm tarball reproduction remain unverified; this is a provenance follow-up, not a general source-disclosure obligation under MIT/BSD. Retain the header in raw, bundled and compressed copies; before changing the vendor artifact, recover or reconstruct a pinned build recipe, compare exports and notices, and record artifact hashes. Do not claim bit-for-bit upstream reproduction without evidence.

## npm, esbuild, Sharp and libvips

The main and optional native locks contain 128 entries, with 128 collected manifests and 92 entries having separate notice files. The original evidence and hash index remain under [npm-notice-evidence](third-party/npm-notice-evidence/). The exact pins include Express 5.3.0, iconv-lite 0.7.3, jschardet 4.1.0, Playwright 1.65.1, esbuild 0.28.2 and Sharp 0.35.6. The 26 esbuild platform packages declare MIT and have the same-version parent MIT notice; their executables are not in the source archive. esbuild is a build-stage dependency and is not copied as an installed compiler into the final runtime stage. This is not a source release blocker; verify notices again if shipping compiler binaries.

Sharp declares Apache-2.0. The ten `@img/sharp-libvips-*` platform packages (1.3.5) declare LGPL-3.0-or-later; upstream libvips uses LGPL-2.1-or-later. They are not shipped as installed libraries in the source archive. When redistributing a built image, collect the exact installed package notices and corresponding source (including modifications and build scripts where required), meet applicable relinking/replacement and reverse-engineering conditions, and provide compliant source access. Do not use the upstream libvips license alone as a substitute for the platform package's full obligations.

## Icons and translations

Maintainer declaration: project icon and translation resources were produced using ChatGPT, not imported from an identified third-party asset pack. The inventory records eight binary icon files and 23 language JSON packs; generated and inline derivatives are included in this provenance statement. No standalone font files in the scanned standard extensions were found under `public/`. This resolves the previously unknown origin of these project assets based on the maintainer's declaration, not an independent similarity or copyright search. Under [OpenAI Terms of Use](https://openai.com/policies/terms-of-use/), output rights as between the user and OpenAI are assigned to the user to the extent permitted by applicable law; uniqueness and non-infringement are not guaranteed. Apply 0BSD only to rights held by the maintainer. Preserve any independently identified third-party notices.

## Rust and WebAssembly

The three project Cargo locks have no external crate dependencies, but the generated WASM can incorporate Rust standard-library and compiler-runtime material. Rust is generally dual-licensed MIT/Apache-2.0, with component-specific exceptions. See [Rust/WASM notice and provenance](third-party/rust-wasm/README.md) for the exact checked-in artifact hashes, identified compiler revision, supplemental standard license texts and outstanding exact upstream notice collection. Do not interpret these supplemental texts as a verified complete toolchain copyright bundle.

## Runtime image

The Dockerfile pins Node 24.22.3 and Rust 1.100.0 base tags, Playwright and Debian/Bookworm dependencies, plus ImageMagick and optional Sharp. CI run 125621339185 qualified a Linux AMD64 image at commit `cbfaea193a06f684835a926379fe3016c5f02540`; the technical checks passed. It does not authorize redistribution. Chrome for Testing, headless shell, FFmpeg, Debian packages, Node, optional libvips and other runtime components must be reviewed as actually shipped. A browser management project's permissive license is not blanket permission to distribute downloaded browser binaries. Collect an exact image digest, inventory, all notices, and compliant corresponding source before enabling registry publication. GHCR remains blocked.

## Evidence and maintenance

- Verify deterministic inventory: `python3 tools/audit-third-party.py --output third-party --check`.
- Collect exact npm tarballs outside the tree: `python3 tools/audit-third-party.py --output /tmp/txt-reader-license-evidence --collect-npm`. The collector verifies SRI without lifecycle scripts; missing notices still require review.
- For an exact qualified image use `tools/collect-image-license-evidence.sh`; separately arrange matching source and browser rights. An SBOM alone is insufficient.
- See [publication policy](docs/PUBLICATION.md) and [review status](third-party/review-status.json). The existing inventory and historical evidence snapshots are retained unchanged; their previous status strings are historical, not the current scope decision.

Upstream references: [SPDX 0BSD](https://spdx.org/licenses/0BSD.html), [parse5](https://github.com/inikulin/parse5), [entities](https://github.com/fb55/entities), [marked](https://github.com/markedjs/marked), [esbuild](https://github.com/evanw/esbuild), [Sharp](https://sharp.pixelplumbing.com/install/), [libvips](https://github.com/libvips/libvips), [Rust licensing](https://rustc-dev-guide.rust-lang.org/licenses.html), [compiler-builtins](https://github.com/rust-lang/compiler-builtins), [Chrome for Testing](https://github.com/GoogleChromeLabs/chrome-for-testing), [Debian distribution guidance](https://www.debian.org/CD/vendors/legal).
