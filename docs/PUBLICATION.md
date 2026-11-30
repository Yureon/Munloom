# GitHub 공개 및 후원 준비

## 현재 상태

설치 가능한 소스 배포판입니다. 최신 소스의 통합 CI 결과는 별도로 확인해야 하며 정식 재배포 승인을 의미하지 않습니다. 프로젝트 자체 라이선스는 BSD Zero Clause License (0BSD)으로 결정했습니다. 제3자 권리 및 고지 검토는 미완료입니다. 실제 GitHub 저장소, CI 실행 결과, 이미지 digest, 후원 계정, 화면 캡처 및 보안 감사는 아직 확정되지 않았습니다.

1. **라이선스:** 직접 작성/제공한 소스의 권리 및 제3자 코드·폰트·이미지·번역·압축 자산의 재배포 권한과 고지 의무를 확인합니다. [LICENSE.md](../LICENSE.md) 및 [NOTICE.md](../NOTICE.md)는 반영했습니다. 실제 권리자 표기, 제3자 고지 목록 및 재배포 권한 검토를 완료합니다. 소스 공개가 자동으로 오픈소스 라이선스 부여를 의미하지 않습니다.
2. **공개 범위:** 전체본은 과거 비공개 운영 기록을 포함하므로 업로드하지 않습니다. 별도 `github_candidate` ZIP을 새 비공개 저장소의 초기 후보로 사용하고 민감정보 및 라이선스를 먼저 확인합니다. `python3 tools/scan-publication.py <ZIP>`은 경로와 규칙만 반환하는 예비 검사입니다. 실제 내용, 압축/바이너리 자산, 과거 Git 이력은 수동 검토합니다.
3. **CI:** GitHub Actions의 Release qualification을 실행합니다. Ubuntu amd64에서 실제 Docker로 배포본 설치, 로그인(Owner 및 일반 사용자), 테스트 소설, 데이터 보존, 전체 현행 릴리스 회귀 검사 포함 동일 버전 업데이트를 수행하도록 구성했습니다. 통과 결과가 나오기 전에는 성공 배지나 검증 완료 문구를 표시하지 않습니다. 이전 버전 직접 마이그레이션/모바일 장치/ARM64는 별도 확인합니다.
4. **이미지:** 기본 브랜치에 대해 `image-release` 환경을 설정하고 필요 시 승인자를 지정합니다. 라이선스/개인정보/재배포 확인 후 Publish qualified image 워크플로를 수동 실행하고 reviewed를 선택합니다. 검증된 동일 이미지에 `sha-<commit>` 태그를 붙여 GHCR에 푸시합니다. 패키지 공개 범위와 접근 권한은 저장소 관리자가 확인합니다. 게시 결과 digest를 사용합니다. `latest` 자동 게시 없음. 최초 amd64만 대상입니다. 이미지와 일치하는 소스 배포 ZIP도 함께 공개합니다.
5. **문서/지원:** 실제 장치 스크린샷(개인 소설·사용자명 제거), 실제 테스트 결과, 지원 범위, 취약점 비공개 신고 설정을 확정합니다. GitHub issue 템플릿 및 SECURITY.md를 검토합니다.
6. **후원:** 실제 후원 계정 및 수령 방법, 지원 약속 범위를 정한 뒤 `.github/FUNDING.yml`에 실제 계정만 추가합니다. 후원 링크나 액수를 임의로 지정하지 않습니다.

## 로컬 검증과 패키지

개인판 전체 개발본의 깨끗한 트리에서 (Node 24, npm, 네트워크 필요; 공개판 필터링 후 실제 프런트엔드 재컴파일):

```bash
python3 tools/package-distributions.py --output /tmp/releases --github-candidate
python3 tools/scan-publication.py /tmp/releases/txt_reader_v1222_github_candidate.zip
```

실제 설치/업데이트 통합 검사는 **빈 Docker 환경의 폐기 가능한 VM 또는 GitHub 러너에서만** 실행합니다. `TXT_READER_DISPOSABLE_CI=1` 및 root 권한이 필요하며 운영 서버에서 실행하면 안 됩니다.

CI는 프로젝트에 이미 존재하던 Node/빌드/회귀 계약을 따릅니다. GitHub Actions의 checkout 7.0.1, setup-node 7.0.0 및 upload-artifact 7.0.1은 공식 릴리스의 전체 커밋 SHA로 고정했습니다. 현재 소스에 대한 새 GitHub-hosted runner 실행 검증은 남아 있습니다. [GHCR 이미지 게시 공식 가이드](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images).

## 제3자 권리 공개 차단 상태

[제3자 고지 목록](../THIRD-PARTY-NOTICES.md)과 `third-party/review-status.json`에 검토 근거 및 차단 사유를 기록했습니다. 공개 후보는 **비공개 검토용**이며, 사이트별 기본 프리셋과 확장 프로그램 및 캡처 fixture는 공개판에서 제외했습니다. 사용자 정의 provider는 유지합니다. 나머지 자산 출처와 LGPL 및 이미지 대응 소스 의무는 해결해야 합니다. 이미지 게시 워크플로는 현재 명시적으로 차단되어 있습니다. 검토 완료 후 근거를 첨부하고 게시 워크플로의 차단을 별도 변경으로 해제해야 합니다. 단순히 reviewed 입력만 선택해서는 게시되지 않습니다.

## 일반 배포와 의존성 갱신 후보 분리

일반 소스 설치·업데이트와 소스 패키징은 허용합니다. 현재 의존성을 다시 변경하는 QA 후보에는 `DEPENDENCY_REFRESH_PENDING` 보호 표시를 유지합니다. CI의 실제 기술 검증을 통과해도 `third-party/review-status.json`의 재배포 차단과 GHCR 게시 제한은 자동 해제되지 않습니다.

## Dependency refresh in private QA

The manual `dependency-refresh.yml` workflow runs only in a private repository on its default branch. It stages an actual npm refresh, performs full build/regression checks and tests the existing edition upgrading to the candidate, including persistent reading state and custom providers on the public edition. No registry publication or repository modification occurs. The resulting review ZIP retains its pending marker; normal packaging and installation remain blocked. See [dependency refresh](DEPENDENCY-REFRESH.md) (full and GitHub candidate archives). This does not replace manual license review or unlock `publish-image.yml`.
