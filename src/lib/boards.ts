// 일정판 불러오기. 저장값을 지금 조건에 맞춰 보정하려면 일정 계산(planner)이 필요해서 lib/flow와 나눴다.
// (flow는 거의 모든 화면이 쓰므로, 일정 계산과 그 자료를 첫 화면에 싣지 않기 위함)
import type { RegionQuery } from "@/services/regionScore";
import { CURRENT_BOARD_REVISION, optimize, refillMissingCells, repairDaytimeNightVisits } from "@/services/planner";
import { normalizeParty } from "@/lib/travelParty";
import { addCalendarDays, calendarDays, travelDateError } from "@/lib/travelDates";
import { queryShape, savedBoard } from "@/lib/flow";

/** 일정판(일자별 4칸)은 권역별로 저장. 조건이 바뀌면 key가 달라져 새로 만든다 */
export const loadBoard = (regionId: string, key: string, planId?: string | null) => {
  const b = loadSavedBoard(regionId, key, planId);
  if (!b || !key.startsWith(`v3|${regionId}|`)) return b;
  // 자료 정리로 빠진 장소("알 수 없는 장소")와 자유식 칸만 다시 채운다. 다른 칸·고정은 그대로.
  try { return refillMissingCells(b, regionId, JSON.parse(key.slice(`v3|${regionId}|`.length)) as RegionQuery); } catch { return b; }
};

const loadSavedBoard = (regionId: string, key: string, planId?: string | null) => {
  const b = savedBoard(regionId, planId);
  if (!b || typeof b.key !== "string") return null;
  // V2의 짧은 키를 사용하던 저장본도 동일한 조건·날짜일 때 고정 칸을 보존한다.
  const prefix = `v3|${regionId}|`;
  if (!key.startsWith(prefix)) return b.key === key ? b : null;
  try {
    const q = JSON.parse(key.slice(prefix.length)) as RegionQuery;
    if (!q || !Array.isArray(q.children) || !Array.isArray(q.subs) || travelDateError(q)) return b.key === key ? b : null;
    if (b.key === key) {
      if (!Array.isArray(b.days)) return b;
      // Refresh stale automatic drafts, not explicitly saved trips. optimize keeps locked stops.
      return !planId && b.revision !== CURRENT_BOARD_REVISION
        ? optimize(b, regionId, q) : repairDaytimeNightVisits(b, regionId, q);
    }
    const sameDays = Array.isArray(b.days) && b.days.length === calendarDays(q.startDate, q.endDate)
      && b.days.every((day, i) => day.date === addCalendarDays(q.startDate, i));
    // A theme-only change refreshes the suggestions without discarding manual locks or editing saved trips.
    if (sameDays && b.key.startsWith(prefix)) {
      const rawPrev = JSON.parse(b.key.slice(prefix.length)) as RegionQuery;
      if (queryShape(rawPrev)) {
        const previous = normalizeParty(rawPrev);
        if (JSON.stringify(previous) === JSON.stringify(normalizeParty(q))) return repairDaytimeNightVisits({ ...b, key }, regionId, q);
        const nonTheme = ({ main, subs, interests, ...rest }: RegionQuery) =>
          Object.entries(rest).sort(([a], [b]) => a.localeCompare(b));
        if (!planId && JSON.stringify(nonTheme(previous)) === JSON.stringify(nonTheme(normalizeParty(q)))) {
          return optimize({ ...b, key, order: b.order ? { perDay: b.order.perDay, returnFlight: b.order.returnFlight } : undefined }, regionId, q);
        }
      }
    }
    const companions = q.companions?.length ? q.companions : [
      q.adults === 1 && !q.children.length ? "혼자" : "부부",
      ...(q.elders ? ["부모님"] : []),
      ...(q.children.some((c) => c.band === "영아") ? ["영유아"] : []),
      ...(q.children.some((c) => c.band === "유아" || c.band === "초등") ? ["아이"] : []),
      ...(q.children.some((c) => c.band === "중고등") ? ["10대"] : []),
    ];
    const legacyKey = [regionId, q.startDate, q.endDate, companions.join(","), q.main, q.subs.join(","), q.perDay].join("|");
    if (b.key !== legacyKey || !sameDays) return null;
    return repairDaytimeNightVisits({ ...b, key }, regionId, q);
  } catch { return null; }
};
