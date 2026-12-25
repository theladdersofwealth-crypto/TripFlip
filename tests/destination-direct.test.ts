// P1 목적지 직접 선택: 검색 색인·boardKey 호환·공유 링크·점수/순서 정합
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY, loadPlans, loadQuery, resetStorageFallback, saveBoard, savePlan, saveQuery, type SavedPlan } from "../src/lib/flow";
import { loadBoard } from "../src/lib/boards";
import { boardKey, emptyBoard } from "../src/services/planner";
import { ALL_PLACES, ALL_REGIONS, TOP_COUNTRY_WINDOW, displayScore, scoreRegions } from "../src/services/regionScore";
import { buildDestinationIndex, chosung, nearbyRegionsForPlace, normalizeDestination, searchDestinations, withDirectDestination, withRecommendMode, withoutSearchFields, type DestinationPlaceRow } from "../src/lib/destinationSearch";
import { decodeShare, encodeShare } from "../src/lib/shareLink";
import { directRegionOf, resolveRegion } from "../src/lib/resolveRegion";
import worldRegions from "../scripts/world-regions.json";
import { DESTINATION_ALIASES } from "../src/data/destinationAliases";

const values = new Map<string, string>();
beforeEach(() => {
  values.clear();
  resetStorageFallback();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (k: string) => values.get(k) ?? null,
    setItem: (k: string, v: string) => { values.set(k, v); },
  } });
});

const countryEn = Object.fromEntries((worldRegions as { country: string; countryEn: string }[]).map((w) => [w.country, w.countryEn]));
const index = buildDestinationIndex(ALL_REGIONS, countryEn).entries;

test("색인은 358권역을 중복 없이 담고 앱 자료의 공항 코드·영문명만 쓴다", () => {
  assert.equal(index.length, ALL_REGIONS.length);
  assert.equal(new Set(index.map((e) => e.id)).size, index.length);
  const osaka = index.filter((e) => e.name === "오사카");
  assert.equal(osaka.length, 1, "시범 권역과 세계 권역 중복 제거");
  const tokyo = index.find((e) => e.id === "jap-tokyo")!;
  assert.equal(tokyo.airport, "HND");
  assert.equal(tokyo.countryEn, "Japan");
});

test("한글·초성·영문·공항 코드·국가로 찾고, 국가는 지원 도시 목록을 펼친다", () => {
  assert.equal(searchDestinations(index, "도쿄").cities[0].id, "jap-tokyo");
  assert.ok(searchDestinations(index, "ㄷㅋ").cities.some((e) => e.id === "jap-tokyo"));
  assert.equal(searchDestinations(index, "tokyo").cities[0].id, "jap-tokyo");
  assert.equal(searchDestinations(index, "HND").cities[0].id, "jap-tokyo");
  assert.equal(searchDestinations(index, "da nang").cities[0].id, "DN");
  const japan = searchDestinations(index, "일본").countries.find((c) => c.country === "일본")!;
  assert.ok(japan.cities.some((e) => e.id === "OS") && japan.cities.some((e) => e.id === "jap-tokyo"));
  assert.ok(searchDestinations(index, "japan").countries.some((c) => c.country === "일본"));
  assert.deepEqual(searchDestinations(index, "없는도시이름").cities, []);
  assert.equal(chosung("도쿄"), "ㄷㅋ");
});

test("같은 이름의 도시가 여러 나라에 있으면 나라를 붙여 구분한다", () => {
  const idx = buildDestinationIndex([
    { id: "a", name: "산호세", country: "미국", searchName: "San Jose" },
    { id: "b", name: "산호세", country: "코스타리카", searchName: "San Jose" },
    { id: "c", name: "도쿄", country: "일본", searchName: "Tokyo" },
  ], {}).entries;
  assert.deepEqual(idx.map((e) => e.label), ["산호세(미국)", "산호세(코스타리카)", "도쿄"]);
  assert.deepEqual(searchDestinations(idx, "산호세").cities.map((e) => e.id).sort(), ["a", "b"]);
});

test("미지원 도시는 다른 곳으로 바꾸지 않고, 그 이름의 장소가 등록된 권역만 안내한다", () => {
  const sight = ALL_PLACES.find((p) => p.region === "jap-tokyo" && p.name.length >= 3 && !index.some((e) => e.name === p.name))!;
  const rows: DestinationPlaceRow[] = [[sight.name, sight.en, sight.region]];
  assert.deepEqual(searchDestinations(index, sight.name).cities.filter((e) => e.name === sight.name), []);
  assert.deepEqual(nearbyRegionsForPlace(rows, index, sight.name).map((n) => n.region.id), ["jap-tokyo"]);
  assert.deepEqual(nearbyRegionsForPlace(rows, index, "전혀없는장소"), []);
});

test("목적지 값은 형식이 맞을 때만 읽고, 없는 권역 ID는 다른 권역으로 바꾸지 않는다", () => {
  assert.deepEqual(normalizeDestination({ mode: "direct", regionId: "jap-tokyo" }), { mode: "direct", regionId: "jap-tokyo" });
  assert.equal(normalizeDestination({ mode: "other", regionId: "jap-tokyo" }), undefined);
  assert.equal(normalizeDestination({ mode: "direct", regionId: "<script>" }), undefined);
  assert.equal(resolveRegion("jap-tokyo")?.name, "도쿄");
  assert.equal(directRegionOf({ ...DEFAULT_QUERY, destination: { mode: "direct", regionId: "no-such-region" } }), null);
});

test("모드 전환은 날짜·인원·객실·예산·취향을 그대로 둔다", () => {
  const q = { ...DEFAULT_QUERY, startDate: "2027-03-01", endDate: "2027-03-05", roomCount: 2, totalBudgetKrw: 4_000_000, budgetMode: "cap" as const, interests: ["미식" as const] };
  const direct = withDirectDestination(q, "jap-tokyo");
  assert.deepEqual(withRecommendMode(direct), q);
  assert.deepEqual(withoutSearchFields(direct), q);
});

test("boardKey는 목적지 값을 빼서 기존 저장 일정과 고정 칸을 그대로 복원한다", () => {
  const q = { ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-10" };
  const withDest = withDirectDestination(q, "NT");
  assert.equal(boardKey("NT", withDest), boardKey("NT", q));
  // 목적지 기능 전에 저장한 일정판(키에 destination 없음)
  const old = emptyBoard("NT", q);
  old.days[1].cells["오전"] = { v: "nt-ponagar", lock: true };
  saveBoard("NT", old);
  const restored = loadBoard("NT", boardKey("NT", withDest));
  assert.deepEqual(restored?.days[1].cells["오전"], { v: "nt-ponagar", lock: true });
  // 저장 계획(이전 형식 query) → 직접 선택 조건에서 열어도 같은 일정판
  const plan: SavedPlan = { id: "p-old", regionId: "NT", regionName: "나트랑", query: q, display: 70, booked: { flight: false, hotel: false }, createdAt: "2026-11-06", schemaVersion: 2, board: old };
  savePlan(plan);
  const loaded = loadPlans().find((p) => p.id === "p-old")!;
  assert.equal(loaded.query.destination, undefined);
  assert.deepEqual(loadBoard("NT", boardKey("NT", withDest), "p-old")?.days[1].cells["오전"], { v: "nt-ponagar", lock: true });
});

test("직접 선택 조건은 저장·계획에 선택 값으로 남고, 손상된 값은 버린다", () => {
  saveQuery(withDirectDestination({ ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-10" }, "jap-tokyo"));
  assert.deepEqual(loadQuery().destination, { mode: "direct", regionId: "jap-tokyo" });
  saveQuery({ ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-10", destination: { mode: "x" } as never });
  assert.equal("destination" in loadQuery(), false);
  const plan: SavedPlan = { id: "p-new", regionId: "jap-tokyo", regionName: "도쿄", query: withDirectDestination({ ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-10" }, "jap-tokyo"), display: 70, booked: { flight: false, hotel: false }, createdAt: "2026-12-19" };
  savePlan(plan);
  assert.deepEqual(loadPlans()[0].query.destination, { mode: "direct", regionId: "jap-tokyo" });
});

test("공유 링크: 목적지를 선택 값으로 담고, 예전 링크(값 없음)도 그대로 읽는다", () => {
  const base = { ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-10" };
  const s = encodeShare(withDirectDestination(base, "jap-tokyo"));
  assert.deepEqual(decodeShare(s)?.destination, { mode: "direct", regionId: "jap-tokyo" });
  const old = encodeShare(base);
  const decoded = decodeShare(old)!;
  assert.equal("destination" in decoded, false);
  assert.equal(decoded.startDate, base.startDate);
});

test("화면 점수는 정렬 점수의 단조 변환이라 같은 비행시간 묶음 안에서 순위와 역전되지 않는다", () => {
  const q = { ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-11" };
  const ranked = scoreRegions(q).filter((r) => r.status === "ranked");
  assert.ok(ranked.length > 10);
  for (const r of ranked) assert.equal(r.display, displayScore(r.score));
  for (let i = 1; i < ranked.length; i++) {
    if (ranked[i].overFlight !== ranked[i - 1].overFlight) continue;
    // 10위 안 같은 나라 3곳 제한으로 10위 경계에서는 점수가 뒤집힐 수 있다.
    if (!ranked[i].overFlight && i === TOP_COUNTRY_WINDOW) continue;
    assert.ok(ranked[i - 1].display >= ranked[i].display, `${ranked[i - 1].region.name} ${ranked[i - 1].display} < ${ranked[i].region.name} ${ranked[i].display}`);
  }
});

test("총액에 넣을 항공 표본이 없는 권역은 항공 미확인 감점과 총경비 미확인 표시를 받는다", () => {
  const q = { ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-11" };
  const ranked = scoreRegions(q).filter((r) => r.status === "ranked");
  const noFlightTotal = ranked.filter((r) => r.stay.flightBasis !== "date" && r.stay.flightBasis !== "month");
  assert.ok(noFlightTotal.length > 0);
  for (const r of noFlightTotal) {
    assert.ok(r.flags.some((f) => /항공.*실측 자료가 없어/.test(f)), `${r.region.name}: 항공 미확인 감점 없음`);
    assert.equal(r.stay.partyTotalKrw, null);
    assert.ok(r.flags.some((f) => f.startsWith("예상 총경비 미확인")), `${r.region.name}: 총경비 미확인 표시 없음`);
  }
});

test("지역 필터 밖에서 직접 고른 곳도 비행시간 경고를 받고, 영아 제외 안내가 붙는다", async () => {
  const { directPickWarnings } = await import("../src/lib/directPick");
  const q = { ...DEFAULT_QUERY, startDate: "2027-05-07", endDate: "2027-05-11", preferredAreas: ["southeast-asia" as const], maxFlightHours: 1 };
  const tokyo = scoreRegions(q, { includeOutsideAreas: true }).find((r) => r.region.id === "jap-tokyo")!;
  assert.ok(!scoreRegions(q).some((r) => r.region.id === "jap-tokyo"), "도쿄는 추천 후보 밖");
  assert.ok(directPickWarnings(tokyo, null, q.maxFlightHours).some((w) => w.startsWith("희망 비행시간 초과")));
  const infant = { ...q, preferredAreas: undefined, members: [
    { id: "a", relationship: "self" as const, age: 35, preferences: [] },
    { id: "b", relationship: "spouse" as const, age: 34, preferences: [] },
    { id: "c", relationship: "child" as const, age: 1, preferences: [] },
  ] };
  const nt = scoreRegions(infant as never, { includeOutsideAreas: true }).find((r) => r.region.id === "NT")!;
  assert.equal(nt.stay.infantExcludedCount, 1);
  assert.ok(directPickWarnings(nt, null, null).some((w) => w.includes("영아 1명")));
});

test("줄임말·표기 차이: LA·엘에이는 로스앤젤레스, 라스베가스는 라스베이거스가 맨 위", () => {
  const ids = new Set(ALL_REGIONS.map((r) => r.id));
  for (const id of Object.keys(DESTINATION_ALIASES)) assert.ok(ids.has(id), `없는 권역 ID: ${id}`);
  const idx = buildDestinationIndex(ALL_REGIONS, countryEn, DESTINATION_ALIASES).entries;
  const top = (q: string) => searchDestinations(idx, q).cities[0]?.id;
  for (const q of ["la", "LA", "L.A.", "엘에이", "로스앤젤레스", "로스엔젤레스", "los angeles", "LAX"]) assert.equal(top(q), "uni-losangeles", q);
  for (const q of ["라스베가스", "라스베이거스", "베가스", "vegas", "LAS"]) assert.equal(top(q), "uni-lasvegas", q);
  for (const q of ["ny", "NYC", "뉴욕", "new york"]) assert.equal(top(q), "uni-newyorkcity", q);
  assert.equal(top("sf"), "uni-sanfrancisco");
  assert.equal(top("호찌민"), "vie-hochiminhcity");
  assert.equal(top("싱가폴"), "sin-singapore");
  assert.equal(top("타이페이"), "tai-taipei");
  assert.equal(top("하와이"), "uni-honolulu");
  assert.equal(top("비엔나"), "aus-vienna");
});
