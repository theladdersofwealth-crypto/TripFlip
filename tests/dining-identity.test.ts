import { test } from "node:test";
import assert from "node:assert/strict";
import type { PlaceV1 } from "../src/data/regionsV1";
import { sameDiningVenue } from "../src/services/diningIdentity";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { ALL_PLACES } from "../src/services/regionScore";
import { emptyBoard, optimize } from "../src/services/planner";

function fixture(id: string, { name = "가나다 식당", local = "Cafe Héritage", lat = 25.035, lon = 121.565, address = null }: {
  name?: string; local?: string; lat?: number; lon?: number; address?: string | null;
} = {}): PlaceV1 {
  return {
    id, region: "tai-taipei", name, en: "", lat, lon,
    concepts: ["미식"], tags: ["로컬푸드"], grade: null, travel: "시내", penalty: 0,
    dining: { kind: "restaurant", styles: ["local"], cuisine: "대만식", address,
      source: "test", sourceUrl: null, checkedAt: "2027-05-10", license: null, website: null,
      mapRecord: { status: "confirmed", nameLocal: local, nameEn: "", nameKo: name, area: "신이", signature: [], priceLevel: null, confidence: null } },
  };
}

test("dining identity merges nearby aliases, never merely a shared chain across addresses", () => {
  const a = fixture("repeat-a");
  const alias = fixture("repeat-b", { name: "다른 표기", local: "Café Heritage", lat: 25.0353 });
  assert.ok(sameDiningVenue(a, alias));
  assert.ok(!sameDiningVenue(a, fixture("another-branch", { lat: 25.051 })));
  assert.ok(!sameDiningVenue(fixture("address-a", { address: "No. 1" }), fixture("address-b", { address: "No. 2" })));
  assert.ok(!sameDiningVenue(a, { ...a, id: "elsewhere", region: "HK" }));
});

test("a manually selected meal remains, and its differently named duplicate is never auto-filled", () => {
  const a = fixture("repeat-locked");
  const alias = fixture("repeat-alias", { name: "다른 표기", local: "Café Heritage", lat: 25.0353 });
  ALL_PLACES.push(a, alias);
  try {
    const q = { ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-13" };
    const b = emptyBoard("tai-taipei", q);
    b.days[2].cells.점심 = { v: a.id, lock: true };
    const result = optimize(b, "tai-taipei", q);
    assert.deepEqual(result.days[2].cells.점심, { v: a.id, lock: true });
    const occurrences = result.days.flatMap(d => Object.values(d.cells)).filter(c => c.v === a.id || c.v === alias.id);
    assert.equal(occurrences.length, 1);
  } finally {
    ALL_PLACES.splice(ALL_PLACES.indexOf(a), 2);
  }
});
