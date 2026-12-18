// 일정판·시간표가 함께 쓰는 단일 이동시간 계산.
// 실제 도로·대중교통 경로가 아니라 좌표 직선거리 × 교통수단 계수로 낸 예상값이다. 화면에는 "예상"으로 표시한다.
import type { PlaceV1 } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import type { Transport } from "@/lib/flow";
import { REGION_CORE_RADIUS_KM, distanceFromCenterKm, km, pointOf, regionCenter, type Point } from "@/lib/geo";
import { ALL_PLACES } from "@/services/regionScore";

export { REGION_CORE_RADIUS_KM };

/** 가정: 구간마다 출발·정차 10분 + km당 1.6분(차량, 우회 포함 평균 시속 약 37km). 실측 아님. */
export const LEG_FIXED_MIN = 10;
export const LEG_MIN_PER_KM = 1.6;
/** 가정: 택시 대비 교통수단 계수 */
export const TRANSPORT_FACTOR: Record<Transport, number> = { "택시·그랩": 1, 대중교통: 1.5, 렌터카: 1.1, 도보: 2.5 };
/** 가정: 하루 활동 가능 시간(약 09:00~21:00). 왕복 이동과 최소 체류가 이 안에 들어가지 않으면 하루 일정으로 불가능하다. */
export const DAY_ACTIVE_WINDOW_MIN = 12 * 60;
export const MIN_VISIT_STAY_MIN = 60;
/** 가정(항공편 미확정): 출국일에는 이 시각까지 숙소(권역 중심)로 돌아와 공항으로 출발한다. */
export const DEPARTURE_RETURN_BY_MIN = 13 * 60 + 30;
/** 가정(항공편 미확정): 도착일 관광 시작 시각 */
export const ARRIVAL_READY_MIN = 13 * 60;
/** 가정: 출국일이 아닌 날의 마지막 관광 종료 시각 */
export const DAY_END_MIN = 22 * 60 + 30;

// 한 칸에 실제 장소 여러 곳을 도는 코스. 코스 자체에는 좌표가 없고 첫·마지막 장소 좌표를 쓴다.
export const SIGHT_ROUTES: Readonly<Record<string, readonly string[]>> = {
  "tai-taipei-yehliu-shifen-jinguashi-jiufen": ["tai-taipei-849", "tai-taipei-848", "tai-taipei-jinguashi-gold-museum", "tai-taipei-845"],
};
const placeById = (id: string) => ALL_PLACES.find((p) => p.id === id);

/** 장소에 들어갈 때의 좌표 */
export function placeStart(p: PlaceV1): Point | null {
  const route = SIGHT_ROUTES[p.id];
  return route ? pointOf(placeById(route[0])) : pointOf(p);
}
/** 장소에서 나올 때의 좌표 */
export function placeEnd(p: PlaceV1): Point | null {
  const route = SIGHT_ROUTES[p.id];
  return route ? pointOf(placeById(route[route.length - 1])) : pointOf(p);
}
/** 좌표로 위치를 확인한 장소인지(코스는 모든 구성 장소 좌표가 있어야 한다) */
export function hasCheckedPoint(p: PlaceV1): boolean {
  const route = SIGHT_ROUTES[p.id];
  return route ? route.every((id) => pointOf(placeById(id)) != null) : pointOf(p) != null;
}

/** 좌표가 없을 때만 쓰는 원본 거리 감점 기반 거점 편도 추정(분, 택시 기준) */
function fallbackFromBase(p: PlaceV1): number {
  if (p.penalty >= 1) return 150;
  if (p.penalty > 0 || p.travel.includes("페리")) return 90;
  return 25;
}

export type Stop = PlaceV1 | "base";
export interface Leg { minutes: number; km: number | null; estimated: boolean }
const round5 = (m: number) => Math.max(5, Math.round(m / 5) * 5);

/** 두 지점 사이 편도 예상 분. "base"는 권역 중심(숙소 위치 미확정)이다. */
export function legMinutes(from: Stop, to: Stop, transport: Transport = "택시·그랩", regionId?: string): Leg {
  const f = TRANSPORT_FACTOR[transport] ?? 1;
  const region = regionId ?? (from !== "base" ? from.region : to !== "base" ? to.region : "");
  const a = from === "base" ? regionCenter(region) : placeEnd(from);
  const b = to === "base" ? regionCenter(region) : placeStart(to);
  if (a && b) {
    const d = km(a, b);
    return { minutes: round5((LEG_FIXED_MIN + d * LEG_MIN_PER_KM) * f), km: d, estimated: false };
  }
  const place = to !== "base" ? to : from !== "base" ? from : undefined;
  return { minutes: round5((place ? fallbackFromBase(place) : 25) * f), km: null, estimated: true };
}

/** 거점(권역 중심) → 장소 편도 분(택시 기준). 좌표가 없으면 거리 감점 단계로 추정 */
export function travelMin(p: PlaceV1): number {
  return legMinutes("base", p).minutes;
}

/** 좌표상 권역 반경 밖 = 근교 코스. 좌표를 모르면 false(판단 보류) */
export function isDayTripPlace(p: PlaceV1): boolean {
  const start = placeStart(p);
  const c = regionCenter(p.region);
  if (!start || !c) return false;
  return Math.max(km(c, start), km(c, placeEnd(p) ?? start)) > REGION_CORE_RADIUS_KM;
}
export const dayTripDistanceKm = (p: PlaceV1) => distanceFromCenterKm(p);

/** 하루 안에 거점 왕복 + 최소 체류가 들어가는지. 좌표를 모르면 판단 보류(true). */
export function roundTripFeasible(p: PlaceV1, transport: Transport = "택시·그랩"): boolean {
  const out = legMinutes("base", p, transport);
  if (out.estimated) return true;
  return out.minutes + legMinutes(p, "base", transport).minutes + MIN_VISIT_STAY_MIN <= DAY_ACTIVE_WINDOW_MIN;
}

/** 시간대·체류는 GPT·제미나이 추정값(PLACE_ATTRS). 없으면 태그로 판단한다. */
export function stayMinutes(p: PlaceV1, fullDay: boolean) {
  const m = PLACE_ATTRS[p.id]?.[1];
  if (m) return fullDay ? Math.max(m, 240) : Math.min(m, 300);
  if (fullDay) return p.tags.includes("테마파크") ? 420 : 240;
  if (p.tags.some((t) => ["해변·섬", "골프", "해양", "온천"].includes(t))) return 180;
  return 120;
}

/**
 * 하루 동선(거점 → 장소들 → 거점)이 주어진 시간 창에 들어가는지 계산한다.
 * meals: 사이에 넣을 식사 분(점심·저녁 각 60분 가정). 출국일은 end를 공항 출발 시각으로 준다.
 */
export function routeMinutes(places: PlaceV1[], opts: { fullDay?: boolean; transport?: Transport } = {}): number {
  let total = 0;
  let prev: Stop = "base";
  for (const p of places) {
    total += legMinutes(prev, p, opts.transport).minutes + stayMinutes(p, !!opts.fullDay);
    prev = p;
  }
  if (prev !== "base") total += legMinutes(prev, "base", opts.transport).minutes;
  return total;
}
