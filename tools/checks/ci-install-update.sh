#!/usr/bin/env bash
# REAL integration test: ONLY for a disposable Linux VM/runner with an empty Docker daemon.
# Never run against an existing production project. On success the qualified image remains locally.
set -Eeuo pipefail
umask 077
[[ ${TXT_READER_DISPOSABLE_CI:-} == 1 && $(id -u) == 0 ]] || { echo 'Use an isolated CI runner and explicitly set TXT_READER_DISPOSABLE_CI=1 as root.' >&2; exit 2; }
ROOT=$(cd -- "$(dirname -- "$0")/../.." && pwd -P)
[[ -z $(docker ps -aq) ]] || { echo 'Expected empty Docker container list.' >&2; exit 2; }
[[ -z ${NODE_OPTIONS:-} && -z ${NODE_PATH:-} ]] || { echo 'Unset NODE_OPTIONS/NODE_PATH.' >&2; exit 2; }
candidate=''; proof_out=''
if (($#)); then
 [[ $# == 4 && $1 == --candidate && $3 == --proof ]] || { echo 'Usage: ci-install-update.sh [--candidate CLEAN_CANDIDATE --proof NEW_JSON]' >&2; exit 2; }
 candidate=$(realpath -- "$2"); proof_out=$(realpath -m -- "$4")
 [[ -d $candidate && ! -e $proof_out && ! -L $proof_out ]] || { echo 'Invalid candidate or existing proof' >&2; exit 2; }
fi
bash "$ROOT/tools/check-update-host.sh"
work=$(mktemp -d /var/tmp/txt-reader-ci.XXXXXXXX); project="$work/txt-reader"; started=0
cleanup(){ rc=$?; trap - EXIT; set +e
 if ((rc)); then echo 'CI install/update failed. Private diagnostic files remain in runner temp storage.' >&2; fi
 if ((started)) && [[ -f $project/.env ]]; then (cd "$project" && docker compose down --timeout 60) >/dev/null 2>&1 || true; fi
 if ((rc==0)); then rm -rf -- "$work"; fi
 exit "$rc"
}
trap cleanup EXIT
python3 "$ROOT/tools/package-distributions.py" --output "$work/releases"
label=$(node -p 'require(process.argv[1]+"/public/version.json").releaseLabel' "$ROOT")
unzip -q "$work/releases/txt_reader_${label}_deploy.zip" -d "$work"
mkdir -m 755 "$work/library"; chmod 755 "$work"
printf 'TXT Reader integration fixture\nEP.1: Start\nA synthetic novel for automated testing.\n' > "$work/library/ci-fixture.txt"
chmod 644 "$work/library/ci-fixture.txt"
cd "$project"
started=1
bash install.sh --yes --lang en --plain --library "$work/library" --port 3000 --bind 127.0.0.1 --origin http://127.0.0.1:3000 --mount-mode ro
[[ ! -e .install-pending ]] || { echo 'Installer did not finalize.' >&2; exit 1; }
# Use generated credentials without printing them or placing them on the command line.
cat > "$work/probe.py" <<'PY'
import json, pathlib, urllib.request, urllib.error, http.cookiejar, time, sys, secrets
base='http://127.0.0.1:3000'; root=pathlib.Path.cwd()
values={}
for line in (root/'.env').read_text().splitlines():
    if line.startswith(('LOGINID=','LOGINPW=')):
        k,v=line.split('=',1); values[k]=v
jar=http.cookiejar.CookieJar(); op=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar),urllib.request.ProxyHandler({}))
def request(path, body=None, csrf=None, method=None):
    headers={'Origin':base,'Content-Type':'application/json','Accept-Language':'ko'}
    if csrf: headers['X-CSRF-Token']=csrf
    req=urllib.request.Request(base+path, data=None if body is None else json.dumps(body).encode(), headers=headers, method=method)
    with op.open(req,timeout=20) as r: return json.load(r)
health=request('/healthz'); assert health['ok'] and health['packageBuild']==json.loads((root/'public/version.json').read_text())['buildId']
login=request('/api/login',{'id':values['LOGINID'],'pw':values['LOGINPW']})
assert login['success'] and login['sessionKind']=='owner' and any(c.name=='session_token' for c in jar),'Owner session missing'
marker=pathlib.Path(sys.argv[1]); credential=marker.with_suffix('.password')
public=(root/'server/public-edition.json').is_file()
providers=request('/api/metadata/providers')['providers']
if public:
    if not marker.exists():
        assert providers==[], 'Public baseline ships presets'
        definition={'id':'ci-fixture','name':'CI synthetic provider','searchUrlTemplate':'https://books.example.com/search?q={query}','detailUrlTemplate':'https://books.example.com/book/{id}','selectors':{'searchResult':'a.result','searchTitle':'.title','searchLink':':scope','detailTitle':'h1'},'enabled':False}
        saved=request('/api/metadata/providers/custom',definition,csrf=login['csrfToken'])
        assert saved['ok'] and saved['provider']['id']=='custom-ci-fixture'
    else:
        assert [p['id'] for p in providers]==['custom-ci-fixture'], 'Custom provider lost or built-in presets introduced during update'
    print('HTTP_PUBLIC_CUSTOM_PROVIDER_PERSISTENCE_OK')
else:
    preset_ids=sorted(p['id'] for p in providers if str(p['id']).startswith('builtin-'))
    assert preset_ids, 'Private provider presets missing'
    preset_marker=marker.with_suffix('.presets.json')
    if marker.exists(): assert json.loads(preset_marker.read_text())==preset_ids, 'Private preset inventory changed'
    else: preset_marker.write_text(json.dumps(preset_ids))
    print('HTTP_PRIVATE_PRESETS_PRESERVED')
if not marker.exists():
    pw=secrets.token_hex(24); credential.write_text(pw)
    created=request('/api/admin/users',{'username':'ci-reader','password':pw,'libraryAccess':{'mode':'all'}},csrf=login['csrfToken'])
    assert created['ok'] and created['user']['id']=='ci-reader'
else: pw=credential.read_text()
jar.clear()
reader=request('/api/login',{'id':'ci-reader','pw':pw})
assert reader['success'] and reader['sessionKind']=='user' and reader['userId']=='ci-reader'
for _ in range(30):
    result=request('/api/novels?offset=0&limit=10')
    if result.get('items'): break
    time.sleep(2)
else: raise RuntimeError('Fixture novel not indexed')
assert result['total']==1 and len(result['items'])==1
novel_id=result['items'][0]['id']
from urllib.parse import quote
content=request('/api/novels/'+quote(novel_id,safe='')+'/content?chunk=1')
assert 'A synthetic novel for automated testing' in content['content'],'Fixture content missing'
progress_path='/api/user-state/progress/'+quote(novel_id,safe='')
if not marker.exists():
    now=int(time.time()*1000); snapshot={'novelId':novel_id,'episodeId':None,'chunk':1,'totalChunks':content['totalChunks'],'ratio':0.5,'documentRatio':0.5,'fileCharIndex':10,'ts':now,'sourceDeviceId':'ci_reader_001','sourceDeviceName':'CI'}
    current=request(progress_path)
    saved=request(progress_path,{'snapshot':snapshot,'syncVersion':current['sharedVersion']+1,'updatedAt':now},csrf=reader['csrfToken'],method='PATCH')
    assert saved['success'] and not saved.get('skipped') and saved['progressSnapshot']['fileCharIndex']==10
progress=request(progress_path)['shared']['progress']['byNovel'][novel_id]
assert progress['fileCharIndex']==10,'Reading position was not preserved'
identity={'id':novel_id,'owner':values['LOGINID'],'reader':reader['userId'],'fileCharIndex':progress['fileCharIndex']}
if marker.exists(): assert json.loads(marker.read_text())==identity,'Identity changed during update'
else: marker.write_text(json.dumps(identity))
print('HTTP_OWNER_CATALOG_CONTENT_OK')
PY
python3 "$work/probe.py" "$work/identity.json"
printf 'preserve this synthetic data\n' > data/.ci-sentinel
cp .env "$work/original.env"
# Test the real updater against the deployment ZIP (not the full development checkout).
# Optional dependency candidate is overlaid only inside this synthetic fixture.
if [[ -n $candidate ]]; then
 python3 "$ROOT/tools/qa-dependency-refresh.py" "$candidate" --overlay "$project" > "$work/candidate-proof.json"
fi
engine_args=(); [[ -z $candidate ]] || engine_args+=(--sharp)
TXT_READER_ROOT="$project" TXT_READER_BACKUP_DIR="$work/backups" bash tools/update.sh --deploy --regression --plain "${engine_args[@]}"
[[ $(cat data/.ci-sentinel) == 'preserve this synthetic data' ]]
cmp <(grep -E '^(LOGINID|LOGINPW|SESSION_STORE_SECRET)=' "$work/original.env") <(grep -E '^(LOGINID|LOGINPW|SESSION_STORE_SECRET)=' .env) >/dev/null
python3 "$work/probe.py" "$work/identity.json"
# Ensure qualified deployment ID is what the caller will publish.
id=$(docker inspect -f '{{.Image}}' txt_reader)
[[ $id =~ ^sha256:[a-f0-9]{64}$ ]]
if [[ -n $candidate ]]; then
 # Compare actual deployed locks AND installed package versions against the staged candidate.
 read -r root_lock native_lock < <(python3 -c 'import json,sys; p=json.load(open(sys.argv[1])); print(p["candidate_lock_sha256"],p["candidate_native_lock_sha256"])' "$work/candidate-proof.json")
 bash "$ROOT/tools/run-image-fixture.sh" --rm --network none --read-only --mount "type=bind,src=$ROOT/tools/checks/dependency-runtime-identity.js,dst=/qa-identity.js,readonly" --entrypoint node "$id" /qa-identity.js /app "$root_lock" /opt/txt-reader-image "$native_lock"
 # The pending candidate may not acquire the publishable CI tag.
 python3 - "$work/candidate-proof.json" "$proof_out" "$id" <<'PYPROOF'
import json,pathlib,sys
p=pathlib.Path(sys.argv[2]);data={'status':'REAL_BASELINE_TO_CANDIDATE_PASS','candidate':json.loads(pathlib.Path(sys.argv[1]).read_text()),'image_id':sys.argv[3]}
with p.open('x') as f: json.dump(data,f,indent=2);f.write('\n')
p.chmod(0o644)
PYPROOF
else
 docker tag "$id" txt-reader-ci-qualified:local
fi
printf 'REAL_INSTALL_UPDATE_PASS image=%s\n' "$id"
