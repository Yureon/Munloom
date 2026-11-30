#!/usr/bin/env python3
"""Collector argv and blank-inventory fixture; local dpkg-query, mock Docker."""
import os, pathlib, subprocess, tempfile, shutil
root=pathlib.Path(__file__).resolve().parents[2]
script=root/'tools/collect-image-license-evidence.sh'
with tempfile.TemporaryDirectory() as d:
    r=pathlib.Path(d);mock=r/'docker'
    mock.write_text('''#!/usr/bin/env python3
import sys,os,subprocess
args=sys.argv[1:]
if args[:2]==['image','inspect']:
 print('sha256:'+'a'*64 if '{{.Id}}' in args else '[]');sys.exit(0)
assert args[0]=='run' and '--read-only' in args and args[args.index('--network')+1]=='none'
idx=args.index('--entrypoint');entry=args[idx+1];rest=args[idx+3:]
if entry=='dpkg-query':
 assert rest==['-W',r'-f=${binary:Package}\\t${Version}\\t${source:Package}\\t${source:Version}\\n'],rest
 if os.environ.get('QA_BAD_DPKG')=='1': print('\\t\\t\\t')
 else: subprocess.run(['dpkg-query',*rest],check=True)
elif entry=='bash':
 command=rest[-1]
 assert 'dpkg-query' not in command
 if 'sharp-libvips-' in command: print('b'*64+'  /opt/txt-reader-image/node_modules/@img/sharp-libvips-linux-x64/versions.json')
 elif 'tar --null' in command:
  assert '-name versions.json' in command
  subprocess.run(['tar','-cf','-','--files-from=/dev/null'],check=True)
 else: print('mock runtime version')
else: raise AssertionError(entry)
''');mock.chmod(0o755)
    env={**os.environ,'PATH':str(r)+':'+os.environ['PATH']}
    out=r/'good';subprocess.run(['bash',str(script),'fake',str(out)],check=True,env=env)
    rows=[x.split('\t') for x in (out/'debian-packages.tsv').read_text().splitlines()]
    assert rows and all(len(x)==4 and all(x) for x in rows)
    assert 'versions.json' in (out/'libvips-files.sha256').read_text()
    subprocess.run(['sha256sum','-c','SHA256SUMS'],cwd=out,check=True)
    bad=r/'bad';p=subprocess.run(['bash',str(script),'fake',str(bad)],env={**env,'QA_BAD_DPKG':'1'},capture_output=True,text=True)
    assert p.returncode and 'Invalid Debian package/source inventory' in p.stderr and not (bad/'SHA256SUMS').exists()
print('IMAGE_LICENSE_EVIDENCE_FIXTURE_PASS (real local dpkg-query, mock Docker; empty rows rejected)')
