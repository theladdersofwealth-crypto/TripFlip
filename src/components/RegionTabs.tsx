"use client";
// 권역 상세 탭(형님 11/24: 나트랑앱처럼). 예약·관광지·음식점 탭 내용. 일정 탭은 /r/[id] client.tsx 그대로.
import { useState } from "react";
import { budgetCheckNote, roomScenarioNote } from "@/lib/budgetNotes";
import Link from "next/link";
import { EsimoaBookingCard } from "@/components/EsimoaBookingCard";
import { Stay22HotelMap } from "@/components/Stay22HotelMap";
import { Icon } from "@/components/Icon";
import { PlaceThumb, ThumbCredit, usePlaceImage, useThumbRef } from "@/components/PlaceThumb";
import { DiningMapDetails, DiningStatusBadge } from "@/components/DiningMapDetails";
import { pendingDiningLast } from "@/data/placeRules";
import { PriceDetails } from "./PriceDetails";
import { FlightSheet, HotelSheet, hotelKo, pickPrice } from "@/components/PriceSheets";
import { FlightOverview } from "@/components/FlightOverview";
import { CONCEPTS } from "@/data/regionsV1";
import type { Concept, PlaceV1 } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import { currentKrwPerUsd } from "@/lib/livePrices";
import { track } from "@/lib/analytics";
import { COURSE_CORE, COURSE_FLAGS } from "@/data/koreaCourses";
import { kkdaySearchUrl, klookSearchUrl, welcomePickupsUrl } from "@/services/affiliate";
import { bookingCarsUrl, bookingComAffiliate, bookingFlightMissingChildAge, bookingFlightUrl, flightAffiliateUrl, hotelCandidates, hotelSearchUrl, klookStayUrl, placeMapUrl, STAY_TIERS } from "@/services/booking";
import type { StayTier } from "@/services/regionScore";
import type { HotelPick } from "@/services/booking";
import { isFood, placesOf } from "@/services/planner";
import { MACAU_DAY_TRIP_PLACES, PILOT_TWIN_OF, hotelEstimated } from "@/services/regionScore";
import type { RegionQuery, RegionResult } from "@/services/regionScore";

export type RegionTab = "일정" | "예약" | "관광지" | "음식점";
export const REGION_TABS: RegionTab[] = ["일정", "예약", "관광지", "음식점"];

const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;
const shortSpan = (s: string, e: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}~${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`;
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const aff = { target: "_blank", rel: "noopener noreferrer sponsored" } as const;

export function TabBar({ tab, onTab }: { tab: RegionTab; onTab: (t: RegionTab) => void }) {
  return <div className="tabs region-tabs" role="tablist" aria-label="지역 상세">
    {REGION_TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? "on" : ""} onClick={() => onTab(t)}>{t}</button>)}
  </div>;
}

/** 예약 탭: 자동 입력 요약 + 숙소/객실 인라인 조절 → 항공 → 숙소 + 실시간 지도 → 2열 투어·이동·eSIM → 3열 준비물 → 저장. */
export function BookTab({
  r, q, onConfirmDraft, onGuestSave, onSaveDirect, onPatchQuery, savingDirect = false,
}: {
  r: RegionResult; q: RegionQuery; onConfirmDraft?: () => void; onGuestSave?: () => void;
  onSaveDirect?: (booked: { flight: boolean; hotel: boolean }) => void;
  onPatchQuery?: (patch: Partial<RegionQuery>) => void;
  savingDirect?: boolean;
}) {
  const s = r.stay;
  const tier = q.stay;
  const [open, setOpen] = useState<"flight" | HotelPick | null>(null);
  const [all, setAll] = useState(false);
  const [booked, setBooked] = useState({ flight: false, hotel: false });
  const hotels = hotelCandidates(r.region.id, tier);
  const estimated = !hotels.length && s.priceSource.hotel !== "live" && hotelEstimated(PILOT_TWIN_OF[r.region.id] ?? r.region.id);
  const id = r.region.id;
  const dates = shortSpan(q.startDate, q.endDate);
  const travelers = q.adults + q.children.length;
  return <div className="stack" style={{ marginTop: 14 }}>
    <div className="book-summary-strip">
      <div className="between" style={{ alignItems: "baseline", gap: 8 }}>
        <PriceDetails stay={s} />
        <b className="small">1인 예상 경비 {s.totalKrw == null ? (s.partialPerTravelerKrw != null ? `숙소·식비 약 ${man(s.partialPerTravelerKrw)}` : "미확인") : `약 ${man(s.totalKrw)}`}</b>
        {s.partyTotalKrw != null && travelers > 1 && <span className="xs muted">{travelers}인 합계 약 {man(s.partyTotalKrw)}{s.infantExcludedCount > 0 ? ` (영아 ${s.infantExcludedCount}명 유아 운임 별도)` : ""}</span>}
      </div>
      <span className="book-autofill-pill">✓ {dates} · {s.nights}박 · {travelers}명 · {s.rooms}객실 {s.roomEstimated ? "가정" : "직접 선택"} 적용</span>
      {onPatchQuery && <div className="grid-2" style={{ marginTop: 6 }}>
        <label className="field"><span className="xs bold muted">숙소 수준</span>
          <select className="input" aria-label="예약 숙소 수준" value={q.stay} onChange={(e) => onPatchQuery({ stay: e.target.value as StayTier })}>
            {STAY_TIERS.map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
        </label>
        <label className="field"><span className="xs bold muted">객실 수</span>
          <select className="input" aria-label="예약 객실 수" value={q.roomCount ?? "auto"} onChange={(e) => onPatchQuery({ roomCount: e.target.value === "auto" ? null : Number(e.target.value) })}>
            <option value="auto">자동 ({s.rooms}객실 가정)</option>
            {Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}개</option>)}
          </select>
        </label>
      </div>}
      {roomScenarioNote(s) && <span className="xs muted">{roomScenarioNote(s)}</span>}
      {budgetCheckNote(s) && <span className="xs muted">{budgetCheckNote(s)}</span>}
    </div>
    <section className="book-card">
      <div className="between">
        <div className="row"><Icon name="plane" size={20} /><b>항공</b></div>
        <span className="xs muted">도착 {id === "mon-gobi" ? "UBN" : r.region.airportCode.toUpperCase()}</span>
      </div>
      <FlightOverview region={r.region} q={q} flightKrw={s.flightKrw} flightBasis={s.flightBasis} onOpenSheet={() => setOpen("flight")} />
      <div className="stack" style={{ gap: 8 }}>
        <a className="btn btn-lime btn-lg btn-block" href={bookingFlightUrl(r.region, q)} data-usage-outbound="flight" onClick={() => track("flight", id)} {...(bookingComAffiliate() ? aff : ext)}>부킹닷컴에서 {dates} 항공권 보기 <Icon name="link" /></a>
        {bookingFlightMissingChildAge(q) && <p className="xs muted">나이를 입력하지 않은 자녀는 부킹닷컴에서 탑승객에 추가해 주세요.</p>}
        <a className="btn btn-block" href={flightAffiliateUrl(r.region, q)} data-usage-outbound="flight" onClick={() => track("flight", id)} {...aff}>Aviasales <Icon name="link" /></a>
      </div>
      {onSaveDirect && <label className="check-row"><input type="checkbox" checked={booked.flight} onChange={(e) => setBooked((v) => ({ ...v, flight: e.target.checked }))} />항공권 예약 완료 (직접 확인)</label>}
    </section>
    <section className="book-card">
      <div className="between">
        <div className="row"><Icon name="bed" size={20} /><b>숙소</b><span className="badge badge-free">{tier}</span></div>
        <span className="xs muted">{s.hotelNightUsd != null ? `1박 약 ${man(s.hotelNightUsd * currentKrwPerUsd().rate)}${estimated ? "(참고가)" : ""}` : "실시간 확인"}</span>
      </div>
      {hotels.length > 0 && <div className="hotel-picks">
        {(all ? hotels : hotels.slice(0, 3)).map((h) => <button type="button" key={h.name} className="hotel-pick" onClick={() => setOpen(h)}><span><b>{hotelKo(h.name)}</b><small>{[h.rating != null ? `★${h.rating}` : "", h.reviews != null ? `후기 ${h.reviews.toLocaleString()}개` : "", pickPrice(h)].filter(Boolean).join(" · ")}</small></span><Icon name="next" size={16} /></button>)}
        {hotels.length > 3 && !all && <button type="button" className="xs link-btn" onClick={() => setAll(true)}>숙소 더 보기 ({hotels.length}곳) ▾</button>}
      </div>}
      <div className="stack" style={{ gap: 8 }}>
        <a className="btn btn-lime btn-lg btn-block" href={hotelSearchUrl(r.region, q)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} {...aff}>아고다에서 {dates} 숙소 최저가 보기 <Icon name="link" /></a>
        <a className="btn btn-block" href={klookStayUrl(r.region, q)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} {...aff}>클룩 숙소 <Icon name="link" /></a>
      </div>
      <Stay22HotelMap region={r.region} q={q} defaultOpen />
      {onSaveDirect && <label className="check-row"><input type="checkbox" checked={booked.hotel} onChange={(e) => setBooked((v) => ({ ...v, hotel: e.target.checked }))} />숙소 예약 완료 (직접 확인)</label>}
    </section>
    <section className="book-card book-extras" aria-label="현지 투어 · 공항 픽업 · 렌터카 · 여행 eSIM">
      <div className="row"><Icon name="sparkle" size={20} /><b>현지 투어 · 이동 · 여행 eSIM</b></div>
      <div className="book-extra-grid">
        <a className="book-extra-tile" href={klookSearchUrl(r.region.searchName)} data-usage-outbound="outbound" onClick={() => track("tour", id)} {...aff}>
          <span className="book-extra-ico" aria-hidden="true">🎟</span>
          <b>클룩 투어</b>
          <span className="xs muted">입장권·일일투어 ↗</span>
        </a>
        <a className="book-extra-tile" href={kkdaySearchUrl(r.region.searchName)} data-usage-outbound="outbound" onClick={() => track("tour", id)} {...aff}>
          <span className="book-extra-ico" aria-hidden="true">🗺</span>
          <b>KKday</b>
          <span className="xs muted">현지 투어·패스 ↗</span>
        </a>
        <a className="book-extra-tile" href={welcomePickupsUrl()} data-usage-outbound="outbound" onClick={() => track("pickup", id)} {...aff}>
          <span className="book-extra-ico" aria-hidden="true">🚐</span>
          <b>공항 픽업</b>
          <span className="xs muted">Welcome Pickups ↗</span>
        </a>
        <a className="book-extra-tile" href={bookingCarsUrl()} data-usage-outbound="outbound" onClick={() => track("car", id)} {...(bookingComAffiliate() ? aff : ext)}>
          <span className="book-extra-ico" aria-hidden="true">🚗</span>
          <b>부킹닷컴 렌터카</b>
          <span className="xs muted">현지 차량 비교 ↗</span>
        </a>
      </div>
      <EsimoaBookingCard country={r.region.country} regionId={id} compact />
    </section>
    <section className="book-card book-extras" aria-label="여행 준비물">
      <div className="between">
        <div className="row"><Icon name="sparkle" size={18} /><b>출발 전 여행 준비물</b></div>
        <span className="xs faint">쿠팡 파트너스</span>
      </div>
      <div className="book-prep-grid">
        <a className="book-prep-tile" href="https://link.coupang.com/a/jIhvqFT3Cu" data-usage-outbound="outbound" {...aff}>
          <span aria-hidden="true">🔋</span>
          <b>보조배터리 20000mAh</b>
        </a>
        <a className="book-prep-tile" href="https://link.coupang.com/a/jIhwqljH2a" data-usage-outbound="outbound" {...aff}>
          <span aria-hidden="true">🧳</span>
          <b>여행용 압축 파우치</b>
        </a>
        <a className="book-prep-tile" href="https://link.coupang.com/a/jIhxq7iZ76" data-usage-outbound="outbound" {...aff}>
          <span aria-hidden="true">🔌</span>
          <b>해외용 멀티어댑터</b>
        </a>
      </div>
      <p className="xs faint">이 게시물은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>
    </section>
    <p className="book-footnote">예상 경비는 참고용이며 실제 요금은 예약처에서 확정돼요. 일부 링크는 제휴 파트너와 연결되어 추가 비용 없이 서비스 운영에 도움이 됩니다. <Link href="/guide#booking">예약 안내</Link></p>
    {onConfirmDraft
      ? <button type="button" className="btn btn-primary btn-block" onClick={onConfirmDraft}>이 조건으로 확정하고 저장 단계로 <Icon name="next" /></button>
      : onGuestSave
        ? <button type="button" className="btn btn-primary btn-block" onClick={onGuestSave}>간편 가입하고 이 일정표 그대로 저장 <Icon name="next" /></button>
        : <div className="stack" style={{ gap: 8 }}>
            {onSaveDirect && (
              <button type="button" className="btn btn-primary btn-block" disabled={savingDirect} onClick={() => onSaveDirect(booked)}>
                {savingDirect ? "내 여행에 저장하는 중…" : "이 조건 그대로 내 여행에 바로 저장"} <Icon name="next" />
              </button>
            )}
            <Link href={`/book/${id}`} className={onSaveDirect ? "btn btn-block" : "btn btn-primary btn-block"}>예약 상태 체크하고 내 여행에 저장 <Icon name="next" /></Link>
          </div>}
    {open === "flight" && <FlightSheet region={r.region} q={q} flightKrw={s.flightKrw} onClose={() => setOpen(null)} />}
    {open && open !== "flight" && <HotelSheet hotel={open} tier={tier} region={r.region} q={q} onClose={() => setOpen(null)} />}
  </div>;
}

/** 입장권·투어 예약 수요가 높은 유료 명소·체험 여부 */
export function isTicketPlace(p: PlaceV1): boolean {
  if (isFood(p)) return false;
  if (p.tags.some((t) => ["테마파크", "체험", "해양", "마사지·스파"].includes(t))) return true;
  return /테마파크|디즈니|유니버설|빈원더스|오션파크|피크트램|전망대|케이블카|워터파크|아쿠아리움|박물관|미술관|투어|크루즈|동물원|사파리|스파|온천/i.test(p.name + " " + p.en);
}

const GRADE_CLS: Record<string, string> = { S: "gS", A: "gA", B: "gB", C: "gC", D: "gC" };
function PlaceRow({ p, food, regionSearchName, regionId }: { p: PlaceV1; food?: boolean; regionSearchName?: string; regionId?: string }) {
  const [open, setOpen] = useState(false);
  const attr = PLACE_ATTRS[p.id];
  const mapRecord = food ? p.dining?.mapRecord : undefined;
  const sub = food ? [p.dining?.kind === "cafe" ? "☕ 카페" : "🍽 식당", p.dining?.cuisine, mapRecord ? mapRecord.area : p.dining?.address].filter(Boolean).join(" · ") : [p.tags.slice(0, 2).join("·"), p.travel.replace("(추정)", "")].filter(Boolean).join(" · ");
  const ref = useThumbRef();
  const img = usePlaceImage(p, ref);
  return <div className="place-row" ref={ref}>
    <PlaceThumb p={p} img={img} size="wide" />
    <div className="place-head"><div className="place-head-copy">
      <div className="between"><b>{p.name}</b>{mapRecord ? <DiningStatusBadge place={p} /> : <span className="row" style={{ gap: 4 }}>{!food && ((COURSE_FLAGS[p.id] ?? 0) & COURSE_CORE) ? <span className="badge badge-free">패키지 필수</span> : null}{p.grade && <span className={`grade-pill ${GRADE_CLS[p.grade] ?? "gC"}`}>{p.grade}</span>}</span>}</div>
      <span className="xs muted">{sub || "정보 미확인"}</span>
      <button type="button" className="xs link-btn" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "상세 닫기 ▴" : "상세 보기 ▾"}</button>
    </div></div>
    {open && <div className="place-more xs">{mapRecord ? <DiningMapDetails place={p} /> : <>
      {!food && <div>컨셉: {p.concepts.join(" · ")}</div>}
      {!food && <div>권장 시간: {attr ? `${attr[0]} · 약 ${attr[1] >= 60 ? `${Math.round(attr[1] / 6) / 10}시간` : `${attr[1]}분`}` : "미확인"}</div>}
      {p.note && <div>{p.note}</div>}
      {food && <div>평점·가격·영업시간: 미확인{p.dining?.source ? ` (출처 ${p.dining.source})` : ""}</div>}
      {p.en && p.en !== p.name && <div className="faint">{p.en}</div>}
      <ThumbCredit img={img} />
      <div className="row-wrap" style={{ gap: 10 }}>
        <a href={placeMapUrl(p, regionSearchName)} {...ext} style={{ color: "var(--teal-dark)", fontWeight: 700 }}>구글 지도에서 보기 ›</a>
        {!food && isTicketPlace(p) && (
          <a href={klookSearchUrl(`${regionSearchName ?? ""} ${p.en || p.name}`.trim())} {...aff} onClick={() => track("tour", regionId)} style={{ color: "var(--navy)", fontWeight: 700 }}>
            🎟 입장권·투어 검색 (클룩) ›
          </a>
        )}
      </div>
    </>}</div>}
  </div>;
}

const GRADE_ORDER: Record<string, number> = { S: 0, A: 1, B: 2, C: 3, D: 4 };
/** 관광지 탭: 맨 위 추천 이유, 컨셉 칩, 등급순 카드(상세는 눌러서) */
export function SightsTab({ r }: { r: RegionResult }) {
  const [filter, setFilter] = useState<Concept | "전체">("전체");
  const [shown, setShown] = useState(15);
  const all = placesOf(r.region.id).filter((p) => !isFood(p)).sort((a, b) => (GRADE_ORDER[a.grade ?? "D"] ?? 5) - (GRADE_ORDER[b.grade ?? "D"] ?? 5));
  const concepts = CONCEPTS.filter((c) => all.some((p) => p.concepts.includes(c)));
  const list = filter === "전체" ? all : all.filter((p) => p.concepts.includes(filter));
  return <div style={{ marginTop: 14 }}>
    {(!!r.themes?.length || r.reasons.length > 0) && <div className="why-box">
      <b className="small">이래서 추천했어요</b>
      {r.themes?.map((t) => <div key={t.theme} className="theme-row"><span className="theme-ico" aria-hidden>{t.icon}</span><span className="theme-detail"><b>{t.theme}</b> · {t.names.slice(0, 2).join(", ")}<span className="theme-count muted"> 등 {t.count}곳</span></span></div>)}
      {r.reasons.length > 0 && <ul className="reason-list">{r.reasons.map((s) => <li key={s}>{s}</li>)}</ul>}
    </div>}
    {r.weather.tmean != null && r.weather.precipMm != null && r.weather.snowWaterMm != null &&
      <details className="day-options" style={{ marginTop: 10 }}>
        <summary>{r.weather.month}월 기후 · 최근 5년 평균</summary>
        <p className="small">평균 {r.weather.tmean}℃ · 총강수량 {r.weather.precipMm}mm · 적설 수분량 {r.weather.snowWaterMm}mm</p>
        <p className="xs muted">2021~2025년 여행지 대표 좌표의 격자 자료예요. 여행일 예보가 아니에요. 적설 수분량은 땅에 쌓인 눈을 녹였을 때의 물 두께로, 눈 높이나 새로 내린 양과 달라요.</p>
        <p className="xs muted">
          출처: <a href="https://doi.org/10.24381/cds.f17050d7">Copernicus C3S/ECMWF ERA5</a> · <a href="https://doi.org/10.5065/BH6N-5N20">NSF NCAR GDEX</a> · <a href="https://registry.opendata.aws/planette_era5_reanalysis/">Planette ERA5 Archive</a> · <a href="https://power.larc.nasa.gov/docs/referencing/">NASA POWER</a> (2026-11-27 조회, 트립플립 가공)
          {" · "}<a href="https://cds.climate.copernicus.eu/licences/licence-to-use-copernicus-products">Copernicus 이용 조건</a>
        </p>
        <p className="xs muted">Contains modified Copernicus Climate Change Service information (2026). Neither the European Commission nor ECMWF is responsible for any use that may be made of the Copernicus information or data this product contains.</p>
      </details>}
    {r.region.id==="HK"&&<MacauDayTrip/>}
    {!all.length ? <p className="empty-tab">이 지역 관광지는 준비 중이에요</p> : <>
      <div className="row-wrap" style={{ margin: "12px 0 10px" }}>
        {(["전체", ...concepts] as const).map((c) => <button key={c} type="button" className={`chip-btn ${filter === c ? "on" : ""}`} onClick={() => { setFilter(c); setShown(15); }}>{c}</button>)}
      </div>
      <div className="stack" style={{ gap: 8 }}>{list.slice(0, shown).map((p) => <PlaceRow key={p.id} p={p} regionSearchName={r.region.searchName} regionId={r.region.id} />)}</div>
      {list.length > shown && <button type="button" className="btn btn-block" style={{ marginTop: 10 }} onClick={() => setShown(shown + 15)}>더 보기 ({list.length - shown}곳)</button>}
      <p className="xs faint" style={{ marginTop: 10 }}>사진은 위키미디어 공용(작가·라이선스는 상세 보기)이고, 없는 곳은 색 블록으로 보여요. 등급은 AI 판정이라 참고용이에요. 이동시간은 거점에서 직선거리로 잡은 구간이라 실제와 달라요.</p>
    </>}
  </div>;
}

/** 음식점 탭: 등록된 식당만. 없으면 한 줄 안내 */
export function FoodTab({ r }: { r: RegionResult }) {
  const [shown, setShown] = useState(15);
  const list = placesOf(r.region.id).filter((p) => p.dining || isFood(p)).sort(pendingDiningLast);
  if (!list.length) return <p className="empty-tab">🍽<br />이 지역 음식점은 준비 중이에요<br /><span className="xs muted">관광지 탭에서 먼저 둘러보세요</span></p>;
  return <div style={{ marginTop: 14 }}>
    <p className="note-box xs">가격대는 참고용이에요. 실제 가격과 영업시간은 방문 전에 확인해 주세요.</p>
    <div className="stack" style={{ gap: 8 }}>{list.slice(0, shown).map((p) => <PlaceRow key={p.id} p={p} food={!!p.dining} regionSearchName={r.region.searchName} />)}</div>
    {list.length > shown && <button type="button" className="btn btn-block" style={{ marginTop: 10 }} onClick={() => setShown(shown + 15)}>더 보기 ({list.length - shown}곳)</button>}
  </div>;
}

export function MacauDayTrip(){return <section className="card-soft stack" style={{marginTop:12}} aria-label="마카오 당일치기"><b>마카오 당일치기 · 별도 선택</b><p className="small muted">홍콩 시내 명소 및 자동 일정에 섞지 않아요. 별도 하루를 비워 왕복 이동·출입경·운항편을 확인해 주세요. 추가 교통비는 기본 경비에 포함하지 않았어요.</p><ul className="small">{MACAU_DAY_TRIP_PLACES.map(p=><li key={p.id}>{p.name}</li>)}</ul></section>;}
