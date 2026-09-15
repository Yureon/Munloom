# Security Guide

기준 버전: **v769**

## 비밀정보

다음 항목은 공개 저장소에 커밋하지 마십시오.

- `.env`
- `data/`
- 계정/세션/가입 코드
- Metadata browser profile
- 실제 사용자 데이터
- 실제 TXT library
- 수집된 private cache/log

프로젝트의 `.gitignore`는 일반적인 runtime 경로를 제외하지만, 운영자는 Git history까지 직접 확인해야 합니다.

## 계정

- Owner 비밀번호는 충분히 길고 고유한 값을 사용하십시오.
- `SESSION_STORE_SECRET`은 예측하기 어려운 긴 랜덤 문자열을 사용하십시오.
- 여러 사용자가 있다면 필요한 library/metadata 권한만 부여하십시오.

## 네트워크

외부 공개 시 HTTPS를 사용하십시오. Reverse proxy 또는 Tunnel 뒤에 둘 경우 public client가 임의 proxy header를 위조할 수 없도록 실제 proxy peer만 신뢰해야 합니다.

관련 환경 변수:

```dotenv
DEPLOYMENT_MODE=direct
REQUIRE_STRICT_ORIGIN=1
TRUSTED_PROXY_CIDRS=127.0.0.0/8,::1/128,172.16.0.0/12
```

실제 환경에 맞지 않는 광범위한 trusted proxy 설정을 사용하지 마십시오.

## 파일 시스템

- 읽기만 필요하면 library mount를 `ro`로 유지하십시오.
- 이동/삭제 기능을 사용할 경우에만 `rw`를 사용하십시오.
- `data/`와 library를 웹서버의 일반 static root로 노출하지 마십시오.

## Metadata login profile

Playwright profile에는 로그인 상태가 들어갈 수 있으므로 일반 cache보다 민감하게 취급해야 합니다.

```text
data/metadata-browser-profiles/
```

이 디렉터리는 백업·권한·공개 여부를 별도로 관리하십시오.

## 공개 Issue

보안 문제를 보고할 때 실제 비밀번호, token, session 값, 개인 데이터, library 경로가 포함된 로그를 공개 Issue에 첨부하지 마십시오.

추가 지원 정책은 루트 [SECURITY.md](../SECURITY.md)를 참고하십시오.
