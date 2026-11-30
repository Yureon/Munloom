#!/usr/bin/env python3
"""Check existing review evidence against checkout bytes; not a new qualification."""
import hashlib
import importlib.util
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def load(rel):
    return json.loads((ROOT / rel).read_text(encoding='utf-8'))

def require(ok, message):
    if not ok:
        raise SystemExit(message)

def module(name, rel):
    spec = importlib.util.spec_from_file_location(name, ROOT / rel)
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj

def main():
    marker = ROOT / 'DEPENDENCY_REFRESH_PENDING'
    require(marker.is_file() and marker.read_text().startswith('LOCAL REGRESSION + NATIVE IMAGE FIXTURES PASSED;'), 'Review marker missing or candidate not ready')
    proof = load('dependency-integration.json')
    require(proof.get('status') == 'REAL_BASELINE_TO_CANDIDATE_PASS', 'Missing prior integration result')
    require(re.fullmatch(r'sha256:[0-9a-f]{64}', proof.get('image_id', '')), 'Invalid recorded image ID')
    p = proof['candidate']
    edition = load('server/public-edition.json') if (ROOT/'server/public-edition.json').is_file() else {'edition':'private'}
    require(edition == p['edition'], 'Edition differs from recorded result')
    suite = load('tools/checks/v1185-regression-suites.json')
    require(p['regression_passed'] == len(suite['core'] + suite['extended']), 'Regression count differs from recorded result')
    for rel, key in [('package-lock.json','candidate_lock_sha256'), ('native-image-deps/package-lock.json','candidate_native_lock_sha256')]:
        require(sha(ROOT / rel) == p[key], 'Lock differs: ' + rel)
    audit = module('audit', 'tools/audit-third-party.py')
    current, header = audit.source_inventory(ROOT)
    expected = load('third-party/inventory.json')
    for key in sorted(set(expected) | set(current)):
        if expected.get(key) != current.get(key):
            print('INVENTORY_DIFFERENCE:', key, file=sys.stderr)
            if isinstance(expected.get(key), list) and isinstance(current.get(key), list):
                for prefix, a, b in [('expected',expected[key],current[key]),('actual',current[key],expected[key])]:
                    for row in a:
                        if row not in b:
                            print(' ',prefix, row.get('path',row.get('name','?')) if isinstance(row,dict) else row, file=sys.stderr)
    require((ROOT/'third-party/inventory.json').read_bytes() == audit.dump(current).encode(), 'Stale license inventory: inventory.json (restore original source bytes; do not rewrite blindly)')
    require((ROOT/'third-party/book-markup-embedded-notice.txt').read_bytes() == header+b'\n', 'Stale vendor notice')
    pack = module('pack', 'tools/package-distributions.py')
    paths = pack.inventory(ROOT)
    names = pack.deployment(paths)
    if edition.get('edition') == 'public':
        forbidden = ('server/services/metadata-site-providers/','server/services/metadata-site-provider-parsers/','tools/fixtures/metadata/','extensions/metadata-login-helper/')
        require(not any(n.startswith(forbidden) for n in paths), 'Private provider assets in public candidate')
    digest = hashlib.sha256(json.dumps([(n,sha(paths[n])) for n in sorted(names)],separators=(',',':')).encode()).hexdigest()
    require(digest == p['candidate_deploy_sha256'], 'Deployment bytes differ from prior integration evidence: expected '+p['candidate_deploy_sha256']+' actual '+digest)
    print(f'REVIEW_CANDIDATE_IDENTITY_PASS files={len(names)} sha256={digest}')
    print('Prior integration evidence matches checkout bytes; no new Docker test, legal approval, or publication authorization.')

if __name__ == '__main__':
    main()
