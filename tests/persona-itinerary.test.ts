import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import type { RegionQuery } from "../src/services/regionScore";
import { autoAssignable, byId, candidates, emptyBoard, evaluate, fatigue, isSpecial, landmarkCandidates, whyLine } from "../src/services/planner";

// 명소 로직안(12/23) 대표 사례 4개: 아이 동반 · 부모님 동반 · 성인 친구 · 혼자
const m = (id: string, relationship: TravelMember["relationship"], age: number | null, extra: Partial<TravelMember> = {}): TravelMember =>
  ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [], ...extra });
const base = { ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-13", perDay: 2 as const };
const personas: Record<string, RegionQuery> = {
  kids: normalizeParty({ ...base, main: "관광", subs: ["휴양"], interests: ["관광", "휴양"], members: [m("a", "self", 38), m("b", "spouse", 36), m("c", "child", 4), m("d", "child", 1, { stroller: true })] }),
  parents: normalizeParty({ ...base, main: "관광", subs: ["미식"], interests: ["관광", "미식"], members: [m("a", "self", 45), m("p", "parent", 72), m("q", "parent", 70)] }),
  friends: normalizeParty({ ...base, main: "쇼핑", subs: ["액티비티"], interests: ["쇼핑", "액티비티"], members: [m("a", "friend", 30), m("b", "friend", 31), m("c", "friend", 29)] }),
  solo: normalizeParty({ ...base, main: "액티비티", subs: ["관광"], interests: ["액티비티", "관광"], members: [m("a", "self", 33)] }),
};
const REGIONS = ["HK", "jap-tokyo", "DN", "tai-taipei", "NT", "OS"];
const visits = (b: ReturnType<typeof emptyBoard>) => b.days.map((d) =>
  (["오전", "오후", "야간"] as const).flatMap((k) => d.cells[k].v && !d.cells[k].cont && !isSpecial(d.cells[k].v) ? [byId(d.cells[k].v!)!] : []).filter(Boolean));

for (const [name, q] of Object.entries(personas)) {
  test(`대표 사례 ${name}: 불가 장소 없음 · 중복 없음 · 고른 테마 포함 · 대표 명소 포함`, () => {
    const sensitive = name === "kids" || name === "parents";
    for (const region of REGIONS) {
      const board = emptyBoard(region, q);
      const days = visits(board);
      const all = days.flat();
      assert.ok(all.length > 0, `${name} ${region}: 일정 비어 있음`);
      assert.equal(new Set(all.map((p) => p.id)).size, all.length, `${name} ${region}: 같은 장소 반복`);
      for (const p of all) assert.equal(evaluate(p, q, { condition: "보통", weather: "맑음" }).blockedBy, undefined, `${name} ${region}: ${p.id} 동행 불가`);
      if (sensitive) days.forEach((d, i) => assert.ok(d.filter((p) => fatigue(p) >= 4).length <= 1, `${name} ${region} ${i + 1}일차 힘든 곳 2곳 이상`));
      const core = new Set(landmarkCandidates(region).map((p) => p.id));
      assert.ok(all.some((p) => core.has(p.id)), `${name} ${region}: 대표 명소 없음`);
      // 낮 칸에 자동 배치할 수 있는(좌표 확인) 메인 테마 장소가 있을 때만 요구한다.
      const placeable = (["오전", "오후"] as const).some((slot) => candidates(region, slot, q, board.days[1]).some((x) => autoAssignable(x.p) && x.p.concepts.includes(q.interests![0])));
      if (placeable) assert.ok(all.some((p) => p.concepts.includes(q.interests![0])), `${name} ${region}: 메인 테마 없음`);
    }
  });
}

test("일정 칸 이유 한 줄은 확인된 근거만 최대 2개", () => {
  const p = byId("hk-disney")!;
  const line = whyLine(p, personas.kids, { weather: "맑음" })!;
  assert.ok(line.split(" · ").length <= 2);
  assert.ok(!line.includes("추정"));
  assert.equal(whyLine(byId("hk-peak")!, personas.kids), "대표 명소 · 관광 테마");
});

test("오사카 쇼핑 테마: 좌표 확인된 쇼핑 장소가 일정에 자동 배치", () => {
  const q = personas.friends;
  const shops = ["os-shinsaibashi", "os-kuromon", "jap-osaka-x40", "jap-osaka-x41", "jap-osaka-x43"].map((id) => byId(id)!);
  for (const p of shops) assert.ok(p && autoAssignable(p), `${p?.id}: 자동 배치 불가`);
  const all = visits(emptyBoard("OS", q)).flat();
  assert.ok(all.filter((p) => p.concepts.includes("쇼핑")).length >= 2, `쇼핑 장소 부족: ${all.map((p) => p.id).join(",")}`);
});
