# 업데이트 및 운영

대상: 기존 표준 Compose 설치(`/opt/munloom`, 서비스 `munloom`). `install.sh`를 다시 실행하지 않습니다. 현재 소스 배포판은 일반 업데이트를 지원합니다. 신규 의존성 갱신 후보의 보호 장치는 유지됩니다. 개인판/공개판을 서로 덮어쓰지 마세요.

## 필수 준비

호스트 Node.js `>=24.22.1 <25` (node:sqlite 사용), npm, rsync, Docker Engine/Compose v2/Buildx, flock 및 GNU 기본 도구가 필요합니다. 최초 설치 시 `--install-update-tools`를 지정하거나, Ubuntu/Debian에서 `sudo bash tools/check-update-host.sh --install-apt --install-node`를 사용하여 호환 Node/npm과 OS 보조 도구를 준비합니다. 호환 버전이 이미 있으면 유지합니다. `bash tools/check-update-host.sh`로 확인하세요. 업데이트 전 실제 라이브러리 마운트, 디스크 여유, 사용자 지정 Compose 설정 및 백업을 점검합니다. SQLite 데이터는 로컬 데이터 볼륨에 둡니다.

```bash
cd /opt
unzip -o munloom_v1222_deploy.zip
cd /opt/munloom
set -o pipefail
bash update.sh
```

기존 `.env`와 `data/`는 배포본에 없으므로 보존됩니다. 단 `docker-compose.yml` 자체는 배포본에 있으므로 사용자 지정 마운트·네트워크 등이 있으면 별도 백업 후 변경 내용을 확인하세요. 다른 버전의 배포 폴더를 그대로 삭제하거나 소설 폴더를 이동하지 않습니다.

## 모든 업데이트 인자

일반 운영에서는 **`bash update.sh` 하나면 충분합니다.** 아래 옵션은 진단·자동화·엔진 변경에만 사용합니다. 여러 옵션을 함께 지정할 수 있지만 `--sharp`와 `--imagemagick`은 동시에 사용할 수 없습니다.

| 인자 | 기본값/동작 | 사용 시 주의 |
| --- | --- | --- |
| 없음 | 전체 회귀 검사 + 빌드 + 데이터 백업 + 배포 + 헬스체크. 기존 이미지 엔진 유지 | 일반 업데이트 권장 |
| `--plain`, `--verbose` | 상세 로그 출력, 화면 전체 갱신 없음 | SSH 로그 수집·오류 분석. 같은 동작의 별칭 |
| `--pretty` | 진행 화면 요청 | 지원되는 TTY에서 전체 화면 갱신. 기본은 자동 선택; 비TTY에서는 실시간 ANSI 갱신 없음 |
| `--build-only` | 회귀 검사 및 이미지 빌드/검증 후 서비스 교체 생략 | 실제 `.env`와 검증된 `public/` 빌드 결과를 갱신합니다. 데이터 백업·서비스 정지·교체·배포 후 헬스체크는 수행하지 않으므로 완전 무변경 테스트가 아닙니다. |
| `--core` | 축소 회귀 검사 | 전체 회귀 검사를 대신하지 못합니다. 다른 배포 검사까지 모두 끄는 옵션은 아닙니다. 일반 배포에는 권장하지 않음 |
| `--sharp` | Sharp 빌드 포함 및 런타임 엔진 선택 | `MUNLOOM_INSTALL_SHARP=1`, `IMAGE_NATIVE_ENGINE=sharp`를 함께 설정 |
| `--imagemagick` | ImageMagick 선택, Sharp 빌드 제외 | `MUNLOOM_INSTALL_SHARP=0`, `IMAGE_NATIVE_ENGINE=imagemagick`를 함께 설정 |
| `--keep-failed-stage` | 조건을 충족한 실패 staging 디렉터리 보존 | 서비스 정지·교체 전 실패만 해당, 임시 .env 및 일부 빌드 비밀 입력 제거. 비공개로 보관; 재개 명령이 아님 |
| `--deploy` | 배포 활성화 | 루트 기본값과 동일한 호환 인자 |
| `--regression` | 전체 회귀 검사 | 루트 기본값과 동일한 호환 인자 |
| `-h`, `--help` | 사용법 출력 후 종료 | 빌드·배포하지 않음 |

`--build-only`/`--deploy`, `--core`/`--regression`, `--plain`/`--pretty`는 각각 마지막에 지정한 옵션이 우선합니다. 혼동을 줄이기 위해 상충하는 옵션은 함께 사용하지 않는 것이 좋습니다. `tools/update.sh`는 옛 자동화를 위한 래퍼이며 옵션 없이 실행하면 `--build-only --core`에 해당합니다. **루트 `update.sh`와 기본 동작이 다릅니다.**

### 사용 예시

```bash
# 일반 업데이트 (현재 엔진 유지)
bash update.sh
# 출력 전체를 보면서 문제 조사
bash update.sh --plain
# 실제 컨테이너 교체 없이 빌드 및 검증
bash update.sh --build-only
# Sharp로 전환하면서 일반 업데이트
bash update.sh --sharp
# ImageMagick으로 전환하면서 일반 업데이트
bash update.sh --imagemagick
# 실패한 빌드의 staging 확인 (교체 전 실패에 한함)
bash update.sh --plain --keep-failed-stage
```

호스트 환경 변수로 빌드 시간이나 백업 위치를 조정할 수 있습니다. 프로젝트 밖에 충분한 공간이 있는 경우에만 별도 백업 디렉터리를 지정합니다.

```bash
MUNLOOM_BUILD_TIMEOUT_SECONDS=14400 bash update.sh
MUNLOOM_BACKUP_DIR=/mnt/local-backups/munloom bash update.sh
```

첫 번째 값은 빌드 제한 시간을 4시간으로 조정합니다(단계별 제한, 60~86400초). 두 번째 경로는 미리 안전하게 준비한 별도 백업 저장소의 예시입니다. 앱 `.env`에 설정하는 변수가 아닌 실행 셸 환경 변수입니다. [설정 레퍼런스](environment.md#7-호스트-전용-스크립트-변수)를 참조하세요.

## 단계별 진행과 결과 확인

| 단계 | 실제 동작 |
| --- | --- |
| 준비 및 환경 마이그레이션 | 업데이트 잠금, 백업 경로 생성, 기존 `.env` 보관, 표준 Compose 입력 검사 |
| 빌드·검증 | 격리 staging에 npm 의존성·Rust/WASM·프런트엔드 생성, 선택된 회귀 검사 및 런타임 이미지 검증 |
| 산출물 반영 | 검증한 빌드 결과를 프로젝트에 동기화 |
| 데이터 백업 (배포 시) | 기존 서비스 정지 후 `data/`를 일관되게 복사 |
| 설정·컨테이너 교체 | 마이그레이션된 `.env` 반영, 새로 검증한 이미지로 서비스 재생성 |
| 헬스체크 | 컨테이너 내부 HTTP와 패키지 빌드 확인, 최종 이미지 ID 확인 |

백업 기본 경로는 `/opt/munloom-backups/<날짜-시간-PID>/`입니다. 일반적으로 다음 파일을 확인합니다(실행 단계에 따라 아직 없을 수 있음).

| 파일 | 내용 |
| --- | --- |
| `update.log` | 전체 상세 출력 |
| `status.tsv` | 마지막 단계 및 running / success / failed:코드 |
| `regression-progress.json` | 회귀 검사 진행 및 통과 결과 |
| `image-fixture-progress.tsv` | 해당 이미지 fixture 실행 기록 |
| `.env` | 업데이트 전 환경설정 (비밀값 포함) |
| `data/` | 배포 전 정지된 서비스의 서버 데이터 사본 |
| `image-tag` | 이전 이미지가 있을 경우 생성한 롤백용 태그 (별도 내보내기 이미지 파일 아님) |

배포 성공은 `DEPLOY_OK`, 빌드 전용 성공은 `BUILD_OK`와 `status.tsv`의 `done / success`, 종료코드 0을 함께 확인합니다. 헬스체크 응답이 정상이어도 스크립트가 중간 종료됐다면 마지막 성공 처리는 완료되지 않았을 수 있습니다. `/healthz`의 `packageBuild`, `activeBuild`, `pendingBuild`는 패키지 및 활성 자산 상태를 구분합니다. 필요하면 Owner 화면의 릴리스 활성화 상태를 확인하고 브라우저/PWA를 새로고침합니다.

빌드·검증 실패는 교체를 차단합니다. 정지 이후 교체 전 실패하면 기존 서비스 재시작을 시도하지만 자동 복구를 보장하지 않습니다. 교체 이후 실패 시 새 컨테이너가 데이터를 기록했을 수 있습니다. 현재 상태를 먼저 보존하고 필요한 경우 동일 시점의 데이터와 환경설정을 함께 복원해야 합니다. 이미지만 임의로 되돌리거나 이전 gzip으로 최신 SQLite 데이터를 덮어쓰지 마세요.

직접 v1167 → 현재 마이그레이션의 설계 계약은 유지하되 실제 원본 baseline에 대한 재검증이 필요합니다. `.pre-sqlite`, mutation journal, 최신 데이터 스냅샷을 보존하고 오래된 gzip을 임의 복원하지 마세요.

## 운영 명령

```bash
docker compose ps -a
docker compose logs --tail=100 munloom
curl --max-time 5 -sS http://127.0.0.1:3000/healthz
```

실제 공개 포트에 맞춰 수정합니다. 업데이트 이후 브라우저/PWA의 기존 탭은 새로고침합니다. 브라우저 캐시와 로컬 서재 데이터는 다르므로 문제 해결 과정에서 사이트 데이터를 일괄 삭제하지 마세요.

### 환경설정 언어 및 고급 기본값

`install.sh --lang en`은 `.env.example.en`, `--lang ko`는 `.env.example`을 사용합니다. 업데이트는 기존 파일의 언어 표시를 자동 인식합니다. 고급 기본값은 주석 처리되어 필요한 경우에만 활성화합니다. 기존 사용자 설정은 자동 삭제하지 않습니다. 표준 Compose에서만 `node tools/migrate_env.js --prune-defaults --check`로 정리 대상을 확인한 뒤, 원할 때 `node tools/migrate_env.js --prune-defaults --apply`로 백업 후 적용하세요. 사용자 정의 Compose 및 셸 환경 덮어쓰기는 먼저 검토하세요.

## Munloom 운영 식별자 및 기존 서버 전환

신규 설치: ZIP의 `munloom/`을 `/opt/munloom/`에 풀고 `bash install.sh`를 실행합니다. 기존 TXT Reader 서버는 일반 덮어쓰기 대신 `bash migrate.sh`의 사전 점검과 `bash migrate.sh --apply`를 사용합니다. 자세한 절차와 실패 시 복구 방법은 [마이그레이션 가이드](MIGRATE-MUNLOOM.md)를 참조하세요. 기존 IndexedDB, localStorage, 쿠키, 라이브러리 표식/휴지통 및 백업 포맷은 데이터 호환성을 위해 유지합니다.
