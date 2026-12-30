import { test } from "node:test";
import assert from "node:assert/strict";
import { LEAVE, departureLeaveMin, emptyBoard, isLeaveDay, optimize, returnFlightMin, toDayPlan } from "../src/services/planner";
import { buildTimetable } from "../src/services/itineraryV1";
import { DEFAULT_PREFS, DEFAULT_QUERY } from "../src/lib/flow";
import type { RegionQuery } from "../src/services/regionScore";

// 귀국일 비행 시각(12/27): 넣으면 마지막 날을 그 시각에 맞춰 채운다. 안 넣으면 13:30 공항 이동(기존).
const q: RegionQuery = { ...DEFAULT_QUERY, startDate: "2027-01-14", endDate: "2027-01-19", children: [{ band: "유아", height: null }], main: "관광", subs: ["휴양"] };
const lastDay = (flight?: string) => {
  const b = optimize({ ...emptyBoard("NT", q), order: { returnFlight: flight } }, "NT", q);
  const d = b.days[b.days.length - 1];
  return { d, plan: toDayPlan(d, b.days.length, b.order) };
};
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

test("비행 시각 → 숙소 출발 시각(3시간 30분 전, 새벽 비행은 그날 밤)", () => {
  assert.equal(returnFlightMin({}), null);
  assert.equal(departureLeaveMin({}), 13 * 60 + 30);
  assert.equal(departureLeaveMin({ returnFlight: "23:10" }), 19 * 60 + 40);
  assert.equal(departureLeaveMin({ returnFlight: "01:30" }), 22 * 60);
  assert.equal(returnFlightMin({ returnFlight: "25:00" }), null);
});

test("비행 시각이 없으면 기존처럼 오후부터 공항 이동", () => {
  const { d, plan } = lastDay();
  assert.equal(d.cells["오후"].v, LEAVE);
  assert.ok(plan.departure);
  assert.equal(buildTimetable(plan, DEFAULT_PREFS, q).at(-1)!.time, "13:30");
});

test("밤 비행기(23:10)는 오후 관광·저녁까지 넣고 19:40에 공항으로", () => {
  const { d, plan } = lastDay("23:10");
  assert.ok(isLeaveDay(d));
  assert.equal(d.cells["야간"].v, LEAVE);
  assert.notEqual(d.cells["오후"].v, LEAVE);
  const rows = buildTimetable(plan, DEFAULT_PREFS, q);
  const end = rows.at(-1)!;
  assert.equal(end.title, "공항으로 출발");
  assert.equal(end.time, "19:40");
  assert.ok(rows.some((r) => r.title.startsWith("저녁")), "저녁을 먹고 간다");
  assert.ok(rows.filter((r) => r.kind === "visit").length >= 2, "오전·오후 관광");
  assert.ok(!rows.some((r) => r.title.includes("시간 재조정")));
  rows.filter((r) => r.end).forEach((r) => assert.ok(toMin(r.end!) <= 19 * 60 + 40, `${r.title} ${r.end}`));
});

test("오후 비행기(19:00)는 오후 관광까지, 저녁 없이 15:30 출발", () => {
  const { d, plan } = lastDay("19:00");
  assert.equal(d.cells["저녁"].v, LEAVE);
  const rows = buildTimetable(plan, DEFAULT_PREFS, q);
  assert.equal(rows.at(-1)!.time, "15:30");
  assert.ok(!rows.some((r) => r.title.startsWith("저녁")));
});

test("아침 비행기(10:00)는 관광·조식 없이 06:30 출발", () => {
  const { d, plan } = lastDay("10:00");
  assert.equal(d.cells["오전"].v, LEAVE);
  const rows = buildTimetable(plan, DEFAULT_PREFS, q);
  assert.equal(rows.at(-1)!.time, "06:30");
  assert.ok(!rows.some((r) => r.kind === "visit" || r.kind === "meal"));
});
