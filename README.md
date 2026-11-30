# TXT Reader Multi — v1222

공개판은 사이트별 기본 provider 프리셋과 브라우저 확장 프로그램을 제공하지 않습니다. 사용자 정의 provider의 생성·검증·수집, 서버 브라우저 로그인 및 수동 편집은 유지합니다. 개인판과 별도 디렉터리에서 설치하세요.

[English](README.en.md) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [License](LICENSE.md)

현재 배포 기준: `v1222` / `12.22.0` / `rebuild-v1222`.

**개인·가정용 셀프호스팅 웹소설 서재 및 리더.** 서버의 소설 폴더를 웹 서재로 연결하고, PC·태블릿·스마트폰에서 이어 읽을 수 있습니다. 서버 서재와 브라우저 로컬 서재를 함께 제공합니다.

![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white) ![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white) ![Rust WASM](https://img.shields.io/badge/Rust-WebAssembly-000000?logo=rust) ![PWA](https://img.shields.io/badge/Web-PWA-5A0FC8)

## 주요 기능

| 영역 | 기능 |
| --- | --- |
| 서재 | 카드·폴더 트리·탐색기 보기, 검색·필터, 즐겨찾기, 최근 읽기, 중복 판본 관리 |
| 텍스트 리더 | TXT·EPUB, 단면·양면·스크롤 읽기, 목차·본문 검색·북마크, 글꼴·행간·자간 설정 |
| 이미지 리더 | CBZ/이미지 ZIP, 페이지 방향 및 표시 조절, 밝기·대비·감마·반전·크롭 |
| 일러스트본 | TXT+일러스트 ZIP, Owner 정의 프리셋, JSON 좌표·본문 마커, 서버·로컬 가져오기 |
| 오프라인 | PWA, IndexedDB 기반 로컬 서재, 파일 가져오기·내보내기·백업, 독립적인 로컬 상단바 |
| 계정 및 관리 | Owner·사용자·부관리자, 폴더별 접근 제어, 읽기 위치·설정 동기화, 메타데이터 수집·편집 |
| 입력 | 터치·키보드·게임패드, 기기별 조작 설정 |

지원 범위와 제한은 [사용자 가이드](docs/USER-GUIDE.md)와 [설치 가이드](docs/INSTALL.md)를 참고하세요.

## 빠른 시작

GitHub Releases에 게시할 경우 또는 배포처에서 **`txt_reader_v1222_deploy.zip`**을 받은 후 Ubuntu/Debian 서버에서 실행합니다. 압축에는 `txt-reader/` 디렉터리가 포함됩니다. 새 설치 전용이며 기존 서버에는 업데이트 절차를 사용합니다.

```bash
cd /opt
sudo unzip txt_reader_v1222_deploy.zip
cd /opt/txt-reader
sudo bash install.sh
```

한국어 또는 English를 선택하고 소설 폴더, 접속 주소, 포트, 마운트 권한을 입력합니다. Docker가 없으면 지원되는 APT 환경에서 승인 후 설치합니다. Node.js와 Rust는 이미지 안에서 빌드되므로 최초 설치에 호스트 도구 체인이 필요하지 않습니다. 초기 Owner 계정은 기본 `owner_admin`, 비밀번호는 권한 0600인 `.env`의 `LOGINPW`입니다. 이 파일은 공유하지 마세요.

- 기본 접속 주소: `http://localhost:3000` (서버 내부에서만 접근 가능).
- LAN 접속: 수신 주소 `0.0.0.0`, 실제 LAN Origin 지정. HTTP는 신뢰하는 내부망에서만 사용합니다.
- 외부 공개: HTTPS 역방향 프록시/Tunnel, 명시적 신뢰 프록시 CIDR, 방화벽을 구성합니다.
- 원본 소설 폴더 기본값: 읽기 전용(`ro`). 실제 파일 변경 기능을 사용하려면 `rw` 및 NAS/호스트 쓰기 권한이 필요합니다.

상세 옵션, CIFS 및 Proxmox LXC 문제 해결: [설치 가이드](docs/INSTALL.md).

## 사전 빌드 이미지 (공개 준비 중)

승인된 GHCR 이미지가 실제 게시된 경우에만 해당 이미지의 digest와 일치하는 소스 배포본을 함께 사용합니다. 태그만 지정하는 설치는 허용하지 않습니다. 배포본은 보관해야 이후 소스 기반 업데이트가 가능합니다.

```bash
sudo bash install.sh --image 'ghcr.io/OWNER/REPO@sha256:ACTUAL_DIGEST'
```

위 값은 실제 게시된 소문자 저장소 경로와 64자리 digest로 교체합니다. 이미지 출처를 먼저 확인하세요. 이 ZIP 자체에는 사전 빌드 이미지가 포함되지 않습니다.

## 기존 설치 업데이트

`.env`, `data/`, 소설 원본 및 Compose의 사용자 지정 설정을 먼저 보호하세요. 새 압축본으로 프로젝트 파일을 덮어쓰고 정식 업데이트 스크립트를 사용합니다. 설치 후 `bash tools/check-update-host.sh`로 준비 상태를 점검하세요. 업데이트에는 호스트 Node.js `>=24.22.1 <25`, npm, rsync, Docker Compose v2 및 Buildx 등이 필요합니다.

```bash
cd /opt
unzip -o txt_reader_v1222_deploy.zip
cd /opt/txt-reader
bash tools/update.sh --deploy --regression --pretty
```

`--plain`은 상세 명령 출력, `--pretty`는 단계별 요약입니다. 업데이트는 격리된 빌드, 의존성 검사, 프런트엔드·WASM 검증, 회귀 검사, 데이터 백업, 이미지 교체 및 헬스체크 순으로 진행합니다. 자세한 절차는 [업데이트 가이드](docs/UPDATE.md)를 참고하세요.

## 패키지 구분

| 파일 | 용도 |
| --- | --- |
| `txt_reader_v1222_deploy.zip` | 설치·실행·정식 업데이트용 소스 배포본. 운영 검증에 필요한 현재 회귀 검사 및 자산 생성 도구 포함 |
| `txt_reader_v1222_full.zip` | 비공개 개발용 전체 프로젝트. 과거 운영 보고서와 모든 개발 도구 포함 |
| `txt_reader_v1222_github_candidate.zip` | 공개 검토용 소스 후보. 현재 배포 코드와 CI·기여 도구 포함, 과거 운영 기록 제외. 공개 승인된 패키지가 아님 |

소스 패키지들은 같은 앱 소스 및 초기 생성 자산을 사용합니다. 개발·성능 측정용 npm 명령은 전체본에서 사용하세요. 사전 컴파일 이미지가 아니며 첫 빌드에 인터넷 연결이 필요합니다. 라이브 `.env`, 사용자 데이터, 소설 원본, `node_modules`는 포함하지 않습니다.


## 기술 구성

- **Backend:** Node.js 24, Express, SQLite 기반 카탈로그/일부 레코드 저장, Rust/WASM 처리 모듈
- **Frontend:** Vanilla JavaScript ESM, esbuild, Service Worker, IndexedDB
- **Runtime:** Docker Compose, Chromium/Playwright, ImageMagick (Sharp 선택 가능)

## 개발 지원 및 공개 상태

자발적 후원을 위한 링크는 관리자가 확정한 뒤 등록합니다. 후원 여부와 관계없이 사용 가능하도록 운영하는 모델을 목표로 합니다. GitHub Actions의 설치→업데이트 검증 및 수동 GHCR 게시 워크플로가 포함된 공개 후보는 [공개 준비 체크리스트](docs/PUBLICATION.md)를 참고하세요. 실제 CI 실행과 이미지 게시는 별도입니다.

## 문서

- [설치](docs/INSTALL.md) · [업데이트 및 운영](docs/UPDATE.md) · [사용자 가이드](docs/USER-GUIDE.md)
- [변경 이력](CHANGELOG.md) · [개발 문서 인덱스](docs/README.md) · [개발 계약](AGENTS.md)

이 패키지는 소스 배포본입니다. 실제 장치·운영 환경의 모든 검증을 완료했다는 의미가 아닙니다. 프로젝트 자체 작성 부분은 [BSD Zero Clause License (0BSD)](LICENSE.md)을 적용합니다. 상업·비상업적 사용, 수정 및 재배포를 허용하는 오픈소스 프로젝트입니다. 소프트웨어는 보증 없이 제공되며 제3자 저작권은 별도 적용됩니다. [라이선스 적용 범위 및 고지](NOTICE.md)를 참고하세요. 제3자 재배포 권한 검토는 공개 전에 별도로 완료해야 합니다. 소설 원본 및 제3자 메타데이터 사용 권한은 운영자가 확인해야 합니다.

[Third-party notices / 제3자 고지 및 재배포 검토](THIRD-PARTY-NOTICES.md) — publication review remains pending.

의존성 갱신은 [별도 비공개 QA 절차](docs/DEPENDENCY-REFRESH.md)를 사용합니다. 실제 검증 전에는 업그레이드 후보를 배포하지 않습니다.
