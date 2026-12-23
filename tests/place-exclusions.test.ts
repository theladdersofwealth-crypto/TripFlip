import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_PLACES } from "../src/services/regionScore";
import { PLACE_EXCLUSIONS, isExcludedPlace } from "../src/data/placeExclusions";
import { WORLD_PLACES } from "../src/data/worldV1";

test("excluded places never reach the recommendation catalogue", () => {
  const ids = new Set(ALL_PLACES.map((p) => p.id));
  for (const id of Object.keys(PLACE_EXCLUSIONS)) {
    if (isExcludedPlace({ id })) assert.ok(!ids.has(id), id);
  }
});

test("every exclusion points at a real record and closures cite a source", () => {
  const world = new Set(WORLD_PLACES.map((p) => p.id));
  for (const [id, ex] of Object.entries(PLACE_EXCLUSIONS)) {
    assert.ok(world.has(id), id);
    assert.ok(ex.basis.length > 0, id);
    if (ex.kind === "closed" || ex.kind === "temporary") assert.match(ex.source, /^https:\/\//, id);
  }
});

test("walkable districts stay as candidates", () => {
  const names = new Set(ALL_PLACES.map((p) => p.name));
  for (const name of ["긴자", "신주쿠", "하라주쿠", "센토사섬", "지우펀"]) assert.ok(names.has(name), name);
});

test("a temporary closure returns on its announced reopening day", () => {
  assert.equal(isExcludedPlace({ id: "ger-berlin-x11" }, "2027-06-03"), true);
  assert.equal(isExcludedPlace({ id: "ger-berlin-x11" }, "2027-06-04"), false);
  assert.equal(isExcludedPlace({ id: "fra-paris-1191" }, "2031-01-01"), true);
  assert.equal(isExcludedPlace({ id: "jap-tokyo-592" }), false);
});
