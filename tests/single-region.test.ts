import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { scoreRegion, scoreRegions } from "../src/services/regionScore";

test("지역 필터 바깥의 상세 화면도 전체 추천과 같은 점수·예산·물가 구간을 쓴다", () => {
  const query = { ...DEFAULT_QUERY, preferredAreas: ["east-asia" as const], startDate: "2027-04-01", endDate: "2027-04-05" };
  const results = scoreRegions(query, { includeOutsideAreas: true });
  for (const id of ["jap-tokyo", "fra-paris", "tha-bangkok"]) {
    const expected = results.find(item => item.region.id === id);
    assert.ok(expected);
    assert.deepEqual(scoreRegion(query, id), { ...expected, rank: 0 });
  }
  assert.equal(scoreRegion(query, "missing"), undefined);
});
