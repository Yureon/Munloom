# 사이트 언어팩 묶음 / Site Language Pack Bundle

이 폴더의 `*.json` 파일은 txt_reader_multi의 **읽기 전용 번들 언어팩 리소스**입니다. 런타임에서 수정하지 않으며, 사용자 편집본은 `data/site-languages/`에 별도로 저장됩니다.

기본 번들 경로:

```text
./server/resources/language-packs
```

컨테이너 내부에서는 `/app/server/resources/language-packs`이며 `server/`와 함께 배포됩니다.

## 설치

프로젝트 루트에서 다음을 실행합니다.

```bash
sh tools/install_site_language_packs.sh
```

기본 복사 위치:

```text
./data/site-languages
```

컨테이너 내부 기준:

```text
/app/data/site-languages
```

## 포함 언어

- Arabic (`ar`)
- Czech (`cs`)
- German (`de`)
- Greek (`el`)
- Spanish (`es`)
- French (`fr`)
- Hindi (`hi`)
- Indonesian (`id`)
- Italian (`it`)
- Japanese (`ja`)
- Malay (`ms`)
- Dutch (`nl`)
- Polish (`pl`)
- Portuguese Brazil (`pt-br`)
- Romanian (`ro`)
- Russian (`ru`)
- Swedish (`sv`)
- Thai (`th`)
- Turkish (`tr`)
- Ukrainian (`uk`)
- Vietnamese (`vi`)
- Chinese Simplified (`zh-cn`)
- Chinese Traditional (`zh-tw`)

## 품질 기준

- 관리자/리더/검색/설정의 핵심 UI 레이블 위주로 번역했습니다.
- v755에서 기본 제공 23개 언어팩 모두에 환경설정·리더·계정·수동 메타데이터·중복 판본·휴지통 등 고빈도 UI 문구 23개를 추가했습니다.
- 모든 문구를 완전 번역한 것은 아닙니다.
- 누락된 문구는 앱의 기본 영어 fallback으로 표시됩니다.
- 운영 전 원어민 검수를 권장합니다.

## 편집

관리자 페이지의 `언어팩` 탭에서 각 언어팩을 편집할 수 있습니다.
