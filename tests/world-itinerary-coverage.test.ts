import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_REGIONS } from "../src/services/regionScore";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { emptyBoard, isSpecial, landmarkCandidates } from "../src/services/planner";

test("worldwide family itineraries have a landmark and never repeat an automatic place", () => {
  assert.equal(ALL_REGIONS.length, 358);
  const failures: string[] = [];
  for (const r of ALL_REGIONS) {
    const landmarkIds = new Set(landmarkCandidates(r.id).map(p => p.id));
    for (const nights of [2, 3, 5]) for (const perDay of [1, 2, 3] as const) {
      const q = { ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-" + (10 + nights),
        perDay, children: [{ band: "유아" as const, height: null, actualAge: 4 }] };
      const board = emptyBoard(r.id, q);
      const ids = board.days.flatMap(d => Object.values(d.cells)
        .flatMap(c => c.v && !c.cont && !isSpecial(c.v) ? [c.v] : []));
      const seen = new Set<string>();
      for (const id of ids) {
        if (seen.has(id)) failures.push(`${r.id}/${nights}n/${perDay}: duplicate ${id}`);
        seen.add(id);
      }
      if (!ids.some(id => landmarkIds.has(id))) failures.push(`${r.id}/${nights}n/${perDay}: no core landmark`);
    }
  }
  assert.deepEqual(failures, []);
});
