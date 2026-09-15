# Performance / Cache

TXT Reader Multi는 많은 TXT 파일과 대용량 단일 파일을 다루기 위해 여러 단계의 cache와 제한된 concurrency를 사용합니다.

## Library

대규모 library에서는 전체 파일을 매 요청마다 다시 처리하지 않도록 catalog/signature/fingerprint cache를 사용합니다.

주요 환경변수는 `.env.example`의 다음 그룹에 있습니다.

- `LIBRARY_*`
- `SEARCH_*`
- `DISK_CACHE_*`

스토리지가 느린 HDD/SMB라면 concurrency를 무조건 높이지 않는 것이 좋습니다.

## Content

대용량 TXT는 worker와 disk cache를 이용하며 일정 크기 이상에서는 normalized content cache를 사용할 수 있습니다.

주요 설정:

```dotenv
MAX_TEXT_FILE_BYTES=104857600
CONTENT_DISK_CACHE_MIN_BYTES=1048576
CONTENT_WORKER_QUEUE_MAX=8
CONTENT_WORKER_POOL_SIZE=0
```

## Metadata

Metadata 수집은 외부 사이트와 Chromium 사용 비용이 있으므로 기본 queue concurrency가 보수적으로 설정되어 있습니다.

```dotenv
METADATA_QUEUE_CONCURRENCY=1
METADATA_QUEUE_MAX=2000
METADATA_REQUEST_INTERVAL_MS=3000
```

## 운영 시 확인할 것

- 첫 library scan과 warm 상태의 차이를 구분하십시오.
- SMB가 끊겼을 때 반복 요청을 무한 재시도하지 않는지 확인하십시오.
- disk cache가 저장소를 가득 채우지 않도록 free space를 관찰하십시오.
- 성능 문제를 해결하려고 concurrency를 크게 올리면 HDD/SMB에서는 오히려 지연이 커질 수 있습니다.
