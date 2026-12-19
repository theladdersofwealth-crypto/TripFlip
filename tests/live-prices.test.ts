import assert from "node:assert/strict";
import test from "node:test";
import { REGIONS_V1 } from "../src/data/regionsV1";
import { currentKrwPerUsd, liveFlightKrw, liveHotelPrices, setLiveSummary, staticFlightInfo } from "../src/lib/livePrices";
import { KRW_PER_USD } from "../src/data/worldPrices";
import type { LiveSummary } from "../src/lib/livePrices";
import { estimateTripCost, normalizeStayTier } from "../src/services/regionScore";
import type { RegionQuery } from "../src/services/regionScore";
// @ts-expect-error 수집 Worker의 순수 JS 모듈
import { buildSummary, mergeFlightAgg, mergeHotelAgg } from "../workers/collector/src/summary.js";

const q: RegionQuery = { startDate: "2027-01-07", endDate: "2027-01-10", adults: 2, children: [], elders: false, pet: false,
  main: "휴양", subs: [], perDay: 2, price: "상관없음", stay: "표준형" };
const NT = REGIONS_V1.find((r) => r.id === "NT")!;

test("수집 회차 합계 → 평균가 요약", () => {
  const snap = (p: number) => ({ world: { months: { "2027-01": [
    ["NHA", "2027-01-07", "2027-01-10", p, "KE", 0, 0],
    ["NHA", "2027-01-07", "2027-01-10", p + 50000, "KE", 0, 0],
    ["NHA", "2027-01-07", "2027-01-10", 30000, "KE", 1, 0],
    ["NHA", "2027-01-07", "2027-01-10", 30000, "KE", 0, 1],
    ["PRG", "2027-01-07", "2027-01-10", 30000, "KE", 0, null],
  ] } }, routes: {} });
  const day = mergeFlightAgg(mergeFlightAgg(null, snap(200000)), snap(300000));
  const hotel = mergeHotelAgg(mergeHotelAgg(null, [["NT", "k1", "2026-11-24", 40], ["NT", "k2", "2026-11-24", null]]), [["NT", "k1", "2026-12-10", 60]]);
  const s = buildSummary([{ ...day, observedAt: "2026-11-08" }], [{ ...hotel, observedAt: "2026-11-09" }], new Date("2026-11-10T00:00:00Z"));
  assert.equal(s.observed["NHA|2027-01"], "2026-11-08");
  assert.equal(s.observed["NHA|2027-01-07/2027-01-10"], "2026-11-08");
  assert.equal(s.observed["NT|k1"], "2026-11-09");
  assert.deepEqual(s.flights.NHA["2027-01"], [250000, 2]);
  assert.deepEqual(s.hotels.NT, [[50, 2, "k1"]]);
  assert.equal(s.v, 2);
  assert.equal(s.flightMode, "nonstop");
  assert.equal(s.flights.PRG, undefined);
  assert.equal(s.counts.flightSnapshots, 2);
});

test("평균가가 있으면 예상 경비에 쓰고, 없으면 앱 자료로 돌아간다", () => {
  setLiveSummary(null);
  const before = estimateTripCost(NT, q);
  assert.equal(before.priceSource.flight, "static");
  assert.equal(before.flightKrw, staticFlightInfo("vie-nhatrang", q.startDate)?.krw);

  const live: LiveSummary = { v: 2, updatedAt: "2026-11-10T02:15:00Z", windowDays: 14, days: { flight: 3, hotel: 3 }, counts: { flightSnapshots: 9, hotelBatches: 66 },
    flights: { NHA: { "2027-01": [389000, 9], "2026-12": [245000, 9] } },
    hotels: { NT: [30, 40, 50, 60, 70, 80].map((usd) => [usd, 3] as [number, number]) } };
  setLiveSummary(live);
  assert.equal(liveFlightKrw("vie-nhatrang", q.startDate), null, "구버전 경유 혼합 집계는 제외");
  assert.ok(liveHotelPrices("vie-nhatrang"), "숙소 자료는 계속 사용");
  live.flightMode = "nonstop";
  setLiveSummary(live);
  assert.equal(liveFlightKrw("vie-nhatrang", "2027-01-07"), 389000);
  assert.equal(liveFlightKrw("vie-nhatrang", "2027-09-01"), 317000);
  assert.deepEqual(liveHotelPrices("vie-nhatrang"), [30, 40, 50, 60, 70, 80]);
  const after = estimateTripCost(NT, q);
  assert.equal(after.flightKrw, 389000);
  assert.equal(after.priceSource.flight, "live");
  assert.equal(after.priceSource.hotel, "live");
  assert.ok(after.hotelNightUsd! >= 30 && after.hotelNightUsd! <= 80);
  // 시범 외 권역(권역 id 그대로)도 같은 방식으로 읽는다
  setLiveSummary({ ...live, hotels: { "vie-hoian": [20, 25, 30, 35, 40].map((usd) => [usd, 2] as [number, number]) } });
  assert.deepEqual(liveHotelPrices("vie-hoian"), [20, 25, 30, 35, 40]);
  assert.equal(liveHotelPrices("vie-nhatrang"), null, "5곳 미만이면 쓰지 않는다");
  setLiveSummary(null);
});

test("숙소 목록이 없는 권역도 3단계 숙소 기준(실속형·표준형·고급형)에 따라 1박 가격이 달라지며 구버전 표기도 호환된다", () => {
  setLiveSummary(null);
  const region = REGIONS_V1.find((r) => r.id === "NT")!;
  const world = { ...region, id: "vie-halong", country: "베트남" };
  const low = estimateTripCost(world, { ...q, stay: "실속형" }).hotelNightUsd!;
  const mid = estimateTripCost(world, { ...q, stay: "표준형" }).hotelNightUsd!;
  const high = estimateTripCost(world, { ...q, stay: "고급형" }).hotelNightUsd!;
  assert.ok(low < mid && mid < high, `${low} < ${mid} < ${high}`);
  assert.ok(high > low * 2.4, `${low} → ${high}`);
  assert.equal(normalizeStayTier("가성비"), "실속형");
  assert.equal(normalizeStayTier("가심비"), "표준형");
  assert.equal(normalizeStayTier("프리미엄"), "고급형");
  assert.equal(normalizeStayTier("하이엔드"), "고급형");
  assert.equal(normalizeStayTier("low"), "실속형");
  assert.equal(normalizeStayTier("mid"), "표준형");
  assert.equal(normalizeStayTier("high"), "고급형");
});

test("직항 수집 표본이 없으면 혼합 구버전 가격이나 거리 추정값으로 채우지 않는다", async () => {
  const { ALL_REGIONS } = await import("../src/services/regionScore");
  const prague = ALL_REGIONS.find((r) => r.id === "cze-prague") ?? ALL_REGIONS.find((r) => r.airportCode === "prg")!;
  assert.ok(prague);
  const legacy: LiveSummary = { v: 2, updatedAt: "2026-11-28", windowDays: 14, days: { flight: 1, hotel: 0 },
    counts: { flightSnapshots: 1, hotelBatches: 0 }, flights: { PRG: { "2027-05": [910000, 1] } }, hotels: {} };
  try {
    setLiveSummary(legacy);
    const fare = estimateTripCost(prague, { ...q, startDate: "2027-05-13", endDate: "2027-05-17", totalBudgetKrw: 2000000 });
    assert.equal(fare.flightKrw, null);
    assert.equal(fare.partyTotalKrw, null);
    assert.equal(fare.budgetStatus, "unknown");
  } finally { setLiveSummary(null); }
});

test("동·중부유럽 상한 검색에서 직항 가격 미확인 후보를 예산 안 추천과 분리한다", async () => {
  const { scoreRegions } = await import("../src/services/regionScore");
  setLiveSummary(null);
  const results = scoreRegions({ ...q, main: "관광", subs: [], startDate: "2027-05-13", endDate: "2027-05-17",
    maxFlightHours: 8, preferredAreas: ["central-eastern-europe"], budgetMode: "cap", totalBudgetKrw: 10000000 });
  const prague = results.find((r) => r.region.id === "cze-prague")!;
  assert.equal(prague.status, "예산 확인 필요");
  assert.equal(prague.stay.budgetStatus, "unknown");
  assert.ok(results.filter((r) => r.status === "ranked").every((r) => r.stay.budgetStatus === "within"));
});

test("다른 달 직항은 참고로 남기고 총액·예산 판정에는 넣지 않는다", () => {
  const summary: LiveSummary = { v: 2, flightMode: "nonstop", updatedAt: "2026-11-28", windowDays: 14,
    days: { flight: 1, hotel: 1 }, counts: { flightSnapshots: 1, hotelBatches: 1 },
    flights: { NHA: { "2027-02": [399000, 1] } }, hotels: {} };
  try {
    setLiveSummary(summary);
    const month = estimateTripCost(NT, { ...q, budgetMode: "cap", totalBudgetKrw: 2000000 });
    assert.equal(month.flightBasis, "month");
    assert.equal(month.priceSource.flight, "static", "같은 달 앱 수집본을 다른 달 최근값보다 우선");
    const missing = estimateTripCost(NT, { ...q, startDate: "2027-05-13", endDate: "2027-05-17", budgetMode: "cap", totalBudgetKrw: 2000000 });
    assert.equal(missing.flightBasis, "median");
    assert.equal(missing.flightKrw, 399000);
    assert.equal(missing.partyTotalKrw, null);
    assert.equal(missing.budgetStatus, "unknown");
    assert.ok(missing.partialPerTravelerKrw! > 0);
  } finally { setLiveSummary(null); }
});

test("동일 도착지·출발월 20표본부터 10%씩 절사하고 구캐시는 평균을 유지한다", () => {
  const values = [1, 20000, ...Array<number>(16).fill(300000), 900000, 9000000];
  let agg = null;
  for (const price of values) agg = mergeFlightAgg(agg, { world: { months: { "2027-01": [
    ["NHA", "2027-01-09", "2027-01-12", price, "KE", 0, 0],
    ["NHA", "2027-01-09", "2027-01-12", 1, "KE", 1, 0],
  ] } } });
  const at = new Date("2026-11-28");
  assert.deepEqual(buildSummary([agg], [], at).flights.NHA["2027-01"], [300000, 20, "trim10"]);
  assert.deepEqual(buildSummary([agg, { snapshots: 1, dest: { NHA: { "2027-01": [301000, 1] } } }], [], at).flights.NHA["2027-01"], [715000, 21]);
});

test("수집 환율이 유효하면 동적으로 반영하고, 없거나 비정상이면 정적 환율로 폴백한다", () => {
  try {
    setLiveSummary(null);
    assert.deepEqual(currentKrwPerUsd(), { rate: KRW_PER_USD, source: "static", observedAt: null });

    const at = new Date("2026-12-09T00:00:00Z");
    const built = buildSummary([], [], at, [], "", { krwPerUsd: 1385.64, observedAt: "2026-12-08", source: "ECB (Frankfurter)" });
    assert.deepEqual(built.fx, { krwPerUsd: 1385.6, observedAt: "2026-12-08", source: "ECB (Frankfurter)" });

    setLiveSummary({ ...built, hotels: { NT: [100, 100, 100, 100, 100].map((u) => [u, 2] as [number, number]) } });
    assert.deepEqual(currentKrwPerUsd(), { rate: 1385.6, source: "live", observedAt: "2026-12-08" });
    const costLive = estimateTripCost(NT, q);
    assert.equal(costLive.priceSource.fx, "live");
    assert.equal(costLive.priceSource.fxObservedAt, "2026-12-08");

    // 비정상 환율(범위 밖)은 무시하고 정적 폴백
    setLiveSummary({ ...built, fx: { krwPerUsd: 10, observedAt: "2026-12-08" } });
    assert.equal(currentKrwPerUsd().rate, KRW_PER_USD);
    assert.equal(currentKrwPerUsd().source, "static");
  } finally {
    setLiveSummary(null);
  }
});

test("만 2세 미만 영아는 성인 100% 좌석·식비 추정에서 제외해 가족 예산 과대 산출을 방지한다", () => {
  setLiveSummary(null);
  const baseQ = { ...q, roomCount: 1 };
  const coupleCost = estimateTripCost(NT, baseQ);
  const withInfant = estimateTripCost(NT, {
    ...baseQ,
    members: [
      { id: "a1", name: "본인", relationship: "self", age: 35, mobility: "standard", stroller: false, preferences: [] },
      { id: "a2", name: "배우자", relationship: "spouse", age: 34, mobility: "standard", stroller: false, preferences: [] },
      { id: "c1", name: "아기", relationship: "child", age: 1, mobility: "standard", stroller: true, preferences: [] },
    ],
  });
  const withChild = estimateTripCost(NT, {
    ...baseQ,
    members: [
      { id: "a1", name: "본인", relationship: "self", age: 35, mobility: "standard", stroller: false, preferences: [] },
      { id: "a2", name: "배우자", relationship: "spouse", age: 34, mobility: "standard", stroller: false, preferences: [] },
      { id: "c1", name: "초등", relationship: "child", age: 8, mobility: "standard", stroller: false, preferences: [] },
    ],
  });
  assert.equal(withInfant.infantExcludedCount, 1);
  assert.equal(withChild.infantExcludedCount, 0);
  assert.equal(withInfant.partyTotalKrw, coupleCost.partyTotalKrw);
  assert.ok(withChild.partyTotalKrw! > withInfant.partyTotalKrw!);
});
