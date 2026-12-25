import assert from "node:assert/strict";
import { test } from "node:test";
import { WORLD_WEATHER } from "../src/data/worldWeather";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { recommendationSummary, tripClimate } from "../src/lib/recommendationSummary";
import { scoreRegions, type RegionQuery } from "../src/services/regionScore";

const query: RegionQuery = {
  ...DEFAULT_QUERY, startDate: "2027-05-29", endDate: "2027-06-05",
  adults: 2, children: [], main: "관광", subs: [], interests: ["관광"], totalBudgetKrw: null,
};

test("월 경계를 지나는 여행은 각 달에 머무는 일수로 평균 기온과 강수량을 환산한다", () => {
  const climate = WORLD_WEATHER["jap-osaka"];
  const expected = {
    temperature: Math.round((3 * climate[5].tmean + 5 * climate[6].tmean) / 8),
    rain: Math.round(3 * climate[5].precipMm / 31 + 5 * climate[6].precipMm / 30),
  };
  assert.deepEqual(tripClimate(query.startDate, query.endDate, climate), expected);
  const osaka = scoreRegions(query).find((r) => r.region.id === "OS")!;
  assert.equal(osaka.weather.month, 6); // 순위의 날씨 기준은 변경하지 않는다.
  assert.deepEqual(osaka.cardSummary, {
    weather: `5년 평균 ${expected.temperature}℃ · 강수 약 ${expected.rain}mm`, landmark: "유니버설 스튜디오 재팬 · 테마파크", landmarkId: "os-usj",
  });
});

test("홍콩 9박 카드에 월·도시·동행 반복 없이 기후와 검증 랜드마크만 넣는다", () => {
  const q = { ...query, startDate: "2026-12-16", endDate: "2026-12-25" };
  const hk = scoreRegions(q).find((r) => r.region.id === "HK")!;
  assert.match(hk.cardSummary!.weather, /^5년 평균 \d+℃ · 강수 약 \d+mm$/);
  assert.match(hk.cardSummary!.landmark, /^빅토리아 피크 · 도시 야경$/);
});

test("부분 자료나 검증하지 않은 명소를 임의로 채우지 않는다", () => {
  const input = { query, scored: [], landmarkCandidates: [] };
  assert.deepEqual(recommendationSummary({ ...input, climate: { 5: { tmean: 20, precipMm: 0 } } }), {
    weather: "여행 기간 기후 미확인", landmark: "랜드마크 미확인",
  });
  assert.deepEqual(tripClimate("2028-02-29", "2028-03-01", {
    2: { tmean: 2, precipMm: 29 }, 3: { tmean: 8, precipMm: 31 },
  }), { temperature: 5, rain: 2 });
  assert.equal(tripClimate("2027-02-30", "2027-03-02", {}), undefined);
});

test("도쿄를 비롯한 주요 세계 권역 카드 요약에 위키데이터 검증 랜드마크가 표시된다", () => {
  const rs = scoreRegions({ ...query, maxFlightHours: null });
  for (const id of ["jap-tokyo", "fra-paris", "tha-bangkok", "tai-taipei", "swi-interlaken"]) {
    const r = rs.find((x) => x.region.id === id)!;
    assert.ok(r?.cardSummary, id);
    assert.notEqual(r.cardSummary.landmark, "랜드마크 미확인", `${id}: ${r.cardSummary.landmark}`);
  }
});
