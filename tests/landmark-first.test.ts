import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_REGIONS } from "../src/services/regionScore";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { cellStops, ARRIVE, LEAVE, REST, byId, emptyBoard, fatigue, landmarkCandidates, landmarkOverview, landmarkQuota, optimize, slotsForDay } from "../src/services/planner";

const q = { ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-13" };
const family = { ...q, children: [{ band: "유아" as const, height: null, actualAge: 4 }] };
const parks = { "jap-tokyo": "jap-tokyo-592", HK: "hk-disney", "chi-shanghai": "chi-shanghai-704" };

test("all supported regions have an identified core candidate before normal ranking", () => {
  assert.equal(ALL_REGIONS.length, 358);
  for (const r of ALL_REGIONS) {
    const candidates = landmarkCandidates(r.id);
    assert.ok(candidates.length, r.id);
    assert.equal(new Set(candidates.map(p => p.id)).size, candidates.length, r.id);
    assert.ok(candidates.every(p => p.region === r.id), r.id);
  }
});

test("family and relaxed schedules reserve a Disneyland full day without consuming travel slots", () => {
  for (const [region, park] of Object.entries(parks)) {
    for (const perDay of [1, 2, 3] as const) {
      const b = emptyBoard(region, { ...q, perDay, children: [{ band: "유아", height: null, actualAge: 4 }] });
      assert.equal(b.days[0].cells.오전.v, ARRIVE);
      assert.equal(b.days.at(-1)?.cells.오후.v, LEAVE);
      const day = b.days.slice(1, -1).find(d => d.cells.오전.v === park);
      assert.ok(day, region);
      assert.equal(day.cells.오후.v, park);
      assert.equal(day.cells.오후.cont, true);
      assert.equal(b.days.filter(d => d.cells.오전.v === park).length, 1);
    }
  }
});

test("night landmarks appear in a normal schedule without turning into a fourth stop", () => {
  const b = emptyBoard("jap-tokyo", q);
  const d = b.days.find(x => x.cells.야간.v === "jap-tokyo-597");
  assert.ok(d);
  assert.equal(d, b.days[0], "reserve the first compatible sightseeing slot");
  assert.ok(slotsForDay(d, q).includes("야간"));
  // 도착일 오후는 시간이 되면 가까운 곳을 더하되 2곳까지(야간 포함 하루 3곳 이하).
  assert.ok(cellStops(d.cells.오후).length <= 2);
  assert.ok(b.days.some(x => cellStops(x.cells.오전).includes("jap-tokyo-594") || cellStops(x.cells.오후).includes("jap-tokyo-594")));
  const paris = emptyBoard("fra-paris", q);
  assert.ok(paris.days.some(x => x.cells.야간.v === "fra-paris-1178"));
  const nhaTrang = emptyBoard("NT", family);
  assert.ok(nhaTrang.days.slice(1, -1).some(x => x.cells.오전.v === "nt-vinwonders" && x.cells.오후.cont));
});

test("adult-only parties without the activity theme do not get an automatic theme-park day", () => {
  for (const [region, park] of Object.entries(parks)) {
    const b = emptyBoard(region, q);
    assert.ok(b.days.every(d => d.cells.오전.v !== park), region);
    const active = emptyBoard(region, { ...q, main: "액티비티", subs: ["관광"] });
    assert.ok(active.days.some(d => d.cells.오전.v === park), region);
  }
});

test("short trips, weather and manual locks do not force all-day anchors", () => {
  const short = emptyBoard("HK", { ...q, endDate: "2027-05-11" });
  assert.ok(short.days.every(d => !Object.values(d.cells).some(c => c.v === "hk-disney")));
  const b = emptyBoard("jap-tokyo", q);
  for (const d of b.days.slice(1, -1)) d.weather = "강풍";
  b.days[1].cells.오전 = { v: "jap-tokyo-598", lock: true };
  const repaired = optimize(b, "jap-tokyo", q);
  assert.equal(repaired.days[1].cells.오전.v, "jap-tokyo-598");
  assert.ok(repaired.days.every(d => !Object.values(d.cells).some(c => c.v === "jap-tokyo-592")));
});

test("the landmark overview shows every registered core, including places left off a short itinerary", () => {
  for (const r of ALL_REGIONS) {
    const b = emptyBoard(r.id, { ...q, endDate: "2027-05-11" });
    const overview = landmarkOverview(r.id, b);
    assert.ok(overview.length, r.id);
    assert.equal(new Set(overview.map(p => p.id)).size, overview.length);
    assert.ok(landmarkCandidates(r.id).every(p => overview.some(row => row.id === p.id)));
  }
  const short = emptyBoard("jap-tokyo", { ...q, endDate: "2027-05-11" });
  const shortOverview = landmarkOverview("jap-tokyo", short);
  assert.equal(shortOverview.find(p => p.id === "jap-tokyo-592")?.day, null);
  assert.equal(shortOverview.find(p => p.id === "jap-tokyo-593")?.day, null);
  assert.ok(shortOverview.some(p => p.name === "시부야 스크램블 교차로"));
  const long = landmarkOverview("jap-tokyo", emptyBoard("jap-tokyo", family));
  assert.equal(long.find(p => p.id === "jap-tokyo-592")?.day, 2);
});

test("Taipei reserves a single Yehliu–Shifen–Jinguashi–Jiufen day and never repeats a night market automatically", () => {
  const route = "tai-taipei-yehliu-shifen-jinguashi-jiufen";
  const stops = ["tai-taipei-849", "tai-taipei-848", "tai-taipei-jinguashi-gold-museum", "tai-taipei-845"];
  for (const perDay of [1, 2, 3] as const) {
    const dayQuery = { ...q, perDay };
    const b = emptyBoard("tai-taipei", dayQuery);
    const tourDay = b.days.findIndex(d => d.cells.오전.v === route);
    assert.equal(tourDay, 1);
    assert.equal(b.days[tourDay].cells.오후.v, route);
    assert.equal(b.days[tourDay].cells.오후.cont, true);
    const unique = b.days.flatMap(d => Object.values(d.cells).filter(c => c.v && !c.cont).map(c => c.v));
    for (const market of ["tai-taipei-847", "tai-taipei-855"]) assert.ok(unique.filter(id => id === market).length <= 1, market);
    assert.ok(b.days.every(d => !["tai-taipei-847", "tai-taipei-855"].includes(d.cells.점심.v ?? "")));
    for (const id of stops) {
      assert.ok(!unique.includes(id), id);
      assert.equal(landmarkOverview("tai-taipei", b).find(row => row.id === id)?.day, tourDay + 1);
    }
  }
  const short = emptyBoard("tai-taipei", { ...q, endDate: "2027-05-11" });
  assert.ok(short.days.every(d => d.cells.오전.v !== route));
  const rainy = emptyBoard("tai-taipei", q);
  rainy.days.slice(1, -1).forEach(d => { d.weather = "비"; });
  assert.ok(optimize(rainy, "tai-taipei", q).days.every(d => d.cells.오전.v !== route));
});

test("대표 명소 몫은 관광 칸의 절반, 3일 이하는 3분의 2", () => {
  assert.equal(landmarkQuota({ ...q, startDate: "2027-05-10", endDate: "2027-05-12", perDay: 2 }), 3); // 1+2+1=4칸
  assert.equal(landmarkQuota({ ...q, startDate: "2027-05-10", endDate: "2027-05-14", perDay: 2 }), 4); // 1+2+2+2+1=8칸
});

test("어린 아이·부모님이 있으면 힘든 곳은 하루 1곳까지", () => {
  const kid = { id: "k", name: "아이", relationship: "child" as const, age: 2, mobility: "standard" as const, stroller: false, preferences: [] };
  const me = { ...kid, id: "me", name: "나", relationship: "self" as const, age: 38 };
  for (const region of ["HK", "jap-tokyo", "DN", "tai-taipei", "NT"]) {
    const b = emptyBoard(region, { ...q, perDay: 3, members: [me, kid] });
    for (const d of b.days) {
      const hard = (["오전", "오후", "야간"] as const).filter((k) => d.cells[k].v && !d.cells[k].cont && byId(d.cells[k].v!) && fatigue(byId(d.cells[k].v!)!) >= 4);
      assert.ok(hard.length <= 1, `${region} ${d.date}`);
    }
  }
});
