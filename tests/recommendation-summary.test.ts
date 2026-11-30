import assert from "node:assert/strict";
import { test } from "node:test";
import verifiedDining from "../src/data/verifiedDining.json";
import { WORLD_WEATHER } from "../src/data/worldWeather";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { recommendationSummary } from "../src/lib/recommendationSummary";
import { ALL_PLACES, scoreRegions, type RegionQuery } from "../src/services/regionScore";

const query: RegionQuery = {
  ...DEFAULT_QUERY,
  startDate: "2027-05-29", endDate: "2027-06-05",
  adults: 2, children: [], companions: ["친구"],
  main: "관광", subs: [], interests: ["관광"], totalBudgetKrw: null,
};
const osaka = (q: RegionQuery) => scoreRegions(q).find((r) => r.region.id === "OS")!;

test("출발월 기후를 쓰고 테마와 동행에 맞춰 한 줄을 바꾼다", () => {
  const sightseeing = osaka(query);
  const diningQuery: RegionQuery = { ...query, main: "미식", interests: ["미식"] };
  const dining = osaka(diningQuery).cardSummary!;
  const couple = osaka({ ...diningQuery, companions: ["연인"] }).cardSummary!;
  const may = WORLD_WEATHER["jap-osaka"][5];

  assert.equal(sightseeing.weather.month, 6); // 순위는 여행일이 더 많은 달의 기후를 유지한다.
  const prefix = `5월 오사카: 5년 평균 ${Math.round(may.tmean)}℃·강수 ${Math.round(may.precipMm)}mm.`;
  assert.ok(sightseeing.cardSummary?.startsWith(`${prefix} 친구와 관광 후보: `));
  assert.match(sightseeing.cardSummary!, /오사카성/);
  assert.ok(dining.startsWith(`${prefix} 친구와 미식 후보: `));
  assert.ok(couple.startsWith(`${prefix} 연인과 미식 후보: `));
  const names = dining.slice(dining.indexOf("후보: ") + 4, -1).split("·");
  assert.ok(names.length >= 1 && names.length <= 2);
  assert.ok(names.every((name) => verifiedDining.some((row) => row.region === "OS" && (row.nameKo || row.nameLocal) === name)));
  for (const line of [sightseeing.cardSummary!, dining, couple]) {
    assert.ok(line.length <= 64);
    assert.doesNotMatch(line, /추정/);
  }
});

test("기후가 없으면 숨기고 검증된 후보가 없으면 기후만 표시한다", () => {
  const input = { query, regionName: "오사카", scored: [], meals: [], budgetStatus: "unset" as const };
  assert.equal(recommendationSummary(input), undefined);
  assert.equal(recommendationSummary({ ...input, climate: { tmean: 20, precipMm: NaN } }), undefined);
  assert.equal(recommendationSummary({ ...input, climate: { tmean: 20, precipMm: 0 } }),
    "5월 오사카: 5년 평균 20℃·강수 0mm.");
});

test("예산 초과일 때는 확인된 저가 식당을 먼저 보여 준다", () => {
  const diningQuery: RegionQuery = { ...query, main: "미식", interests: ["미식"], price: "상관없음" };
  const line = recommendationSummary({
    query: diningQuery, regionName: "오사카", climate: WORLD_WEATHER["jap-osaka"][5],
    scored: [], meals: ALL_PLACES.filter((place) => place.region === "OS"), budgetStatus: "over",
  })!;
  const names = line.slice(line.indexOf("후보: ") + 4, -1).split("·");
  assert.ok(names.every((name) => verifiedDining.some((row) =>
    row.region === "OS" && row.priceLevel === "저" && (row.nameKo || row.nameLocal) === name)));
});
