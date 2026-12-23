import { freshNhaTrang } from "./price-fixture";
import { setLiveSummary } from "../src/lib/livePrices";
import assert from "node:assert/strict";
import test from "node:test";
import { PLACES_V1, REGIONS_V1 } from "../src/data/regionsV1";
import { PLACE_FIT } from "../src/data/placeFit";
import { PLACE_ATTRS } from "../src/data/placeAttrs";
import { KRW_PER_USD } from "../src/data/worldPrices";
import { conceptWeight, coreInterests, dayVisitCapacity, membersOf, normalizeParty, personalFit, plannedVisitCount, roomEstimate } from "../src/lib/travelParty";
import type { TravelMember } from "../src/lib/travelParty";
import { ALL_PLACES, estimateTripCost, isMealPlace, scoreRegions } from "../src/services/regionScore";
import type { RegionQuery } from "../src/services/regionScore";

function query(extra: Partial<RegionQuery> = {}): RegionQuery {
  return { startDate: "2027-05-07", endDate: "2027-05-10", adults: 2, children: [], elders: false, pet: false,
    main: "휴양", subs: ["액티비티"], perDay: 2, price: "상관없음", stay: "표준형", ...extra };
}
function member(id: string, extra: Partial<TravelMember> = {}): TravelMember {
  return { id, name: id, relationship: "other", age: null, mobility: "standard", stroller: false, preferences: [], ...extra };
}

test("성인 자녀·부모님·유아의 실제 구성으로 인원과 연령대를 계산한다", () => {
  const q = normalizeParty(query({ members: [
    member("나", { relationship: "self", age: 45 }), member("성인 자녀", { relationship: "child", age: 20 }),
    member("유아", { relationship: "child", age: 2, stroller: true }), member("부모님", { relationship: "parent", age: 70 }),
  ] }));
  assert.equal(q.adults, 3);
  assert.deepEqual(q.children, [{ band: "영아", height: null, actualAge: 2 }]);
  assert.equal(q.elders, true);
  assert.equal(membersOf(q).find((m) => m.relationship === "parent")!.mobility, "standard");
});

test("예전 자녀 나이대를 실제 나이로 만들어 저장하지 않는다", () => {
  const m = membersOf(query({ children: [{ band: "유아", height: null }] })).at(-1)!;
  assert.equal(m.age, null);
  assert.equal(m.childBand, "유아");
});

test("메인 > 서브1 > 서브2 순서대로 가중치가 줄어든다", () => {
  const q = query({ interests: ["휴양", "액티비티", "관광"] });
  assert.equal(conceptWeight(["휴양"], q), 1);
  assert.equal(conceptWeight(["액티비티"], q), 0.8);
  assert.equal(conceptWeight(["관광"], q), 0.65);
  assert.equal(conceptWeight(["액티비티", "휴양"], q), 1, "여러 테마에 걸치면 가장 앞 순서로");
  assert.equal(conceptWeight(["관광"], query({ interests: ["휴양", "액티비티"] })), 0);
  assert.equal(conceptWeight(["액티비티"], query()), 0.5, "예전 저장 조건은 기존 메인/서브 비율을 유지한다");
});

test("구성원의 서로 다른 희망을 여행 전체의 핵심 취향으로 모은다", () => {
  const q = query({ interests: ["휴양"], members: [member("나", { preferences: ["휴양"] }), member("배우자", { preferences: ["액티비티"] })] });
  assert.deepEqual(coreInterests(q), ["휴양", "액티비티"]);
});

test("추천에 필요한 장소 수는 첫날과 마지막 날의 실제 관광 칸과 일치한다", () => {
  assert.equal(plannedVisitCount(query({ perDay: 1 })), 4);
  assert.equal(plannedVisitCount(query({ perDay: 2 })), 6);
  assert.equal(plannedVisitCount(query({ perDay: 3 })), 9);
  assert.deepEqual([0, 1, 2, 3].map((d) => dayVisitCapacity(3, d, 4)), [2, 3, 3, 1]);
  assert.equal(plannedVisitCount(query({ startDate: "bad" })), 0);
});

test("객실 수 미정이면 성인 기준~만 2세 이상 전원 기준 시나리오를 만들고, 사용자 선택을 존중한다", () => {
  const q = query({ adults: 4, children: [{ band: "영아", height: null }, { band: "초등", height: null }] });
  // 영아를 객실 인원에 넣어 실 수를 늘리지 않는다: 성인 4명 → 2실, 만 2세 이상 5명 → 3실.
  assert.deepEqual(roomEstimate(q), { rooms: 2, estimated: true, scenarios: [2, 3] });
  assert.deepEqual(roomEstimate({ ...q, roomCount: 1 }), { rooms: 1, estimated: false, scenarios: [1] }, "가족실 1개 요청을 인원만으로 거절하지 않는다");
});

test("3박 4일 경비에 숙박 3박과 식비 4일을 구분하고 전체 인원을 반영한다", () => {
  const q = query({ startDate: "2027-01-07", endDate: "2027-01-10", roomCount: 2 });
  const cost = estimateTripCost(REGIONS_V1.find((r) => r.id === "NT")!, q);
  assert.equal(cost.nights, 3);
  assert.equal(cost.rooms, 2);
  const expected = Math.round(cost.flightKrw! * 2 + (cost.hotelNightUsd! * 2 * 3 + cost.foodPerDayUsd! * 2 * 4) * KRW_PER_USD);
  assert.equal(cost.partyTotalKrw, expected);
  assert.equal(cost.totalKrw, Math.round(expected / 2));
  assert.equal(cost.estimated, true, "과거 수집 가격도 해당 여행 날짜의 확정 견적이 아니다");
});

test("전체 예산은 유연한 희망과 상한 필터를 구분한다", (t) => {
  setLiveSummary(freshNhaTrang());
  t.after(() => setLiveSummary(null));
  const soft = scoreRegions(query({ startDate: "2027-01-07", endDate: "2027-01-10", totalBudgetKrw: 1, budgetMode: "flexible" }));
  const nt = soft.find((r) => r.region.id === "NT")!;
  assert.equal(nt.stay.budgetStatus, "over");
  assert.equal(nt.status, "ranked");
  const strict = scoreRegions(query({ startDate: "2027-01-07", endDate: "2027-01-10", totalBudgetKrw: 1, budgetMode: "cap" }));
  assert.equal(strict.find((r) => r.region.id === "NT")!.status, "예산 밖");
  assert.equal(estimateTripCost(REGIONS_V1[0], query()).budgetStatus, "unset");
});

test("부모님 동행만으로 급경사 장소를 강제 제외하지 않는다", () => {
  const p = PLACES_V1.find((x) => x.id === "nt-baho")!;
  const active = query({ members: [member("부모님", { relationship: "parent", age: 70 })] });
  const limited = query({ members: [member("부모님", { relationship: "parent", age: 70, mobility: "limited" })] });
  assert.ok(personalFit(p, limited).factor < personalFit(p, active).factor);
  assert.equal(scoreRegions(active).find((r) => r.region.id === "NT")!.excluded.length, 0);
});

test("구성원 8유형 판정 0점(불가)은 추천 후보에서 빼고, 판정이 없으면 빼지 않는다", () => {
  const p = PLACES_V1.find((x) => x.id === "nt-beach")!;
  const before = PLACE_FIT[p.id];
  const q = query({ endDate: "2027-05-20", members: [member("나", { relationship: "self" }), member("배우자", { relationship: "spouse" })] });
  try {
    delete PLACE_FIT[p.id];
    const open = scoreRegions(q).find((r) => r.region.id === "NT")!;
    assert.ok(!open.excluded.some((e) => e.place.id === p.id));
    PLACE_FIT[p.id] = [1, 0, 5, 5, 5, 5, 5, 5, 5];
    const nt = scoreRegions(q).find((r) => r.region.id === "NT")!;
    assert.ok(!nt.top.some((t) => t.place.id === p.id));
    assert.ok(nt.excluded.some((e) => e.place.id === p.id && e.reason.includes("부부 동행 불가")));
  } finally {
    if (before) PLACE_FIT[p.id] = before;
    else delete PLACE_FIT[p.id];
  }
});

test("식당·카페를 하루 관광 장소 수에 섞어 채우지 않는다", () => {
  const results = scoreRegions(query({ interests: ["휴양", "액티비티", "미식"] }));
  assert.ok(results.flatMap((r) => r.top).every((t) => !isMealPlace(t.place)));
});


test("아이 동행 계수: 만 5~12세는 상 1 · 중 0.9 · 하 0.7 · 미확인 0.9 (성인2·아이2)", (t) => {
  const place = { ...PLACES_V1[0], id: "kid-fit-fixture" };
  const q = query({ children: [{ band: "초등", height: null }, { band: "초등", height: null }] });
  t.after(() => { delete PLACE_ATTRS[place.id]; delete PLACE_FIT[place.id]; });
  const factor = () => personalFit(place, q).factor;
  assert.ok(Math.abs(factor() - 0.9) < 1e-10);
  assert.match(personalFit(place, q).flags.join(" "), /아이 동행 적합도 미확인/);
  assert.equal(personalFit(place, query()).factor, 1);
  PLACE_ATTRS[place.id] = ["오전", 60, "상"];
  assert.equal(factor(), 1);
  PLACE_ATTRS[place.id][2] = "중";
  assert.ok(Math.abs(factor() - 0.9) < 1e-10);
  PLACE_ATTRS[place.id][2] = "하";
  assert.ok(Math.abs(factor() - 0.7) < 1e-10);
  // 구성원 8유형 판정이 있으면 아이 적합보다 우선한다.
  PLACE_FIT[place.id] = Array(9).fill(5);
  assert.equal(factor(), 1);
});

test("아이 동행 계수: 만 0~4세는 하 0.5, 힘든 곳 ×0.8, 가장 낮은 구성원 기준", (t) => {
  const place = { ...PLACES_V1[0], id: "young-fit-fixture", tags: ["사진촬영"] };
  t.after(() => { delete PLACE_ATTRS[place.id]; });
  const young = query({ members: [member("나", { relationship: "self" }), member("아이", { relationship: "child", age: 2 })] });
  const older = query({ members: [member("나", { relationship: "self" }), member("아이", { relationship: "child", age: 8 })] });
  PLACE_ATTRS[place.id] = ["오전", 60, "하"];
  assert.ok(Math.abs(personalFit(place, young).factor - 0.5) < 1e-10);
  assert.ok(Math.abs(personalFit(place, older).factor - 0.7) < 1e-10);
  PLACE_ATTRS[place.id] = ["종일", 360, "하"];
  assert.ok(Math.abs(personalFit(place, young).factor - 0.4) < 1e-10);
});

test("Claude 동행 불가 판정은 해당 유형이 있을 때만 막고, 모든 id가 실제 장소다", async () => {
  const { COMPANION_BLOCKS } = await import("../src/data/companionBlocks");
  const ids = new Set(ALL_PLACES.map((p) => p.id));
  for (const id of Object.keys(COMPANION_BLOCKS)) assert.ok(ids.has(id), id);
  const p = ALL_PLACES.find((x) => x.id === "nor-bergen-10")!;
  const baby = query({ members: [member("나", { relationship: "self" }), member("아기", { relationship: "child", age: 1 })] });
  const grade = query({ members: [member("나", { relationship: "self" }), member("아이", { relationship: "child", age: 9 })] });
  assert.equal(personalFit(p, baby).blockedBy, "영유아");
  assert.equal(personalFit(p, grade).blockedBy, undefined);
});
