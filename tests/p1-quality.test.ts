import assert from "node:assert/strict";
import test from "node:test";
import { freshNhaTrang } from "./price-fixture";
import { liveFlightInfo, setLiveSummary, STATIC_FLIGHT_COLLECTED_AT } from "../src/lib/livePrices";
import { ALL_REGIONS, estimateTripCost, scoreRegions } from "../src/services/regionScore";
import { cellStops, autoAssignable, byId, emptyBoard } from "../src/services/planner";
import { decodeShare, encodeShare } from "../src/lib/shareLink";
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
test("만료된 집계만 예산에서 제외하고 관측일 누락과 정적 참고가는 구분한다", t => {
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
  assert.equal(mixed.budgetStatus, "over");
  assert.equal(mixed.priceSource.hotelInfo.expired, false);
  const staleFlight = freshNhaTrang();
  staleFlight.observed!["NHA|2027-01"] = "2020-01-01";
  setLiveSummary(staleFlight);
  assert.equal(estimateTripCost(nt, q).budgetStatus, "over", "유효한 숙박·식비만으로 초과");
  const stale = estimateTripCost(nt, { ...q, totalBudgetKrw: 4_000_000 });
  assert.deepEqual(stale.budgetChecks, ["price-age"]);
  assert.equal(stale.budgetStatus, "check");
});
test("푸꾸옥의 공개 좌표를 일정에 사용하고 행정구역과 좌표 없는 장소는 선점하지 않는다", () => {
  const ids = ["pq-hontom", "pq-prison", "pq-sao"];
  for (const id of ids) assert.ok(autoAssignable(byId(id)!), id);
  const p = byId("pq-sao")!;
  assert.ok(!autoAssignable({ ...p, tags: ["행정구역"] }));
  assert.ok(!autoAssignable({ ...p, tags: ["지역명"] }));
  assert.ok(!autoAssignable({ ...p, lat: undefined }));
  assert.ok(emptyBoard("PQ", q).days.some(d => Object.values(d.cells).some(c => cellStops(c).some(id => ids.includes(id)))));
});

import { DEFAULT_PREFS } from "../src/lib/flow";
import { buildTimetable, type DayPlan } from "../src/services/itineraryV1";
import { evaluate } from "../src/services/planner";
import { ALL_PLACES } from "../src/services/regionScore";
import { membersOf, personalFit } from "../src/lib/travelParty";

const family = { ...q, children: [{ actualAge: 4, height: null, band: "유아" as const }] };
const day: DayPlan = { day: 2, date: "2027-01-08", slots: [], fullDay: false };
test("실제 만 5세 미만만 가족 식사 시각 적용, 낮잠은 시각을 넣었을 때만(12/26)", () => {
  const prefs = { ...DEFAULT_PREFS, familyTimes: { lunch: "11:45", napStart: "13:00", napEnd: "14:00", dinner: "18:30" } };
  const rows = buildTimetable(day, prefs, family);
  for (const [name, at] of [["점심", "11:45"], ["낮잠", "13:00"], ["저녁","18:30"]])
    assert.equal(rows.find(r => r.title.includes(name))?.time, at);
  assert.equal(rows.find(r => r.title.includes("낮잠"))?.end, "14:00");
  for (const actualAge of [5, null]) {
    assert.deepEqual(buildTimetable(day, prefs, { ...family, children: [{ ...family.children[0], actualAge }] }), buildTimetable(day, DEFAULT_PREFS));
  }
  // 출국일·종일 장소 날에는 낮잠으로 숙소에 돌아오지 않는다.
  assert.ok(!buildTimetable({ ...day, departure: true }, prefs, family).some(r => r.title.includes("낮잠")));
  assert.ok(!buildTimetable({ ...day, fullDay: true, slots: [{ label: "하루", place: byId("jap-tokyo-592")! }] }, prefs, family).some(r => r.title.includes("낮잠")));
  // 기본값은 낮잠 없이 오전 장소 → 점심 → 오후 장소를 숙소에 들르지 않고 잇는다.
  const a = byId("jap-tokyo-594")!, b = byId("jap-tokyo-595")!;
  const chain = buildTimetable({ ...day, slots: [{ label: "오전", place: a }, { label: "오후", place: b }] }, DEFAULT_PREFS, family);
  assert.ok(!chain.some(r => r.title.includes("낮잠")));
  const visitA = chain.findIndex(r => r.title === a.name), visitB = chain.findIndex(r => r.title === b.name);
  assert.ok(visitA >= 0 && visitB > visitA);
  assert.ok(!chain.slice(visitA, visitB).some(r => r.title.startsWith("숙소 복귀")));
  const lunchAt = chain.find(r => r.title.startsWith("점심"))!.time;
  assert.ok(lunchAt >= "12:00" && lunchAt <= "13:00", lunchAt);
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
  assert.equal(e.label, "고가 · 직접 선택 가능");
});

test("집계 없이도 400만원 상한 추천과 100만원 초과·유연 감점을 유지한다", () => {
  setLiveSummary(null);
  const base = { ...DEFAULT_QUERY, adults: 2, startDate: "2027-01-10", endDate: "2027-01-14" };
  const cap = scoreRegions({ ...base, totalBudgetKrw: 4_000_000, budgetMode: "cap" });
  assert.equal(cap.filter(r => r.status === "ranked").length, 20);
  assert.ok(cap.every(r => !r.stay.budgetChecks.includes("price-age")));
  assert.ok(cap.some(r => r.stay.priceSource.hotelInfo.estimated && !r.stay.priceSource.hotelInfo.expired));
  const low = { ...base, totalBudgetKrw: 1_000_000 };
  assert.equal(scoreRegions({ ...low, budgetMode: "cap" }).filter(r => r.status === "예산 밖").length, 11);
  const flexible = scoreRegions({ ...low, budgetMode: "flexible" });
  assert.equal(flexible.filter(r => r.stay.overAtLowest).length, 21);
  assert.ok(flexible.some(r => r.flags.some(flag => flag.includes("희망 예산을 넘어"))));
});

test("권역과 이름이 겹치거나 County로 끝나는 좌표 확인 명소 19곳을 보존한다", () => {
  for (const id of [
    "chi-guilin-111", "tha-chiangrai-172", "tur-pamukkale-304", "bos-mostar-423", "swi-zermatt-500",
    "cze-eskkrumlov-509", "lao-vangvieng-515", "gre-fira-543", "nor-garapan-1080", "lao-vientiane-1271",
    "cro-dubrovnik-1282", "tha-kosamui-x17", "sri-sigiriya-1", "new-tekapo-2", "aus-hallstatt-1",
    "ita-como-1", "aus-uluru-1", "gre-meteora-1", "nam-sossusvlei-1",
  ]) assert.ok(autoAssignable(byId(id)!), id);
});

test("공유·구형 연령대만 있을 때는 만 5세 미만 동행 확인 후에만 가족 시간표를 쓴다", () => {
  const shared = decodeShare(encodeShare(family))!;
  assert.equal(shared.children[0].actualAge, undefined);
  const legacy = { ...q, children: [{ band: "영아" as const, height: null }] };
  for (const input of [legacy, shared]) {
    assert.deepEqual(buildTimetable(day, DEFAULT_PREFS, input), buildTimetable(day, DEFAULT_PREFS));
    assert.notDeepEqual(buildTimetable(day, DEFAULT_PREFS, input, true), buildTimetable(day, DEFAULT_PREFS));
  }
  assert.deepEqual(buildTimetable(day, DEFAULT_PREFS, q, true), buildTimetable(day, DEFAULT_PREFS));
});
