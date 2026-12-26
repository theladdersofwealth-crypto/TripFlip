import { byId, emptyBoard, isSpecial } from "../src/services/planner";
import type { RegionQuery } from "../src/services/regionScore";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import { DEFAULT_QUERY } from "../src/lib/flow";
const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember => ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const region = process.argv[2] ?? "HK";
for (const perDay of [2, 3] as const) {
  const q = normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-14", perDay, main: "관광" as never, subs: [], interests: ["관광" as never], members: [m("1","self",33), m("2","spouse",32)] }) as RegionQuery;
  console.log("perDay", perDay);
  emptyBoard(region, q).days.forEach((d, i) => console.log(` d${i+1}`, (["오전","점심","오후","저녁","야간"] as const).map(k => `${k}:${d.cells[k].v && !isSpecial(d.cells[k].v) ? byId(d.cells[k].v!)?.name : d.cells[k].v ?? "-"}`).join(" | ")));
}
