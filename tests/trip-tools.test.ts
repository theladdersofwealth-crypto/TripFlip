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
