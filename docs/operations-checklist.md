# Operations Checklist

기준 버전: **v769**

## 최초 배포

- [ ] `.env.example`에서 `.env` 생성
- [ ] Owner ID/비밀번호 변경
- [ ] `SESSION_STORE_SECRET`을 긴 랜덤 값으로 설정
- [ ] `data/` 생성 및 컨테이너 쓰기 권한 확인
- [ ] `LIBRARY_PATH`가 실제 TXT 경로를 가리키는지 확인
- [ ] 필요하지 않으면 `LIBRARY_MOUNT_MODE=ro` 유지
- [ ] `URL` / `APP_ORIGIN` 설정 확인
- [ ] `docker compose up -d --build`
- [ ] `/healthz` 응답 확인
- [ ] Owner 로그인 확인

## 서재

- [ ] 카드형/트리형/탐색기형 목록이 정상 로드되는지 확인
- [ ] 최근/즐겨찾기/검색/필터 동작 확인
- [ ] 다중 회차 작품의 회차 탐색 확인
- [ ] 대규모 라이브러리 첫 진입 시 장시간 100% CPU가 지속되지 않는지 관찰

## Reader

- [ ] 작품 열기와 이어보기 확인
- [ ] 글자 크기/행간/테마 저장 확인
- [ ] 진행률/북마크 복원 확인
- [ ] 이전/다음 화 이동 확인
- [ ] 모바일 back/PWA 재진입 확인

## Metadata

- [ ] 필요한 provider만 활성화
- [ ] Playwright 기반 로그인 상태 확인
- [ ] 후보 제목/작가/표지/소개가 정상인지 샘플 작품으로 확인
- [ ] 자동 적용 threshold와 provider 우선순위 확인
- [ ] 대량 수집 시 queue/CPU 사용량 관찰

## 보안/백업

- [ ] `.env`, `data/`, browser profile이 외부에 노출되지 않는지 확인
- [ ] HTTPS reverse proxy/Tunnel 사용 시 origin/proxy 설정 확인
- [ ] `data/` 정기 백업
- [ ] 실제 TXT library도 별도 백업 정책 유지

## 장애 발생 시

1. `/healthz` 확인
2. `docker compose logs --tail=200 txt_reader` 확인
3. 디스크 여유 공간과 `data/` 쓰기 권한 확인
4. library mount 연결 상태 확인
5. SMB/NAS 사용 시 호스트에서 직접 stat/read 가능한지 확인
6. Metadata 문제면 provider 로그인 상태와 Chromium 실행 여부 확인
