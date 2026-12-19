// 좌표 거리와 권역 반경. 실제 도로·행정 경계가 아니라 직선거리 기반 가정이다.
import { verifiedRegionCenter } from "@/data/approvedCatalog";
import { WORLD_REGIONS } from "@/data/worldV1";
import type { PlaceV1 } from "@/data/regionsV1";

export interface Point { lat: number; lon: number }

// regionScore.PILOT_TWIN_OF 와 같은 표. 순환 import를 피하려고 여기서 따로 둔다.
const PILOT_TWIN: Readonly<Record<string, string>> = { OS: "jap-osaka", NT: "vie-nhatrang", HK: "hon-hongkong", DN: "vie-danang", PQ: "vie-phuquoc" };

/**
 * 가정(검증 전): 권역 중심(검수된 중심 좌표, 없으면 권역 대표 좌표)에서 이 반경을 넘는 장소는
 * 시내 일정이 아니라 "근교 코스"(하루 전체 일정)로 분리한다.
 * 실제 행정 경계·교통망을 반영한 값이 아니며, 도시마다 다를 수 있다.
 */
export const REGION_CORE_RADIUS_KM = 25;
/** 가정(검증 전): 권역 중심에서 이 거리를 넘으면 거리 감점을 최대(1)로 본다. 그 사이 근교는 0.5. */
export const REGION_FAR_KM = 100;

export function km(a: Point, b: Point): number {
  const t = Math.PI / 180;
  const x = Math.sin(((b.lat - a.lat) * t) / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(((b.lon - a.lon) * t) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(x));
}

export function pointOf(p: Pick<PlaceV1, "lat" | "lon"> | undefined | null): Point | null {
  return p && typeof p.lat === "number" && typeof p.lon === "number" && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? { lat: p.lat, lon: p.lon } : null;
}

/** 권역 거점(숙소 위치 미확정이라 권역 중심으로 대신한다) */
export function regionCenter(regionId: string): Point | null {
  const key = PILOT_TWIN[regionId] ?? regionId;
  const verified = verifiedRegionCenter(key);
  if (verified) return verified;
  const r = WORLD_REGIONS.find((x) => x.id === key);
  return r && Number.isFinite(r.lat) && Number.isFinite(r.lon) ? { lat: r.lat, lon: r.lon } : null;
}

/** 장소 좌표와 권역 중심을 모두 알 때만 거리(km). 하나라도 모르면 null */
export function distanceFromCenterKm(p: PlaceV1): number | null {
  const at = pointOf(p);
  const c = regionCenter(p.region);
  return at && c ? km(c, at) : null;
}

/** 좌표상 권역 반경 밖이면 근교 코스. 좌표를 모르면 판단하지 않는다(null). */
export function isOutsideCore(p: PlaceV1): boolean | null {
  const d = distanceFromCenterKm(p);
  return d == null ? null : d > REGION_CORE_RADIUS_KM;
}

/** 좌표가 있으면 좌표 거리로 거리 감점을 다시 계산하고, 없으면 기존 원본 감점을 쓴다. */
export function effectivePenalty(p: PlaceV1): number {
  const d = distanceFromCenterKm(p);
  if (d == null) return p.penalty;
  return d > REGION_FAR_KM ? 1 : d > REGION_CORE_RADIUS_KM ? 0.5 : 0;
}
