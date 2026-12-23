"use client";
// 추천 카드의 경비 내역에서 항공·숙소를 눌렀을 때 뜨는 팝업
import { useEffect, useState } from "react";
import type { RegionV1 } from "@/data/regionsV1";
import { HOTEL_KO } from "@/data/hotelKo";
import { hotelKeyOf } from "@/data/hotelNames";
import { bestFlightReference, currentKrwPerUsd, flightEvidence, hotelEvidence, priceEvidenceText } from "@/lib/livePrices";
import { loadFlightSamples } from "@/lib/flightSamples";
import type { FlightSample } from "@/lib/flightSamples";
import type { HotelPick } from "@/services/booking";
import { bookingComAffiliate, bookingFlightMissingChildAge, bookingFlightUrl, flightAffiliateUrl, hotelSearchUrl, klookHotelStayUrl, klookStayUrl } from "@/services/booking";
import { normalizeStayTier, PILOT_TWIN_OF } from "@/services/regionScore";
import type { RegionQuery, StayTier } from "@/services/regionScore";
import { CenterModal } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";

const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;
const shortSpan = (s: string, e: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}~${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`;
const WD = "일월화수목금토";
/** "2026-12-10T21:50" → "12/10(목) 21:50" (그 공항 현지 시각) */
function when(s: string) {
  const d = new Date(s.slice(0, 10) + "T00:00:00Z");
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WD[d.getUTCDay()]}) ${s.slice(11, 16)}`;
}
const stopText = (n: number) => (n ? `경유 ${n}회` : "직항");
const hm = (min: number) => `${Math.floor(min / 60)}시간${min % 60 ? ` ${min % 60}분` : ""}`;

/** 추천 숙소 카드의 가격 줄: 최근 평균이 있으면 그 값, 없으면 10/31 가격대 */
export function pickPrice(h: HotelPick): string {
  const fx = currentKrwPerUsd().rate;
  if (h.nightUsd != null) return `표본 1박 약 ${man(h.nightUsd * fx)}`;
  if (h.lo != null && h.hi != null && h.lo > 0 && h.hi >= h.lo) return `1박 ${Math.round(h.lo * fx / 10000)}~${Math.round(h.hi * fx / 10000)}만원(10/31)`;
  return "";
}

export function hotelKo(name: string): string {
  return HOTEL_KO[name] ?? name;
}

export function FlightSheet({ region, q, flightKrw, onClose }: { region: RegionV1; q: RegionQuery; flightKrw: number | null; onClose: () => void }) {
  const key = PILOT_TWIN_OF[region.id] ?? region.id;
  const { info, source } = bestFlightReference(key, q.startDate, q.endDate);
  const month = Number(q.startDate.slice(5, 7));
  const [state, setState] = useState<"loading" | "fail" | { collectedAt: string; cheapest: FlightSample | null; near: FlightSample[] }>("loading");
  useEffect(() => {
    let alive = true;
    loadFlightSamples(key, q.startDate, q.endDate).then((r) => alive && setState(r ?? "fail"));
    return () => { alive = false; };
  }, [key, q.startDate, q.endDate]);

  const basis = !info ? `${month}월 직항 왕복 자료를 확인하지 못했어요. 경유 가격은 대신 넣지 않아요.`
    : info.basis === "median" ? `${month}월 직항 자료가 없어, 다른 달의 직항 왕복 최저가 중간값을 참고로 넣었어요.`
    : info.basis === "date" ? `출발일·귀국일이 같은 직항 왕복 표본 ${info.samples}개의 평균 최저가예요.`
    : source === "live" ? `${month}월 직항 왕복 최저가 ${info.samples}개 표본의 ${info.method === "trim10" ? "상하위 10% 절사평균" : "평균"}이에요.`
    : `${month}월에 출발하는 직항 왕복의 정적 수집본 최저가예요.`;
  const dates = shortSpan(q.startDate, q.endDate);
  return (
    <CenterModal open onClose={onClose} title={`✈️ 인천 ↔ ${region.airportCode.toUpperCase()} 항공`}
      foot={<>
        <a className="btn btn-lime btn-lg btn-block" href={bookingFlightUrl(region, q)} data-usage-outbound="flight" onClick={() => track("flight", region.id)} target="_blank" rel={bookingComAffiliate() ? "noopener noreferrer sponsored" : "noopener noreferrer"}>부킹닷컴에서 {dates} 항공권 보기 <Icon name="link" /></a>
        {bookingFlightMissingChildAge(q) && <p className="xs muted">나이를 입력하지 않은 자녀는 부킹닷컴에서 탑승객에 추가해 주세요.</p>}
        <a className="btn btn-block" href={flightAffiliateUrl(region, q)} data-usage-outbound="flight" onClick={() => track("flight", region.id)} target="_blank" rel="noopener noreferrer sponsored">Aviasales <Icon name="link" /></a>
      </>}>
      <div className="sheet-box">
        <span className="xs muted">{info?.basis === "median" ? "다른 달 참고가 · 예산 미반영" : info?.basis === "date" ? `내 날짜 직항 기준 · 표본 ${info.samples}개` : info ? `월 최저 참고가(하한) · 표본 ${info.samples}개 · 예산 초과 확정에 쓰지 않음` : "출발월 직항 기준"}</span>
        <b>{flightKrw == null ? "직항 가격 미확인" : `1인 직항 왕복 약 ${man(flightKrw)}`}</b>
        <span className="xs">{basis}</span>
        <span className="xs muted">{priceEvidenceText(flightEvidence(info, source))}</span>
      </div>
      <div className="stack" style={{ gap: 8 }}>
        <b className="small">최근 검색된 {month}월 직항 왕복</b>
        {state === "loading" && <span className="xs muted">불러오는 중…</span>}
        {state === "fail" && <span className="xs muted">지금은 항공편 예시를 불러오지 못했어요. 아래 버튼으로 바로 검색해 보세요.</span>}
        {typeof state === "object" && (state.near.length ? <>
          <span className="xs muted">내 날짜({q.startDate.slice(5).replace("-", "/")}~{q.endDate.slice(5).replace("-", "/")})와 가까운 순 · {new Date(state.collectedAt).getMonth() + 1}/{new Date(state.collectedAt).getDate()} {new Date(state.collectedAt).getHours()}시 수집 · 1인 왕복</span>
          {state.near.map((f) => <FlightRow key={`${f.depart}${f.ret}${f.krw}`} f={f} mine={f.gap === 0} />)}
          {state.cheapest && !state.near.includes(state.cheapest) && <><span className="xs muted">이 달 직항 최저가</span><FlightRow f={state.cheapest} mine={false} /></>}
          <span className="xs faint">Travelpayouts(아비아세일즈)에 최근 48시간 안에 검색된 가격이에요. 좌석이 이미 팔렸거나 값이 바뀌었을 수 있어요. 시각은 출발 공항 현지 시각이에요.</span>
        </> : <span className="xs muted">최근 수집본에 {month}월 직항 왕복 표본이 없어요. 아래 버튼으로 바로 검색해 보세요.</span>)}
      </div>
    </CenterModal>
  );
}

function FlightRow({ f, mine }: { f: FlightSample; mine: boolean }) {
  return (
    <div className={`flight-row ${mine ? "mine" : ""}`}>
      <div className="between"><b className="small">{f.airline}{mine ? " · 내 날짜" : ""}</b><b className="small">{man(f.krw)}</b></div>
      <span className="xs">가는 편 {when(f.depart)} 출발 · {stopText(f.stops)}</span>
      <span className="xs">오는 편 {when(f.ret)} 출발 · {stopText(f.retStops)}</span>
      {f.minutes != null && <span className="xs muted">왕복 비행 합계 {hm(f.minutes)}</span>}
    </div>
  );
}

const TIER_TEXT: Record<StayTier, string> = { 실속형: "가격 하위 1/3 구간", 표준형: "가격 중위 1/3 구간", 고급형: "가격 상위 1/3 구간" };
export const tierText = (t: StayTier) => TIER_TEXT[normalizeStayTier(t)];

export function HotelSheet({ hotel, region, q, onClose }: { hotel: HotelPick; tier?: StayTier; region: RegionV1; q: RegionQuery; onClose: () => void }) {
  const { name, rating, reviews, lo, hi, nightUsd, samples } = hotel;
  const ko = HOTEL_KO[name];
  const ta = (hotel.key ?? hotelKeyOf(name) ?? "").match(/^g(\d+)-d(\d+)$/);
  const priced = lo != null && hi != null && lo > 0 && hi >= lo;
  const fx = currentKrwPerUsd().rate;
  const klookDetail = klookHotelStayUrl(name, q);
  const dates = shortSpan(q.startDate, q.endDate);
  return (
    <CenterModal open onClose={onClose} title={`🏨 ${ko ?? name}`}
      foot={<>
        <a className="btn btn-lime btn-lg btn-block" href={hotelSearchUrl(region, q, name)} data-usage-outbound="hotel" onClick={() => track("hotel", region.id)} target="_blank" rel="noopener noreferrer sponsored">아고다에서 {dates} 바로 예약 <Icon name="link" /></a>
        <a className="btn btn-block" href={klookDetail ?? klookStayUrl(region, q)} data-usage-outbound="hotel" onClick={() => track("hotel", region.id)} target="_blank" rel="noopener noreferrer sponsored">클룩 <Icon name="link" /></a>
        {ta && <a className="btn btn-block" href={`https://www.tripadvisor.co.kr/Hotel_Review-g${ta[1]}-d${ta[2]}.html`} target="_blank" rel="noopener noreferrer">트립어드바이저 사진·후기 <Icon name="link" /></a>}
        <a className="btn btn-block" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`} target="_blank" rel="noopener noreferrer">구글 지도에서 위치 보기 <Icon name="link" /></a>
      </>}>
      {ko && <span className="xs muted">{name}</span>}
      <dl className="info-grid">
        <dt>평점</dt><dd>{rating != null ? `★ ${rating} / 5 · 후기 ${reviews?.toLocaleString() ?? "미확인"}개 (트립어드바이저)` : "숙소 품질 기준 통과 (세부 평점 미확인)"}</dd>
        {nightUsd != null && <><dt>표본 1박</dt><dd>약 {man(nightUsd * fx)} ({samples}번 조회한 1박 최저가 평균, 객실 1개)</dd></>}
        {priced && <><dt>{nightUsd != null ? "10/31 가격대" : "1박 가격대"}</dt><dd>약 {man(lo! * fx)} ~ {man(hi! * fx)}</dd></>}
      </dl>
      {nightUsd != null && <p className="xs muted">{priceEvidenceText(hotelEvidence(PILOT_TWIN_OF[region.id] ?? region.id, true, 1, false, hotel.key ?? undefined))}</p>}
      {priced && <p className="xs muted">{priceEvidenceText(hotelEvidence(region.id, false, 1))}</p>}
      <span className="xs faint">Xotelo는 트립어드바이저 기반 자료예요. 한글 이름은 영문을 읽는 대로 옮긴 것이라 공식 한글명과 다를 수 있어요.</span>
    </CenterModal>
  );
}
