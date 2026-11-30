// 숙소 실측 목록(5곳 이상)이 없거나 이상치로 제외된 권역의 표준형 1박 가격 추정 → src/data/hotelEstimates.ts
// 실행: node --import tsx scripts/build-hotel-estimates.ts
//  - 나라 물가 = World Bank WDI PA.NUS.PPPC.RF 및 ICP 2021(미국=1)
//  - 국가 기준가 = Xotelo 수집 실측 국가 평균가(있을 때) 또는 k(273) × 나라 물가
//  - 권역 보정 = 국가 기준가 × (권역 1인당 실지출 주거비용 ÷ 국가 기준 주거비용)^0.85 (상식 범위 USD 20~600)
//  - 나라 물가가 없는 권역(쿠바·뉴칼레도니아·프랑스령 폴리네시아·쿡 제도)은 미확인으로 둔다.
import { writeFileSync } from "node:fs";
import { REGIONS_V1 } from "../src/data/regionsV1";
import { WORLD_REGIONS } from "../src/data/worldV1";
import { COUNTRY_PRICE_LEVEL, HOTEL_ESTIMATED } from "../src/data/worldPrices";
import { HOTELS } from "../src/data/worldHotels";
import { COLLECTOR_COUNTRY_HOTEL_ANCHOR, EXTRA_COUNTRY_PRICE_LEVEL, REGIONAL_HOUSING_USD } from "../src/data/regionalHousing";

const PILOT_TWIN_OF: Record<string, string> = { OS: "jap-osaka", NT: "vie-nhatrang", HK: "hon-hongkong", DN: "vie-danang", PQ: "vie-phuquoc" };
const PILOT_TWINS = new Set(Object.values(PILOT_TWIN_OF));
const ALL_KEYS = [
  ...REGIONS_V1.map((r) => ({ key: PILOT_TWIN_OF[r.id] ?? r.id, country: r.country })),
  ...WORLD_REGIONS.filter((r) => !PILOT_TWINS.has(r.id)).map((r) => ({ key: r.id, country: r.country })),
];

const K_XOTELO = 273;
const HOUSING_ELASTICITY = 0.85;
const level: Record<string, number> = { ...COUNTRY_PRICE_LEVEL, ...EXTRA_COUNTRY_PRICE_LEVEL };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** 정적 숙소 목록이 5곳 이상이고 이상치(HOTEL_ESTIMATED이면서 중간값 > $600)가 아닌 실측 권역 */
function hasValidStaticHotels(key: string): boolean {
  const valid = (HOTELS[key] ?? []).filter((h) => h[1] >= 4.5 && h[2] >= 300 && h[3] > 0 && h[4] >= h[3]);
  if (valid.length < 5) return false;
  const prices = valid.map((h) => (h[3] + h[4]) / 2).sort((a, b) => a - b);
  const mid = prices[Math.floor(prices.length / 2)];
  return !(HOTEL_ESTIMATED.has(key) && mid > 600);
}

const byCountry = new Map<string, string[]>();
for (const { key, country } of ALL_KEYS) {
  const list = byCountry.get(country) ?? [];
  list.push(key);
  byCountry.set(country, list);
}

const est: Record<string, number> = {};
const unknown: string[] = [];

for (const [country, keys] of byCountry) {
  const pli = level[country];
  if (pli == null) {
    unknown.push(...keys);
    continue;
  }
  const collectorAnchor = COLLECTOR_COUNTRY_HOTEL_ANCHOR[country];
  const hMedian = median(keys.map((k) => REGIONAL_HOUSING_USD[k]).filter((v): v is number => v != null));
  const anchorUsd = collectorAnchor ? collectorAnchor[0] : K_XOTELO * pli;
  const hRef = collectorAnchor ? collectorAnchor[1] : hMedian;

  for (const key of keys) {
    if (hasValidStaticHotels(key)) continue;
    const h = REGIONAL_HOUSING_USD[key] ?? hRef;
    const ratio = hRef > 0 && h > 0 ? Math.pow(h / hRef, HOUSING_ELASTICITY) : 1;
    est[key] = Math.max(20, Math.min(600, Math.round(anchorUsd * ratio)));
  }
}

writeFileSync(new URL("../src/data/hotelEstimates.ts", import.meta.url), `// 생성 파일: scripts/build-hotel-estimates.ts 로 만든다. 손으로 고치지 말 것.
// 숙소 실측 목록(5곳 이상)이 없는 권역의 표준형 1박 추정가(USD, 실측 아님).
// 국가 기준가(Xotelo 수집 국가 평균 또는 k=${K_XOTELO} × 나라 물가)에 권역별 1인당 실지출 주거비용 비율(^${HOUSING_ELASTICITY})을 반영해 산정한다.
// 나라 물가가 없는 권역(${unknown.join(", ") || "없음"})은 미확인으로 둔다.

/** worldPrices.ts에 없던 나라의 물가 수준(미국=1, World Bank WDI PA.NUS.PPPC.RF 및 ICP 2021) */
export const EXTRA_PRICE_LEVEL: Record<string, number> = ${JSON.stringify(EXTRA_COUNTRY_PRICE_LEVEL)};
/** 권역별 표준형 숙소 1박 추정가(USD, 지역 실지출 주거비용 보정 반영) */
export const HOTEL_ESTIMATE_USD: Record<string, number> = ${JSON.stringify(est)};
`);
console.log({ k: K_XOTELO, elasticity: HOUSING_ELASTICITY, estimated: Object.keys(est).length, unknown });
