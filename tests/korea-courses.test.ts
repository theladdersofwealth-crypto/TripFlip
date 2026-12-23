import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_PLACES } from "../src/services/regionScore";
import { byId, isFood, placesOf } from "../src/services/planner";
import { COURSE_FLAGS, DAY_CLUSTERS, COURSE_CORE } from "../src/data/koreaCourses";
import { isExcludedPlace } from "../src/data/placeExclusions";
import { EXTRA_SIGHTS } from "../src/data/extraSights";

test("국내 패키지 리서치로 보강한 핵심 방문지가 등록되고 식당·카페는 없다", () => {
  assert.ok(EXTRA_SIGHTS.length > 900);
  for (const p of EXTRA_SIGHTS) {
    assert.ok(byId(p.id), `미등록 ${p.id}`);
    assert.ok(!isFood(p), `식당성 장소 ${p.name}`);
    assert.ok(!p.concepts.includes("미식"));
  }
  assert.ok(placesOf("jap-kyoto").length > 0);
});

test("코스 자료의 장소 id와 황금 동선 묶음은 모두 실제 장소를 가리킨다", () => {
  const ids = new Set(ALL_PLACES.map((p) => p.id));
  // 폐쇄·휴관으로 추천에서 뺀 곳(placeExclusions)은 생성 자료에 남아 있어도 된다.
  for (const id of Object.keys(COURSE_FLAGS)) if (!isExcludedPlace({ id })) assert.ok(ids.has(id), `없는 장소 ${id}`);
  for (const [region, groups] of Object.entries(DAY_CLUSTERS)) {
    for (const g of groups) {
      assert.ok(g.length >= 2);
      for (const id of g) if (!isExcludedPlace({ id })) assert.equal(byId(id)?.region, region, `${region} 묶음에 다른 권역 ${id}`);
    }
  }
});

