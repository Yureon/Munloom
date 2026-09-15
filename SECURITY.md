# Security policy

## Supported version

현재 공개 기준은 v769입니다. 별도의 장기 지원(LTS) 또는 과거 버전 보안 지원을 보장하지 않습니다.

## Reporting

보안 문제를 공개 Issue에 실제 자격 증명, 세션 값, 토큰, 개인 데이터와 함께 게시하지 마십시오.
저장소 소유자가 별도의 비공개 신고 채널을 설정했다면 해당 채널을 우선 사용하십시오.

이 프로젝트는 개인 오픈소스 프로젝트이므로 보안 신고에 대한 응답 시간, 수정 일정 또는 패치 제공을 보장하지 않습니다.

## Deployment responsibility

운영자는 다음을 직접 관리해야 합니다.

- 강한 Owner 비밀번호와 session secret
- HTTPS / reverse proxy / Tunnel 정책
- 실제 `.env` 비공개
- `data/`와 TXT library 접근 통제
- Metadata browser profile 및 로그인 상태 보호
- 정기 백업

