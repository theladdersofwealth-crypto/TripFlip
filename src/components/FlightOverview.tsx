"use client";
import { useEffect, useState } from "react";
import type { RegionV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";
import { PILOT_TWIN_OF } from "@/services/regionScore";
import { bestFlightReference } from "@/lib/livePrices";
import { loadFlightSamples, type FlightSample } from "@/lib/flightSamples";
import { KRW_PER_USD } from "@/data/worldPrices";

const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;
const WD = "일월화수목금토";
const fmtWhen = (s: string) => {
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]}) ${s.slice(11, 16)}`;
};
const fmtDay = (s: string) => {
  const d = new Date(`${s.slice(0, 10)}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]})`;
};
const stopText = (n: number) => (n ? `경유 ${n}회` : "직항");
const hm = (min: number) => `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ""}`;

export function FlightOverview({
  region,
  q,
  flightKrw,
  flightBasis,
  onOpenSheet,
}: {
  region: RegionV1;
  q: RegionQuery;
  flightKrw: number | null;
  flightBasis: "date" | "month" | "median" | null;
  onOpenSheet?: () => void;
}) {
  const key = PILOT_TWIN_OF[region.id] ?? region.id;
  const code = region.airportCode.toUpperCase();
  const [samples, setSamples] = useState<{ collectedAt: string; cheapest: FlightSample | null; near: FlightSample[] } | null>(null);

  useEffect(() => {
    let alive = true;
    loadFlightSamples(key, q.startDate, q.endDate).then((res) => {
      if (alive && res) setSamples(res);
    });
    return () => { alive = false; };
  }, [key, q.startDate, q.endDate]);

  const ref = bestFlightReference(key, q.startDate, q.endDate).info;
  const topSample = samples?.near[0] ?? samples?.cheapest ?? null;

  return (
    <div className="flight-overview">
      <div className="flight-route-head">
        <div>
          <span className="flight-route-codes">ICN ↔ {code}</span>
          <span className="xs muted" style={{ display: "block" }}>
            인천 ↔ {region.name} · {fmtDay(q.startDate)} ~ {fmtDay(q.endDate)} · 성인 {q.adults}명{q.children.length ? ` · 자녀 ${q.children.length}명` : ""}
          </span>
        </div>
        <div className="flight-route-price">
          <span className="xs muted">{flightBasis === "median" ? "다른 달 참고가" : flightBasis === "month" ? "월 최저 참고가(하한)" : flightBasis === "date" ? "내 날짜 1인 직항 왕복" : "1인 직항 왕복"}</span>
          <b>{flightKrw != null ? `약 ${man(flightKrw)}` : "가격 미확인"}</b>
        </div>
      </div>

      {topSample ? (
        <div className={`flight-ticket ${topSample.gap === 0 ? "mine" : ""}`}>
          <div className="flight-ticket-head">
            <b className="small">{topSample.airline}{topSample.gap === 0 ? " · 내 날짜" : ""}</b>
            <b className="small" style={{ color: "var(--navy)" }}>{man(topSample.krw)}</b>
          </div>
          <div className="flight-legs">
            <div className="flight-leg">
              <span className="flight-leg-badge">가는 편</span>
              <span>{fmtWhen(topSample.depart)}</span>
              <span className="xs muted">ICN → {code} · {stopText(topSample.stops)}</span>
            </div>
            <div className="flight-leg">
              <span className="flight-leg-badge">오는 편</span>
              <span>{fmtWhen(topSample.ret)}</span>
              <span className="xs muted">{code} → ICN · {stopText(topSample.retStops)}</span>
            </div>
          </div>
          <div className="between xs muted" style={{ marginTop: 4 }}>
            <span>{topSample.minutes != null ? `왕복 비행 합계 ${hm(topSample.minutes)}` : "수집된 최근 검색 표본"}</span>
            <span>48시간 내 검색 기준</span>
          </div>
        </div>
      ) : (
        <div className="flight-ticket muted-box">
          <div className="flight-legs">
            <div className="flight-leg">
              <span className="flight-leg-badge">가는 날</span>
              <span>{fmtDay(q.startDate)}</span>
              <span className="xs muted">인천(ICN) → {region.name}({code})</span>
            </div>
            <div className="flight-leg">
              <span className="flight-leg-badge">오는 날</span>
              <span>{fmtDay(q.endDate)}</span>
              <span className="xs muted">{region.name}({code}) → 인천(ICN)</span>
            </div>
          </div>
          <span className="xs muted">
            {ref ? "월 최저가 기준이며 세부 항공편 시간·항공사 좌석은 아래 예약처에서 바로 확인할 수 있어요." : "수집된 직항 표본이 없어 아래 예약처에서 실시간 요금을 확인해 주세요."}
          </span>
        </div>
      )}

      {onOpenSheet && (
        <button type="button" className="xs link-btn" style={{ alignSelf: "flex-start" }} onClick={onOpenSheet}>
          {samples && samples.near.length > 1 ? `수집된 다른 항공편 보기 (${samples.near.length}건) ▾` : "월 최저가·항공편 안내 보기 ▾"}
        </button>
      )}
    </div>
  );
}
