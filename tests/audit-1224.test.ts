import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, emptyBoard, isSpecial, toDayPlan, REST } from "../src/services/planner";
import { buildTimetable } from "../src/services/itineraryV1";
import { ALL_REGIONS, type RegionQuery } from "../src/services/regionScore";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import { DEFAULT_PREFS, DEFAULT_QUERY } from "../src/lib/flow";
import { WIKI_BOOST, wikiViewsK } from "../src/data/wikiBoost";

const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember => ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const couple = [m("1", "self", 33), m("2", "spouse", 32)];
const parents = [m("1", "self", 45), m("2", "parent", 72), m("3", "parent", 70)];
const query = (theme: string, members: TravelMember[], perDay: 1 | 2 | 3 = 2, endDate = "2027-05-14") =>
  normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-05-10", endDate, perDay, main: theme as never, subs: [], interests: [theme as never], members }) as RegionQuery;
const visits = (regionId: string, q: RegionQuery) => emptyBoard(regionId, q).days.flatMap((d) =>
  (["오전", "오후", "야간"] as const).flatMap((k) => d.cells[k].v && !d.cells[k].cont && !isSpecial(d.cells[k].v) ? [byId(d.cells[k].v!)!.name] : []));

test("야간 칸에는 저녁 식사 뒤 시간 창에 들어가는 장소만 넣어 시간표에서 빠지지 않는다", () => {
  for (const [regionId, theme] of [["mal-langkawi", "관광"], ["gua-tumon", "휴양"], ["jap-kagoshima", "쇼핑"], ["sin-singapore", "액티비티"]] as const) {
    for (const members of [couple, parents]) {
      const q = query(theme, members, 3);
      emptyBoard(regionId, q).days.forEach((d, i, all) => {
        const plan = toDayPlan(d, i + 1);
        plan.arrival = i === 0;
        plan.departure = i === all.length - 1;
        const dropped = buildTimetable(plan, DEFAULT_PREFS, q).filter((r) => r.title.includes("시간 재조정"));
        assert.deepEqual(dropped.map((r) => r.title), [], `${regionId} ${i + 1}일차`);
      });
    }
  }
});

test("반나절 후보가 떨어진 자연·섬 권역은 가운데 날을 비우지 않고 50점 이상 종일 코스를 넣는다", () => {
  for (const regionId of ["ind-labuanbajo", "ecu-galapagos", "tan-arusha"]) {
    const b = emptyBoard(regionId, query("관광", couple, 2));
    const empty = b.days.slice(1, -1).filter((d) => d.cells["오전"].v === REST && d.cells["오후"].v === REST);
    assert.equal(empty.length, 0, regionId);
    assert.ok(b.days.filter((d) => d.cells["오후"].cont).length <= 2, `${regionId}: 종일 최대 2번`);
  }
});

test("권역 대표 명소: 위키 조회수 상위가 등급·순서에 반영된다", () => {
  const kinkaku = Object.keys(WIKI_BOOST).find((id) => byId(id)?.region === "jap-kyoto" && byId(id)?.name === "금각사")!;
  assert.equal(WIKI_BOOST[kinkaku], "A");
  assert.ok(wikiViewsK(kinkaku) > 100);
  assert.ok(visits("jap-kyoto", query("관광", couple, 2, "2027-05-13")).includes("금각사"));
  assert.ok(visits("tha-bangkok", query("관광", couple, 2, "2027-05-13")).includes("왓아룬"));
});

test("야간 칸 없는 하루 2곳 일정에도 낮에 가도 되는 저녁 명소(도톤보리)는 오후에 들어가고, 야시장은 오후에 넣지 않는다", () => {
  assert.ok(visits("OS", query("관광", couple, 2, "2027-05-13")).includes("도톤보리"));
  for (const r of ALL_REGIONS.slice(0, 120)) {
    const b = emptyBoard(r.id, query("관광", couple, 2));
    for (const d of b.days) {
      const p = d.cells["오후"].v && !isSpecial(d.cells["오후"].v) ? byId(d.cells["오후"].v!) : undefined;
      if (p) assert.ok(!/야시장|night market/i.test(`${p.name} ${p.en}`), `${r.id} 오후 ${p.name}`);
    }
  }
});

test("야간 일정 뒤 숙소 복귀: 부모님·어린 아이 일행 22시, 그 외 23시를 넘기지 않는다", () => {
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const [regionId, theme] of [["DN", "쇼핑"], ["uni-honolulu", "미식"], ["tur-antalya", "관광"], ["spa-mlaga", "휴양"], ["PQ", "관광"]] as const) {
    for (const [members, limit] of [[couple, 23 * 60], [parents, 22 * 60]] as const) {
      const q = query(theme, members, 3);
      emptyBoard(regionId, q).days.forEach((d, i, all) => {
        const plan = toDayPlan(d, i + 1);
        plan.arrival = i === 0;
        plan.departure = i === all.length - 1;
        const rows = buildTimetable(plan, DEFAULT_PREFS, q);
        const last = rows[rows.length - 1];
        assert.ok(toMin(last.end ?? last.time) <= limit, `${regionId} ${i + 1}일차 ${last.end ?? last.time}`);
        assert.ok(!rows.some((r) => r.title.includes("시간 재조정")), `${regionId} ${i + 1}일차`);
      });
    }
  }
  assert.ok(visits("DN", query("관광", couple)).includes("호이안 올드타운"));
});
