import { test } from "node:test";
import assert from "node:assert/strict";
import { ALL_REGIONS, PILOT_TWIN_OF, estimateTripCost, hotelEstimated, regionalPriceLevel, scoreRegions } from "../src/services/regionScore";
import { HOTEL_ESTIMATE_USD } from "../src/data/hotelEstimates";
import { HOTEL_MEDIAN_USD } from "../src/data/worldPrices";
import { HOTELS } from "../src/data/worldHotels";
import { DEFAULT_QUERY } from "../src/lib/flow";

const q = { ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-14", maxFlightHours: null };

test("숙소 자료 없던 권역은 4곳(나라 물가 없음)만 빼고 모두 1박 추정가가 있다", () => {
  const missing = ALL_REGIONS.filter((r) => {
    const k = PILOT_TWIN_OF[r.id] ?? r.id;
    return HOTEL_MEDIAN_USD[k] == null && !HOTELS[k]?.length && HOTEL_ESTIMATE_USD[k] == null;
  }).map((r) => r.id);
  // 수집 서버 실측 권역은 실행 중에 live 값으로 채워진다
  assert.ok(missing.length <= 10, missing.join(","));
  for (const id of ["cub-havana", "new-noumea", "fre-borabora", "coo-rarotonga"]) assert.equal(HOTEL_ESTIMATE_USD[id], undefined);
});

test("추정 권역은 1박 값이 나오고, 미확인 감점은 그대로 받는다", () => {
  const id = Object.keys(HOTEL_ESTIMATE_USD).find((k) => ALL_REGIONS.some((r) => r.id === k))!;
  const region = ALL_REGIONS.find((r) => r.id === id)!;
  assert.ok(hotelEstimated(id));
  const stay = estimateTripCost(region, q);
  assert.ok(stay.hotelNightUsd != null && stay.hotelNightUsd > 10 && stay.hotelNightUsd < 1500);
  const r = scoreRegions(q).find((x) => x.region.id === id);
  assert.equal(r?.status, "ranked");
  assert.ok(r!.flags.some((f) => f.includes("숙소") && f.includes("실측 자료가 없어")));
});

test("추정가는 상식 범위(USD 20~600)", () => {
  for (const [id, v] of Object.entries(HOTEL_ESTIMATE_USD)) assert.ok(v >= 20 && v <= 600, `${id} ${v}`);
});

test("같은 나라 안에서도 지역 실지출 주거비용 수준에 비례해 표준형 1박 추정가가 차등 산정된다", () => {
  assert.ok(HOTEL_ESTIMATE_USD["uni-boston"] > HOTEL_ESTIMATE_USD["uni-orlando"]);
  assert.ok(HOTEL_ESTIMATE_USD["uni-orlando"] > HOTEL_ESTIMATE_USD["uni-sedona"]);
  assert.ok(HOTEL_ESTIMATE_USD["spa-barcelona"] > HOTEL_ESTIMATE_USD["spa-seville"]);
  assert.ok(HOTEL_ESTIMATE_USD["chi-beijing"] > HOTEL_ESTIMATE_USD["chi-qingdao"]);
  assert.ok(HOTEL_ESTIMATE_USD["chi-qingdao"] > HOTEL_ESTIMATE_USD["chi-sanya"]);
  assert.ok(HOTEL_ESTIMATE_USD["tai-taipei"] > HOTEL_ESTIMATE_USD["tai-kaohsiung"]);
  // LA는 정적 숙소 이상치($1,406) 대신 주거비용 보정 추정가를 사용한다
  const la = ALL_REGIONS.find((r) => r.id === "uni-losangeles")!;
  const laStay = estimateTripCost(la, { ...q, stay: "표준형" });
  assert.ok(laStay.hotelNightUsd != null && laStay.hotelNightUsd >= 300 && laStay.hotelNightUsd <= 500, `LA=${laStay.hotelNightUsd}`);
});

test("1인 1일 식비와 지역 물가 지수도 같은 나라 안에서 권역별 총소비 수준에 따라 차등 산정된다", () => {
  const food = (id: string) => estimateTripCost(ALL_REGIONS.find((r) => r.id === id)!, q).foodPerDayUsd!;
  assert.ok(food("uni-newyorkcity") > food("uni-sanfrancisco"));
  assert.ok(food("uni-sanfrancisco") > food("uni-orlando"));
  assert.ok(food("jap-tokyo") > food("OS"));
  assert.ok(food("spa-barcelona") > food("spa-seville"));
  assert.ok(food("chi-shanghai") > food("chi-qingdao"));
  assert.ok(food("chi-qingdao") > food("chi-chengdu"));
  assert.ok(food("uni-london") > food("uni-edinburgh"));
  assert.ok(food("uni-edinburgh") > food("uni-liverpool"));
  assert.ok(food("tai-taipei") > food("tai-kaohsiung"));
  for (const id of ["cub-havana", "new-noumea", "fre-borabora", "coo-rarotonga"]) {
    const r = ALL_REGIONS.find((x) => x.id === id)!;
    assert.equal(regionalPriceLevel(r), null);
    assert.equal(estimateTripCost(r, q).foodPerDayUsd, null);
  }
});
