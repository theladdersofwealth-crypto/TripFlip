import { test } from "node:test";
import assert from "node:assert/strict";
import { flightCollectionScope } from "../workers/collector/src/flight-scope.js";
// @ts-expect-error Worker module is plain JavaScript.
import { buildSummary, mergeFlightAgg } from "../workers/collector/src/summary.js";

test("3개 직항 노선을 18시간마다 한 번씩 개별 검색하고 기존 검색과 무료 요청 한도를 지킨다", () => {
  const at = Date.parse("2026-11-29T00:00:00Z");
  const scopes = Array.from({ length: 6 }, (_, i) => flightCollectionScope(new Date(at + i * 21600000)));
  const codes = scopes.map((scope) => scope.routes.at(-1)!.airport);
  assert.deepEqual([...new Set(codes.slice(0, 3))].sort(), ["BUD", "FRA", "PRG"]);
  assert.deepEqual(codes.slice(0, 3), codes.slice(3));
  for (const scope of scopes) {
    const { worldMonths, routes } = scope;
    assert.deepEqual(routes.slice(0, 5).map((route) => route.airport), ["HKG", "KIX", "DAD", "CXR", "PQC"]);
    assert.deepEqual(worldMonths, ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
    assert.equal(routes.at(-1)!.months.at(-1), "2027-06");
    assert.equal(worldMonths.length + routes.reduce((n, route) => n + route.months.length, 0), 44);
  }
});

test("개별 수집표로 확보한 양방향 직항 왕복만 해당 출발월 기준가로 저장한다", () => {
  const at = new Date("2026-11-29T12:00:00Z");
  const airport = flightCollectionScope(at).routes.at(-1)!.airport;
  const row = [airport, "2027-05-10T14:00:00+09:00", "2027-05-15T15:00:00+02:00", 1290000, "TEST", 0, 0, 1200];
  const routed = { months: { "2027-05": [row, [...row.slice(0, 3), 450000, "TEST", 0, 1]], "2027-06": [row] } };
  const aggregate = mergeFlightAgg(null, { world: { months: {} }, routes: { [airport]: routed } });
  assert.deepEqual(buildSummary([aggregate], [], at).flights, { [airport]: { "2027-05": [1290000, 1] } });
});
