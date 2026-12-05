import { test } from "node:test";
import assert from "node:assert/strict";
import { VERIFIED_COURSES, isConfirmedUnavailable, verifiedCoursePlaces } from "../src/data/verifiedCourses";
import { EXTRA_SIGHTS } from "../src/data/extraSights";
import { byId, candidates, courseBonus, emptyBoard, isSpecial, optimize, toDayPlan } from "../src/services/planner";
import type { RegionQuery } from "../src/services/regionScore";

const query: RegionQuery = { startDate: "2026-12-14", endDate: "2026-12-17", adults: 2, children: [], elders: false, pet: false, main: "관광", subs: [], perDay: 3, price: "상관없음", stay: "표준형" };
test("official course links identify distinct locations in the same region", () => {
  for (const row of VERIFIED_COURSES) {
    assert.ok(new URL(row.sourceUrl).protocol === "https:");
    assert.ok(new Set(row.places).size === row.places.length && row.places.length >= 2);
    for (const id of row.places) assert.equal(byId(id)?.region, row.region, id);
  }
});

test("only source-backed courses grant a grouping bonus", () => {
  const a = byId("fra-paris-1179")!, b = byId("fra-paris-x3")!;
  assert.equal(courseBonus(a, a.region, [b]), 12);
  assert.equal(courseBonus(a, "NT", [b]), 0);
  assert.equal(courseBonus(byId("nt-ponagar")!, "NT", [byId("nt-longson")!]), 0);
});

test("dated closures and weekdays exclude new suggestions but do not erase saved IDs", () => {
  const b = emptyBoard("fra-paris", query);
  assert.ok(byId("fra-paris-1191"));
  assert.ok(isConfirmedUnavailable("fra-paris-1179", "2026-12-15"));
  assert.ok(!isConfirmedUnavailable("fra-paris-1179", "2026-12-16"));
  assert.ok(isConfirmedUnavailable("can-banff-350", "2026-12-16"));
  assert.ok(!isConfirmedUnavailable("can-banff-350", "2026-12-17"));
  assert.ok(!candidates("fra-paris", "오전", query, b.days[1]).some(({p}) => ["fra-paris-1191", "fra-paris-1179"].includes(p.id)));
});

test("late arrival, early airport transfer and bad-weather replan preserve manual locks", () => {
  const b = emptyBoard("fra-paris", query);
  b.days[0].readyFrom = "21:30";
  b.days.at(-1)!.leaveBy = "07:30";
  b.days[1].weather = "비";
  b.days[1].cells["오전"] = { v: "fra-paris-1191", lock: true };
  const next = optimize(b, "fra-paris", query);
  for (const d of [next.days[0], next.days.at(-1)!]) {
    for (const c of Object.values(d.cells)) assert.ok(isSpecial(c.v), c.v ?? "");
  }
  assert.equal(toDayPlan(next.days[0], 1).readyFrom, "21:30");
  assert.equal(toDayPlan(next.days.at(-1)!, 4).leaveBy, "07:30");
  assert.deepEqual(next.days[1].cells["오전"], b.days[1].cells["오전"]);
  const unverified = new Set(EXTRA_SIGHTS.map(x => x.id).filter(x => !verifiedCoursePlaces.has(x)));
  for (const day of next.days) for (const c of Object.values(day.cells)) assert.ok(!c.v || !unverified.has(c.v));
});

test("known late transfer restores the last afternoon without changing unrelated locks", () => {
  const b = emptyBoard("fra-paris", query);
  b.days.at(-1)!.leaveBy = "22:30";
  const next = optimize(b, "fra-paris", query);
  assert.ok(!next.days.at(-1)!.cells["오후"].lock);
  assert.ok(!isSpecial(next.days.at(-1)!.cells["오후"].v));
  assert.equal(toDayPlan(next.days.at(-1)!, next.days.length).departure, true);
  assert.ok(next.days[0].cells["오전"].lock);
});
