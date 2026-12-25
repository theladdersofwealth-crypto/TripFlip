import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import type { RegionQuery } from "../src/services/regionScore";
import { byId, cellLabel, emptyBoard, isSpecial, NEARBY_MEAL, refillMissingCells } from "../src/services/planner";
import { visitKind } from "../src/services/visitKind";

// 12/25 형님: "나트랑 무슨 죄다 스파에 머드배스야?" / 저장 일정의 "알 수 없는 장소"
const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember =>
  ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const family = [m("a", "self", 38), m("b", "spouse", 36), m("c", "child", 4), m("d", "child", 2)];
const query = (main: RegionQuery["main"], subs: RegionQuery["subs"]) => normalizeParty({
  ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-14", perDay: 2, main, subs, interests: [main, ...subs], members: family,
} as RegionQuery);
const visits = (b: ReturnType<typeof emptyBoard>) => b.days.flatMap((d) =>
  (["오전", "오후", "야간"] as const).flatMap((k) => d.cells[k].v && !d.cells[k].cont && !isSpecial(d.cells[k].v) ? [byId(d.cells[k].v!)!] : []));

test("종류 판정: 머드배스·스파·온천은 한 종류, 지옥 순례·지열 공원은 관광", () => {
  for (const id of ["nt-thapba", "nt-iresort", "vie-nhatrang-x33", "vie-nhatrang-x34", "vie-nhatrang-x19"]) assert.equal(visitKind(byId(id)!), "스파·온천", id);
  assert.equal(visitKind(byId("jap-beppu-1")!), null);
  assert.equal(visitKind(byId("nt-beach")!), "해변");
});

test("나트랑 5일: 어떤 테마든 스파·머드배스·온천은 한 곳만", () => {
  for (const [main, subs] of [["휴양", ["관광"]], ["관광", ["휴양"]], ["휴양", ["미식"]]] as const) {
    const spa = visits(emptyBoard("NT", query(main, [...subs]))).filter((p) => visitKind(p) === "스파·온천");
    assert.ok(spa.length <= 1, `${main}: ${spa.map((p) => p.name).join(", ")}`);
  }
});

test("빈원더스와 빈펄 케이블카·혼쩨섬은 같은 일정에 따로 넣지 않는다", () => {
  const ids = visits(emptyBoard("NT", query("액티비티", ["관광"]))).map((p) => p.id);
  assert.ok(ids.filter((id) => ["nt-vinwonders", "vie-nhatrang-x15", "vie-nhatrang-x16"].includes(id)).length <= 1, ids.join(","));
});

test("저장 일정: 빠진 장소와 자유식 칸만 다시 채우고 나머지·고정은 그대로", () => {
  const q = query("관광", ["휴양"]);
  const board = emptyBoard("DN", q);
  const d2 = board.days[1], d3 = board.days[2];
  d2.cells["오후"] = { v: "vie-danang-x14", lock: false }; // 12/23 정리로 빠진 "한강"
  d3.cells["오전"] = { v: "vie-danang-x17", lock: true }; // 빠진 "골든 브릿지"(고정돼 있어도 다시 채움)
  d3.cells["점심"] = { v: NEARBY_MEAL, lock: false };
  const keptLocked = d3.cells["오후"].v;
  d3.cells["오후"] = { ...d3.cells["오후"], lock: true };
  const before = JSON.stringify(board.days[0]);
  assert.equal(cellLabel("vie-danang-x14"), "알 수 없는 장소");
  const fixed = refillMissingCells(board, "DN", q);
  assert.notEqual(cellLabel(fixed.days[1].cells["오후"].v), "알 수 없는 장소");
  assert.notEqual(cellLabel(fixed.days[2].cells["오전"].v), "알 수 없는 장소");
  assert.equal(fixed.days[2].cells["오전"].lock, false);
  assert.equal(fixed.days[2].cells["오후"].v, keptLocked);
  assert.equal(fixed.days[2].cells["오후"].lock, true);
  assert.equal(JSON.stringify(fixed.days[0]), before);
  // 다른 칸의 장소를 다시 넣지 않는다.
  const all = visits(fixed).map((p) => p.id);
  assert.equal(new Set(all).size, all.length);
});

test("저장 일정: 고칠 칸이 없으면 그대로 돌려준다", () => {
  const q = query("관광", ["휴양"]);
  const board = emptyBoard("NT", q);
  board.days.forEach((d) => (["점심", "저녁"] as const).forEach((k) => { if (d.cells[k].v === NEARBY_MEAL) d.cells[k].v = null; }));
  assert.equal(refillMissingCells(board, "NT", q), board);
});
