#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const TIER1_KEYS = Object.freeze([
  "한국어",
  "영어",
  "시스템 기본",
  "사이트 언어",
  "현재: 시스템 기본 · 한국어",
  "현재: 시스템 기본 · 영어",
  "소설 목록",
  "소설 목록 닫기",
  "검색...",
  "모두 펼치기",
  "모두 접기",
  "보통",
  "소설을 선택하세요",
  "소설 내용 검색",
  "북마크",
  "읽을 작품을 선택하세요",
  "서재 열기",
  "중단",
  "환경설정",
  "환경설정 화면 열기",
  "리더 환경설정",
  "리더 설정",
  "읽기 화면",
  "조작 · 표시",
  "데이터 · 계정",
  "개발자",
  "고급",
  "진단 · 복구",
  "개발자 디버그 열기",
  "← 서재",
  "설정",
  "설정 닫기",
  "일반",
  "뷰어",
  "기능",
  "앱 모양",
  "테마 색상",
  "색 조합 변경",
  "작게",
  "크게",
  "UI 전환 속도",
  "데이터 · 고급",
  "관리",
  "기기 관리",
  "기기 관리 열기",
  "독서 데이터",
  "독서 데이터 관리",
  "사용자 CSS",
  "CSS 수정",
  "백업 · 복원",
  "설정 내보내기",
  "설정 가져오기",
  "설정 초기화",
  "화면 설정 초기화",
  "조작 설정 초기화",
  "기기 · 동기화 초기화",
  "공유 설정만 초기화",
  "이 기기 설정만 초기화",
  "전체 설정 초기화",
  "계정 비밀번호",
  "비밀번호 변경",
  "비밀번호 변경 열기",
  "로그아웃",
  "단축키",
  "단축키 설정",
  "뷰어 미리보기",
  "글꼴",
  "글자 크기",
  "행간",
  "여백",
  "색상",
  "밝기",
  "배경",
  "글자",
  "전체검색",
  "캐시",
  "네트워크",
  "새로고침",
  "검색",
  "테마",
  "현재 작품",
  "검색 결과",
  "현재",
  "사용자 정의 언어",
  "언어 이름",
  "언어 코드",
  "언어 저장",
  "저장 후 사용",
  "사용자 관리",
  "가입코드",
  "감사 로그",
  "언어팩",
  "메타데이터 설정",
  "파일 정리",
  "운영 상태",
  "사용자 생성",
  "사용자 목록",
  "사용자 편집",
  "라이브러리 권한",
  "접근 없음",
  "전체 허용",
  "선택 폴더",
  "중복 정리",
  "라이브러리 정리",
  "라이브러리 구조 변환",
  "변환 미리보기",
  "변환 스크립트 다운로드",
  "정리 후보",
  "판정 미리보기",
  "정리 스크립트 다운로드",
  "공급자 새로고침",
  "설정 저장",
  "연결 진단",
  "검색 우선순위",
  "자동 적용 기준",
  "수집 완료 후 쿨타임 기준(초)",
  "검색 결과 수",
  "한국어에서만 메타데이터 공급자를 사용할 수 있습니다.",
  "사용 가능한 메타데이터 공급자가 없습니다.",
  "현재 사이트 언어에서는 한국어 메타데이터 공급자를 비활성화했습니다."
]);
const EXPANSION_KEYS = Object.freeze([
  '현재: 시스템 기본 · 한국어','현재: 시스템 기본 · 영어','소설 목록 닫기','읽을 작품을 선택하세요','서재 열기','중단',
  '환경설정 화면 열기','리더 설정','개발자','고급','진단 · 복구','개발자 디버그 열기','← 서재','설정 닫기','앱 모양',
  '색 조합 변경','UI 전환 속도','데이터 · 고급','백업 · 복원','계정 비밀번호','단축키 설정','뷰어 미리보기'
]);

const packsDir = path.join(root, 'server', 'resources', 'language-packs');
const files = fs.readdirSync(packsDir).filter(name => name.endsWith('.json')).sort();
assert.equal(files.length, 23, 'v761 expects 23 bundled language packs');
const coverage = {};
for (const file of files) {
  const pack = JSON.parse(fs.readFileSync(path.join(packsDir, file), 'utf8'));
  const map = pack.map || {};
  const missing = TIER1_KEYS.filter(key => !String(map[key] || '').trim());
  assert.deepEqual(missing, [], `${file} missing Tier-1 keys: ${missing.join(', ')}`);
  for (const key of EXPANSION_KEYS) {
    assert(String(map[key] || '').trim(), `${file} missing v761 expansion key: ${key}`);
    assert.notEqual(String(map[key]).trim(), key, `${file} must not fall back to Korean for ${key}`);
  }
  coverage[file] = { tier1:TIER1_KEYS.length, total:Object.keys(map).length };
  assert(Object.keys(map).length >= 156, `${file} language pack unexpectedly sparse after v761 expansion`);
}

const runtimeRel = 'public/scripts/rebuild/features/settings/site-language-runtime.mjs';
const runtimeSource = fs.readFileSync(path.join(root, runtimeRel), 'utf8');
assert(runtimeSource.includes("v761-site-language-observer-optimization-pass"), 'v761 observer marker missing');
assert(runtimeSource.includes("if (lang === 'ko')"), 'Korean observer shutdown contract missing');
assert(runtimeSource.includes("if (lang !== 'ko' || lastAppliedLanguage !== 'ko') translateDocument(lang);"), 'initial Korean full-document translation bypass missing');
assert(runtimeSource.includes('hasQueuedAncestor(root, rootSet)'), 'ancestor-set root compaction missing');
assert(!runtimeSource.includes('roots.some(parent => parent !== root && parent.contains(root))'), 'quadratic root containment scan must be removed');

let created = 0;
let observed = 0;
let disconnected = 0;
class FakeMutationObserver {
  constructor() { created += 1; }
  observe() { observed += 1; }
  disconnect() { disconnected += 1; }
  takeRecords() { return []; }
}
globalThis.MutationObserver = FakeMutationObserver;
globalThis.window = { cancelAnimationFrame() {}, requestAnimationFrame() { return 1; } };
globalThis.document = { body:{}, documentElement:{ dataset:{} } };
Object.defineProperty(globalThis, 'navigator', { value:{ language:'ko-KR', languages:['ko-KR'] }, configurable:true });
globalThis.fetch = () => Promise.reject(new Error('expected offline fixture'));
const originalWarn = console.warn;
console.warn = () => {};
const runtimeUrl = pathToFileURL(path.join(root, runtimeRel)).href + `?v761=${Date.now()}`;
const runtime = await import(runtimeUrl);
const app = { state:{ prefs:{ siteLanguage:'ko' } } };
runtime.installSiteLanguageRuntime(app);
assert.equal(created, 0, 'Korean UI must not allocate a MutationObserver');
app.state.prefs.siteLanguage = 'en';
runtime.installSiteLanguageRuntime(app);
assert.equal(created, 1, 'non-Korean UI must allocate one MutationObserver');
assert.equal(observed, 1, 'non-Korean observer must observe document.body');
app.state.prefs.siteLanguage = 'ko';
runtime.installSiteLanguageRuntime(app);
assert.equal(disconnected, 1, 'switching back to Korean must disconnect the observer');

await new Promise(resolve => setTimeout(resolve, 0));
console.warn = originalWarn;
console.log(JSON.stringify({ pass:'v761-site-language-tier1-runtime-smoke-pass', packs:files.length, tier1Keys:TIER1_KEYS.length, expansionKeys:EXPANSION_KEYS.length, coverage, observer:{ created, observed, disconnected } }));
