import assert from "node:assert/strict";
import test from "node:test";
import { CHECKED_PLACE_COORDINATES, applyCheckedPlaceCoordinates } from "../src/data/checkedPlaceCoordinates";
import { WORLD_PLACES } from "../src/data/worldV1";
import { EXTRA_SIGHTS } from "../src/data/extraSights";
import { ALL_PLACES } from "../src/services/regionScore";
import { travelMin } from "../src/services/planner";

test("verified coordinate records match the original names and IDs", () => {
  const canonical = new Map([...WORLD_PLACES, ...EXTRA_SIGHTS].map(p => [p.id, p]));
  for (const [id, [region, name, lat, lon, qid]] of Object.entries(CHECKED_PLACE_COORDINATES)) {
    const p = canonical.get(id);
    assert.ok(p, id);
    assert.equal(p.region, region, id);
    assert.equal(p.name, name, id);
    assert.ok(Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0), id);
    assert.match(qid, /^Q[1-9]\d*$/, id);
  }
});

test("new coordinates reach the planner for both world and extra sights", () => {
  for (const id of ["jap-ishigaki-1", "jap-nagoya-tc1"]) {
    const p = ALL_PLACES.find(p => p.id === id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)));
  }
});

test("does not overwrite coordinates or fill mismatching names or regions", () => {
  const p = ALL_PLACES.find(p => p.id === "jap-ishigaki-1");
  assert.ok(p);
  for (const row of [{ ...p, lat: 24.1, lon: 124.1 }, { ...p, lat: undefined, lon: undefined, name: "Other" }, { ...p, lat: undefined, lon: undefined, region: "other" }]) {
    assert.equal(applyCheckedPlaceCoordinates(row), row);
  }
});
