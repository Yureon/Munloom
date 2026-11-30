# GitHub 공개 및 후원 준비

## 현재 상태

v1222(12.22.0)는 소스 설치·업데이트가 가능한 배포판입니다. 2026년 11월 30일 [GitHub Actions 실행 125621339185](https://github.com/Yureon/Rebuild_txt_reader/actions/runs/125621339185), `v1222` 브랜치 커밋 `cbfaea193a06f684835a926379fe3016c5f02540`에서 Linux AMD64 실제 Docker 신규 설치, 전체 회귀 192건, 업데이트 및 최종 헬스체크가 통과했습니다. 이후 문서 변경 커밋 자체의 CI 실행은 별도 확인합니다.

| 공개 대상 | 정책 |
|---|---|
| 소스 저장소 / 소스 ZIP | 조건부: 포함된 WASM의 정확한 원본 고지 확보 및 민감정보·Git 이력 검토 후 공개 |
| 소스 기반 설치·업데이트 | 허용 |
| Dockerfile·Compose·설치 스크립트 | 소스 배포 범위에 포함 |
| GHCR 사전 빌드 이미지 | 차단 유지 |

프로젝트 자체는 [0BSD](../LICENSE.md)이며 상업·비상업 이용을 허용합니다. 제3자 라이선스는 그대로 유지합니다. 기술적 CI 통과는 권리 승인과 별개입니다.

## 소스 공개 체크리스트

1. [제3자 고지](../THIRD-PARTY-NOTICES.md)와 [검토 상태](../third-party/review-status.json)를 기준으로 확인합니다. ChatGPT 제작 아이콘·번역의 출처는 관리자의 진술로 기록했습니다. Vendor의 MIT/BSD 고지를 유지하고 원본 패키지 재현 절차는 후속 추적 항목으로 관리합니다. [Rust/WASM 고지](../third-party/rust-wasm/README.md)의 정확한 원본 파일을 확보하고 필요한 추가 고지를 포함합니다.
2. GitHub용 소스 ZIP만 사용합니다. 개인 개발 전체본과 운영 배포본, 실제 `.env`, `data/`, 원본 소설, 토큰, 운영 기록은 업로드하지 않습니다. 사이트별 기본 metadata preset, adapter, 외부 캡처 fixture 및 확장 프로그램은 제외하고 사용자 정의 provider는 유지합니다.
3. `python3 tools/scan-publication.py <ZIP>`을 실행하고 표시된 경로, 압축·바이너리 자산 및 과거 Git 이력을 수동 확인합니다. 스캔 결과는 개인정보나 권리 승인 증명서가 아닙니다. 공개 전 관리자 확인을 마칩니다.
4. [Release qualification](../.github/workflows/ci.yml)의 최신 결과를 확인합니다. 실제 운영 데이터 마이그레이션, 모바일 기기 및 ARM64의 검증은 별개입니다.
5. 화면 캡처에서 개인 소설·사용자명을 제거하고 지원 범위와 [보안 정책](../SECURITY.md)을 확인합니다. 후원은 실제 계정과 수령 방법이 확정된 후 `.github/FUNDING.yml`에 실제 값만 추가합니다.

## 로컬 검증과 패키징

개인판 전체 개발본의 깨끗한 트리에서 (Node 24, npm, 네트워크 필요):

```bash
python3 tools/package-distributions.py --output /tmp/releases --github-candidate
python3 tools/scan-publication.py /tmp/releases/txt_reader_v1222_github_candidate.zip
```

공개판 필터링 후 실제 프런트엔드를 재컴파일합니다. 설치/업데이트 통합 검사는 빈 Docker 환경의 폐기 가능한 VM 또는 GitHub 러너에서만 실행합니다. `TXT_READER_DISPOSABLE_CI=1` 및 root 권한이 필요하며 운영 서버에서 실행하면 안 됩니다.

## 사전 빌드 이미지 공개 (별도 차단)

소스의 공개와 별개로 배포하려는 정확한 이미지 digest에서 Chromium/Chrome for Testing, FFmpeg, Debian, Node, Sharp/libvips 및 기타 런타임의 재배포 권리와 고지 및 대응 소스 제공 조건을 확인해야 합니다. `tools/collect-image-license-evidence.sh`를 사용해 실제 이미지의 근거를 수집합니다. 필요한 LGPL 조건 및 소스 접근 수단을 마련하고 실제 브라우저 바이너리의 배포 권리를 검토합니다.

모든 조건이 해결된 이후에만 별도 변경으로 [publish-image.yml](../.github/workflows/publish-image.yml)의 차단을 해제하고 기본 브랜치 및 `image-release` 환경을 설정합니다. 단순히 `reviewed`를 선택해서는 게시되지 않습니다. 실제 검증된 이미지에 `sha-<commit>` 태그를 붙이고 digest와 대응 소스 ZIP을 함께 공개합니다. 자동 `latest` 게시 없음. 최초 amd64만 대상입니다. [GHCR 공식 가이드](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images).

## 의존성 갱신 후보

일반 소스 설치·업데이트와 패키징은 허용하지만, 신규 의존성 변경 후보의 `DEPENDENCY_REFRESH_PENDING` 보호는 그대로 둡니다. 비공개 저장소 기본 브랜치의 수동 `dependency-refresh.yml`은 실제 갱신·회귀·설치·업데이트와 데이터 보존을 검증합니다. 결과 후보는 pending 표시를 유지하며 정상 설치 및 패키징은 제한됩니다. [의존성 갱신 절차](DEPENDENCY-REFRESH.md)를 참조하세요. 기술 검증 또는 소스 공개 상태가 GHCR 게시를 자동 허용하지 않습니다.
