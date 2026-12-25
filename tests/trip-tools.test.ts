import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyBoard, toDayPlan } from "../src/services/planner";
import { buildTimetable } from "../src/services/itineraryV1";
import type { RegionQuery } from "../src/services/regionScore";
import { DEFAULT_PREFS, DEFAULT_QUERY } from "../src/lib/flow";
import { buildChecklist, buildIcs, dayRouteUrl, dayStops, tripCountdown } from "../src/lib/tripTools";

const q: RegionQuery = { ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-14" };

test("동선 링크는 좌표 있는 장소만 순서대로 구글 지도 길찾기로 연다", () => {
  const board = emptyBoard("HK", q);
  let found = 0;
  board.days.forEach((d, i) => {
    const day = toDayPlan(d, i + 1);
    const url = dayRouteUrl(day, "대중교통");
    const stops = dayStops(day);
    if (stops.length < 2) { assert.equal(url, null); return; }
    found++;
    assert.match(url!, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&/);
    assert.match(url!, /travelmode=transit/);
    assert.ok(url!.includes(encodeURIComponent(`${stops[0].lat!.toFixed(6)},${stops[0].lon!.toFixed(6)}`)));
  });
  assert.ok(found > 0, "홍콩 일정에 동선 링크가 하나 이상 있어야 한다");
});

test("캘린더 파일은 방문·식사 칸을 현지 시각 일정으로 넣는다", () => {
  const board = emptyBoard("HK", q);
  const days = board.days.map((d, i) => ({ date: d.date, rows: buildTimetable(toDayPlan(d, i + 1), DEFAULT_PREFS, q) }));
  const ics = buildIcs("홍콩", days, "HK-test");
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.trimEnd().endsWith("END:VCALENDAR"));
  const events = ics.match(/BEGIN:VEVENT/g)?.length ?? 0;
  assert.ok(events > 3);
  assert.match(ics, /DTSTART:20270510T\d{6}\r\n/);
  assert.ok(!/DTSTART:[^\r]*Z/.test(ics), "시간대 없는 현지 시각");
  for (const line of ics.split("\r\n")) assert.ok(line.length <= 75);
});

test("D-day는 출발 전·여행 중·다녀온 뒤를 구분한다", () => {
  assert.deepEqual(tripCountdown("2027-01-10", "2027-01-13", "2026-12-25"), { kind: "before", label: "D-16" });
  assert.deepEqual(tripCountdown("2027-01-10", "2027-01-13", "2027-01-10"), { kind: "during", label: "여행 1일차" });
  assert.deepEqual(tripCountdown("2027-01-10", "2027-01-13", "2027-01-14"), { kind: "after", label: "다녀온 여행" });
});

test("준비물은 동행·날씨 근거가 있을 때만 해당 항목을 넣는다", () => {
  const base = buildChecklist(q, null).map((i) => i.id);
  assert.ok(base.includes("passport-6m"));
  assert.ok(!base.includes("stroller") && !base.includes("rain"), "근거 없는 아이·날씨 항목 없음");
  const kid = buildChecklist({ ...q, children: [{ band: "유아", height: null }] }, { judge: "스콜성 우기", rainDays: 18, tmax: 32, hot: true }).map((i) => i.id);
  for (const id of ["stroller", "diaper", "kid-meds", "rain", "heat"]) assert.ok(kid.includes(id), id);
  assert.ok(!buildChecklist(q, { judge: "미확인", tmax: 35 }).some((i) => i.id === "heat"), "미확인 날씨는 쓰지 않음");
});

import { settle, payerNames } from "../src/lib/tripTools";
import { cheaperDates, flightCodes, setLiveSummary } from "../src/lib/livePrices";

test("N빵 정산은 1/N 기준 최소 송금으로 나눈다", () => {
  const r = settle(3, [{ id: "1", title: "저녁", krw: 90000, payer: 0 }, { id: "2", title: "택시", krw: 30000, payer: 1 }]);
  assert.equal(r.total, 120000);
  assert.equal(r.share, 40000);
  assert.deepEqual(r.transfers.sort((a, b) => a.from - b.from), [{ from: 1, to: 0, krw: 10000 }, { from: 2, to: 0, krw: 40000 }]);
  assert.deepEqual(settle(2, []).transfers, []);
  assert.deepEqual(payerNames({ ...q, adults: 3, members: [] }), ["나", "동행1", "동행2"]);
});

test("더 싼 출발일은 같은 박수·앞뒤 10일·15%와 3만원 이상 쌀 때만 최근 수집 표본으로 보여 준다", () => {
  const codes = flightCodes("jap-tokyo")!;
  assert.ok(codes);
  setLiveSummary({
    v: 2, flightMode: "nonstop", updatedAt: "2026-12-25T00:00:00Z", windowDays: 14, days: { flight: 14, hotel: 14 }, counts: { flightSnapshots: 1, hotelBatches: 1 },
    flights: { [codes.city]: { "2027-01": [300000, 50] } }, hotels: {},
    flightDates: { [codes.city]: {
      "2027-01-12/2027-01-15": [220000, 6], // 3박, 8만원 싸다 → 표시
      "2027-01-13/2027-01-16": [280000, 6], // 2만원만 싸다 → 제외
      "2027-01-12/2027-01-16": [150000, 6], // 4박 → 제외
      "2027-01-30/2027-02-02": [150000, 6], // 10일 넘게 떨어짐 → 제외
      "2026-12-24/2026-12-27": [100000, 6], // 이미 지난 날짜 → 제외
    } },
  });
  const r = cheaperDates("jap-tokyo", "2027-01-15", "2027-01-18", "2026-12-25");
  assert.deepEqual(r.map((c) => [c.start, c.krw, c.saveKrw, c.refBasis]), [["2027-01-12", 220000, 80000, "month"]]);
  setLiveSummary(null);
  assert.deepEqual(cheaperDates("jap-tokyo", "2027-01-15", "2027-01-18", "2026-12-25"), []);
});
