// 잘못 매긴 등급 바로잡기(2026-12-26). 권역 안 S·A 장소의 위키백과 조회수 가운데값보다 1.5배 넘게 많이 보는데
// B·C로 남은 곳을 뽑아(wikiBoost.ts의 WIKI_VIEWS_K) 사람이 확인한 것만 올린다. 내림은 하지 않는다. 기준 docs/landmark-additions.md
import type { Grade } from "@/data/regionsV1";

export const GRADE_FIXES: Record<string, Grade> = {
  "chi-beijing-712": "A", // 천단
  "mac-macau-898": "A", // 성 바울 성당 유적
  "cze-prague-1259": "A", // 성 비투스 대성당
  "vie-hanoi-676": "A", // 호안끼엠 호수
  "vie-hanoi-678": "A", // 문묘
  "vie-hanoi-680": "A", // 호아로 수용소
  "vie-hochiminhcity-691": "A", // 전쟁 박물관
  "uni-dubai-1337": "A", // 셰이크 자이드 그랜드 모스크
  "egy-cairo-1367": "A", // 사카라 계단 피라미드
  "egy-luxor-574": "A", // 룩소르 신전
  "egy-luxor-575": "A", // 하트셉수트 장제전
  "jap-kyoto-16": "A", // 니조성
  "tai-taipei-850": "A", // 중정기념당
  "chi-xian-89": "A", // 대안탑
  "swi-lucerne-492": "A", // 필라투스
  "ger-munich-1017": "A", // 추크슈피체
  "uni-washington-5": "A", // 미국 국회의사당
  "uni-washington-7": "A", // 워싱턴 기념탑
  "vie-hanoi-679": "B", // 탕롱 황성
  "vie-hanoi-682": "B", // 성요셉 성당
  "uni-dubai-1343": "B", // 루브르 아부다비
  "jap-kyoto-20": "B", // 뵤도인
  "cze-prague-1265": "B", // 카를로비 바리
  "sri-colombo-1141": "B", // 로터스 타워
};

export function applyGradeFix<T extends { id: string; grade: Grade | null }>(p: T): T {
  const g = GRADE_FIXES[p.id];
  return g && p.grade ? { ...p, grade: g } : p;
}
