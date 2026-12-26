import { test } from "node:test";
import assert from "node:assert/strict";
import { LANDMARK_ADDITIONS, LANDMARK_ADDITION_ATTRS } from "../src/data/landmarkAdditions";
import { ALL_PLACES } from "../src/data/placeSource";
import { PLACE_ATTRS } from "../src/data/placeAttrs";
import { ALL_REGIONS } from "../src/services/regionScore";

const km = (a: number, b: number, c: number, d: number) => {
  const p = Math.PI / 180;
  const x = Math.sin(((c - a) * p) / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(((d - b) * p) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};
const ne = (s?: string) => (s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
const nk = (s?: string) => (s ?? "").replace(/\(.*?\)/g, "").replace(/[^0-9a-zA-Z가-힣]/g, "");
// 이름 일부만 겹치는 다른 장소(동네 이름 ⊂ 그 동네 정원 등)
const KNOWN_DISTINCT = new Set(["jap-tokyo-wd776863|jap-tokyo-603", "jap-tokyo-wd116281743|jap-tokyo-595"]);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

test("보강 명소는 실제 권역에 붙고, 앱 장소 목록·시간대 자료에 들어간다", () => {
  const regionIds = new Set(ALL_REGIONS.map((r) => r.id));
  const placeIds = new Set(ALL_PLACES.map((p) => p.id));
  assert.ok(LANDMARK_ADDITIONS.length >= 190);
  for (const p of LANDMARK_ADDITIONS) {
    assert.ok(regionIds.has(p.region), `${p.id} 권역 없음`);
    assert.ok(placeIds.has(p.id), `${p.id} 장소 목록에 없음`);
    assert.ok(LANDMARK_ADDITION_ATTRS[p.id] && PLACE_ATTRS[p.id], `${p.id} 시간대 없음`);
    assert.match(p.note ?? "", /^위키데이터 Q\d+$/);
  }
});

test("보강 명소는 권역 장소들 한가운데서 80km 안이고, 같은 권역에 같은 이름이 없다", () => {
  for (const p of LANDMARK_ADDITIONS) {
    const others = ALL_PLACES.filter((o) => o.region === p.region && o.id !== p.id && o.lat != null && o.lon != null && !o.id.includes("-wd"));
    if (others.length >= 3) {
      const d = km(p.lat!, p.lon!, median(others.map((o) => o.lat!)), median(others.map((o) => o.lon!)));
      assert.ok(d <= 80, `${p.id} ${p.name} ${d.toFixed(0)}km`);
    }
    const a = nk(p.name), e = ne(p.en);
    const same = ALL_PLACES.filter((o) => {
      if (o.region !== p.region || o.id === p.id || o.grade == null || KNOWN_DISTINCT.has(`${p.id}|${o.id}`)) return false;
      const b = nk(o.name), f = ne(o.en);
      return (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) || (e.length > 5 && f.length > 5 && (e.includes(f) || f.includes(e)));
    });
    assert.equal(same.length, 0, `${p.id} ${p.name} 중복: ${same.map((o) => o.id).join(",")}`);
  }
});

test("등급 바로잡기: 천단·성 바울 성당 유적·필라투스는 A 이상", async () => {
  const { GRADE_FIXES } = await import("../src/data/gradeFixes");
  for (const id of Object.keys(GRADE_FIXES)) assert.ok(ALL_PLACES.some((p) => p.id === id), `${id} 없음`);
  for (const id of ["chi-beijing-712", "mac-macau-898", "swi-lucerne-492"]) assert.match(ALL_PLACES.find((p) => p.id === id)!.grade ?? "", /^[SA]$/);
});
