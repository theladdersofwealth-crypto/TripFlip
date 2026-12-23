// 방문장소 점수 하나(정의서 V3 §5 + 로직안 12/23). 일정판(planner.evaluate)과 권역 순위(regionScore)가 같이 쓴다.
import { GRADE_SCORE } from "@/data/regionsV1";
import type { PlaceV1, WeatherJudge } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";
import { personalFit, themeScore } from "@/lib/travelParty";
import { travelMin } from "@/services/travelTime";
import { rainFit } from "@/services/itineraryV1";

export type ScoreWeather = "맑음" | "비" | "강풍";
export interface ScoreContext { seasonJudge?: WeatherJudge; slot?: string }

const SEA_TAGS = ["해양", "해변·섬"];
/** 바다 활동(강풍인 날 제외 대상) */
export const isSeaPlace = (p: PlaceV1) => p.tags.some((t) => SEA_TAGS.includes(t));

/** 그날 날씨 점수. 사용자가 바꾸지 않은 맑음 상태에서는 그 달 기후로 기본 날씨를 정한다. */
export function weatherScore(p: PlaceV1, weather: ScoreWeather, ctx: ScoreContext = {}): { score: number; note?: string } {
  const rf = rainFit(p);
  const judge = ctx.seasonJudge;
  if (weather === "강풍") return isSeaPlace(p) ? { score: 0, note: "강풍인 날 바다 활동 제외" } : { score: rf === "○" ? 100 : 50, note: rf === "○" ? undefined : "강풍 시 실외 감점" };
  if (weather === "비" || judge === "지속형 우기") {
    const note = weather === "비" ? "비 오면 실외라 감점" : "우기라 실외 감점";
    return rf === "○" ? { score: 100 } : rf === "△" ? { score: 50, note } : { score: 20, note };
  }
  if (judge === "혹서기" && ctx.slot === "오후" && rf === "×") return { score: 50, note: "더운 달 한낮 실외 감점" };
  if (judge === "혹한기" && isSeaPlace(p)) return { score: 50, note: "추운 달 바다 감점" };
  return { score: 100 };
}
/** 이동 점수: 30분 이하 100 / 1시간 이하 70 / 2시간 이하 30 / 초과 0 */
export const moveScore = (minutes: number) => minutes <= 30 ? 100 : minutes <= 60 ? 70 : minutes <= 120 ? 30 : 0;

/**
 * 방문장소 점수 = (장소가치 50% + 테마 30% + 날씨 10% + 이동 10%) × 동행 계수, 0~100.
 * 동행 불가 판정이면 total 0 + blockedBy.
 */
export function sightScore(p: PlaceV1, q: RegionQuery, weather: ScoreWeather, ctx: ScoreContext = {}) {
  const fit = personalFit(p, q);
  if (fit.blockedBy) return { total: 0, factor: fit.factor, blockedBy: fit.blockedBy, flags: fit.flags, notes: [] as string[], minutes: travelMin(p) };
  const value = p.grade == null ? 0 : GRADE_SCORE[p.grade] * 20;
  const theme = themeScore(p.concepts, q);
  const w = weatherScore(p, weather, ctx);
  const minutes = travelMin(p);
  const raw = value * 0.5 + theme * 0.3 + w.score * 0.1 + moveScore(minutes) * 0.1;
  const total = Math.max(0, Math.min(100, Math.round(raw * fit.factor)));
  return { total, factor: fit.factor, blockedBy: undefined, flags: fit.flags, notes: w.note ? [w.note] : [], minutes };
}
