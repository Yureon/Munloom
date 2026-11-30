#!/usr/bin/env python3
"""Isolated installer-flow fixture. No real Docker daemon, apt, or network.
Run as root in a disposable Linux test environment (installer checks root).
"""
import os, pathlib as P, re, shutil, subprocess as sp, tempfile, json, pty, select, errno, time
ROOT=P.Path(__file__).resolve().parents[2]
if os.geteuid()!=0: raise SystemExit('Run fixture as root in disposable Linux environment')
DOCKER=r'''#!/bin/bash
set -eu
printf '%s\n' "$*" >> "$EVENTS"
[[ ${DOCKER_HOST:-} == unix:///var/run/docker.sock && -z ${PORT+x} && -z ${LOGINPW+x} ]] || exit 98
case "$1" in
 info) [[ ${CASE} != daemon || -e "$EVENTS.daemon" ]] || exit 21;;
 buildx) [[ $2 == version ]];;
 build) [[ $CASE != buildkit ]] || exit 45; cat >/dev/null;;
 pull) [[ $CASE != pull ]] || exit 46;;
 tag) :;;
 ps) if [[ $CASE == existing-container || -f "$EVENTS.started" ]]; then echo txt_reader; fi;;
 image) [[ $2 == inspect ]]; printf 'sha256:%064d\n' 1;;
 inspect) [[ -f "$EVENTS.started" ]]; if [[ $* == *State.Status* ]]; then echo 'restarting restarts=3 oom=false exit=1'; exit 0; fi; if [[ $CASE == stale ]]; then printf 'sha256:%064d\n' 2; else printf 'sha256:%064d\n' 1; fi;;
 run) if [[ $CASE == runtime && $* == *MOUNT_PROBE_OK* ]]; then exit 44; fi
  if [[ $CASE == source-mismatch && $* == *prebuilt-source-proof.js* ]]; then exit 47; fi
  [[ $* == *'--network none'* ]]; if [[ $CASE == fixture && $* == *'--outputs-only'* ]]; then exit 41; fi
  if [[ $CASE == mount && $* == *MOUNT_PROBE_OK* ]]; then exit 42; fi
  if [[ $CASE == browser && $* == *v1222-shared-local-metadata-browser.js* ]]; then exit 43; fi
  if [[ $* == *PROXY_CIDRS_OK* ]]; then while [[ $1 != -e ]]; do shift; done; shift; node -e "$1" "$2"; fi
  echo MOCK_RUNTIME_OK;;
 rm) :;;
 compose) shift; if [[ $1 == version ]]; then [[ $CASE != plugins ]] || exit 22; exit 0; fi
  [[ $1 == --env-file && $2 == "$PWD/.env" && $3 == --project-directory && $4 == "$PWD" && $5 == -f && $6 == "$PWD/docker-compose.yml" ]] || exit 99; shift 6
  case "$1" in
   config) [[ $CASE != config ]] || exit 31; if [[ $2 == --images ]]; then echo txt-reader-txt_reader; fi;;
   build) [[ $CASE != build ]] || exit 32;;
   up) [[ "$*" == 'up -d --no-build --no-recreate txt_reader' ]]; [[ $CASE != launch ]] || exit 33; touch "$EVENTS.started";;
   exec) if [[ $CASE == health ]]; then echo HEALTH_ECONNREFUSED; exit 34; fi; echo HEALTH_OK;;
   logs) echo MOCK_STARTUP_ERROR;;
   *) exit 97;;
  esac;;
 *) exit 96;;
esac
'''
def script(path, s):
    path.write_text(s);path.chmod(0o755)
def run(name, mode='plain', existing=None, expect=0, resume=False, pty_mode=False, no_docker=False, flags=()):
    base=tmp/name; root=base/'txt-reader'; bin=base/'bin'; lib=base/'novels 한글'; events=base/'events'
    if not resume:
        root.mkdir(parents=True);bin.mkdir();lib.mkdir();(lib/'book.txt').write_text('do not change')
        for f in ('install.sh','.env.example','docker-compose.yml','Dockerfile','package.json','package-lock.json','.npmrc','public/version.json','tools/run-image-fixture.sh','tools/prebuilt-source-proof.js','tools/checks/v1222-shared-local-metadata-browser.js','server/services/trusted-proxy-policy.js'):
            dst=root/f;dst.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/f,dst)
        # Restricted PATH means the package branch can be exercised even if host Docker is installed.
        for cmd in ('bash','flock','timeout','mktemp','sha256sum','od','tr','awk','grep','sed','realpath','stat','chmod','chown','date','tee','ln','id','cat','mkdir','rm','touch','env','cp','node'):
            path=shutil.which(cmd); assert path,cmd; (bin/cmd).symlink_to(path)
        script(bin/'sleep','#!/bin/bash\n/bin/sleep 0.02\n')
        script(bin/'curl','#!/bin/bash\n[[ $CASE != curl ]]\n')
        script(bin/'docker.template',DOCKER)
        if not no_docker: shutil.copy2(bin/'docker.template',bin/'docker')
        script(bin/'apt-cache','#!/bin/bash\nprintf "  Candidate: 2.9.0\\n"\n')
        script(bin/'apt-get','#!/bin/bash\nprintf "apt-get %s\\n" "$*" >> "$EVENTS"\nif [[ $1 == install ]]; then cp "${EVENTS%/*}/bin/docker.template" "${EVENTS%/*}/bin/docker"; fi\n')
        script(bin/'systemctl','#!/bin/bash\nprintf "systemctl %s\\n" "$*" >> "$EVENTS"\ntouch "$EVENTS.daemon"\n')
        if existing=='pending': (root/'DEPENDENCY_REFRESH_PENDING').write_text('UNQUALIFIED')
        if existing=='env': (root/'.env').write_text('KEEP_ME')
        if existing=='data': (root/'data').mkdir();(root/'data/sentinel').write_text('KEEP_ME')
    env={**os.environ,'PATH':str(bin),'CASE':'success' if resume else name,'EVENTS':str(events),'TERM':'xterm-256color','LANG':'C.UTF-8','PORT':'9999','LOGINPW':'SHOULD_NOT_OVERRIDE'}
    env.pop('NO_COLOR',None)
    args=['/bin/bash',str(root/'install.sh'),'--yes','--lang','ko' if mode=='pretty' else 'en','--'+mode]
    if resume: args+=['--resume']
    else: args+=['--library',str(lib),'--origin','http://reader.local:3456','--port','3456','--bind','0.0.0.0']
    args+=flags
    if pty_mode:
        master,slave=pty.openpty();p=sp.Popen(args,cwd=root,env=env,stdin=sp.DEVNULL,stdout=slave,stderr=slave);os.close(slave);buf=b'';deadline=time.monotonic()+25
        try:
            while time.monotonic()<deadline:
                if select.select([master],[],[],.1)[0]:
                    try: chunk=os.read(master,65536)
                    except OSError as e:
                        if e.errno==errno.EIO: break
                        raise
                    if not chunk: break
                    buf+=chunk
            rc=p.wait(timeout=2)
        finally: os.close(master)
        output=buf.decode(errors='replace')
    else:
        p=sp.run(args,cwd=root,env=env,stdout=sp.PIPE,stderr=sp.STDOUT,text=True,timeout=25);rc=p.returncode;output=p.stdout
    assert (rc==0)==(expect==0),(name,rc,output)
    if not pty_mode: assert '\x1b' not in output,name
    if pty_mode: assert '\x1b[' in output and '\r' in output,name
    if expect==0:
        assert 'INSTALL_OK' in output and '100% (7/7)' in output,(name,output)
        assert not (root/'.install-pending').exists()
    else: assert 'INSTALL_OK' not in output,(name,output)
    if existing=='pending': assert 'Unqualified dependency candidate' in output and not (root/'.env').exists() and not events.exists()
    if existing=='env': assert (root/'.env').read_text()=='KEEP_ME'
    if existing=='data': assert (root/'data/sentinel').read_text()=='KEEP_ME'
    assert (lib/'book.txt').read_text()=='do not change'
    logpaths=re.findall(r'Log: (/var/tmp/txt-reader-install\.\S+\.log)',output)
    logpaths=[P.Path(x.strip('\r')) for x in logpaths]; logtext='\n'.join(x.read_text() for x in logpaths if x.is_file())
    for x in set(logpaths):
        if x.is_file(): assert x.stat().st_mode&0o777==0o600; x.unlink()
    if (root/'.env').exists() and existing!='env':
        conf=(root/'.env').read_text();pw=re.search(r'^LOGINPW=([0-9a-f]{48})$',conf,re.M);secret=re.search(r'^SESSION_STORE_SECRET=([0-9a-f]{64})$',conf,re.M)
        assert pw and secret and pw[1] not in output+logtext and secret[1] not in output+logtext
        assert (root/'.env').stat().st_mode&0o777==0o600 and (root/'data').stat().st_uid==1000 and (root/'data').stat().st_gid==0
        assert "LIBRARY_PATH='"+str(lib)+"'" in conf and 'PORT=3456' in conf and ('NODE_ENV=production' if '--mode' in flags else 'NODE_ENV=development') in conf
        # Actual environment migrator should recognize the freshly generated configuration.
        shutil.copy2(ROOT/'tools/migrate_env.js',root/'tools/migrate_env.js')
        result=sp.run(['node','tools/migrate_env.js','--check'],cwd=root,capture_output=True,text=True)
        assert result.returncode==0,(name,result.stderr,result.stdout)
    if name=='health':
        assert 'HEALTH_ECONNREFUSED' in output and 'restarting restarts=3 oom=false exit=1' in output and 'MOCK_STARTUP_ERROR' in logtext
        assert 'attempt=90/90' in logtext and (root/'.install-pending').exists()
    if name in ('bad-proxy','config','build','buildkit','runtime','pull','source-mismatch','fixture','browser','mount','existing-container','plugins','daemon','missing-docker','env','data') and not resume and events.exists(): assert not any(' up -d ' in l for l in events.read_text().splitlines()),(name,events.read_text())
    if name in ('runtime','buildkit','mount') and not resume:
        assert not any(' build txt_reader' in l for l in events.read_text().splitlines()),(name,events.read_text())
    if name=='prebuilt':
        assert 'pull ghcr.io/' in events.read_text() and 'tag sha256:' in events.read_text() and ' build txt_reader' not in events.read_text()
    print(json.dumps({'scenario':name,'resume':resume,'exit':rc,'mockDocker':True,'pty':pty_mode}),flush=True)
    return root,output
with tempfile.TemporaryDirectory(prefix='install-fixture-') as d:
    tmp=P.Path(d)
    run('success')
    run('pretty',mode='pretty')
    run('tty',mode='pretty',pty_mode=True)
    run('pending-candidate',existing='pending',expect=1)
    run('env',existing='env',expect=1)
    run('data',existing='data',expect=1)
    run('existing-container',expect=1)
    run('missing-docker',no_docker=True,expect=1)
    run('apt-bootstrap',no_docker=True,flags=['--install-docker'])
    run('daemon',expect=1)
    run('plugins',expect=1)
    run('config',expect=1)
    r,_=run('build',expect=1); old=(r/'.env').read_bytes();run('build',resume=True); assert (r/'.env').read_bytes()==old
    run('runtime',expect=1)
    run('buildkit',expect=1)
    ref='ghcr.io/example/reader@sha256:'+'1'*64
    run('prebuilt',flags=['--image',ref])
    run('pull',expect=1,flags=['--image',ref])
    run('source-mismatch',expect=1,flags=['--image',ref])
    run('mutable-tag',expect=1,flags=['--image','ghcr.io/example/reader:latest'])
    run('fixture',expect=1)
    run('browser',expect=1)
    run('mount',expect=1)
    run('launch',expect=1)
    run('stale',expect=1)
    run('health',expect=1)
    run('curl',expect=1)
    run('proxy',flags=['--mode','trusted-proxy','--origin','https://reader.example.test','--proxy-cidrs','172.20.0.2/32'])
    run('bad-direct',expect=1,flags=['--origin','https://reader.example.test'])
    run('bad-proxy',expect=1,flags=['--mode','trusted-proxy','--origin','https://reader.example.test','--proxy-cidrs','0.0.0.0/0'])
    run('rw',flags=['--mount-mode','rw'])
    r,_=run('config-changed',expect=0)
    # Successful installations cannot be resumed, and a changed unfinished config is rejected.
    run('config-changed',expect=1,resume=True)
print('INSTALL_FLOW_FIXTURE_PASS (mock Docker, not real installation)')
