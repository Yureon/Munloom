# 업데이트 및 운영

대상: 기존 표준 Compose 설치(`/opt/txt-reader`, 서비스 `txt_reader`). `install.sh`를 다시 실행하지 않습니다.

## 필수 준비

호스트 Node.js `>=24.22.1 <25` (node:sqlite 사용), npm, rsync, Docker Engine/Compose v2/Buildx, flock 및 GNU 기본 도구가 필요합니다. 최초 설치 스크립트는 호스트 Node/npm을 자동 설치하지 않습니다. `bash tools/check-update-host.sh`로 확인하고, Ubuntu/Debian OS 보조 도구 설치가 필요하면 `sudo bash tools/check-update-host.sh --install-apt`를 사용합니다. [Node.js 공식 다운로드](https://nodejs.org/en/download)에서 호환 버전을 준비하세요. 업데이트 전 실제 라이브러리 마운트, 디스크 여유, 사용자 지정 Compose 설정 및 백업을 점검합니다. SQLite 데이터는 로컬 데이터 볼륨에 둡니다.

```bash
cd /opt
unzip -o txt_reader_v1222_deploy.zip
cd /opt/txt-reader
set -o pipefail
bash tools/update.sh --deploy --regression --pretty
```

기존 `.env`와 `data/`는 배포본에 없으므로 보존됩니다. 단 `docker-compose.yml` 자체는 배포본에 있으므로 사용자 지정 마운트·네트워크 등이 있으면 별도 백업 후 변경 내용을 확인하세요. 다른 버전의 배포 폴더를 그대로 삭제하거나 소설 폴더를 이동하지 않습니다.

| 옵션 | 설명 |
| --- | --- |
| `--deploy` | 검증 후 기존 서비스 교체. 생략하면 빌드 검증만 수행 |
| `--regression` | 전체 현재 회귀 검사(188개). 생략 시 core 검사 |
| `--pretty` / `--plain` | 요약 진행 표시 / 전체 명령 출력 |
| `--sharp` / `--imagemagick` | 이미지 엔진 선택(기본 기존 설정 유지) |
| `--keep-failed-stage` | 안전한 범위의 실패 빌드 staging 보존 |

백업 기본 경로: `/opt/txt-reader-backups/`. 상세 `update.log`, 상태·회귀 결과 및 기존 설정·데이터 백업을 보존합니다. `tee`에 pretty 요약만 기록될 수 있으므로 실패 분석에는 상세 로그를 확인하세요. 명령 실패 및 검증 실패는 교체를 차단합니다. 교체 이후 헬스체크 실패 시 실제 컨테이너 상태 및 백업을 확인해야 합니다. 자동 데이터 다운그레이드는 보장하지 않습니다.

직접 v1167 → 현재 마이그레이션의 설계 계약은 유지하되 실제 원본 baseline에 대한 재검증이 필요합니다. `.pre-sqlite`, mutation journal, 최신 데이터 스냅샷을 보존하고 오래된 gzip을 임의 복원하지 마세요.

## 운영 명령

```bash
docker compose ps -a
docker compose logs --tail=100 txt_reader
curl --max-time 5 -sS http://127.0.0.1:3000/healthz
```

실제 공개 포트에 맞춰 수정합니다. 업데이트 이후 브라우저/PWA의 기존 탭은 새로고침합니다. 브라우저 캐시와 로컬 서재 데이터는 다르므로 문제 해결 과정에서 사이트 데이터를 일괄 삭제하지 마세요.
