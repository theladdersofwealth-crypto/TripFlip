import { test } from "node:test";
import assert from "node:assert/strict";
import { buildHomeExamples, exampleStartDate, HOME_EXAMPLE_PERSONAS } from "../src/lib/homeExamples";
import { scoreRegions } from "../src/services/regionScore";

test("예시 날짜는 빌드일로부터 3주 이상 뒤의 그 달 10일", () => {
  assert.equal(exampleStartDate(11, "2026-12-25"), "2027-11-10");
  assert.equal(exampleStartDate(3, "2026-12-25"), "2027-03-10");
  assert.equal(exampleStartDate(1, "2026-12-15"), "2027-01-10");
  assert.equal(exampleStartDate(1, "2026-12-29"), "2028-01-10");
});

test("첫 화면 예시 카드는 실제 추천 엔진 결과 그대로이고 지어낸 문구가 없다", () => {
  const file = buildHomeExamples("2026-12-25");
  assert.equal(file.examples.length, HOME_EXAMPLE_PERSONAS.length);
  for (const ex of file.examples) {
    const ranked = scoreRegions(ex.query).filter((r) => r.status === "ranked").slice(0, 3);
    assert.deepEqual(ex.top.map((t) => t.id), ranked.map((r) => r.region.id), `${ex.id}: 순위 불일치`);
    assert.ok(ex.query.startDate > file.builtAt, `${ex.id}: 지난 날짜`);
    assert.ok(ex.day.stops.length >= 2, `${ex.id}: 일정 미리보기 부족`);
    const text = JSON.stringify(ex);
    assert.ok(!text.includes("추정"), `${ex.id}: "추정" 문구`);
    assert.ok(!text.includes("미확인"), `${ex.id}: 미확인 값은 숨긴다`);
  }
});
