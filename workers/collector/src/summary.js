// 평균가 계산 (순수 함수, node 로 시험 가능)
import { isDirectRoundTrip } from "../../../src/lib/directFlightRows.mjs";
export const SUMMARY_DAYS = 14;
/** 도착지마다 요약에 남기는 날짜 일치 표본(출발일/귀국일) 최대 개수. 앱이 매번 받는 요약 크기를 제한한다. */
export const FLIGHT_DATES_PER_DEST = 60;

// 한 번 수집분: 도착 도시 × 출발월 최저가 → 날짜별 [합, 횟수]
export function mergeFlightAgg(agg, result) {
  agg ??= { snapshots: 0, dest: {} };
  agg.snapshots++;
  const add = (dest, month, price) => {
    const m = ((agg.dest[dest] ??= {})[month] ??= [0, 0, []]);
    m[0] += price; m[1]++;
    if (m[2] && m[2].length < 64) m[2].push(price);
  };
  const mins = {};
  const pairMins = {};
  for (const source of [result.world, ...Object.values(result.routes ?? {})]) {
    for (const [month, rows] of Object.entries(source?.months ?? {})) {
      if (!Array.isArray(rows)) continue;
      for (const row of rows) {
        if (!isDirectRoundTrip(row) || row[1].slice(0, 7) !== month) continue;
        const [dest, dep, ret, price] = row;
        const d = (mins[dest] ??= {});
        d[month] = Math.min(d[month] ?? Infinity, price);
        // 출발일·귀국일이 같은 표본(체류일 일치)은 따로 모은다.
        const pair = `${dep.slice(0, 10)}/${ret.slice(0, 10)}`;
        const p = (pairMins[dest] ??= {});
        p[pair] = Math.min(p[pair] ?? Infinity, price);
      }
    }
  }
  for (const [dest, ms] of Object.entries(mins)) for (const [month, price] of Object.entries(ms)) add(dest, month, price);
  agg.dates ??= {};
  for (const [dest, ps] of Object.entries(pairMins)) for (const [pair, price] of Object.entries(ps)) {
    const x = ((agg.dates[dest] ??= {})[pair] ??= [0, 0]);
    x[0] += price; x[1]++;
  }
  return agg;
}
// 숙소 묶음: 숙소별 1박 최저가 [합, 횟수]
export function mergeHotelAgg(agg, rows) {
  agg ??= { batches: 0, hotels: {} };
  agg.batches++;
  for (const [region, key, , min] of rows) if (typeof min === "number" && min > 0) {
    const h = (agg.hotels[`${region}|${key}`] ??= [0, 0]);
    h[0] += min; h[1]++;
  }
  return agg;
}
export function buildSummary(flightDays, hotelDays, now, relaxed = [], relaxedLabel = "", fx = null) {
  // UTC 일별 집계 키에서 마지막 관측일을 보존한다. 요약 생성 시각과 다르다.
  const observed = {};
  const mark = (key, date) => {
    if (date && (!observed[key] || observed[key] < date)) observed[key] = date;
  };
  const f = {};
  let snapshots = 0;
  for (const a of flightDays) {
    snapshots += a.snapshots;
    for (const [dest, ms] of Object.entries(a.dest)) for (const [month, [sum, n, values]] of Object.entries(ms)) {
      mark(`${dest}|${month}`, a.observedAt);
      const x = ((f[dest] ??= {})[month] ??= [0, 0, []]);
      x[0] += sum; x[1] += n;
      if (Array.isArray(values) && values.length === n) x[2].push(...values);
    }
  }
  const thisMonth = now.toISOString().slice(0, 7);
  const flights = {};
  for (const [dest, ms] of Object.entries(f)) {
    const months = {};
    for (const [m, [sum, n, values]] of Object.entries(ms)) {
      if (m < thisMonth) continue;
      if (n >= 20 && values.length === n) {
        const cut = Math.floor(n * 0.1);
        const kept = [...values].sort((a, b) => a - b).slice(cut, n - cut);
        months[m] = [Math.round(kept.reduce((a, b) => a + b, 0) / kept.length / 1000) * 1000, n, "trim10"];
      } else {
        months[m] = [Math.round(sum / n / 1000) * 1000, n];
      }
    }
    if (Object.keys(months).length) flights[dest] = months;
  }
  // 날짜 일치 표본: 오늘 이후 출발만, 도착지마다 가까운 출발일 순으로 FLIGHT_DATES_PER_DEST개까지.
  const today = now.toISOString().slice(0, 10);
  const pairSums = {};
  for (const a of flightDays) for (const [dest, ps] of Object.entries(a.dates ?? {})) for (const [pair, [sum, n]] of Object.entries(ps)) {
    mark(`${dest}|${pair}`, a.observedAt);
    const x = ((pairSums[dest] ??= {})[pair] ??= [0, 0]);
    x[0] += sum; x[1] += n;
  }
  const flightDates = {};
  for (const [dest, ps] of Object.entries(pairSums)) {
    const rows = Object.entries(ps).filter(([pair]) => pair.slice(0, 10) >= today).sort(([a], [b]) => a.localeCompare(b)).slice(0, FLIGHT_DATES_PER_DEST);
    if (rows.length) flightDates[dest] = Object.fromEntries(rows.map(([pair, [sum, n]]) => [pair, [Math.round(sum / n / 1000) * 1000, n]]));
  }
  const h = {};
  let batches = 0;
  for (const a of hotelDays) {
    batches += a.batches;
    for (const [k, [sum, n]] of Object.entries(a.hotels)) {
      mark(k, a.observedAt);
      const x = (h[k] ??= [0, 0]);
      x[0] += sum; x[1] += n;
    }
  }
  const hotels = {};
  for (const [k, [sum, n]] of Object.entries(h)) {
    const [region, key] = k.split("|");
    (hotels[region] ??= []).push([Math.round(sum / n), n, key]); // 셋째 칸: 트립어드바이저 숙소 키(앱이 이름을 찾음)
  }
  for (const list of Object.values(hotels)) list.sort((a, b) => a[0] - b[0]);
  const fxSummary = fx && typeof fx.krwPerUsd === "number" && Number.isFinite(fx.krwPerUsd) && fx.krwPerUsd > 500 && fx.krwPerUsd < 5000
    ? { krwPerUsd: Math.round(fx.krwPerUsd * 10) / 10, observedAt: typeof fx.observedAt === "string" ? fx.observedAt : null, source: typeof fx.source === "string" ? fx.source : "ECB (Frankfurter)" }
    : null;
  return {
    v: 2,
    flightMode: "nonstop",
    relaxed, // 숙소 기준을 낮춘 권역 id (앱이 알림)
    relaxedRule: relaxedLabel,
    updatedAt: now.toISOString(),
    observed: Object.fromEntries(Object.entries(observed).filter(([key]) => {
      const [dest, period] = key.split("|");
      return h[key] || flights[dest]?.[period] || flightDates[dest]?.[period];
    })),
    windowDays: SUMMARY_DAYS,
    days: { flight: flightDays.length, hotel: hotelDays.length },
    source: { flight: "Travelpayouts 인천발 직항 왕복 최저가(최근 48시간 검색 캐시), 도착도시·출발월별 수집 최저가 평균 또는 동일 범위 20표본 이상 10% 절사평균", hotel: "Xotelo 1박 최저가(USD, 체크인 14·30·60일 뒤), 숙소별 평균" },
    counts: { flightSnapshots: snapshots, hotelBatches: batches },
    ...(fxSummary ? { fx: fxSummary } : {}),
    flights, // 도착 도시코드 → { "YYYY-MM": [원, 표본수] }
    flightDates, // 도착 코드 → { "출발일/귀국일": [원, 표본수] } 날짜·체류일 일치 직항 왕복 최저가 평균
    hotels, // 권역(시범 5곳은 NT·HK·OS·DN·PQ, 나머지는 권역 id) → [[USD, 표본수, 숙소 키]] 숙소별 평균, 싼 순. 숙소 목록은 수집 때 4.5점·후기 300개 이상만 담음
  };
}
