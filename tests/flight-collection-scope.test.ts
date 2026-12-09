import { test } from "node:test";
import assert from "node:assert/strict";
import { flightCollectionScope, PRIORITY_ROUTES } from "../workers/collector/src/flight-scope.js";
// @ts-expect-error Worker module is plain JavaScript.
import { buildSummary, mergeFlightAgg } from "../workers/collector/src/summary.js";

test("전 세계 인기 30개 직항 노선을 5개 슬롯(30시간 주기)으로 균등 회전 수집하고 무료 요청 한도를 지킨다", () => {
  const at = Date.parse("2026-11-01T00:00:00Z");
  const scopes = Array.from({ length: 10 }, (_, i) => flightCollectionScope(new Date(at + i * 21600000)));
  const firstCycleAirports = scopes.slice(0, 5).flatMap((scope) => scope.routes.map((r) => r.airport));
  assert.equal(PRIORITY_ROUTES.length, 30);
  assert.equal(new Set(firstCycleAirports).size, 30);
  assert.deepEqual(firstCycleAirports.slice().sort(), PRIORITY_ROUTES.map(([code]) => code).sort());
  // 5슬롯 주기가 동일하게 반복된다
  assert.deepEqual(
    scopes.slice(0, 5).map((s) => s.routes.map((r) => r.airport)),
    scopes.slice(5, 10).map((s) => s.routes.map((r) => r.airport)),
  );
  for (const scope of scopes) {
    const { worldMonths, routes } = scope;
    assert.equal(routes.length, 6);
    assert.deepEqual(worldMonths, ["2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04"]);
    const totalRequests = worldMonths.length + routes.reduce((n, route) => n + route.months.length, 0);
    assert.equal(totalRequests, 42);
    assert.ok(totalRequests + 1 <= 50, "일일 환율 1회를 포함해도 Cloudflare 무료 한도 50회 이하");
  }
});

test("개별 수집표로 확보한 양방향 직항 왕복만 해당 출발월 기준가로 저장한다", () => {
  const at = new Date("2026-11-29T12:00:00Z");
  const airport = flightCollectionScope(at).routes[0]!.airport;
  const row = [airport, "2027-02-10T14:00:00+09:00", "2027-02-15T15:00:00+02:00", 1290000, "TEST", 0, 0, 1200];
  const routed = { months: { "2027-02": [row, [...row.slice(0, 3), 450000, "TEST", 0, 1]], "2027-03": [row] } };
  const aggregate = mergeFlightAgg(null, { world: { months: {} }, routes: { [airport]: routed } });
  assert.deepEqual(buildSummary([aggregate], [], at).flights, { [airport]: { "2027-02": [1290000, 1] } });
});
