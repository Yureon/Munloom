# Metadata Guide

기준 버전: **v769**

## 기본 provider

1. Naver Series
2. KakaoPage
3. NovelPia
4. Munpia
5. Joara

외부 사이트의 DOM, 로그인 정책, 성인 인증 흐름은 프로젝트 외부에서 변경될 수 있으므로 provider 수집은 영구적으로 고정된 API 계약이 아닙니다.

## 동작 개요

Metadata 시스템은 작품별 후보를 수집하고 다음 정보를 관리합니다.

- 제목
- 작가
- 표지
- 소개
- 장르/태그
- provider와 remote ID
- 후보 일치율

자동 적용은 일치율과 provider 정책을 기반으로 하며 수동으로 입력한 Metadata는 자동 처리보다 우선 보호됩니다.

## 후보 제목 정규화

provider가 반환한 제목 가장자리의 판매/편성 표식은 후보 제목에서 정리될 수 있습니다.

예:

- `[독점]`
- `[단행본]`
- `(이용권)`

사용자가 직접 입력한 수동 Metadata는 같은 규칙으로 임의 변경하지 않습니다.

## 교차-provider 보강

주 후보에 일부 정보가 없고 다른 provider 후보가 충분히 호환되면 표지, 소개, 태그 같은 필드를 보강할 수 있습니다. 작품 정체성이 다른 후보를 섞지 않도록 제목/작가 호환성 검사를 사용합니다.

## Playwright 로그인

일부 provider의 로그인/성인 콘텐츠 접근에는 Playwright browser profile이 필요할 수 있습니다.

관련 환경변수:

```dotenv
METADATA_PLAYWRIGHT_ENABLED=1
METADATA_PLAYWRIGHT_HEADLESS=1
METADATA_PLAYWRIGHT_TIMEOUT_MS=30000
METADATA_REQUEST_INTERVAL_MS=3000
METADATA_AUTO_APPLY_THRESHOLD=0.95
```

프로필은 `data/metadata-browser-profiles/`에 저장될 수 있으며 민감한 로그인 상태로 취급해야 합니다.

## 운영 팁

- 처음에는 소수 작품으로 결과 품질을 확인하십시오.
- 자동 적용 threshold를 낮추기 전에 후보 품질을 충분히 확인하십시오.
- 대량 수집 중 CPU/RAM이 과도하면 queue/concurrency와 provider cooldown을 조정하십시오.
- 외부 사이트 구조가 바뀐 경우 잘못된 제목/작가/표지가 들어오는지 먼저 확인하십시오.
