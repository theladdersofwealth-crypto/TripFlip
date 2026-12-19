import assert from "node:assert/strict";
import test from "node:test";
import { freshNhaTrang } from "./price-fixture";
import { liveFlightInfo, setLiveSummary, STATIC_FLIGHT_COLLECTED_AT } from "../src/lib/livePrices";
import { ALL_REGIONS, estimateTripCost } from "../src/services/regionScore";
import { autoAssignable, byId, emptyBoard } from "../src/services/planner";
import { DEFAULT_QUERY } from "../src/lib/flow";

const q = { ...DEFAULT_QUERY, startDate: "2027-01-07", endDate: "2027-01-10", totalBudgetKrw: 1 };
const nt = ALL_REGIONS.find(r => r.id === "NT")!;
test("공항과 도시가 같은 달·날짜에 겹치면 HND를 사용하고 무효 표본은 TYO로 보완한다", t => {
  t.after(() => setLiveSummary(null));
  const pair = q.startDate + "/" + q.endDate;
  setLiveSummary({ ...freshNhaTrang(), flights: {
    TYO: { "2027-01": [300000, 4], "2027-02": [250000, 2] },
    HND: { "2027-01": [410000, 1], "2027-02": [0, 0] },
  }, flightDates: { TYO: { [pair]: [200000, 1] }, HND: { [pair]: [420000, 2] } } });
  const month = liveFlightInfo("jap-tokyo", q.startDate)!;
  assert.deepEqual([month.code, month.krw, month.month], ["HND", 410000, "2027-01"]);
  assert.equal(liveFlightInfo("jap-tokyo", "2027-02-01")?.code, "TYO");
  const exact = liveFlightInfo("jap-tokyo", q.startDate, q.endDate)!;
  assert.deepEqual([exact.code, exact.krw, exact.dates], ["HND", 420000, pair]);
});
test("개별 관측일 만료·누락은 최신 요약 갱신과 무관하게 예산 확인 필요", t => {
  t.after(() => setLiveSummary(null));
  const s = freshNhaTrang();
  s.observed!["NT|30"] = "2020-01-01";
  setLiveSummary(s);
  const expired = estimateTripCost(nt, q);
  assert.equal(expired.budgetStatus, "check");
  assert.equal(expired.priceSource.hotelInfo.expired, true);
  assert.equal(expired.priceSource.flightInfo.expired, false);
  setLiveSummary({ ...s, observed: undefined, flights: {} });
  const mixed = estimateTripCost(nt, q);
  assert.equal(mixed.priceSource.hotelInfo.observedAt, null);
  assert.equal(mixed.priceSource.flightInfo.observedAt, STATIC_FLIGHT_COLLECTED_AT);
  assert.equal(mixed.budgetStatus, "check");
});
test("푸꾸옥의 공개 좌표를 일정에 사용하고 행정구역과 좌표 없는 장소는 선점하지 않는다", () => {
  const ids = ["pq-hontom", "pq-prison", "pq-sao"];
  for (const id of ids) assert.ok(autoAssignable(byId(id)!), id);
  const p = byId("pq-sao")!;
  assert.ok(!autoAssignable({ ...p, name: "푸꾸옥" }));
  assert.ok(!autoAssignable({ ...p, en: "Example Province" }));
  assert.ok(!autoAssignable({ ...p, lat: undefined }));
  assert.ok(emptyBoard("PQ", q).days.some(d => Object.values(d.cells).some(c => ids.includes(c.v ?? ""))));
});

import { DEFAULT_PREFS } from "../src/lib/flow";
import { buildTimetable, type DayPlan } from "../src/services/itineraryV1";
import { evaluate } from "../src/services/planner";
import { ALL_PLACES } from "../src/services/regionScore";
import { membersOf, personalFit } from "../src/lib/travelParty";

const family = { ...q, children: [{ actualAge: 4, height: null, band: "유아" as const }] };
const day: DayPlan = { day: 2, date: "2027-01-08", slots: [], fullDay: false };
test("실제 만 5세 미만만 가족 시간 적용, 식사·낮잠 변경과 충돌 안내", () => {
  const prefs = { ...DEFAULT_PREFS, familyTimes: { lunch: "11:45", napStart: "13:00", napEnd: "14:00", dinner: "18:30" } };
  const rows = buildTimetable(day, prefs, family);
  for (const [name, at] of [["점심", "11:45"], ["낮잠", "13:00"], ["저녁","18:30"]])
    assert.equal(rows.find(r => r.title.includes(name))?.time, at);
  assert.equal(rows.find(r => r.title.includes("낮잠"))?.end, "14:00");
  for (const actualAge of [5, null]) {
    assert.deepEqual(buildTimetable(day, prefs, { ...family, children: [{ ...family.children[0], actualAge }] }), buildTimetable(day, DEFAULT_PREFS));
  }
  const departure = buildTimetable({ ...day, departure: true }, prefs, family);
  assert.ok(departure.some(r => r.title.includes("낮잠") && r.sub?.includes("공항")));
  const full = buildTimetable({ ...day, fullDay: true, slots: [{ label: "하루", place: byId("jap-tokyo-592")! }] }, prefs, family);
  assert.ok(full.some(r => r.title.includes("시간 충돌") && r.sub?.includes("복귀")));
  assert.ok(full.some(r => r.title.includes("낮잠")));
  const far = buildTimetable({ ...day, meals: { 점심: byId("pq-prison")! } }, DEFAULT_PREFS, family);
  assert.ok(far.some(r => r.title.includes("충돌") && r.sub?.includes("낮잠")));
  assert.ok(far.some(r => r.title === "점심 · 식당 미정" && r.time === "12:00"));
  const meal = buildTimetable({ ...day, meals: { 점심: byId("wv-09deca491659ddc355")! } }, DEFAULT_PREFS, family);
  assert.ok(meal.some(r => r.title.includes("숙소 복귀") && r.end! <= "13:30"));
});
test("유모차 미확인·확인 고가만 후순위이며 등급은 유지", () => {
  const p = byId("pq-sao")!;
  const stroller = { ...family, members: membersOf(family).map(m => ({ ...m, stroller: true })) };
  const fit = personalFit(p, stroller);
  assert.ok(fit.factor < personalFit(p, family).factor);
  assert.ok(fit.flags.some(f => f.includes("유모차") && f.includes("감점")));
  const high = ALL_PLACES.find(p => p.grade == null && p.dining?.mapRecord?.status === "confirmed" && p.dining.mapRecord.priceLevel === "고")!;
  const state = { condition: "보통", weather: "맑음" } as const;
  const e = evaluate(high, family, state);
  assert.ok(e.total < evaluate(high, q, state).total && !e.blockedBy);
  assert.equal(high.grade, null);
});
