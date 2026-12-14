import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_REGIONS } from "../src/services/regionScore";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { byId, emptyBoard, landmarkOverview, optimize, isAllDay, candidates } from "../src/services/planner";
import { openOn } from "../src/data/seasonal";
import { SIGNATURE_FIRST, MANUAL_EXCURSIONS, ROUTE_ONLY_STOPS } from "../src/data/landmarkOrder";
import { isNight } from "../src/services/itineraryV1";

const q = { ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-13",
  children: [{ band: "유아" as const, actualAge: 4, height: null }] };
const included = (region: string, id: string, query = q) =>
  landmarkOverview(region, emptyBoard(region, query)).find(r => r.id === id)?.day;
const planned = (b: ReturnType<typeof emptyBoard>) =>
  b.days.flatMap(d => Object.values(d.cells).filter(c => c.v && !c.cont).map(c => c.v));

test("audited signature trips reserve a whole interior day across standard and relaxed paces", () => {
  for (const [region, [id]] of Object.entries(SIGNATURE_FIRST)) {
    if (region === "can-banff") continue;
    for (const perDay of [1, 2, 3] as const) {
      const b = emptyBoard(region, { ...q, perDay });
      const i = region === "jap-nagoya" ? 2 : 1;
      assert.equal(b.days[i].cells.오전.v, id, region);
      assert.equal(b.days[i].cells.오후.v, id, region);
      assert.equal(b.days[i].cells.오후.cont, true, region);
    }
  }
});

test("Ghibli Park is skipped on Tuesday, remains discoverable and offers a full-day alternative", () => {
  const id = "jap-nagoya-3";
  assert.equal(openOn({ id }, "2027-05-11"), false);
  assert.equal(included("jap-nagoya", id), 3);
  const two = { ...q, endDate: "2027-05-12" };
  assert.equal(included("jap-nagoya", id, two), null);
  assert.equal(included("jap-nagoya", "jap-nagoya-7", two), 2);
  const b = emptyBoard("jap-nagoya", q);
  assert.ok(candidates("jap-nagoya", "오전", q, b.days[2]).find(r => r.p.id === id)?.e.parts.some(line => line.includes("사전 예매")));
  assert.ok(!candidates("jap-nagoya", "오전", q, b.days[1]).some(r => r.p.id === id));
});

test("the two Banff lakes share an in-season shuttle day; Moraine stays out of the spring plan", () => {
  const summer = { ...q, startDate: "2027-07-12", endDate: "2027-07-15" };
  for (const id of ["can-banff-lake-connector", "can-banff-342", "can-banff-343"])
    assert.equal(included("can-banff", id, summer), 2, id);
  assert.ok(!planned(emptyBoard("can-banff", q)).includes("can-banff-343"));
});

test("island stops are grouped once, and not forced into rainy or single-night trips", () => {
  for (const [r, route, stops] of [
    ["phi-coron", "phi-coron-lagoons-tour", ["phi-coron-1", "phi-coron-2", "phi-coron-3"]],
    ["phi-elnido", "phi-elnido-tour-a", ["phi-elnido-182", "phi-elnido-x17", "phi-elnido-x15", "phi-elnido-x7"]],
  ] as const) {
    const b = emptyBoard(r, q);
    assert.equal(planned(b).filter(id => id === route).length, 1);
    for (const id of stops) {
      assert.equal(included(r, id), 2, id);
      assert.ok(!planned(b).includes(id), id);
    }
    for (const d of b.days.slice(1, -1)) d.weather = "비";
    const rainy = planned(optimize(b, r, q));
    assert.ok(!rainy.includes(route));
    assert.ok(rainy.every(id => !id || !ROUTE_ONLY_STOPS.has(id)));
    const short = planned(emptyBoard(r, { ...q, endDate: "2027-05-11" }));
    assert.ok(!short.includes(route) && short.every(id => !id || !ROUTE_ONLY_STOPS.has(id)));
  }
});

test("short Palermo and Mara plans avoid distant detours without removing user-selected visits", () => {
  for (const [region, id] of [["ita-palermo", "ita-palermo-469"], ["ken-nairobi", "ken-nairobi-tc2"]]) {
    const b = emptyBoard(region, q);
    assert.ok(planned(b).every(v => !v || !MANUAL_EXCURSIONS.has(v)), region);
    assert.ok(byId(id));
    b.days[2].cells.오전 = { v: id, lock: true };
    assert.deepEqual(optimize(b, region, q).days[2].cells.오전, { v: id, lock: true });
  }
});

test("period corrections and Taichung alias do not create duplicate visits", () => {
  assert.ok(isNight(byId("jap-sapporo-625")!));
  for (const id of ["jap-sapporo-625", "vie-muine-x18", "uni-honolulu-745", "tai-kaohsiung-861",
    "aus-innsbruck-320", "sou-capetown-x13", "ita-rome-1194", "gre-fira-545", "egy-cairo-1366"])
    assert.equal(isAllDay(byId(id)!), false, id);
  const b = emptyBoard("tai-taichung", q);
  assert.equal(planned(b).filter(id => id === "tai-taichung-197").length, 1);
  assert.equal(planned(b).filter(id => id === "tai-taichung-191").length, 1);
});

test("3,222 generated plans preserve travel slots, real place uniqueness and valid full-day ranges", () => {
  for (const r of ALL_REGIONS) for (const perDay of [1, 2, 3] as const) for (const endDate of ["2027-05-12", "2027-05-13", "2027-05-15"]) {
    const b = emptyBoard(r.id, { ...q, perDay, endDate });
    assert.equal(b.days[0].cells.오전.v, "arrive", r.id);
    assert.equal(b.days.at(-1)?.cells.오후.v, "leave", r.id);
    const visits = b.days.flatMap((d, i) => {
      if (d.cells.오후.cont) {
        assert.ok(i > 0 && i < b.days.length - 1, r.id);
        assert.equal(d.cells.오전.v, d.cells.오후.v, r.id);
      }
      return (["오전", "오후", "야간"] as const).flatMap(k => {
        const c = d.cells[k];
        return c.v && !c.cont && byId(c.v) ? [c.v] : [];
      });
    });
    assert.equal(new Set(visits).size, visits.length, r.id);
  }
});
