import type { Companion } from "@/services/regionScore";

/**
 * 구성원 8유형 "불가" 판정 — Claude AI 판정(2026-12-23), 실측·공식 확인 아님.
 * 불가가 나올 만한 관광지 582곳(트레킹·스키·바다·골프·다이빙·번지·패러글라이딩·술집 등)을 검토해
 * 운영 조건상 그 유형이 참여할 수 없는 근거가 뚜렷한 곳만 넣었다. 나머지는 판정 없음(미확인)으로 두며 후보에서 빼지 않는다.
 * 영유아 = 만 0~2세, 아이 = 만 3~12세(memberCompanions 기준).
 */
export const COMPANION_BLOCKS: Readonly<Record<string, { block: readonly Companion[]; basis: string }>> = {
  // 스쿠버다이빙 전용(다이빙 교육·투어): 영유아 참여 불가
  "cyp-paphos-12": { block: ["영유아"], basis: "난파선 스쿠버다이빙" },
  "egy-hurghada-8": { block: ["영유아"], basis: "스쿠버다이빙" },
  "mal-perhentian-6": { block: ["영유아"], basis: "스쿠버다이빙" },
  "tha-kohlanta-7": { block: ["영유아"], basis: "스쿠버다이빙" },
  "ind-rajaampat-3": { block: ["영유아"], basis: "스쿠버다이빙" },
  "ind-rajaampat-4": { block: ["영유아"], basis: "스쿠버다이빙" },
  "jor-aqaba-8": { block: ["영유아"], basis: "난파선 스쿠버다이빙" },
  "phi-coron-9": { block: ["영유아"], basis: "난파선 스쿠버다이빙" },
  "nor-rota-7": { block: ["영유아"], basis: "스쿠버다이빙" },
  "mal-mal-x9": { block: ["영유아"], basis: "스쿠버다이빙 포인트" },
  "pal-koror-x18": { block: ["영유아"], basis: "난파선 스쿠버다이빙" },
  "tha-kohtao-7": { block: ["영유아"], basis: "오픈워터 다이빙 자격 과정" },
  "uni-bigisland-3": { block: ["영유아"], basis: "야간 바다 스노클링" },
  // 번지점프·패러글라이딩: 나이·체중 제한
  "new-queenstown-1091": { block: ["영유아"], basis: "번지점프" },
  "sou-gardenroute-3": { block: ["영유아", "아이"], basis: "번지점프(높이 216m)" },
  "nep-pokhara-4": { block: ["영유아"], basis: "탠덤 패러글라이딩" },
  "tur-fethiye-2": { block: ["영유아"], basis: "탠덤 패러글라이딩" },
  "fra-annecy-8": { block: ["영유아"], basis: "탠덤 패러글라이딩" },
  "fra-chamonix-11": { block: ["영유아"], basis: "탠덤 패러글라이딩" },
  "tur-pamukkale-tc1": { block: ["영유아"], basis: "탠덤 패러글라이딩" },
  // 장거리·고산·쇠사슬 구간 산행: 영유아 동반 불가 수준
  "ind-mataram-213": { block: ["영유아"], basis: "여러 날 화산 정상 산행" },
  "uni-yosemite-5": { block: ["영유아"], basis: "쇠줄 구간 장거리 산행(허가제)" },
  "uni-zion-2": { block: ["영유아"], basis: "쇠사슬 절벽 구간 산행(허가제)" },
  "nor-bergen-10": { block: ["영유아"], basis: "왕복 10시간 이상 산행" },
  "per-cusco-8": { block: ["영유아"], basis: "해발 5,000m 고산 산행" },
  "per-cusco-tc3": { block: ["영유아", "아이"], basis: "가파른 계단 산행, 연령 제한 운영" },
  "gua-antigua-6": { block: ["영유아"], basis: "1박 화산 산행" },
  "spa-mlaga-x2": { block: ["영유아"], basis: "절벽 잔도, 연령 제한 운영" },
  "uni-kauai-10": { block: ["영유아"], basis: "장거리 해안 절벽 산행(허가제)" },
  "chi-torresdelpaine-9": { block: ["영유아"], basis: "여러 날 트레킹" },
};
