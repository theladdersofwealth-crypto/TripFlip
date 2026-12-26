import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, emptyBoard, isSpecial } from "../src/services/planner";
import { isNight } from "../src/services/itineraryV1";
import { DAWN_ONLY_IDS, NIGHT_ONLY_IDS, placeSlot } from "../src/data/placeTiming";
import { ALL_REGIONS, type RegionQuery } from "../src/services/regionScore";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import { DEFAULT_QUERY } from "../src/lib/flow";

const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember => ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const couple = [m("1", "self", 33), m("2", "spouse", 32)];
const query = (perDay: 2 | 3, theme = "관광") =>
  normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-14", perDay, main: theme as never, subs: [], interests: [theme as never], members: couple }) as RegionQuery;

test("홍콩 스타페리는 야경을 보는 밤 칸에만 들어간다", () => {
  assert.equal(placeSlot("hk-starferry"), "저녁");
  assert.ok(isNight(byId("hk-starferry")!));
  for (const perDay of [2, 3] as const) {
    const days = emptyBoard("HK", query(perDay)).days;
    for (const d of days) for (const k of ["오전", "오후"] as const) assert.notEqual(d.cells[k].v, "hk-starferry", `${perDay}곳 ${d.date} ${k}`);
  }
});

test("밤 명소를 오후에 넣느라 오전이 비지 않는다(홍콩 하루 2곳)", () => {
  const days = emptyBoard("HK", query(2)).days.slice(1, -1);
  for (const d of days) {
    const night = d.cells["야간"].v;
    if (night && !isSpecial(night)) assert.ok(!isSpecial(d.cells["오전"].v), `${d.date} 오전 비어 있음`);
  }
});

test("보정 목록: 밤 전용·새벽 전용·낮 보정 장소가 모두 실제 장소다", () => {
  for (const id of [...NIGHT_ONLY_IDS, ...DAWN_ONLY_IDS, "uni-liverpool-482", "jap-fukuoka-x13"]) assert.ok(byId(id), id);
  assert.equal(isNight(byId("uni-liverpool-482")!), false, "안필드 경기장 투어는 낮");
});

test("일출·열기구·탁발·아침시장은 오전 칸에만, 밤 전용 장소는 낮 칸에 들어가지 않는다", () => {
  const regions = new Set([...DAWN_ONLY_IDS, ...NIGHT_ONLY_IDS].map((id) => byId(id)!.region));
  for (const r of ALL_REGIONS.filter((x) => regions.has(x.id))) for (const perDay of [2, 3] as const) {
    for (const d of emptyBoard(r.id, query(perDay)).days) {
      for (const k of ["오후", "야간"] as const) { const v = d.cells[k].cont ? null : d.cells[k].v; assert.ok(!v || !DAWN_ONLY_IDS.has(v), `${r.id} ${k} ${v}`); }
      for (const k of ["오전", "오후"] as const) { const v = d.cells[k].v; assert.ok(!v || !NIGHT_ONLY_IDS.has(v), `${r.id} ${k} ${v}`); }
    }
  }
});
