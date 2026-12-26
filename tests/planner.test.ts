import { test } from "node:test";
import assert from "node:assert/strict";
import { PLACE_ATTRS } from "../src/data/placeAttrs";
import { PLACE_FIT } from "../src/data/placeFit";
import type { PlaceV1 } from "../src/data/regionsV1";
import { ALL_PLACES } from "../src/services/regionScore";
import type { RegionQuery } from "../src/services/regionScore";
import { ARRIVE, LEAVE, boardKey, cellStops, candidates, completeBoard, emptyBoard, evaluate, isSpecial, optimize, repairDaytimeNightVisits, scheduleQuery, toDayPlan } from "../src/services/planner";
import type { Board } from "../src/services/planner";
import { buildTimetable } from "../src/services/itineraryV1";

const query: RegionQuery = { startDate: "2027-05-07", endDate: "2027-05-09", adults: 2, children: [], elders: false, pet: false, main: "관광", subs: [], perDay: 3, price: "상관없음", stay: "실속형" };
// 자동 배정은 좌표가 확인된 후보만 쓰므로 시험 장소에도 서로 가까운 좌표를 준다.
const place = (id: string): PlaceV1 => ({ id, region: "planner-test", name: id, en: id, concepts: ["관광"], tags: ["사진촬영"], grade: "S", travel: "2시간 이하", penalty: 0, lat: 35.68, lon: 139.76 });
const pref = { wake: "07:30", breakfast: "08:00", breakfastMin: 45, transport: "택시·그랩" as const };

test("강도는 칸 수(여유=오전만·보통=오전+오후·알차게=+야간), 칸 안은 시간으로 채우고 이동일을 반영한다", () => {
  const fixtures = Array.from({ length: 12 }, (_, i) => place(`planner-fixture-${i}`));
  ALL_PLACES.push(...fixtures);
  fixtures.forEach((p) => { PLACE_ATTRS[p.id] = ["아무때나", 60, "중"]; });
  try {
    for (const perDay of [1, 2, 3] as const) {
      const board = emptyBoard("planner-test", { ...query, perDay });
      const counts = board.days.map((d, i) => toDayPlan(d, i + 1).slots.length);
      // 도착일 오후 2곳까지, 가운데 날은 시간이 허락하는 만큼(강도가 높을수록 같거나 많다), 출국일은 오전만.
      assert.ok(counts[0] >= 1 && counts[0] <= 2 + (perDay === 3 ? 1 : 0), `${perDay} ${counts}`);
      assert.ok(counts[1] >= perDay, `${perDay} ${counts}`);
      if (perDay === 1) assert.equal(cellStops(board.days[1].cells.오후).length, 0, "여유: 가운데 날 오후는 숙소 휴식");
      if (perDay === 3) assert.ok(cellStops(board.days[1].cells.야간).length > 0, "알차게: 야간 칸");
      assert.equal(toDayPlan(board.days[2], 3).slots.every((s) => s.label === "오전"), true);
      assert.equal(board.days[0].cells.오전.v, ARRIVE);
      assert.equal(board.days[2].cells.오후.v, LEAVE);
      const ids = board.days.flatMap((d) => Object.entries(d.cells).filter(([k]) => !["점심", "저녁", "디저트"].includes(k)).flatMap(([, c]) => cellStops(c)));
      assert.equal(new Set(ids).size, ids.length, "자동 생성에서 관광지를 반복하지 않는다");
      const locked = { ...board, days: board.days.map((d, i) => i === 1 ? { ...d, cells: { ...d.cells, 오전: { v: fixtures[10].id, lock: true } } } : d) };
      assert.deepEqual(optimize(locked, "planner-test", { ...query, perDay }).days[1].cells.오전, locked.days[1].cells.오전);
    }
  } finally {
    ALL_PLACES.splice(ALL_PLACES.length - fixtures.length);
    fixtures.forEach((p) => { delete PLACE_ATTRS[p.id]; });
  }
});

test("구성원 8유형 0점은 동행 불가로 막고, 부모님 관계만으로 가벼운 곳을 감점하지 않는다", () => {
  const p = { ...place("ai-zero-test"), steep: true };
  PLACE_FIT[p.id] = [2, 0, 0, 0, 0, 0, 0, 0, 0];
  const m = { id: "m", name: "구성원", relationship: "spouse" as const, age: 40, mobility: "standard" as const, stroller: false, preferences: [] };
  const two = (other: typeof m) => [{ ...m, id: "self", relationship: "self" as const }, other];
  try {
    const evaluation = evaluate(p, { ...query, members: two(m) }, { condition: "보통", weather: "맑음" });
    assert.equal(evaluation.blockedBy, "부부");
    assert.equal(evaluation.total, 0);
  } finally { delete PLACE_FIT[p.id]; }
  const regular = evaluate(p, { ...query, members: [{ ...m, relationship: "parent" }] }, { condition: "보통", weather: "맑음" });
  const self = evaluate(p, { ...query, members: [{ ...m, relationship: "self" }] }, { condition: "보통", weather: "맑음" });
  const limited = evaluate(p, { ...query, members: [{ ...m, relationship: "parent", mobility: "limited" }] }, { condition: "보통", weather: "맑음" });
  assert.equal(regular.total, self.total);
  assert.ok(limited.total < regular.total);
});

test("방문장소 점수 = 가치 50 · 테마 30 · 날씨 10 · 이동 10, 컨디션은 점수에 넣지 않는다", () => {
  const p = { ...place("v3-score"), grade: "A" as const, concepts: ["관광"] as PlaceV1["concepts"], tags: ["해변·섬"] };
  const q = { ...query, main: "관광" as const, subs: [], interests: undefined, members: undefined };
  const sunny = evaluate(p, q, { condition: "보통", weather: "맑음" });
  assert.equal(evaluate(p, q, { condition: "매우 피곤", weather: "맑음" }).total, sunny.total);
  const rain = evaluate(p, q, { condition: "보통", weather: "비" });
  assert.equal(sunny.total - rain.total, 8); // 실외 100 → 20, 10% 비중
  assert.equal(evaluate(p, q, { condition: "보통", weather: "강풍" }).total, sunny.total - 10);
  assert.equal(evaluate(p, { ...q, main: "휴양" }, { condition: "보통", weather: "맑음" }).total, sunny.total - 24); // 테마 100 → 20
});

test("과거 4칸 저장본과 가족 세부조건 변경을 안전하게 처리한다", () => {
  const legacy = { key: "old", days: [{ date: query.startDate, condition: "보통", weather: "맑음", cells: { 오전: { v: ARRIVE, lock: true }, 점심: { v: null, lock: false }, 오후: { v: null, lock: false }, 저녁: { v: null, lock: false } } }] } as unknown as Board;
  const board = completeBoard(legacy);
  assert.deepEqual(board.days[0].cells.야간, { v: null, lock: false });
  assert.deepEqual(board.days[0].cells.오전, legacy.days[0].cells.오전);
  assert.notEqual(boardKey("NT", query), boardKey("NT", { ...query, roomCount: 3 }));
  assert.notEqual(boardKey("NT", query), boardKey("NT", { ...query, totalBudgetKrw: 10_000_000 }));
});

test("조식 선택이 시작시간에 반영되고 출국일에 저녁 관광을 만들지 않는다", () => {
  const day = { day: 2, date: query.endDate, slots: [{ label: "오전", place: place("short-stop") }], fullDay: false, departure: true };
  PLACE_ATTRS["short-stop"] = ["아무때나", 60, "중"];
  try {
    const withBreakfast = buildTimetable(day, { ...pref, breakfastEnabled: true });
    const withoutBreakfast = buildTimetable(day, { ...pref, breakfastEnabled: false });
    assert.ok(withBreakfast.some((r) => r.title === "조식"));
    assert.ok(!withoutBreakfast.some((r) => r.title === "조식"));
    assert.ok(withoutBreakfast.find((r) => r.kind === "visit")!.time < withBreakfast.find((r) => r.kind === "visit")!.time);
    assert.ok(withBreakfast.at(-1)!.title.includes("공항 이동"));
    assert.ok(!withBreakfast.some((r) => r.title.startsWith("저녁")));
    const late = buildTimetable({ ...day, arrival: true, departure: false }, { ...pref, wake: "10:00", breakfast: "10:30", breakfastMin: 90 });
    assert.ok(late.every((r) => !r.end || r.end >= r.time));
  } finally { delete PLACE_ATTRS["short-stop"]; }
});

test("타임테이블 식사 안내 문구는 지도 확인 식당(좌표 미등록)과 가이드 주소 후보를 구분한다", () => {
  const verifiedNoCoord: PlaceV1 = {
    id: "verified-dining-test", region: "fra-paris", name: "부용 샤르티에", en: "Bouillon Chartier",
    concepts: ["미식"], tags: ["로컬푸드"], travel: "위치 확인 필요", penalty: 0, grade: null,
    dining: {
      kind: "restaurant", styles: ["local"], cuisine: "프랑스 가정식", address: null,
      source: "구글 지도 존재·영업 확인 자료", sourceUrl: null, checkedAt: "2026-11-26", license: null, website: null,
      mapRecord: { status: "confirmed", nameLocal: "Bouillon Chartier", nameEn: "Bouillon Chartier", nameKo: "부용 샤르티에", area: "그랑 불바르", signature: [], priceLevel: "저", confidence: "확실" },
    },
  };
  const guideAddressOnly: PlaceV1 = {
    id: "guide-address-test", region: "NT", name: "가이드 식당", en: "Guide Restaurant",
    concepts: ["미식"], tags: ["로컬푸드"], travel: "위치 확인 필요", penalty: 0, grade: null,
    dining: {
      kind: "restaurant", styles: ["local"], cuisine: "베트남식", address: "123 Tran Phu",
      source: "Wikivoyage", sourceUrl: "https://en.wikivoyage.org/w/index.php?oldid=1", checkedAt: "2026-11-04", license: "CC-BY-SA-4.0", website: null,
    },
  };
  const rows = buildTimetable({ day: 2, date: query.startDate, slots: [], fullDay: false, meals: { 점심: verifiedNoCoord, 저녁: guideAddressOnly } }, pref);
  const lunch = rows.find((r) => r.title.startsWith("점심"))!;
  const dinner = rows.find((r) => r.title.startsWith("저녁"))!;
  assert.match(lunch.sub ?? "", /그랑 불바르 · 좌표 미등록 후보/);
  assert.ok(!lunch.sub?.includes("주소만 등록된 후보"));
  assert.match(dinner.sub ?? "", /주소만 등록된 후보/);
});

test("같은 권역 후보는 메인·서브 테마에 따라 정렬되고(강도는 장소 수만 바꿈), 자동 배치가 그 정렬을 쓴다", () => {
  const calm = { ...place("rank-rest"), concepts: ["휴양"] as PlaceV1["concepts"], tags: ["사진촬영"] };
  const active = { ...place("rank-active"), concepts: ["액티비티"] as PlaceV1["concepts"], tags: ["트레킹·하이킹"], grade: "S" as const };
  const fixtures = [calm, active];
  ALL_PLACES.push(...fixtures);
  fixtures.forEach((p) => { PLACE_ATTRS[p.id] = ["아무때나", 60, "중"]; });
  try {
    const preset = { ...query, perDay: 2 as const };
    const blank = emptyBoard("planner-test", preset);
    const d = blank.days[1];
    // 다른 날짜에서 이미 사용하면 순서/배치 비교에 영향을 주므로 이동 칸만 남긴다.
    blank.days[0].cells.오후 = { v: ARRIVE, lock: true };
    blank.days[2].cells.오전 = { v: LEAVE, lock: true };
    const top = (q: RegionQuery) => candidates("planner-test", "오전", q, d)[0]?.p.id;
    for (const [main, id] of [["휴양", calm.id], ["액티비티", active.id]] as const) {
      const q = { ...preset, main };
      assert.equal(top(q), id);
      assert.equal(optimize(blank, "planner-test", q).days[1].cells.오전.v, id);
    }
    assert.equal(top({ ...preset, subs: ["휴양"] }), calm.id);
    assert.equal(top({ ...preset, subs: ["액티비티"], perDay: 3 }), active.id);
    assert.equal(top({ ...preset, subs: ["액티비티"], perDay: 1 }), active.id);
  } finally {
    ALL_PLACES.splice(-fixtures.length);
    fixtures.forEach((p) => { delete PLACE_ATTRS[p.id]; });
  }
});

test("실제 삿포로 시즌 데이터는 월 경계에서 후보를 바꾼다", () => {
  const q = { ...query, startDate: "2027-01-30", endDate: "2027-02-03" };
  const board = emptyBoard("jap-sapporo", q);
  const hasFestival = (i: number) => candidates("jap-sapporo", "오전", q, board.days[i])
    .some(({ p }) => p.id === "jap-sapporo-x13");
  assert.equal(hasFestival(1), false);
  assert.equal(hasFestival(2), true);
});

test("종일 후보는 시작·귀국일에 빼고, 고정한 종일 일정의 두 칸은 보존한다", () => {
  const full = { ...place("rank-fullday"), tags: ["테마파크"] };
  ALL_PLACES.push(full);
  PLACE_ATTRS[full.id] = ["종일", 300, "중"];
  try {
    const board = emptyBoard("planner-test", query);
    const pickable = (i: number, slot: "오전" | "오후") =>
      candidates("planner-test", slot, query, board.days[i]).some(({ p }) => p.id === full.id);
    assert.equal(pickable(0, "오후"), false);
    assert.equal(pickable(2, "오전"), false);
    assert.equal(pickable(1, "오전"), true);
    const cells = board.days[1].cells;
    cells.오전 = { v: full.id, lock: true };
    cells.오후 = { v: full.id, lock: false, cont: true };
    const updated = optimize(board, "planner-test", { ...query, perDay: 1, main: "쇼핑" });
    assert.deepEqual(updated.days[1].cells.오전, cells.오전);
    assert.deepEqual(updated.days[1].cells.오후, cells.오후);
  } finally {
    ALL_PLACES.pop();
    delete PLACE_ATTRS[full.id];
  }
});

test("일정 전용 설정은 저장 후에도 재사용하고 원본 여행 조건은 수정하지 않는다", () => {
  const q = { ...query, interests: ["관광" as const], perDay: 3 as const };
  const original = JSON.stringify(q);
  const base = emptyBoard("jap-sapporo", q);
  const order = { themes: ["휴양", "미식"], perDay: 1 } as const;
  const customized = optimize({ ...base, order: { themes: [...order.themes], perDay: order.perDay } }, "jap-sapporo", q);
  assert.equal(JSON.stringify(q), original);
  assert.deepEqual(customized.order, order);
  assert.equal(scheduleQuery(q, customized.order).main, "휴양");
  assert.deepEqual(scheduleQuery(q, customized.order).subs, ["미식"]);
  assert.equal(scheduleQuery(q, customized.order).perDay, 1);
  assert.deepEqual(optimize(JSON.parse(JSON.stringify(customized)), "jap-sapporo", q), customized);
});

test("홍콩 국제상업센터와 야경 후보는 오전·오후에서 제외하고 야간에는 남긴다", () => {
  const q: RegionQuery = { ...query, startDate: "2026-12-16", endDate: "2026-12-25", perDay: 3 };
  const id = "hon-hongkong-x24";
  const board = emptyBoard("HK", q);
  const day = board.days[5];
  for (const slot of ["오전", "오후"] as const) {
    const daytime = candidates("HK", slot, q, day);
    assert.ok(!daytime.some(({ p }) => p.id === id || p.tags.includes("야경·야시장")));
  }
  assert.ok(candidates("HK", "야간", q, day).some(({ p }) => p.id === id));
  board.days[5].cells.오전 = { v: id, lock: false };
  board.days[5].cells.야간 = { v: null, lock: false };
  const old = JSON.stringify(board);
  const repaired = repairDaytimeNightVisits(board, "HK", q);
  assert.notEqual(repaired.days[5].cells.오전.v, id);
  // 다른 날 야간 칸이나 오후 동선 끝(낮에 가도 되는 저녁 명소, 12/26)에 이미 있으면 중복으로 넣지 않는다.
  const elsewhere = repaired.days.some((d, i) => i !== 5 && (["오전", "오후", "야간"] as const).some((k) => cellStops(d.cells[k]).includes(id)));
  if (!elsewhere) assert.equal(repaired.days[5].cells.야간.v, id);
  assert.deepEqual(repaired.days[5].cells.점심, board.days[5].cells.점심);
  assert.equal(JSON.stringify(board), old);
  board.days[5].cells.오전.lock = true;
  assert.deepEqual(repairDaytimeNightVisits(board, "HK", q).days[5].cells.오전, board.days[5].cells.오전);
});
