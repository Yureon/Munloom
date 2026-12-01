# Munloom

> Munloom (문룸) — 문(文) + Loom. **Read. Keep. Connect.** Formerly TXT Reader Multi.

**서버 서재와 기기 로컬 서재를 하나의 웹 리더에서 이용하는 셀프호스팅 소설·만화 뷰어.**

[English](README.en.md) · [설치](docs/INSTALL.md) · [업데이트](docs/UPDATE.md) · [환경 설정](docs/environment.md) · [사용자 가이드](docs/USER-GUIDE.md) · [프로젝트 구조](docs/ARCHITECTURE.md)

![Node.js 24](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white) ![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white) ![Rust WASM](https://img.shields.io/badge/Rust-WebAssembly-000000?logo=rust) ![PWA](https://img.shields.io/badge/Web-PWA-5A0FC8) ![License 0BSD](https://img.shields.io/badge/License-0BSD-blue)

현재 소스: **v1222 / 12.22.0 / rebuild-v1222**.

> **v1222 — 이전 커밋 기술 검증 완료, 이번 개선본 재검증 필요.**
>
> 개인 운영판과 공통 소스 및 고정 의존성을 사용합니다. 개인판의 실제 서버 정상 동작이 확인되었으며, GitHub용 소스는 2026년 11월 30일 GitHub Actions에서 실제 Docker 신규 설치 및 업데이트 검증을 통과했습니다. 설치/업데이트 과정의 빌드 및 검증은 생략하지 않습니다. 소스 배포와 사전 빌드 이미지의 재배포 조건은 분리하여 관리합니다. 소스에 포함된 제3자 고지를 유지하며, 공개 전 WASM 원본 고지 및 비공개 정보 검토를 마무리하세요. GHCR 이미지는 게시하지 않습니다.
>
> 사이트별 기본 메타데이터 공급자 및 브라우저 확장 프로그램은 제외합니다. 사용자 정의 공급자, 서버 브라우저 로그인 및 수동 편집은 유지합니다. 개인판과 별도 설치하세요. TXT+일러스트 파일 형식 프리셋은 메타데이터 공급자 프리셋과 별개입니다.

## v1222 배포 검증

2026년 11월 30일 기준, `v1222` 브랜치의 커밋 `cbfaea193a06f684835a926379fe3016c5f02540`에서 GitHub Actions의 **Release qualification** (`linux-amd64`, Ubuntu 24.04) 작업이 정상 완료되었습니다. 이 커밋을 v1222의 기술적 검증 기준으로 기록합니다.

| 검증 항목 | 결과 |
| --- | --- |
| 전체 릴리스 회귀 검사 | **192/192 통과, 실패 0건** |
| 설치기 모의 검사 | 49/49 통과 |
| 업데이트 흐름 모의 검사 | 17/17 통과 |
| 실제 Docker 신규 설치 및 업데이트 | 통과 |
| Rust/WASM 빌드 단계 및 프런트엔드 빌드 검증 | 통과 |
| Sharp 0.35.6 / libvips 8.18.8 이미지 처리 검사 | 통과 |
| 로컬 저장소 및 관리자 서재·콘텐츠 API | 통과 |
| 사용자 정의 메타데이터 공급자 보존 | 통과 |
| 테스트 데이터 백업·컨테이너 교체·최종 헬스체크 | 통과 |
| npm 보안 감사 | 당시 실행 결과 보고된 취약점 0건 |
| 제3자 라이선스 인벤토리 검사 | 통과 (재배포 권리 승인과 별개) |

실제 CI 로그에서 `INSTALL_OK`, `CURRENT_REGRESSION_FIXTURES_PASS`, `P1_IMAGE_FIXTURE_CHECKS_PASS`, `DEPLOY_OK`, `REAL_INSTALL_UPDATE_PASS`가 확인되었습니다. [GitHub Actions 검증 기록](https://github.com/Yureon/Rebuild_txt_reader/actions)에서 이후 커밋의 검사 결과를 확인할 수 있습니다.

이 결과는 해당 커밋 및 검사 환경의 기술적 검증 기록입니다. 모든 브라우저·기기, CPU 아키텍처, 실제 운영 데이터의 마이그레이션 및 미래 의존성 취약점까지 보증하지 않습니다. 소스 및 이미지의 재배포 조건은 [제3자 고지](THIRD-PARTY-NOTICES.md)와 [공개 절차](docs/PUBLICATION.md)에 분리하여 기록합니다. 이 CI 성공은 해당 커밋의 기술적 검증이며 재배포 권리 승인이 아닙니다.

## 어떤 프로젝트인가요?

별도의 전용 앱을 설치하지 않고 브라우저에서 자신이 보유한 TXT·EPUB·이미지 아카이브를 관리하고 읽을 수 있는 서버입니다. 기존 파일 폴더를 라이브러리로 연결하므로 원본을 별도 저장소로 모두 옮길 필요가 없습니다. 개인·가정용 NAS 및 홈서버 운용을 주요 대상으로 합니다.

| 영역 | 지원 기능 |
| --- | --- |
| 서재 | 카드·폴더 트리·탐색기 보기, 검색·태그·필터, 즐겨찾기, 최근 읽기, 중복 판본 관리 |
| 텍스트 리더 | TXT·EPUB, 스크롤·단면·양면 페이지, 목차·본문 검색·북마크, 사용자 글꼴 및 글자 크기·행간·자간 조절 |
| 이미지 리더 | CBZ/이미지 ZIP, 좌우 읽기 방향, 밝기·대비·감마·반전·크롭 등 표시 조절 |
| 일러스트본 | TXT와 삽화 ZIP, UTF-16 삽입 좌표 및 본문 마커, 관리자 정의 가져오기 프리셋 |
| 로컬 서재 | 브라우저 IndexedDB에 파일 보관, PWA 오프라인 읽기, 가져오기·내보내기·백업 |
| 계정 | 관리자(Owner), 일반 사용자, 부관리자 및 폴더별 권한, 읽기 위치와 공유 설정 동기화 |
| 메타데이터 | 표지·줄거리·태그 편집, 사용자 정의 공급자, 지원되는 경우 서버 브라우저 로그인 및 수집 |
| 조작 | 터치·키보드·게임패드, 기기별 조작 및 화면 설정 |

서버 서재와 로컬 서재는 저장 위치와 동기화 범위가 다릅니다. 브라우저 저장소는 서버 백업에 포함되지 않습니다. 자세한 포맷·오프라인 제한은 [사용자 가이드](docs/USER-GUIDE.md)를 확인하세요.

## 설치 전 준비

- Linux 서버와 Docker Engine, Compose v2, Buildx. 자동 패키지 설치는 Ubuntu/Debian APT 환경 대상입니다.
- 호스트에서 실제로 접근 가능한 소설 폴더. NAS/CIFS도 가능하며 원본은 기본 읽기 전용입니다.
- 로컬 디스크의 영속 `data/` 디렉터리, 빌드 및 백업을 위한 충분한 여유 공간.
- 첫 소스 빌드에는 npm, Rust, Chromium 및 이미지 다운로드를 위한 네트워크 연결. 호스트 Rust는 필요하지 않습니다.
- 업데이트에는 호스트 Node.js `>=24.22.1 <25`, npm, rsync 및 기본 Linux 도구가 필요합니다. 설치 중 함께 준비할 수 있습니다.

## 빠른 시작

GitHub용 소스 ZIP (`txt_reader_v1222_github.zip`)을 `/opt`에 준비합니다. ZIP 안에는 `munloom/` 디렉터리가 포함되어 있습니다. 기존 설치에는 아래 신규 설치 명령 대신 업데이트 절차를 사용하세요.

```bash
cd /opt
sudo unzip txt_reader_v1222_github.zip
cd /opt/munloom
sudo bash install.sh
```

언어, 소설 폴더, 관리자 ID와 비밀번호, 배포 방식, 호스트 포트 및 바인딩 주소, 실제 접속 Origin, 라이브러리 권한, 이미지 엔진을 선택합니다. 비밀번호는 숨김 입력하고 재확인하며 Enter로 무작위 값을 생성할 수 있습니다. 설치기는 `.env`를 권한 `0600`으로 저장합니다. 관리자 비밀번호와 세션 비밀값을 외부에 공유하지 마세요.

| 설치 기본값 | 값 |
| --- | --- |
| 관리자 ID | `owner_admin` |
| 접속 | `http://localhost:3000` (호스트 내부) |
| 배포 모드 | `direct` / HTTP / `NODE_ENV=development` |
| 라이브러리 | `ro` (읽기 전용) |
| 이미지 엔진 | Sharp + ImageMagick 대체 경로 |

### 배포 방식 선택

| 모드 | 사용 사례 | 설정 핵심 |
| --- | --- | --- |
| `direct` | 개인 PC·신뢰하는 내부망 HTTP | LAN에서 접근하려면 `0.0.0.0`과 실제 LAN Origin 지정 |
| `trusted-proxy` | Nginx Proxy Manager 등 HTTPS 프록시 | 실제 HTTPS Origin, 직전 프록시 IP/CIDR, 방화벽 |
| `cloudflare-tunnel` | cloudflared에서 직접 전달하는 HTTPS Tunnel | 신뢰할 직전 Tunnel 주소와 외부 HTTPS Origin |

프록시·터널·TLS·방화벽은 설치기가 대신 구축하지 않습니다. 외부 접근은 HTTPS로 구성하고 직접 포트 접근을 제한하세요. Cloudflare → NPM → Munloom라면 실제 직전 프록시는 NPM입니다. [구성 예시 및 환경 변수](docs/environment.md)를 참고하세요.

### 이미지 엔진

Sharp는 libvips 기반이며 지원되는 웹 이미지의 변환·축소에 사용됩니다. ImageMagick은 기존 처리 및 대체 경로로 유지됩니다. 설치 중 ImageMagick만 선택할 수도 있습니다. 기존 서버는 업데이트에서 엔진 설정을 유지합니다. 엔진 변경은 [업데이트 옵션](docs/UPDATE.md)으로 수행하세요.

## 사전 빌드 이미지 (선택 사항)

실제 승인된 GHCR 이미지가 게시된 경우에만 대응 소스 ZIP을 사용하고 `bash install.sh --image 'ghcr.io/owner/repo@sha256:실제64자리digest'` 형태로 신뢰된 digest를 지정할 수 있습니다. 예시 자체는 실행 가능한 참조가 아닙니다. 태그만 지정하는 설치는 지원하지 않습니다. 이미지가 Sharp를 포함하지 않으면 ImageMagick을 선택해야 합니다. 이후 소스 업데이트를 위해 대응 ZIP을 보관하세요. 현재 GitHub용 소스 배포판에는 사전 빌드 이미지가 포함되지 않습니다.

## 배포 파일 구분

GitHub용 `txt_reader_v1222_github.zip`은 소스 빌드·검증·설치·업데이트에 필요한 파일을 포함합니다. 개인 서버용 `munloom_v1222_deploy.zip`과 개인 개발용 전체본 `munloom_v1222_full.zip`은 GitHub용 배포판과 구분하며 공개 저장소에 올리지 않습니다. 개인 운영판과 GitHub용 배포판은 교차 설치하지 않습니다. 라이브 `.env`, `data/`, 소설 원본, `node_modules`는 배포 ZIP에 포함되지 않습니다.

## 업데이트

새 버전의 **동일 배포판** ZIP을 기존 프로젝트에 덮어씁니다. `.env`, `data/`와 원본은 배포 ZIP에 없으며 삭제하지 않습니다. 사용자 지정 `docker-compose.yml`은 별도로 백업한 뒤 변경점을 병합하세요.

```bash
cd /opt
unzip -o txt_reader_v1222_github.zip
cd /opt/munloom
bash tools/check-update-host.sh
bash update.sh
```

옵션 없는 루트 업데이트는 전체 회귀 검사, 격리 빌드, 이미지 검사, 데이터 백업, 컨테이너 교체, 헬스체크를 수행합니다. `DEPLOY_OK`와 최종 상태를 확인하세요. 기존 이미지 엔진은 그대로 유지합니다.

| 자주 쓰는 명령 | 목적 |
| --- | --- |
| `bash install.sh --resume` | 컨테이너 생성 전 중단된 신규 설치 재개 |
| `bash update.sh --plain` | 화면 갱신 대신 상세 로그 출력 |
| `bash update.sh --build-only` | 컨테이너 교체 없이 빌드 검증 (**.env 및 빌드 산출물은 갱신됨**) |
| `bash update.sh --sharp` | Sharp 설치 및 전환 |
| `bash update.sh --imagemagick` | ImageMagick 전환 |
| `bash update.sh --help` | 옵션 목록 |

전체 옵션, 실패 시 대응, 백업 및 로그 위치는 [업데이트 가이드](docs/UPDATE.md)를 참고하세요. 기존 `tools/update.sh`는 예전 기본값을 유지하는 호환용 래퍼이므로 신규 문서에서는 루트 `update.sh`를 사용합니다.

## 프로젝트 구조 및 기술

```text
munloom/
├── install.sh              # 신규 설치
├── update.sh               # 기존 서버 업데이트
├── .env.example            # 설정 템플릿 (한국어 주석)
├── docker-compose.yml      # 표준 실행 구성
├── Dockerfile              # 애플리케이션 이미지 빌드
├── server/                 # API, 인증, 콘텐츠·서재·메타데이터 처리
├── public/                 # 웹 UI, PWA, 리더 소스·번들
├── native-image-deps/      # 선택적 Sharp 의존성 잠금
├── tools/                  # 빌드·검사·설정 마이그레이션
└── docs/                   # 사용자·운영·개발 문서
```

Node.js/Express, Vanilla JavaScript ESM, esbuild, SQLite, IndexedDB, Service Worker, Rust/WASM 및 Playwright Chromium을 사용합니다. Rust/WASM은 선택된 처리 경로를 가속하며 모든 서버 코드가 Rust인 것은 아닙니다. 서버 계정 데이터와 브라우저 로컬 데이터의 역할 및 빌드 구조는 [아키텍처 문서](docs/ARCHITECTURE.md)에 정리했습니다.

## 문서와 기여

| 문서 | 내용 |
| --- | --- |
| [설치](docs/INSTALL.md) | 대화형 설치·자동화 옵션·NAS 및 Proxmox 문제 해결 |
| [업데이트](docs/UPDATE.md) | 모든 CLI 인자·백업·로그·실패 대응 |
| [환경 설정](docs/environment.md) | 모드별 설정 예제, 허용 값, 변경 적용 방법 |
| [사용자 가이드](docs/USER-GUIDE.md) | 서재·리더·오프라인·일러스트 ZIP |
| [아키텍처](docs/ARCHITECTURE.md) | 데이터 흐름·저장소·보안 및 빌드 구조 |
| [개발 문서](docs/README.md) | 개발 자료 인덱스 |
| [공개 준비](docs/PUBLICATION.md) | 소스 공개 및 이미지 게시 조건 |
| [기여](CONTRIBUTING.md) · [보안](SECURITY.md) | 변경 제안 및 취약점 신고 |

프로젝트 자체 작성 부분은 [BSD Zero Clause License (0BSD)](LICENSE.md)을 적용합니다. 상업·비상업적 사용, 수정 및 재배포가 가능하며 보증은 제공되지 않습니다. 제3자 구성요소는 자체 라이선스를 따릅니다. [NOTICE](NOTICE.md) 및 [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES.md)를 확인하세요. 원본 작품 및 메타데이터의 권리는 운영자가 별도로 확인해야 합니다. 의존성 갱신에는 [검증 절차](docs/DEPENDENCY-REFRESH.md)를 사용합니다.

영문 환경 변수 예시: [`.env.example.en`](.env.example.en). 기존 값을 유지하면서 영문 주석으로 갱신하려면 `node tools/migrate_env.js --template .env.example.en --apply`를 사용하세요. 프록시 신뢰 정책은 [환경 설정 가이드](docs/environment.md)를 참고하세요.

### 환경설정 언어 및 고급 기본값

`install.sh --lang en`은 `.env.example.en`, `--lang ko`는 `.env.example`을 사용합니다. 업데이트는 기존 파일의 언어 표시를 자동 인식합니다. 고급 기본값은 주석 처리되어 필요한 경우에만 활성화합니다. 기존 사용자 설정은 자동 삭제하지 않습니다. 표준 Compose에서만 `node tools/migrate_env.js --prune-defaults --check`로 정리 대상을 확인한 뒤, 원할 때 `node tools/migrate_env.js --prune-defaults --apply`로 백업 후 적용하세요. 사용자 정의 Compose 및 셸 환경 덮어쓰기는 먼저 검토하세요.

추가 검증: [품질 검증 가이드](docs/QUALITY-VALIDATION.md)의 실제 HTTP 권한 검사·지속 부하 검사와 Git 이력 검토 도구를 참고하세요. 현재 변경본은 새 Actions 검증이 필요합니다.

### 언어팩 검증

23개 내장 언어팩에 영어 기준 6,298개 키를 모두 반영했습니다(누락 번역 3,335개 추가). JSON 가져오기 사전과 런타임 사전을 동기화했습니다. 구조 검사는 원어민의 전체 문구 검수를 대체하지 않으며 이번 수정본의 통합 CI는 별도로 확인해야 합니다.

### 서버 기본 언어 및 로그인 언어

신규 설치에서 선택한 언어(한국어 또는 English)는 최초 서버 기본 언어가 됩니다. Owner 콘솔 상단의 **서버 기본 언어**를 변경하면 서버에 저장되며 다음 로그인 화면부터 반영됩니다. 로그인 화면은 이전 사용자의 언어보다 서버 언어를 우선합니다. 일반 사용자가 `서버 기본 언어`를 선택하면 서버 설정을 따르고, 명시적으로 선택한 개인 언어와 오프라인 수동 언어는 유지됩니다. Owner가 브라우저 언어를 선택하면 각 브라우저의 기본 언어를 사용합니다. 기존 서버의 저장된 기본 언어는 유지되며 저장값이 없으면 브라우저 기본값을 사용합니다. 로그인에 적용한 활성 공통 언어팩은 비로그인 상태에서도 해당 사전을 읽을 수 있으므로 민감한 정보를 번역값에 넣지 마세요. 네트워크 장애 시 마지막 서버 언어 캐시를 활용합니다.

## Munloom 운영 식별자 및 기존 서버 전환

신규 설치: ZIP의 `munloom/`을 `/opt/munloom/`에 풀고 `bash install.sh`를 실행합니다. 기존 TXT Reader 서버는 일반 덮어쓰기 대신 `bash migrate.sh`의 사전 점검과 `bash migrate.sh --apply`를 사용합니다. 자세한 절차와 실패 시 복구 방법은 [마이그레이션 가이드](docs/MIGRATE-MUNLOOM.md)를 참조하세요. 기존 IndexedDB, localStorage, 쿠키, 라이브러리 표식/휴지통 및 백업 포맷은 데이터 호환성을 위해 유지합니다.
