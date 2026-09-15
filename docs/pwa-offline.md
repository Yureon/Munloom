# PWA / Offline

TXT Reader Multi는 설치 가능한 PWA shell과 Service Worker를 제공합니다.

## 기본 원칙

- 정적 app shell은 Service Worker cache를 사용할 수 있습니다.
- 실제 TXT 본문과 사용자 상태는 서버 데이터가 source of truth입니다.
- 네트워크가 없는 상태에서 모든 서버 기능을 완전히 대체하는 offline library가 아닙니다.

## 업데이트 후 화면이 오래된 경우

1. 브라우저에서 일반 새로고침
2. PWA를 완전히 종료 후 재실행
3. 계속 문제가 있으면 사이트 storage/Service Worker 상태 확인
4. 서버의 `public/version.json`과 현재 UI 버전 확인

## 모바일

PWA 설치 가능 여부와 UI는 브라우저별 정책에 영향을 받습니다. Android Chromium 계열과 Samsung Internet 등에서는 manifest, HTTPS, Service Worker 상태가 모두 정상이어야 설치 UI가 표시될 수 있습니다.

외부 배포는 HTTPS 사용을 권장합니다.
