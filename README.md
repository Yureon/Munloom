<div align="center">
  <img src="public/icon/icon-192.png" width="104" height="104" alt="TXT Reader Multi icon">

# TXT Reader Multi

**대규모 TXT 웹소설 라이브러리를 위한 self-hosted Reader · Library · Metadata 관리 서버**

[![Version](https://img.shields.io/badge/version-v769-4c6fff?style=flat-square)](https://github.com/Yureon/Rebuild_txt_reader)
[![License](https://img.shields.io/badge/license-MIT-2ea44f?style=flat-square)](LICENSE)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-f97316?style=flat-square)](https://yureon.github.io/txt-reader-demo/)

**[Live Demo](https://yureon.github.io/txt-reader-demo/) · [GitHub Repository](https://github.com/Yureon/Rebuild_txt_reader) · [Deployment Guide](docs/deployment-guide.md)**

</div>

---

TXT Reader Multi는 많은 수의 TXT 파일을 웹에서 탐색하고 읽기 위한 개인용/self-hosted 프로젝트입니다. 카드형·트리형·Windows 탐색기형 서재, 모바일/PWA Reader, 사용자별 진행도·북마크·설정 동기화, Metadata 후보 수집·자동 적용·표지 합성, 사용자/권한 관리 기능을 제공합니다.

현재 공개 기준은 **v769 / package 7.69.0 / build `rebuild-v769`**입니다.

## Live Demo

실제 운영 환경을 구성하기 전에 UI와 주요 사용 흐름을 확인할 수 있습니다.

**https://yureon.github.io/txt-reader-demo/**

데모는 실제 v769의 Library / Reader / Metadata UI 구조와 스타일을 기반으로 하며 샘플 데이터만 사용합니다. 실제 계정, 로컬/SMB TXT 파일, 외부 Metadata provider 로그인, 서버 API에는 접근하지 않습니다.

<p align="center">
  <a href="https://yureon.github.io/txt-reader-demo/">
    <img src="docs/assets/screenshots/library-desktop.png" alt="TXT Reader Multi library" width="92%">
  </a>
</p>

## 주요 기능

- **대규모 서재** — 카드형, 폴더 트리형, Windows 탐색기형 보기
- **최근/즐겨찾기** — 최근 읽은 작품과 즐겨찾기 빠른 접근
- **검색·필터·정렬** — 대형 라이브러리를 고려한 요청 취소·캐시·pagination 구조
- **TXT Reader** — 글자 크기, 행간, 테마, 밝기, 진행률, 북마크, 본문 검색
- **다중 회차 작품** — 폴더 기반 작품/회차 탐색과 이전·다음 화 이동
- **기기간 상태 동기화** — 사용자별 진행도와 Reader/공유 설정 저장
- **PWA** — 모바일 설치, offline shell, 복원 흐름
- **Metadata 관리** — 후보 수집, 일치율, 자동 적용, provider 우선순위, 표지/필드 합성
- **기본 Metadata provider** — Naver Series, KakaoPage, NovelPia, Munpia, Joara
- **Owner/Admin** — 사용자, 권한, 라이브러리 접근, 휴지통 및 운영 관리
- **Docker 배포** — 외장 HDD/SMB/NAS 및 reverse proxy/Tunnel 환경 지원

<table>
<tr>
<td width="50%"><img src="docs/assets/screenshots/library-mobile-390.png" alt="Mobile Library"></td>
<td width="50%"><img src="docs/assets/screenshots/reader-mobile-390.png" alt="Mobile Reader"></td>
</tr>
<tr>
<td align="center"><b>Mobile Library</b></td>
<td align="center"><b>Mobile Reader</b></td>
</tr>
</table>

<p align="center">
  <img src="docs/assets/screenshots/metadata-desktop.png" alt="Metadata management" width="92%">
</p>

## 빠른 설치

### 요구 사항

- Docker / Docker Compose 권장
- TXT 라이브러리를 읽을 수 있는 로컬 또는 네트워크 마운트 경로
- Metadata Playwright 수집을 사용할 경우 컨테이너/호스트에서 Chromium 실행이 가능한 환경

### 1. 저장소 복제

```bash
git clone https://github.com/Yureon/Rebuild_txt_reader.git
cd Rebuild_txt_reader
```

### 2. 환경 설정

```bash
cp .env.example .env
```

최소한 다음 항목은 운영 환경에 맞게 변경하십시오.

```dotenv
LOGINID=owner_admin
LOGINPW=change_this_to_14_chars_or_more
SESSION_STORE_SECRET=change_this_to_a_long_random_secret_32_chars_or_more
LIBRARY_PATH=/absolute/path/to/novels
```

> 실제 `.env`는 Git에 커밋하지 마십시오. `.env.example`은 예시 파일입니다.

### 3. 데이터 디렉터리 준비

```bash
mkdir -p data
```

Docker 컨테이너가 `data/`에 쓸 수 있도록 호스트 권한을 설정해야 합니다. 자세한 내용은 [Deployment Guide](docs/deployment-guide.md)를 참고하십시오.

### 4. 실행

```bash
docker compose up -d --build
```

기본 포트는 `3000`입니다.

```text
http://localhost:3000
```

운영 환경에서 인터넷에 노출할 경우 직접 포트 공개보다 HTTPS reverse proxy 또는 Tunnel 구성을 권장합니다.

## 라이브러리 마운트

`docker-compose.yml`은 다음 환경변수를 사용합니다.

```dotenv
LIBRARY_PATH=/absolute/path/to/novels
LIBRARY_MOUNT_MODE=ro
```

읽기 전용 Reader로 사용할 경우 `ro`를 유지하십시오. 웹 UI에서 이동/삭제 같은 파일 변경 기능을 사용하려면 의도를 확인한 뒤 `rw`로 변경해야 합니다.

대규모 라이브러리나 SMB/NAS 환경에서는 스토리지 지연과 디렉터리 변경 감지 비용이 달라질 수 있습니다. 관련 설정은 [.env.example](.env.example)과 [Performance / Cache](docs/performance-cache.md)를 참고하십시오.

## Metadata

기본 provider는 다음 순서로 제공됩니다.

1. Naver Series
2. KakaoPage
3. NovelPia
4. Munpia
5. Joara

Metadata 기능은 후보의 일치율과 provider 우선순위를 기반으로 적용할 수 있으며, 호환되는 다른 provider 후보에서 누락된 표지·소개·태그 등의 필드를 보강할 수 있습니다.

외부 사이트의 DOM·로그인 정책은 프로젝트와 독립적으로 변경될 수 있습니다. provider 수집 동작은 항상 보장되는 API 계약이 아닙니다.

자세한 내용은 [Metadata Guide](docs/web-metadata.md)를 참고하십시오.

## 보안 및 공개 저장소 주의사항

다음 데이터는 저장소에 커밋하지 마십시오.

- 실제 `.env`
- `data/`
- 실제 TXT 라이브러리
- 계정/세션/가입 코드
- Metadata browser profile 또는 로그인 상태
- 실제 사용자 데이터, 로그, 수집 표지 캐시

공개 저장소의 `.gitignore`는 위 경로를 기본적으로 제외합니다. 과거 commit에 민감정보를 넣었다면 최신 commit에서 삭제하는 것만으로 충분하지 않으므로 Git history 자체를 정리해야 합니다.

보안 관련 운영 원칙은 [SECURITY.md](SECURITY.md) 및 [docs/security.md](docs/security.md)를 참고하십시오.

## 문서

공개 배포본에는 설치와 실제 운영에 필요한 문서만 포함합니다.

- [문서 인덱스](docs/README.md)
- [배포 가이드](docs/deployment-guide.md)
- [Reverse proxy / Tunnel](docs/proxy-tunnel-setup.md)
- [운영 체크리스트](docs/operations-checklist.md)
- [보안](docs/security.md)
- [Metadata](docs/web-metadata.md)
- [PWA / Offline](docs/pwa-offline.md)
- [성능 / Cache](docs/performance-cache.md)

## Repository / Demo

- **Project repository:** https://github.com/Yureon/Rebuild_txt_reader
- **Live demo:** https://yureon.github.io/txt-reader-demo/

데모 저장소와 실제 프로젝트 저장소는 분리되어 있습니다. 데모는 홍보/체험용 정적 mock 환경이며 실제 서버 배포를 대체하지 않습니다.

## 지원 정책

이 프로젝트는 개인 사용에서 출발한 오픈소스 프로젝트입니다.

장기 유지보수, 특정 환경 설치 지원, 기능 요청 구현, Issue/PR 응답 시간은 보장하지 않습니다. 재현 가능한 문제를 보고할 경우 민감정보를 제거한 뒤 버전, 재현 단계와 필요한 로그를 포함해 주십시오.

자세한 내용은 [SUPPORT.md](SUPPORT.md)를 참고하십시오.

## License

TXT Reader Multi 자체 코드는 **MIT License**로 배포됩니다. 자세한 내용은 [LICENSE](LICENSE)를 참고하십시오.

제3자 의존성은 각 구성요소의 원 라이선스를 유지합니다. 직접/간접 npm 의존성의 라이선스 정보는 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)와 [dependency-inventory-v769.json](dependency-inventory-v769.json)을 참고하십시오.

개발 과정에는 ChatGPT를 포함한 AI 도구가 광범위하게 사용되었습니다.
