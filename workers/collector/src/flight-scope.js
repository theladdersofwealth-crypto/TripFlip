// 무료 플랜 호출당 50회 외부 요청 한도 안에서 전 세계 인기 30개 직항 노선을 5개 슬롯(30시간 주기)으로 균등 회전 수집한다.
// 회차당: 전체(world) 6개월 + 회전 6노선 × 6개월 = 42회 (+ 일일 환율 최대 1회 = 최대 43회 ≤ 50).
const BASE_MONTHS = 6;
const ROTATE_PER_RUN = 6;

export const PILOT_DESTINATIONS = Object.freeze({
  HKG: "홍콩", KIX: "오사카", DAD: "다낭", CXR: "나트랑", PQC: "푸꾸옥",
});

export const PRIORITY_ROUTES = Object.freeze([
  // 슬롯 0: 동북아 핵심
  ["KIX", "오사카"], ["TYO", "도쿄"], ["FUK", "후쿠오카"], ["CTS", "삿포로"], ["OKA", "오키나와"], ["TPE", "타이베이"],
  // 슬롯 1: 중화권·베트남
  ["HKG", "홍콩"], ["DAD", "다낭"], ["CXR", "나트랑"], ["PQC", "푸꾸옥"], ["HAN", "하노이"], ["SGN", "호찌민"],
  // 슬롯 2: 동남아 핵심
  ["BKK", "방콕"], ["HKT", "푸껫"], ["CNX", "치앙마이"], ["CEB", "세부"], ["DPS", "발리"], ["SIN", "싱가포르"],
  // 슬롯 3: 말레이시아·대양주·미주
  ["KUL", "쿠알라룸푸르"], ["BKI", "코타키나발루"], ["GUM", "괌"], ["SPN", "사이판"], ["HNL", "호놀룰루"], ["SYD", "시드니"],
  // 슬롯 4: 유럽 핵심 직항
  ["PRG", "프라하"], ["BUD", "부다페스트"], ["FRA", "프랑크푸르트"], ["CDG", "파리"], ["FCO", "로마"], ["BCN", "바르셀로나"],
]);

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

function departureMonths(now, count) {
  return Array.from({ length: count }, (_, i) => new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1),
  ).toISOString().slice(0, 7));
}

export function flightCollectionScope(now) {
  const worldMonths = departureMonths(now, BASE_MONTHS);
  const slotCount = Math.ceil(PRIORITY_ROUTES.length / ROTATE_PER_RUN);
  const slot = Math.floor(+now / SIX_HOURS_MS) % slotCount;
  const slice = PRIORITY_ROUTES.slice(slot * ROTATE_PER_RUN, (slot + 1) * ROTATE_PER_RUN);
  const routes = slice.map(([airport, name]) => ({
    airport, name, months: worldMonths,
  }));
  return { worldMonths, routes, slot, slotCount };
}
