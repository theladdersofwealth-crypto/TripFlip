import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import { ALL_PLACES } from "../src/services/regionScore";
import { cellStops, byId, cellLabel, emptyBoard, isDayMarket, isSpecial, PARK_MEAL } from "../src/services/planner";
import { GUIDE_FINE_DINING_IDS } from "../src/data/dining";

// 12/23 내용 점검: 인기 권역 실제 일정에서 나온 어색한 배치가 다시 생기지 않게 한다.
const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember =>
  ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const base = { ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-13" };
const kids = normalizeParty({ ...base, members: [m("a", "self", 38), m("b", "spouse", 36), m("c", "child", 4), m("d", "child", 2)] });
const couple = normalizeParty({ ...base, perDay: 3, main: "미식", subs: ["관광"], interests: ["미식", "관광"], members: [m("a", "self", 32), m("b", "spouse", 31)] });
const REGIONS = ["OS", "jap-tokyo", "HK", "DN", "NT", "PQ", "tai-taipei", "tha-bangkok", "jap-kyoto", "jap-fukuoka"];

test("낮 시장은 저녁 식사 칸에 넣지 않는다", () => {
  for (const r of REGIONS) for (const q of [kids, couple]) for (const d of emptyBoard(r, q).days) {
    const v = d.cells["저녁"].v;
    const p = v && !isSpecial(v) ? byId(v) : undefined;
    if (p) assert.ok(!isDayMarket(p), `${r} 저녁 ${p.name}`);
  }
});

test("어린 자녀 동반 일정에는 미쉐린 스타 레스토랑을 자동으로 넣지 않는다", () => {
  for (const d of emptyBoard("HK", kids).days) for (const k of ["점심", "저녁"] as const) assert.ok(!GUIDE_FINE_DINING_IDS.has(d.cells[k].v ?? ""), k);
});

test("좌표 없는 검증 식당은 그날 일정과 같은 동네일 때 들어간다(도쿄 아사쿠사)", () => {
  const days = emptyBoard("jap-tokyo", couple).days;
  const day = days.find((d) => cellStops(d.cells["오전"]).includes("jap-tokyo-594") || cellStops(d.cells["오후"]).includes("jap-tokyo-594"));
  assert.ok(day);
  const meals = (["점심", "저녁"] as const).map((k) => byId(day.cells[k].v ?? ""));
  assert.ok(meals.some((p) => p?.dining?.mapRecord?.area === "아사쿠사"), meals.map((p) => p?.name).join(","));
});

test("식당 이름은 한글이 없으면 영문으로 보여 준다(한자·가나 그대로 노출 금지)", () => {
  for (const p of ALL_PLACES.filter((x) => x.dining?.mapRecord && x.region.startsWith("jap-"))) assert.ok(!/[\u3040-\u30ff]/.test(p.name), p.name);
});

test("중복·바다 이름·방문 불가 건물은 후보에서 빠진다", () => {
  const ids = new Set(ALL_PLACES.map((p) => p.id));
  for (const id of ["tha-bangkok-x16", "jap-tokyo-x22", "vie-nhatrang-x12", "hon-hongkong-x25", "mac-macau-x17"]) assert.ok(!ids.has(id), id);
});

test("우기와 더위가 겹친 달은 우기로 보여 준다(7월 방콕)", async () => {
  const { judgeWeather } = await import("../src/services/regionScore");
  const { WORLD_WEATHER } = await import("../src/data/worldWeather");
  const july = judgeWeather(WORLD_WEATHER["tha-bangkok"][7], 7, 2027);
  assert.equal(july.judge, "스콜성 우기");
  assert.equal(july.hot, true);
  assert.equal(judgeWeather(WORLD_WEATHER["tha-bangkok"][4], 4, 2027).judge, "혹서기");
});

test("디즈니 종일 날 식사 칸은 '파크 안에서 식사'로 보여 준다(도쿄 아이 동반)", () => {
  const q = normalizeParty({ ...kids, endDate: "2027-03-15", main: "휴양", subs: ["관광"], interests: ["휴양", "관광"] });
  const day = emptyBoard("jap-tokyo", q).days.find((d) => /디즈니/.test(byId(d.cells["오전"].v ?? "")?.name ?? ""));
  assert.ok(day, "디즈니 날 없음");
  for (const k of ["점심", "저녁"] as const) {
    const v: string | null = day.cells[k].v;
    assert.ok(v === PARK_MEAL || (v && !isSpecial(v)), `${k}: ${v}`);
  }
  assert.equal(cellLabel(PARK_MEAL), "파크 안에서 식사");
});

test("가이드 식당은 위키보이지 판 링크·Overture 영업 확인 기록이 있고 좌표가 있다", async () => {
  const { GUIDE_OPEN_PLACES } = await import("../src/data/dining");
  const prov = (await import("../data/imports/sources/guide-dining/provenance.json")).default as { id: string; open: { id: string; license: string } }[];
  const byProv = new Map(prov.map((r) => [r.id, r]));
  assert.ok(GUIDE_OPEN_PLACES.length > 2000);
  for (const p of GUIDE_OPEN_PLACES) {
    assert.ok(p.lat != null && p.lon != null, p.id);
    assert.match(p.dining!.sourceUrl!, /^https:\/\/(en|ja|de|fr|it|zh|ru|es|pl)\.wikivoyage\.org\/w\/index\.php\?title=.+&oldid=\d+$/);
    assert.ok(byProv.get(p.id)?.open.id, p.id);
  }
});

test("가이드 식당으로 도쿄·방콕·홍콩 5일 일정 점심·저녁이 채워진다", () => {
  for (const r of ["jap-tokyo", "tha-bangkok", "HK"]) {
    const q = normalizeParty({ ...couple, endDate: "2027-03-14" });
    const cells = emptyBoard(r, q).days.flatMap((d) => [d.cells["점심"].v, d.cells["저녁"].v]);
    assert.ok(!cells.includes("meal"), `${r}: ${cells.filter((v) => v === "meal").length}칸 빈칸`);
  }
});

test("어린 자녀 동반 일정에는 가이드 고가(Splurge) 식당을 넣지 않는다", () => {
  for (const r of ["jap-tokyo", "tha-bangkok", "uni-london"]) for (const d of emptyBoard(r, kids).days)
    for (const k of ["점심", "저녁"] as const) assert.ok(!GUIDE_FINE_DINING_IDS.has(d.cells[k].v ?? ""), `${r} ${k}`);
});
