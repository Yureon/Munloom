# 신규 설치 가이드

대상: TXT Reader v1222 (12.22.0). 기존 설치는 [업데이트](UPDATE.md)를 사용하세요.

## 환경 준비

- Linux에서 Docker Engine, Compose v2, Buildx가 정상적으로 동작해야 합니다. 자동 APT 설치는 Ubuntu/Debian을 대상으로 합니다.
- 소설 원본 폴더는 프로젝트 외부에 준비합니다. Docker 내부 서비스는 UID 1000/GID 0으로 실행합니다.
- 최초 빌드에는 npm, Rust 및 Chromium 다운로드를 위한 인터넷 연결과 충분한 디스크 공간이 필요합니다. 호스트 Node/Rust는 최초 설치에 필요하지 않지만, 이후 업데이트에는 호스트 Node/npm이 필요합니다.

## 설치

```bash
cd /opt
sudo unzip txt_reader_v1222_deploy.zip
cd /opt/txt-reader
sudo bash install.sh
```

언어, 라이브러리 절대 경로, 수신 주소, 포트, 배포 방식, 실제 접속 Origin, `ro`/`rw`를 선택합니다. 기본값은 127.0.0.1:3000, direct, ro입니다. Owner 기본 ID는 `owner_admin`입니다. 생성된 초기 비밀번호(`LOGINPW`)와 세션 비밀값은 `.env`(0600)에 보존됩니다.

비대화형 내부망 예시(주소와 폴더를 실제 값으로 바꿀 것):

```bash
sudo bash install.sh --lang ko --yes --pretty --install-docker \
  --library '/mnt/novels' --port 3000 --bind 0.0.0.0 \
  --origin 'http://192.168.1.100:3000' --mount-mode ro
```

외부 서비스는 HTTPS 프록시/Tunnel을 별도로 설치하고 `--mode trusted-proxy` 또는 `--mode cloudflare-tunnel`, HTTPS `--origin`, 실제 프록시의 `--proxy-cidrs`를 사용합니다. direct HTTP는 development 및 비 Secure 쿠키를 사용하므로 인터넷에 공개하지 마세요. TLS, 프록시 및 방화벽을 자동 변경하지 않습니다.

`bash install.sh --help`에서 모든 옵션을 확인합니다. `--pretty`는 완료 단계가 위로 누적되고 현재 작업 줄만 갱신합니다. `--plain`은 상세 출력입니다. 상세 로그는 `/var/tmp/txt-reader-install.*.log`에 보존됩니다.

## 설치 사전 검사 및 업데이트 준비

본격적인 빌드 이전에 동일한 UID/GID로 실제 Docker 런타임 및 `/library`, `/app/data` 마운트를 검사합니다. 소설 원본에는 파일을 생성하지 않으며, `rw`에서는 디렉터리 접근 권한만 확인하므로 NAS 서버의 실제 생성/삭제 권한은 운영자가 별도로 검증해야 합니다. 작은 Dockerfile 빌드로 BuildKit/runc 오류도 선행 확인합니다. 설치 헬스체크 재시도에는 기본 300초의 경과시간 상한(개별 요청/진단 제한 시간만큼 초과 가능)이 추가되었습니다. `TXT_READER_INSTALL_HEALTH_TIMEOUT_SECONDS=600`으로 필요에 따라 조정할 수 있습니다(30–1800초, 최대 90회).

공개 승인된 이미지가 실제 제공될 경우 `--image ghcr.io/owner/repo@sha256:<64자리 digest>`로 소스 컴파일을 생략할 수 있습니다. 반드시 신뢰할 수 있는 digest와 일치하는 배포 소스 ZIP을 사용하세요. 프런트엔드 빌드 증명과 백엔드 소스 비교 및 WASM·브라우저·마운트·헬스체크는 유지됩니다. 소스 ZIP을 삭제하지 마세요. 현재 이미지 게시 자체는 완료되지 않았습니다.

설치 완료 후 `bash tools/check-update-host.sh`로 향후 업데이트에 필요한 호스트 도구를 확인합니다. Ubuntu/Debian에서는 `sudo bash tools/check-update-host.sh --install-apt`로 OS 보조 도구를 준비할 수 있습니다. Node 24.22.1 이상(25 미만) 및 npm은 신뢰할 수 있는 공급 경로에서 별도로 설치해야 합니다. 스크립트는 임의의 외부 설치 스크립트를 root로 실행하지 않습니다.

## 실패 시

| 현상 | 조치 |
| --- | --- |
| Docker 데몬은 정상이나 runc/AppArmor 오류 | Proxmox 호스트의 nesting 및 LXC 런타임 정책 확인. `docker run --rm hello-world`와 최소 Dockerfile 빌드로 분리 진단. 보안 설정을 자동 해제하지 않습니다. |
| `/library` EACCES | 원본 디렉터리 UID/GID와 읽기/탐색 권한 확인. rw이면 쓰기 권한도 필요합니다. NAS 측 ACL과 클라이언트 마운트 권한은 별개입니다. |
| EXDEV 번들 이동 오류 | 최신 빌드 스크립트에는 EXDEV 복사 대체 경로가 포함됩니다. 최신 소스 사용 여부를 확인합니다. |
| 헬스체크 대기 | `docker compose ps -a`, `docker compose logs --tail=100 txt_reader`, 실제 포트의 `/healthz` 및 최신 설치 로그를 확인합니다. |

CIFS 예시 (`/etc/fstab`의 실제 공유/인증 파일/경로에 맞춰 적용):

```fstab
//nas.example/novels /mnt/novels cifs credentials=/etc/samba/credential,vers=3.1.1,uid=1000,gid=0,forceuid,forcegid,file_mode=0644,dir_mode=0755,iocharset=utf8,_netdev,nofail 0 0
```

NAS 인증정보를 저장소에 커밋하지 마세요. 마운트 변경 전 사용하는 서비스를 확인하고, `findmnt -T /mnt/novels` 및 `ls -ldn /mnt/novels`로 검사합니다. NAS가 접속되지 않아 빈 로컬 폴더로 대체되지 않았는지 확인합니다. 라이브러리 권한을 무조건 777로 바꾸지 마세요.

컨테이너 생성 전에 실패했다면 기존 `.env`를 수정하지 않고 원인을 해결한 후:

```bash
sudo bash install.sh --resume --lang ko --pretty
```

이미 컨테이너가 올라왔으면 삭제/재설치하지 말고 서비스 상태와 로그를 확인합니다. `--resume`은 기존 컨테이너가 있거나 `.env`가 변경되면 차단합니다. 설치 성공 판정이 지연될 수 있으나 실제 접속 가능 여부와 스크립트 종료 여부는 구분합니다.

## 확인

```bash
docker compose ps -a
curl --max-time 5 -sS http://127.0.0.1:3000/healthz
```

호스트 포트를 변경했다면 URL에도 반영하세요. 최초 설치는 빌드 증명·브라우저 저장소 fixture·마운트·헬스체크를 검사하지만 전체 릴리스 회귀 검사는 수행하지 않습니다.
