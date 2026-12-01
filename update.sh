#!/usr/bin/env bash
# Munloom: reusable in-place update for v1181+ (standard Compose layout).
# Normal usage: bash update.sh (full regression and deployment).
set -Eeuo pipefail
umask 077
ROOT=${MUNLOOM_ROOT:-$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)}
BACKUP_BASE=${MUNLOOM_BACKUP_DIR:-/opt/munloom-backups}
mode=keep; deploy=1; regression=1; keep_failed_stage=0; ui_mode=auto
for arg in "$@"; do
  case "$arg" in
    --sharp|--imagemagick) [[ $mode == keep ]] || { echo 'Choose only one image engine.' >&2; exit 2; }; mode=${arg#--} ;;
    --deploy) deploy=1 ;; # legacy explicit default
    --build-only) deploy=0 ;;
    --regression) regression=1 ;; # legacy explicit default
    --core) regression=0 ;;
    --keep-failed-stage) keep_failed_stage=1 ;;
    --pretty) ui_mode=pretty ;;
    --plain|--verbose) ui_mode=plain ;;
    -h|--help) printf '%s\n' 'Usage: bash update.sh [--plain] [--build-only] [--sharp|--imagemagick]' 'Default: full regression, backup, deployment and health check; preserve image engine.' 'Advanced: --core (reduced checks), --keep-failed-stage. Legacy flags remain accepted.'; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done
LOG=''
fail(){ echo "ERROR: $*" >&2; if [[ -n $LOG ]]; then printf 'ERROR: %s\n' "$*" >> "$LOG" || true; fi; exit 1; }
if [[ $ui_mode == auto ]]; then
  if [[ -t 1 ]] && [[ ${TERM:-dumb} != dumb ]]; then ui_mode=pretty; else ui_mode=plain; fi
fi
UPDATE_UI=$ui_mode
ui_color=0; ui_live=0
ui_filled='#'; ui_empty='-'
case "${LC_ALL:-${LC_CTYPE:-${LANG:-C}}}" in *[Uu][Tt][Ff]*8*) ui_filled='█'; ui_empty='░';; esac
if [[ $UPDATE_UI == pretty && -t 1 && ${TERM:-dumb} != dumb ]]; then ui_live=1; [[ -v NO_COLOR ]] || ui_color=1; fi
ui_text(){ local color=$1; shift; if ((ui_color)); then printf '\033[%sm%s\033[0m\n' "$color" "$*"; else printf '%s\n' "$*"; fi; }
phase_plan=(stage-inputs env-migration compose-config dependency-audit npm-install rust-build frontend-build regression release-assets docker-build image-modules local-storage-smoke image-smoke sync-build-outputs)
if ((deploy)); then phase_plan+=(stop-service data-backup); fi
phase_plan+=(commit-config)
if ((deploy)); then phase_plan+=(replacing health-check); fi
phase_started=$SECONDS
update_started=$SECONDS
ui_header(){
  [[ $UPDATE_UI == pretty ]] || return 0
  local i=0 n=${#phase_plan[@]} filled bar rest label item
  if [[ $phase == done ]]; then i=$n; else for item in "${phase_plan[@]}"; do [[ $item == "$phase" ]] && break; i=$((i+1)); done; fi
  filled=$((20*i/n)); printf -v bar '%*s' "$filled" ''; printf -v rest '%*s' "$((20-filled))" ''
  bar=${bar// /$ui_filled}; rest=${rest// /$ui_empty}
  case "$phase" in
    stage-inputs) label='Prepare isolated build inputs';; env-migration) label='Check and migrate environment';; compose-config) label='Validate Compose configuration';;
    dependency-audit) label='Audit native dependencies';; npm-install) label='Install Node dependencies';; rust-build) label='Compile Rust / WASM';;
    frontend-build) label='Verify or compile frontend';; regression) label='Run release regression suite';; release-assets) label='Verify release assets';;
    docker-build) label='Build staged Docker image';; image-modules) label='Verify runtime modules';; local-storage-smoke) label='Qualify browser storage';;
    image-smoke) label='Qualify native image engine';; sync-build-outputs) label='Synchronize verified build outputs';; stop-service) label='Stop existing service';;
    data-backup) label='Back up live data';; commit-config) label='Commit validated configuration';; replacing) label='Replace container';;
    health-check) label='Verify service health and release';; done) label='Complete';; *) label=$phase;;
  esac
  if ((ui_live)); then
    ui_text '1;36' 'Munloom  |  UPDATE'
    printf '  Mode: %s | Regression: %s\n\n' "$([[ $deploy == 1 ]] && echo deploy || echo build-only)" "$([[ $regression == 1 ]] && echo full || echo core)"
  else printf '\n'; fi
  ui_text '1;36' "[$bar$rest] $((100*i/n))%  ($i/$n stages complete)"
  ui_text '1' "  $label"
}
ui_phase(){
  [[ $UPDATE_UI == pretty ]] || return 0
  if ((ui_live)); then printf '\033[H\033[2J'; fi
  ui_header
  if ((ui_live)); then
    printf '  Elapsed: %ss\n' "$((SECONDS-update_started))"
    [[ -z ${1:-} ]] || printf '  %s\n' "$1"
    printf '\n  Detailed log: %s\n' "$LOG"
  fi
}
note(){
  printf '%s\n' "$*" >> "$LOG"
  if ((ui_live)); then ui_phase "$*"; else printf '%s\n' "$*"; fi
}
ui_finish_phase(){ if [[ $UPDATE_UI == pretty && $ui_live == 0 ]]; then ui_text '32' "  [OK] $phase ($((SECONDS-phase_started))s)"; fi; }

for cmd in node npm docker rsync flock mktemp df du tee timeout; do command -v "$cmd" >/dev/null || fail "Missing tool: $cmd"; done
[[ -d "$ROOT" ]] || fail "Project missing: $ROOT"
ROOT=$(cd "$ROOT" && pwd -P)
cd "$ROOT"
[[ $ROOT != /opt/txt-reader && $ROOT != /opt/txt_reader ]] || fail 'Legacy installation path; use the new /opt/munloom/migrate.sh.'
if [[ -e .migration-pending ]]; then
 [[ ${MUNLOOM_MIGRATION_BUILD:-} == 1 && $deploy == 0 ]] || fail 'Migration pending; inspect migration state before updating.'
fi
if [[ -e DEPENDENCY_REFRESH_PENDING || -L DEPENDENCY_REFRESH_PENDING ]]; then
 [[ ${MUNLOOM_DISPOSABLE_CI:-} == 1 && $ROOT == /var/tmp/munloom-ci.*/munloom ]] || fail 'Unqualified dependency candidate; do not update a real host.'
fi
UPDATE_CONSOLE="$ROOT/tools/update-console.js"
[[ ! -e munloom/package.json ]] || fail 'Nested munloom/package.json found. Move/extract the inner project into the correct root first.'
for f in package.json package-lock.json .npmrc .env.example .env.example.en .env Dockerfile docker-compose.yml tools/migrate_env.js tools/prepare-native-image-deps.sh frontend-build-receipt.json tools/frontend-build-proof.js tools/update-console.js; do [[ -f "$f" && ! -L "$f" ]] || fail "Missing or non-regular file: $f"; done
for d in server public tools native-image-deps data; do [[ -d "$d" && ! -L "$d" ]] || fail "Missing or symlink directory: $d"; done
[[ -z ${NODE_OPTIONS:-} && -z ${NODE_PATH:-} ]] || fail 'Unset NODE_OPTIONS and NODE_PATH before building.'
node -e 'const [a,b,c]=process.versions.node.split(".").map(Number);if(a!==24||b<22||(b===22&&c<1))throw Error("Node >=24.22.1 <25 required");require("node:sqlite")'
timeout --kill-after=5s 30s docker compose version >/dev/null
timeout --kill-after=5s 30s docker buildx version >/dev/null
timeout --kill-after=5s 30s docker info >/dev/null
# A slow host may need more time for npm/Cargo/Compose; assertions stay unchanged.
BUILD_TIMEOUT=${MUNLOOM_BUILD_TIMEOUT_SECONDS:-7200}
[[ $BUILD_TIMEOUT =~ ^[1-9][0-9]{0,4}$ ]] && ((BUILD_TIMEOUT>=60 && BUILD_TIMEOUT<=86400)) || fail 'Invalid build timeout (60..86400 seconds)'
mkdir -p "$BACKUP_BASE"
BACKUP_BASE=$(cd "$BACKUP_BASE" && pwd -P)
[[ "$BACKUP_BASE/" != "$ROOT/"* ]] || fail 'Backup directory must be outside the project.'
exec 9>"$BACKUP_BASE/.update.lock"
flock -n 9 || fail 'Another Munloom update is running.'
STAMP=$(date +%Y%m%d-%H%M%S)-$$
BACKUP="$BACKUP_BASE/$STAMP"
mkdir -m 700 "$BACKUP"
STAGE=$(mktemp -d "$(dirname "$ROOT")/.munloom-build.XXXXXX")
phase=stage-inputs
LOG="$BACKUP/update.log"
: > "$LOG"
export MUNLOOM_REGRESSION_REPORT="$BACKUP/regression-progress.json"
export MUNLOOM_IMAGE_FIXTURE_REPORT="$BACKUP/image-fixture-progress.tsv"
state(){ printf '%s\t%s\t%s\n' "$(date -Is)" "$phase" "$1" > "$BACKUP/status.tmp"; mv -f -- "$BACKUP/status.tmp" "$BACKUP/status.tsv"; }
set_phase(){
  ui_finish_phase
  phase=$1; phase_started=$SECONDS; state running
  if [[ $UPDATE_UI == pretty ]]; then printf '\n[%s] phase=%s\n' "$(date -Is)" "$phase" >> "$LOG"; ui_phase
  else printf '\n[%s] phase=%s\n' "$(date -Is)" "$phase" | tee -a "$LOG"; fi
}
state running
if [[ $UPDATE_UI == pretty && $ui_live == 0 ]]; then
  ui_text '1;36' '========================================================'
  ui_text '1;36' '                 Munloom  |  UPDATE'
  ui_text '1;36' '========================================================'
  printf '  Mode: %s | Regression: %s\n' "$([[ $deploy == 1 ]] && echo deploy || echo build-only)" "$([[ $regression == 1 ]] && echo full || echo core)"
  printf '  Detailed log: %s\n' "$LOG"
  ui_phase
elif ((ui_live)); then ui_phase; fi
env_committed=0
stop_started=0
replacement_started=0
cleanup(){
  rc=$?; trap - EXIT
  set +e
  if ((rc!=0 && env_committed && !replacement_started)) && cmp -s "$STAGE/.env" "$ROOT/.env"; then
    cp -a -- "$BACKUP/.env" "$ROOT/.env.restore-$STAMP" && mv -f -- "$ROOT/.env.restore-$STAMP" "$ROOT/.env" || true
  fi
  if ((rc!=0 && keep_failed_stage && !stop_started && !replacement_started)); then
    # Staging may contain credentials in .env; do not retain that file or temporary lock copies.
    rm -f -- "$STAGE/.env" "$STAGE"/.env.backup-* "$STAGE/.env.updated" "$STAGE/.compose-build.json"
    printf 'Retained private build tree (not resumable): %s\n' "$STAGE" | tee -a "$LOG" >&2
    printf '%s\n' "$STAGE" > "$BACKUP/failed-stage-path"
  else
    rm -rf -- "$STAGE"
  fi
  if ((rc!=0)); then
    if ((stop_started && !replacement_started)); then
      echo 'Backup/configuration failed before replacement; attempting to restart the old container.' >&2
      timeout --kill-after=5s 60s docker start munloom >/dev/null || true
    fi
    if [[ $UPDATE_UI == pretty ]]; then
      if [[ -t 2 ]]; then ui_text '1;31' "  [FAILED] $phase | exit=$rc | total=$((SECONDS-update_started))s" >&2; else printf '  [FAILED] %s | exit=%s | total=%ss\n' "$phase" "$rc" "$((SECONDS-update_started))" >&2; fi
    fi
    printf 'Update stopped at phase=%s, exit=%s. Backup: %s\nLog: %s\n' "$phase" "$rc" "$BACKUP" "$LOG" | tee -a "$LOG" >&2
    ((!replacement_started)) || echo 'New container may have written data. Do NOT blindly roll back the image; restore the pre-update data and env together after saving current data.' >&2
  fi
  if ((rc!=0)); then state "failed:$rc" || true; else state success || true; fi
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
# Avoid printing arbitrary commands or environment values in failure diagnostics.
trap 'r=$?; printf "[error] phase=%s line=%s exit=%s\\n" "$phase" "$LINENO" "$r" | tee -a "$LOG" >&2 || true' ERR
step(){
  local -a status
  local started=$SECONDS
  state running
  if [[ ${UPDATE_UI:-plain} == pretty ]]; then
    printf '\n===== phase=%s | %s =====\n' "$phase" "$*" >> "$LOG"
  else
    printf '\n===== phase=%s | %s =====\n' "$phase" "$*" | tee -a "$LOG"
  fi
  local -a cmd=("$@")
  # Regression runner owns its detached fixture groups; Docker fixture wrapper
  # owns its named test containers. Avoid an outer hard kill of either supervisor.
  case "$phase" in dependency-audit|npm-install|rust-build|frontend-build|docker-build|release-assets|env-migration) cmd=(timeout --kill-after=15s "${BUILD_TIMEOUT}s" "$@");; esac
  if [[ ${UPDATE_UI:-plain} == pretty ]]; then
    local header='' frame_log=''
    if [[ ${ui_live:-0} == 1 ]]; then header=$(ui_header); frame_log=$LOG; fi
    if "${cmd[@]}" 2>&1 | tee -a "$LOG" | MUNLOOM_CONSOLE_HEADER="$header" MUNLOOM_CONSOLE_LOG="$frame_log" node "$UPDATE_CONSOLE" "$phase"; then status=("${PIPESTATUS[@]}"); else status=("${PIPESTATUS[@]}"); fi
  else
    if "${cmd[@]}" 2>&1 | tee -a "$LOG"; then status=("${PIPESTATUS[@]}"); else status=("${PIPESTATUS[@]}"); fi
  fi
  if ((status[0]==0 && status[1]==0 && ${status[2]:-0}==0)); then
    if [[ ${UPDATE_UI:-plain} == pretty ]]; then
      printf '[OK] phase=%s elapsed=%ss\n' "$phase" "$((SECONDS-started))" >> "$LOG"
      if [[ ${ui_live:-0} == 1 ]]; then ui_phase "Step completed ($((SECONDS-started))s)"; else printf '  + step completed (%ss)\n' "$((SECONDS-started))"; fi
    else printf '[OK] phase=%s elapsed=%ss\n' "$phase" "$((SECONDS-started))" | tee -a "$LOG"; fi
  else
    printf '[FAILED] phase=%s, command exit=%s, log exit=%s, console exit=%s\n' "$phase" "${status[0]}" "${status[1]}" "${status[2]:-0}" | tee -a "$LOG" >&2
    if ((status[0]!=0)); then return "${status[0]}"; elif ((status[1]!=0)); then return "${status[1]}"; else return "${status[2]}"; fi
  fi
}
cp -a -- .env "$BACKUP/.env"
old_image=$(timeout --kill-after=5s 30s docker inspect -f '{{.Image}}' munloom 2>/dev/null || true)
if [[ -n $old_image ]]; then
  rollback="munloom-rollback:$STAMP"
  step timeout --kill-after=5s 60s docker image tag "$old_image" "$rollback"
  printf '%s\n' "$rollback" > "$BACKUP/image-tag"
fi
# Copy only build inputs; no production data or node_modules in the staging tree.
# Refuse to overwrite public source/assets edited during this update.
frontend_input_digest(){ node -e 'const p=require("./tools/frontend-build-proof");console.log(p.sourceDigest()+":"+p.outputDigest())'; }
original_frontend=$(frontend_input_digest)
step rsync -a --exclude='node_modules/' --exclude='target/' --exclude='/server/native/*/*.wasm' --exclude='/server/services/metadata-site-adapter-providers/' --exclude='/server/resources/language-packs/*.json' \
  server public tools native-image-deps docs extensions site-language-packs third-party update.sh migrate.sh README.md AGENTS.md LICENSE.md NOTICE.md THIRD-PARTY-NOTICES.md package.json package-lock.json .npmrc .env.example .env.example.en Dockerfile docker-compose.yml docker-compose.example.yml docker-compose.cloudflare-tunnel.example.yml docker-entrypoint.sh server.js .dockerignore frontend-build-receipt.json "$STAGE/"
cp -a -- .env "$STAGE/.env"
cd "$STAGE"
[[ $(frontend_input_digest) == "$original_frontend" ]] || fail 'Frontend inputs changed while staging; retry.'
VERSION=$(node -p 'require("./package.json").version')
BUILD=$(node -p 'require("./server/version-contract").BUILD_ID')
[[ $(node -p 'require("./public/version.json").buildId') == "$BUILD" ]] || fail 'Source/asset version mismatch.'
set_phase env-migration
step node tools/migrate_env.js --check
step node tools/migrate_env.js --apply
# The migrator handles multiline values; do not use sed on arbitrary .env data.
if [[ $mode != keep ]]; then
  node - "$mode" <<'JS'
const fs=require('node:fs'); const {scan}=require('./tools/migrate_env');
const mode=process.argv[2]; const source=fs.readFileSync('.env','utf8');
const {records,duplicates}=scan(source); const values={MUNLOOM_INSTALL_SHARP:mode==='sharp'?'1':'0',IMAGE_NATIVE_ENGINE:mode};
for(const key of Object.keys(values))if(duplicates.includes(key))throw Error('Duplicate active setting: '+key);
const seen=new Set();const lines=records.map(r=>{if(!r.key||!Object.hasOwn(values,r.key))return r.raw;seen.add(r.key);return r.key+'='+values[r.key];});
for(const [k,v] of Object.entries(values))if(!seen.has(k))lines.push(k+'='+v);
fs.writeFileSync('.env',lines.join('\n').trimEnd()+'\n',{mode:0o600});
JS
fi
# Explicit .env settings, not inherited shell values, determine the engine.
unset MUNLOOM_INSTALL_SHARP IMAGE_NATIVE_ENGINE
cd "$ROOT"
set_phase compose-config
compose_stage=(docker compose --env-file "$STAGE/.env")
# Resolve the real Compose project/image first. Build only the validated staged
# context, with the exact same image tag (the staging directory name is random).
config=$(timeout --kill-after=5s 60s "${compose_stage[@]}" config --format json | node -e '
const fs=require("node:fs"),path=require("node:path");let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const c=JSON.parse(s),v=c.services.munloom;if(!v||v.container_name!=="munloom"||!v.build)throw Error("Expected standard munloom Compose service");const root=process.cwd(),stage=process.argv[1],m=(v.volumes||[]).find(x=>x.target==="/app/data");if(!m||m.type!=="bind"||path.resolve(m.source)!==path.join(root,"data")||(v.environment.MUNLOOM_DATA_DIR||"/app/data")!=="/app/data")throw Error("Nonstandard data mount; manual backup/deploy required");if(path.resolve(v.build.context)!==root)throw Error("Unexpected Compose build context");if(path.resolve(root,v.build.dockerfile||"Dockerfile")!==path.join(root,"Dockerfile")||v.build.dockerfile_inline||Object.keys(v.build.additional_contexts||{}).length||Object.keys(v.build.secrets||{}).length||Object.keys(v.build.ssh||{}).length||v.build.target)throw Error("Nonstandard Compose build; manual backup/deploy required");const a=v.build.args||{},install=String(a.MUNLOOM_INSTALL_SHARP??"0"),engine=v.environment.IMAGE_NATIVE_ENGINE||"imagemagick";if(!["0","1"].includes(install)||!["sharp","imagemagick"].includes(engine)||engine==="sharp"&&install!=="1")throw Error("Invalid Sharp configuration");const image=v.image||c.name+"-munloom";const service={image,build:{...v.build,context:stage,dockerfile:"Dockerfile"}};if(v.platform)service.platform=v.platform;const spec={name:c.name,services:{munloom:service}};fs.writeFileSync(path.join(stage,".compose-build.json"),JSON.stringify(spec).replace(/\$/g,()=>"$$")+"\n",{mode:0o600});console.log([image,install,engine].join("\t"));});' "$STAGE")
IFS=$'\t' read -r IMAGE INSTALL_SHARP ENGINE <<< "$config"
if [[ $mode != keep && $ENGINE != "$mode" ]]; then fail 'Compose overrides the requested image engine.'; fi
if [[ $mode == imagemagick && $INSTALL_SHARP != 0 ]]; then fail 'Compose overrides the requested Sharp install setting.'; fi
note "Release: $VERSION ($BUILD), engine=$ENGINE, Sharp install=$INSTALL_SHARP"
cd "$STAGE"
if [[ $INSTALL_SHARP != 1 || ! -f tools/qualify-image-docker.sh ]]; then
  filtered_plan=(); for item in "${phase_plan[@]}"; do [[ $item == image-smoke ]] || filtered_plan+=("$item"); done; phase_plan=("${filtered_plan[@]}")
fi
export PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
# Audit before expensive compilation.
set_phase dependency-audit
if [[ $INSTALL_SHARP == 1 ]]; then step bash tools/prepare-native-image-deps.sh; else note '[SKIP] Sharp is not selected.'; fi
set_phase npm-install
step nice -n 10 npm ci --include=dev --no-audit --no-fund
set_phase rust-build
rust_crates=(shelf-bitmap content-block-ranges library-fingerprint)
step docker buildx build --target rust-artifacts --output type=local,dest=. .
for crate in "${rust_crates[@]}"; do
  [[ -s server/native/$crate/$crate.wasm ]] || fail "Missing Docker WASM artifact: $crate"
done
set_phase frontend-build
# Reuse a verified staged build, as the Docker compiler stage does.
if timeout --kill-after=15s "${BUILD_TIMEOUT}s" node tools/frontend-build-proof.js >> "$LOG" 2>&1; then
  note '[OK] phase=frontend-build verified existing output'
else
  note 'Frontend output needs rebuilding'
  step nice -n 10 npm run build:frontend
fi
set_phase regression
if ((regression)); then
  step nice -n 10 npm run check:release-regression
else
  step nice -n 10 npm run check:release-regression -- --core
fi
set_phase release-assets
step node tools/frontend-build-proof.js
step node -e 'require("./server/services/release-state-service").assertReleaseDir("./public",require("./server/version-contract").BUILD_ID,"update build")'
set_phase docker-build
step docker compose --env-file "$STAGE/.env" --project-directory "$STAGE" -f "$STAGE/.compose-build.json" build munloom
qualified_image=$(timeout --kill-after=5s 30s docker image inspect -f '{{.Id}}' "$IMAGE")
[[ $qualified_image =~ ^sha256:[0-9a-f]{64}$ ]] || fail 'Unable to identify the built image.'
cd "$STAGE"
receipt_digest=$(node -p 'require("./frontend-build-receipt.json").publicDigest')
set_phase image-modules
step bash tools/run-image-fixture.sh --rm --network none --entrypoint node "$qualified_image" -e '
const assert=require("node:assert/strict");assert.equal(require("./package.json").version,process.argv[1]);assert.equal(require("./frontend-build-receipt.json").publicDigest,process.argv[3],"Docker frontend differs from qualified staged assets");assert.equal(require("./server/services/library-shelf-bitmap").kernelStatus(),"rust-wasm");assert.equal(require("./server/services/content-text-preprocessing").prepareKernelStatus(),"rust-wasm");if(process.argv[2]==="1"){const s=require(process.env.MUNLOOM_SHARP_MODULE);assert.equal(s.versions.sharp,require("/opt/munloom-image/package.json").dependencies.sharp);console.log("Sharp/libvips:",s.versions.sharp,s.versions.vips)}console.log("IMAGE_MODULES_OK")' "$VERSION" "$INSTALL_SHARP" "$receipt_digest"
# The runtime image already includes Chromium. Test an isolated, synthetic DB
# before syncing outputs or stopping the running service. Never mount live data.
set_phase local-storage-smoke
step bash tools/run-image-fixture.sh --rm --network none --mount "type=bind,src=$STAGE/tools/checks/v1222-shared-local-metadata-browser.js,dst=/app/v1222-shared-local-metadata-browser.js,readonly" --entrypoint node "$qualified_image" /app/v1222-shared-local-metadata-browser.js
# Qualify the native engine on this release where a Docker fixture script exists.
if [[ $INSTALL_SHARP == 1 ]]; then
  image_check="tools/qualify-image-docker.sh"
  if [[ -f $image_check ]]; then
    set_phase image-smoke
    step bash "$image_check" "$qualified_image"
  elif [[ $ENGINE == sharp && $deploy == 1 ]]; then
    fail 'No Sharp Docker check found; qualify the image before deployment.'
  fi
fi
# Sync only generated release outputs. The live container still uses its old image.
set_phase sync-build-outputs
cd "$ROOT"
[[ $(frontend_input_digest) == "$original_frontend" ]] || fail 'Live frontend inputs changed during build; retry.'
cmp -s "$BACKUP/.env" .env || fail '.env changed during the build; retry.'
step rsync -a --delete "$STAGE/public/" public/
cp -- "$STAGE/frontend-build-receipt.json" frontend-build-receipt.json
for crate in "${rust_crates[@]}"; do
  artifact="server/native/$crate/$crate.wasm"
  cp -- "$STAGE/$artifact" "$artifact"
done
if [[ $INSTALL_SHARP == 1 ]]; then cp -- "$STAGE/native-image-deps/package-lock.json" native-image-deps/package-lock.json; fi
# Only change the live env after a successful build. Do not overwrite concurrent edits.
cmp -s "$BACKUP/.env" .env || fail '.env changed during the build; retry.'
if ((deploy)); then
  [[ -n $old_image ]] || fail 'No previous container found; manual first installation required.'
  [[ $(timeout --kill-after=5s 30s docker image inspect -f '{{.Id}}' "$IMAGE") == "$qualified_image" ]] ||
    fail 'Compose image changed after qualification.'
  # Confirm the actual running container uses the standard data bind before stopping it.
  timeout --kill-after=5s 30s docker inspect -f '{{json .Mounts}}' munloom | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{const m=JSON.parse(s).find(x=>x.Destination==="/app/data");if(!m||m.Type!=="bind"||m.Source!==process.cwd()+"/data")throw Error("Unexpected live data mount")})'
  need=$(du -s -B1 data | cut -f1); avail=$(df -B1 --output=avail "$BACKUP" | tail -1 | tr -d ' ')
  ((avail > need + 536870912)) || fail 'Insufficient backup space (data size + 512 MiB required).'
  set_phase stop-service
  stop_started=1
  step timeout --kill-after=10s 180s docker compose stop munloom
  [[ $(timeout --kill-after=5s 30s docker inspect -f '{{.State.Running}}' munloom) == false ]] || fail 'Container has not stopped.'
  set_phase data-backup
  mkdir "$BACKUP/data"
  step rsync -aH --numeric-ids data/ "$BACKUP/data/"
  note "Data backup complete: $BACKUP/data"
fi
set_phase commit-config
cmp -s "$BACKUP/.env" .env || fail '.env changed during the build; retry.'
cp -a -- "$STAGE/.env" ".env.update-$STAMP"
mv -f -- ".env.update-$STAMP" .env
env_committed=1
step timeout --kill-after=5s 60s docker compose config -q
if ((deploy)); then
  set_phase replacing
  replacement_started=1
  step timeout --kill-after=10s 180s docker compose up -d --no-build --force-recreate munloom
  [[ $(timeout --kill-after=5s 30s docker inspect -f '{{.Image}}' munloom) == "$qualified_image" ]] ||
    fail 'Running container does not use the qualified image.'
  set_phase health-check
  # Health is checked inside the new container; activeBuild may remain pending.
  healthy=0
  for ((i=0;i<90;i++)); do
    if ((ui_live)); then ui_phase "Health check $((i+1))/90"; fi
    if health_result=$(timeout --kill-after=2s 8s docker compose exec -T munloom node -e 'fetch("http://127.0.0.1:3000/healthz",{signal:AbortSignal.timeout(3000)}).then(async r=>{const j=await r.json();if(!r.ok||!j.ok||j.packageBuild!==process.argv[1])process.exit(1);console.log(JSON.stringify(j,null,2))}).catch(()=>process.exit(1))' "$BUILD" 2>/dev/null); then printf '%s\n' "$health_result" >> "$LOG"; if ((!ui_live)); then printf '%s\n' "$health_result"; fi; healthy=1; break; fi
    if ((i%5==0)); then note "[health-check] attempt $((i+1))/90"; fi
    sleep 3
  done
  ((healthy)) || fail 'New service did not pass health/version check; inspect docker compose logs.'
  [[ $(timeout --kill-after=5s 30s docker inspect -f '{{.Image}}' munloom) == "$qualified_image" ]] ||
    fail 'Running container image changed during the health check.'
  set_phase done
  echo 'DEPLOY_OK (check Owner for pending release activation; browser/device qualification remains)' | tee -a "$LOG"
else
  set_phase done
  echo 'BUILD_OK (current container unchanged; .env and build outputs updated; use --deploy to perform backup and replacement)' | tee -a "$LOG"
fi
echo "Backup: $BACKUP" | tee -a "$LOG"
echo "Log: $LOG"
if [[ $UPDATE_UI == pretty ]]; then ui_text '1;32' "  [SUCCESS] Total elapsed: $((SECONDS-update_started))s"; fi
