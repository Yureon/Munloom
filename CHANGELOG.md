# 변경 이력

## v1222 / 12.22.0 (rebuild-v1222)

동일 버전 번호로 누적된 소스 개선을 기능별로 정리했습니다. 상세 개발 기록과 당시 검증 한계는 전체본의 `docs/v1222-*.md` 및 `docs/archive/`에 보존됩니다.

| 영역 | 주요 변경 |
| --- | --- |
| 리더 | 양면 페이지 경계의 스트리밍 인덱스, 정방향·역방향 경계 복원, 원문 좌표 및 삽화 배치 안정성 |
| 서버 | 서재 검색·선택·필터 재사용, 카드 응답 경량화, 백그라운드 작업 제어, 메타데이터 및 지문 저장 효율 |
| 로컬 | 카탈로그 변경 저널, 이미지·표지·메타데이터 공유 저장, 백업 및 복원 개선, 요청 취소와 저장 안정성 |
| UX | 이어 읽기 충돌 처리, 카드 배치, 상단바 설정의 서버/로컬 격리 |
| 일러스트본 | Owner 프리셋, 오프라인 동기화, 확장 인코딩/중첩 JSON/혼합 마커, 샘플 업로드, 일부 AVIF/ZIP64 지원 |
| 배포 | 오프라인 필수 모듈 누락 검사, 업데이트/설치 CLI, OverlayFS EXDEV 대응, 설치 헬스체크 진단 |
| 공개 준비 | Docker 런타임·마운트·BuildKit 사전 검사, digest 고정 이미지 설치, 업데이트 도구 검사, 실제 설치→업데이트 CI 구성, 승인형 GHCR 게시 |
| 라이선스 | PolyForm Noncommercial 1.0.0 적용, 소스 및 이미지 고지 추가; 제3자 권리 검토는 미완료 |
| 문서·패키지 | GitHub README, 설치·업데이트 가이드, 보고서 아카이브, 배포본과 전체본 분리 |

## 이전 릴리스

v1168–v1221의 루트 변경 보고서·업데이트 가이드는 전체본의 `docs/archive/root-reports/`에 원문 그대로 보존했습니다. 그 이전 기록은 기존 `docs/release-history.md` 및 버전별 개발 문서에 있습니다. 배포본은 운영에 필요한 현재 문서만 제공합니다.

### Third-party review (v1222, same application version)

- Add reproducible dependency and asset inventory, exact embedded vendor notice, and evidence collection tools.
- Preserve third-party licenses; block public image publication pending clearance.

### 0BSD / public edition

- Supersedes the earlier PolyForm policy for project-authored material with 0BSD.
- The public edition omits external metadata provider implementations and captured provider fixtures; private distribution retains them.
- Dependency refresh is a separate, unqualified migration.

### v1222 — dependency refresh integration (same application version)

- Integrate offline static dependency graph checking, including lazy illustrated import paths, into the asset sync build step.
- Verify cross-device bundle directory copies by SHA-256 before committing them.
- Preserve Express 4 query semantics and prevent duplicate error forwarding under Express 5; add synthetic regression and public edition HTTP fixture.
- Add isolated latest-stable dependency refresh, lock validation, qualification and packaging guard. Existing dependency versions are unchanged until network-enabled qualification.

### Public edition policy revision

- Exclude distributed site presets and extension, retain custom providers and generic server-side browser collection.

### Dependency refresh qualification bridge (v1222)

- Add private manual CI for actual npm resolution, full regression, real baseline-to-candidate update and notice evidence.
- Verify persistent reading state, custom providers in the public edition, deployed locks and installed package versions.
- Retain pending marker and block ordinary install/update/packaging; no dependency pins changed in this archive.
- Pin official GitHub Actions releases (checkout 7.0.1, setup-node 7.0.0, upload-artifact 7.0.1) by full commit SHA.
