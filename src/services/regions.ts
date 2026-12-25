// 권역 목록과 인천 기준 비행시간 어림. 첫 화면처럼 점수 계산이 필요 없는 화면이 가볍게 쓰도록
// 기후·숙소·가격 자료를 불러오지 않는다. 점수 계산은 services/regionScore.
import { PILOT_TWIN_OF } from "@/data/placeRules";
import { REGIONS_V1 } from "@/data/regionsV1";
import type { RegionV1 } from "@/data/regionsV1";
import { WORLD_REGIONS } from "@/data/worldV1";
import { REGION_GATEWAYS } from "@/data/regionGateways";

// 시범 5개 권역의 기본 정보는 regionsV1을 쓰되 기후는 같은 기간의 세계 권역 자료를 연결한다.
const PILOT_TWINS = new Set(Object.values(PILOT_TWIN_OF));
const TONES = ["#00ACB8", "#102F54", "#f2994a", "#2d9cdb", "#eb5757", "#27ae60", "#9b51e0"];
export const ALL_REGIONS: RegionV1[] = [
  ...REGIONS_V1,
  ...WORLD_REGIONS.filter((r) => !PILOT_TWINS.has(r.id)).map((r, i) => ({
    id: r.id,
    name: r.name,
    country: r.country,
    base: `${r.name} 시내`,
    airport: "미확인",
    airportToBase: "미확인",
    priceLevel: null,
    tone: `linear-gradient(135deg,${TONES[i % TONES.length]},${TONES[(i + 3) % TONES.length]})`,
    airportCode: r.airportCode,
    searchName: r.searchName,
    tier: r.tier,
  })),
];
const ICN = { lat: 37.46, lon: 126.44 };
const COORD = new Map(WORLD_REGIONS.map((r) => [r.id, { lat: r.lat, lon: r.lon }]));
export function estimateFlightHours(regionId: string): number | null {
  // 도착 공항이 권역에서 먼 곳(사파→하노이 등)은 비행시간을 그 공항까지로 잰다.
  const id = PILOT_TWIN_OF[regionId] ?? regionId;
  const c = REGION_GATEWAYS[id] ?? COORD.get(id);
  if (!c) return null;
  const rad = Math.PI / 180;
  const a = Math.sin(((c.lat - ICN.lat) * rad) / 2) ** 2 + Math.cos(ICN.lat * rad) * Math.cos(c.lat * rad) * Math.sin(((c.lon - ICN.lon) * rad) / 2) ** 2;
  const km = 2 * 6371 * Math.asin(Math.sqrt(a));
  // 항로 우회 10% + 순항 800km/h + 이착륙 0.5시간. 경유·제트기류는 반영 못 함(±2시간 오차 가능)
  const h = (km * 1.1) / 800 + 0.5;
  return Math.round(h * 2) / 2;
}


/** 도착 공항이 권역에서 100km 이상 떨어진 경우 안내 문구. 예: "하노이 공항 도착 · 직선 약 237km 이동" */
export function gatewayNote(regionId: string): string | null {
  const g = REGION_GATEWAYS[PILOT_TWIN_OF[regionId] ?? regionId];
  return g ? `${g.city} 공항 도착 · 직선 약 ${g.km.toLocaleString()}km 이동` : null;
}

/** 여행 일수(출발일·귀국일 포함). */
export function tripDays(start: string, end: string) {
  const ms = new Date(end).getTime() - new Date(start).getTime();
  return Number.isFinite(ms) && ms >= 0 ? Math.round(ms / 86400000) + 1 : 0;
}
