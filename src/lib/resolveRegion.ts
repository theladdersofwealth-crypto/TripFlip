// 직접 고른 목적지(regionId)를 앱 권역으로 확인한다. 없는 ID를 다른 권역으로 바꾸지 않는다.
import { ALL_REGIONS } from "@/services/regionScore";
import type { RegionV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";

const BY_ID = new Map(ALL_REGIONS.map((r) => [r.id, r]));

export function resolveRegion(regionId: string | null | undefined): RegionV1 | null {
  return regionId ? BY_ID.get(regionId) ?? null : null;
}

/** 조건에 직접 고른 목적지가 있으면 그 권역. 형식이 맞아도 앱에 없는 ID면 null */
export function directRegionOf(q: RegionQuery | null | undefined): RegionV1 | null {
  return q?.destination?.mode === "direct" ? resolveRegion(q.destination.regionId) : null;
}
