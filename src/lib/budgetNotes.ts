// 객실 시나리오·예산 확인 필요 사유를 화면 문구로 만든다. 숙소 정원 보장 문구를 만들지 않는다.
import type { RegionResult } from "@/services/regionScore";

type Stay = Pick<RegionResult["stay"], "rooms" | "roomEstimated" | "roomScenarios" | "budgetStatus" | "budgetChecks">;
const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;

/** 객실 수 미정일 때 시나리오별 일행 합계. 사용자가 객실 수를 고르면 null */
export function roomScenarioNote(s: Stay): string | null {
  if (!s.roomEstimated) return null;
  if (s.roomScenarios.length < 2) return `객실 수 미정 · ${s.rooms}실 가정 · 숙소 정원 미확인`;
  const rows = s.roomScenarios.map((x) => `${x.rooms}실${x.partyTotalKrw != null ? ` 약 ${man(x.partyTotalKrw)}` : ""}`);
  return `객실 수 미정 · ${rows.join(" / ")} · 숙소 정원 미확인`;
}

/** 예산 확인 필요(check) 사유. 다른 상태면 null */
export function budgetCheckNote(s: Stay): string | null {
  if (s.budgetStatus !== "check") return null;
  if (s.budgetChecks.includes("price-age")) return "예산 확인 필요 · 가격 관측일 미확인 또는 기간 만료";
  if (s.budgetChecks.includes("room-capacity")) {
    const lo = s.roomScenarios[0], hi = s.roomScenarios.at(-1)!;
    return `예산 확인 필요 · ${lo.rooms}실이면 예산 안, ${hi.rooms}실이면 초과 · 숙소 정원 확인 필요`;
  }
  return "예산 확인 필요 · 항공은 월 최저 참고가(하한)라 예산 초과를 확정하지 않았어요";
}
