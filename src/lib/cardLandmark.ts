// 추천 카드의 대표 명소를 실제 일정판에 들어간 명소와 맞춘다(12/25 점검: 싼야 카드는 남산을 내세우는데 일정엔 없음,
// 상하이 카드는 "랜드마크 미확인"). 일정판 계산이 무거우니 화면에 보이는 상위 몇 곳만 맞춘다.
import { verifiedPlaceName } from "@/data/approvedCatalog";
import { describe } from "@/lib/recommendationSummary";
import { byId, cellStops, emptyBoard, isSpecial, landmarkCandidates } from "@/services/planner";
import type { RegionQuery, RegionResult } from "@/services/regionScore";

const VISIT_SLOTS = ["오전", "오후", "야간"] as const;

/** 일정판에 들어간 관광지 ID(날짜·칸 순서) */
export function scheduledSightIds(regionId: string, q: RegionQuery): string[] {
  const out: string[] = [];
  for (const d of emptyBoard(regionId, q).days) for (const k of VISIT_SLOTS) {
    for (const id of cellStops(d.cells[k])) if (!isSpecial(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

export function alignCardLandmark(r: RegionResult, q: RegionQuery): void {
  const summary = r.cardSummary;
  if (!summary) return;
  const placed = scheduledSightIds(r.region.id, q);
  if (summary.landmarkId && placed.includes(summary.landmarkId)) return;
  const core = new Set(landmarkCandidates(r.region.id).map((p) => p.id));
  const pick = placed.find((id) => core.has(id)) ?? placed[0];
  const place = pick ? byId(pick) : undefined;
  if (!place || place.dining) return;
  summary.landmark = `${verifiedPlaceName(place) ?? place.name} · ${describe(place)}`;
  summary.landmarkId = place.id;
}

/** 순위 상위 limit곳(기본 10곳)의 카드 명소를 일정과 맞춘다. */
export function alignCardLandmarks(results: RegionResult[], q: RegionQuery, limit = 10): RegionResult[] {
  results.filter((r) => r.status === "ranked").slice(0, limit).forEach((r) => alignCardLandmark(r, q));
  return results;
}
