# Deployment Guide

기준 버전: **v769 / 7.69.0 / rebuild-v769**

## 권장 방식: Docker Compose

### 1. 저장소 복제

```bash
git clone https://github.com/Yureon/Rebuild_txt_reader.git
cd Rebuild_txt_reader
```

### 2. 환경 파일 생성

```bash
cp .env.example .env
```

최소한 다음 값을 실제 환경에 맞게 변경합니다.

```dotenv
LOGINID=owner_admin
LOGINPW=change_this_to_14_chars_or_more
SESSION_STORE_SECRET=change_this_to_a_long_random_secret_32_chars_or_more
LIBRARY_PATH=/absolute/path/to/novels
LIBRARY_MOUNT_MODE=ro
URL=http://localhost:3000
APP_ORIGIN=http://localhost:3000
```

- `LOGINPW`: 운영에서는 충분히 긴 Owner 비밀번호를 사용합니다.
- `SESSION_STORE_SECRET`: 예측하기 어려운 긴 랜덤 문자열을 사용합니다.
- `LIBRARY_PATH`: 호스트의 실제 TXT 라이브러리 경로입니다.
- `LIBRARY_MOUNT_MODE`: 읽기 전용은 `ro`, 이동/삭제가 필요할 때만 `rw`를 사용합니다.

## 3. runtime data 디렉터리 준비

```bash
mkdir -p data
```

`data/`에는 계정, 세션, 사용자 상태, runtime cache, Metadata browser profile 등이 저장될 수 있으므로 백업과 접근 제어가 필요합니다.

Compose 파일은 컨테이너를 비-root UID 1000 / primary GID 0으로 실행합니다. bind mount 권한 때문에 쓰기 실패가 발생하면 호스트의 `data/` 소유권/그룹 쓰기 권한을 확인하십시오.

## 4. 실행

```bash
docker compose up -d --build
```

기본 서비스 포트는 `3000`입니다.

```text
http://localhost:3000
```

상태 확인 endpoint:

```text
/healthz
```

## 5. 업데이트

업데이트 전에는 최소한 다음을 백업하십시오.

- `.env`
- `data/`
- 필요하면 현재 compose 파일

새 버전의 `.env.example`과 현재 `.env`를 비교한 뒤 image를 재빌드합니다.

```bash
docker compose down
docker compose up -d --build
```

## 6. Reverse proxy / Tunnel

외부 공개 시 앱 포트를 인터넷에 직접 노출하기보다 HTTPS reverse proxy 또는 Cloudflare Tunnel 같은 경계를 사용하는 것을 권장합니다.

관련 문서: [proxy-tunnel-setup.md](proxy-tunnel-setup.md)

## 7. 직접 Node 실행

Docker 없이 실행하려면 Node.js 20 계열과 프로젝트 의존성이 필요합니다.

```bash
npm ci
node server.js
```

Playwright Metadata 수집을 사용한다면 Chromium 실행 환경도 별도로 준비해야 합니다.

## 8. 배포 전 확인

- `.env`가 Git에 포함되지 않았는지 확인
- `data/`와 실제 TXT library가 Git에 포함되지 않았는지 확인
- Owner 비밀번호와 session secret 변경
- `URL` / `APP_ORIGIN`이 실제 서비스 주소와 일치하는지 확인
- reverse proxy 사용 시 신뢰할 proxy 경계를 제한적으로 설정
- `/healthz` 확인
- Owner 로그인 확인
- Library mount read/write 의도 확인
