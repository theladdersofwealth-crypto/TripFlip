// P0 치명 결함 회귀 고정: 이동시간 단일 함수, 객실 가정, 항공 표본 수준.
import { test } from "node:test";
import { freshNhaTrang } from "./price-fixture";
import assert from "node:assert/strict";
import { ALL_REGIONS, estimateTripCost, scoreRegions, type RegionQuery } from "../src/services/regionScore";
import { byId, emptyBoard, isAllDay, isSpecial, landmarkCandidates, toDayPlan, type Board } from "../src/services/planner";
import { buildTimetable } from "../src/services/itineraryV1";
import { DEPARTURE_RETURN_BY_MIN, REGION_CORE_RADIUS_KM, hasCheckedPoint, legMinutes, routeMinutes, type Stop } from "../src/services/travelTime";
import { distanceFromCenterKm } from "../src/lib/geo";
import { normalizeParty, roomEstimate, type TravelMember } from "../src/lib/travelParty";
import { bookingComUrl, hotelSearchUrl, klookStayUrl } from "../src/services/booking";
import { setLiveSummary } from "../src/lib/livePrices";
// @ts-expect-error 수집 Worker의 순수 JS 모듈
import { buildSummary, mergeFlightAgg } from "../workers/collector/src/summary.js";
import { DEFAULT_PREFS } from "../src/lib/flow";

const member = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember =>
  ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const family = [member("a", "self", 38), member("b", "spouse", 36), member("c", "child", 4), member("d", "child", 2)];
const base: RegionQuery = { startDate: "2027-01-01", endDate: "2027-01-04", adults: 2, children: [], elders: false, pet: false, main: "관광", subs: [], perDay: 3, price: "상관없음", stay: "표준형" };
const VISITS = ["오전", "오후", "야간"] as const;
const visitsOf = (b: Board, i: number) => VISITS.flatMap((k) => {
  const c = b.days[i].cells[k];
  const p = c.v && !c.cont && !isSpecial(c.v) ? byId(c.v) : undefined;
  return p ? [p] : [];
});
const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));

test("마이애미 1일차: 사우스비치→말로리 스퀘어(직선 약 210km)에 이동 30분을 배정하지 않는다", () => {
  const south = byId("uni-miami-1")!, mallory = byId("uni-miami-tc2")!;
  const leg = legMinutes(south, mallory);
  assert.ok(leg.km! > 200 && leg.minutes >= 300, `${leg.km}km ${leg.minutes}분`);
  const board = emptyBoard("uni-miami", base);
  const landmarks = new Set(landmarkCandidates("uni-miami").map((p) => p.id));
  for (const [i] of board.days.entries()) {
    const visits = visitsOf(board, i);
    // 12/25 형님 결정: 좌표 미확인이어도 대표 명소(S·A·패키지 필수)는 자동 배정한다.
    assert.ok(visits.every((p) => hasCheckedPoint(p) || landmarks.has(p.id)), "좌표 미확인 후보는 대표 명소만 자동 배정한다");
    assert.ok(!visits.some((p) => p.id === mallory.id || p.id === "uni-miami-8"), "하루 왕복이 불가능한 원거리 후보는 자동 배정하지 않는다");
  }
  // 사용자가 직접 고른 원거리 배치는 시간표가 같은 함수로 이동시간을 계산해 30분으로 줄이지 않는다.
  const rows = buildTimetable({ day: 1, date: base.startDate, slots: [{ label: "오후", place: south }, { label: "저녁", place: mallory }], fullDay: false, arrival: true }, DEFAULT_PREFS);
  assert.ok(!rows.some((r) => r.kind === "move" && r.sub?.startsWith("약 30분")), rows.map((r) => `${r.time} ${r.title} ${r.sub}`).join("\n"));
  assert.ok(rows.some((r) => r.title.includes("말로리 스퀘어") && r.title.includes("시간 재조정 필요")));
});

test("일정판 구간 표시와 시간표 이동 행은 같은 legMinutes 값이다", () => {
  const board = emptyBoard("jap-tokyo", { ...base, perDay: 3 });
  for (const [i, d] of board.days.entries()) {
    const plan = toDayPlan(d, i + 1);
    const all = buildTimetable(plan, DEFAULT_PREFS);
    // 시간표의 관광 이동 행은 직전 장소(관광지 또는 좌표 있는 식당, 첫 구간은 거점)에서의 legMinutes와 일치한다.
    let prev: Stop = "base";
    all.forEach((r, k) => {
      if (r.kind === "visit") {
        const p = plan.slots.find((s) => s.place.name === r.title)?.place;
        const move = all[k - 1];
        if (p && move?.kind === "move" && move.title.startsWith("이동")) {
          assert.equal(toMin(move.end!) - toMin(move.time), legMinutes(prev, p, DEFAULT_PREFS.transport).minutes, `${i + 1}일차 ${p.name}`);
        }
        if (p) prev = p;
      }
      if (r.kind === "meal") {
        const m = [plan.meals?.점심, plan.meals?.저녁].find((x) => x && r.title.endsWith(x.name));
        if (m?.lat != null && m.lon != null && all[k - 1]?.title.startsWith("식당 이동")) prev = m;
      }
    });
  }
});

test("오사카 12/24~28 성인2+4세+2세: 출국일에 원거리 배치가 없고 공항 출발 전 숙소 복귀가 가능하다", () => {
  const q = normalizeParty({ ...base, startDate: "2026-12-24", endDate: "2026-12-28", perDay: 2, members: family });
  for (const region of ["OS", "jap-osaka"]) {
    const board = emptyBoard(region, q);
    const last = board.days.length - 1;
    const lastVisits = visitsOf(board, last);
    for (const p of lastVisits) {
      const d = distanceFromCenterKm(p);
      assert.ok(d != null && d <= REGION_CORE_RADIUS_KM, `${p.name} ${d}km`);
      assert.ok(!isAllDay(p));
    }
    // 기본 출발(09:15) + 점심 60분 + 거점 왕복 동선이 공항 출발 시각 안에 들어간다.
    assert.ok(9 * 60 + 15 + 60 + routeMinutes(lastVisits) <= DEPARTURE_RETURN_BY_MIN);
    for (const [i] of board.days.entries()) {
      for (const p of visitsOf(board, i)) {
        assert.ok(hasCheckedPoint(p), `${p.name}: 좌표 미확인 자동 배정`);
        // 권역 반경 밖(나라·교토·고베 등 근교)은 하루 전체 일정으로만, 도착·출국일에는 넣지 않는다.
        if ((distanceFromCenterKm(p) ?? 0) > REGION_CORE_RADIUS_KM) {
          assert.ok(i > 0 && i < last, `${p.name}이 ${i + 1}일차에 배치됨`);
          assert.equal(board.days[i].cells.오후.cont, true);
        }
      }
    }
    const rows = buildTimetable(toDayPlan(board.days[last], last + 1), DEFAULT_PREFS);
    assert.ok(!rows.some((r) => r.title.includes("시간 재조정 필요")));
  }
});

test("도쿄 성인2+4세+2세 3박, 예산 450만 원: 정원 불명 객실 가정으로 탈락시키지 않는다", () => {
  const tokyo = ALL_REGIONS.find((r) => r.id === "jap-tokyo")!;
  const q = normalizeParty({ ...base, members: family, totalBudgetKrw: 4_500_000, budgetMode: "cap" });
  const auto = estimateTripCost(tokyo, q);
  assert.equal(auto.roomEstimated, true);
  assert.deepEqual(auto.roomScenarios.map((s) => s.rooms), [1, 2], "성인 기준 1실 ~ 만 2세 이상 전원 기준 2실");
  assert.equal(auto.rooms, 1);
  assert.equal(auto.infantExcludedCount, 0, "만 2·4세는 좌석·식비 성인 기준");
  assert.notEqual(auto.budgetStatus, "over");
  const row = scoreRegions(q, { includeOutsideAreas: true }).find((r) => r.region.id === "jap-tokyo")!;
  assert.notEqual(row.status, "예산 밖");
  // 2실 시나리오가 예산을 넘으면 탈락 대신 예산 확인 필요로 분류하고 사유를 남긴다.
  if ((auto.roomScenarios[1].partyTotalKrw ?? 0) > 4_500_000) {
    assert.equal(auto.budgetStatus, "check");
    assert.ok(auto.budgetChecks.includes("room-capacity"));
    assert.equal(row.status, "예산 확인 필요");
  }
  // 사용자가 1실을 고르면 그 값으로 예산을 판정한다.
  const one = estimateTripCost(tokyo, { ...q, roomCount: 1 });
  assert.equal(one.rooms, 1);
  assert.deepEqual(one.roomScenarios.map((s) => s.rooms), [1]);
  assert.equal(one.partyTotalKrw, auto.roomScenarios[0].partyTotalKrw);
});

test("지정한 객실 수가 예산과 Booking·Agoda·Klook 세 링크에 똑같이 들어간다", () => {
  const tokyo = ALL_REGIONS.find((r) => r.id === "jap-tokyo")!;
  for (const roomCount of [1, 2, 3, null]) {
    const q = normalizeParty({ ...base, members: family, roomCount });
    const rooms = roomEstimate(q).rooms;
    if (roomCount != null) assert.equal(rooms, roomCount);
    assert.equal(estimateTripCost(tokyo, q).rooms, rooms);
    // 제휴 딥링크로 감싸져 있으면 실제 목적지 주소(url 파라미터)를 확인한다.
    const booking = new URL(bookingComUrl(tokyo, q));
    const bookingTarget = new URL(booking.searchParams.get("url") ?? booking.toString());
    assert.equal(bookingTarget.searchParams.get("no_rooms"), String(rooms));
    const agoda = new URL(hotelSearchUrl(tokyo, q));
    const agodaTarget = new URL(agoda.searchParams.get("url") ?? agoda.toString());
    assert.equal(agodaTarget.searchParams.get("rooms"), String(rooms));
    const klook = new URL(klookStayUrl(tokyo, q));
    const klookTarget = new URL(klook.searchParams.get("u") ?? klook.searchParams.get("url") ?? klook.toString());
    assert.equal(klookTarget.searchParams.get("room_num"), String(rooms));
  }
});

test("이전 저장 형식의 roomCount는 그대로 존중한다", () => {
  const saved = JSON.parse(JSON.stringify({ ...base, adults: 4, roomCount: 2 })) as RegionQuery;
  assert.deepEqual(roomEstimate(saved), { rooms: 2, estimated: false, scenarios: [2] });
  assert.deepEqual(roomEstimate({ ...saved, roomCount: null }), { rooms: 2, estimated: true, scenarios: [2] });
});

test("항공: 출발일·체류일 일치 표본을 우선하고, 없으면 월 최저 참고가(하한)로 표시해 예산 탈락에서 뺀다", () => {
  const nt = ALL_REGIONS.find((r) => r.id === "NT")!;
  const q: RegionQuery = { ...base, startDate: "2027-01-07", endDate: "2027-01-10", adults: 2 };
  const summary = freshNhaTrang;
  try {
    setLiveSummary(summary({ NHA: { "2027-01-07/2027-01-10": [520000, 3], "2027-01-07/2027-01-12": [410000, 2] } }));
    const exact = estimateTripCost(nt, q);
    assert.equal(exact.flightBasis, "date");
    assert.equal(exact.flightKrw, 520000);
    assert.deepEqual(exact.flightSample, { level: "date", samples: 3, lowerBound: false });

    setLiveSummary(summary());
    const month = estimateTripCost(nt, q);
    assert.equal(month.flightBasis, "month");
    assert.deepEqual(month.flightSample, { level: "month", samples: 1, lowerBound: true });
    // 하한 기준 총액이 예산을 넘어도, 숙박·식비만으로 넘지 않으면 탈락이 아니라 확인 필요다.
    const ground = month.partyTotalKrw! - month.flightKrw! * 2;
    const budget = Math.round((ground + month.partyTotalKrw!) / 2);
    const capped = { ...q, totalBudgetKrw: budget, budgetMode: "cap" as const };
    const checked = estimateTripCost(nt, capped);
    assert.equal(checked.budgetStatus, "check");
    assert.deepEqual(checked.budgetChecks, ["flight-lower-bound"]);
    assert.notEqual(scoreRegions(capped).find((r) => r.region.id === "NT")!.status, "예산 밖");
    // 날짜 일치 표본이면 같은 예산에서 초과를 확정한다.
    setLiveSummary(summary({ NHA: { "2027-01-07/2027-01-10": [month.flightKrw!, 2] } }));
    assert.equal(estimateTripCost(nt, capped).budgetStatus, "over");
  } finally { setLiveSummary(null); }
});

test("수집 요약은 출발일·귀국일이 같은 직항 왕복 표본을 따로 남긴다", () => {
  const snap = (p: number) => ({ world: { months: { "2027-01": [
    ["NHA", "2027-01-07", "2027-01-10", p, "KE", 0, 0],
    ["NHA", "2027-01-07", "2027-01-10", p + 50000, "KE", 0, 0],
    ["NHA", "2027-01-08", "2027-01-12", 410000, "KE", 0, 0],
    ["NHA", "2027-01-07", "2027-01-10", 1000, "KE", 1, 0],
  ] } }, routes: {} });
  const s = buildSummary([mergeFlightAgg(mergeFlightAgg(null, snap(200000)), snap(300000))], [], new Date("2026-12-19T00:00:00Z"));
  assert.deepEqual(s.flightDates.NHA, { "2027-01-07/2027-01-10": [250000, 2], "2027-01-08/2027-01-12": [410000, 2] });
  assert.deepEqual(s.flights.NHA["2027-01"], [250000, 2]);
});
