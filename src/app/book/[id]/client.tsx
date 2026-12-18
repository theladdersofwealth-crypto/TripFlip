"use client";
import { useEffect, useMemo, useState } from "react";
import { budgetCheckNote, roomScenarioNote } from "@/lib/budgetNotes";
import { useParams, useRouter } from "next/navigation";
import { BackButton, NEXT_KEY } from "@/components/AppShell";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import Link from "next/link";
import { EsimoaBookingCard } from "@/components/EsimoaBookingCard";
import { Stay22HotelMap } from "@/components/Stay22HotelMap";
import { Icon } from "@/components/Icon";
import { currentAccount, loadBoard, loadPrefs, planState, savePlan, saveQuery, stageTransplantPlan, useFlowQuery } from "@/lib/flow";
import { downloadPlan } from "@/lib/planDownload";
import { syncPlans } from "@/lib/planSync";
import type { SavedPlan } from "@/lib/flow";
import { roomEstimate } from "@/lib/travelParty";
import { fmtDate } from "@/services/itineraryV1";
import { boardKey, emptyBoard } from "@/services/planner";
import { estimateTripCost, scoreRegions, tripDays } from "@/services/regionScore";
import type { StayTier } from "@/services/regionScore";
import { FlightSheet, hotelKo, pickPrice } from "@/components/PriceSheets";
import { FlightOverview } from "@/components/FlightOverview";
import { agodaFlightHasUnknownChildAge, agodaFlightUrl, bookingComUrl, STAY_TIERS, flightAffiliateUrl, flightSearchUrl, hotelCandidates, hotelSearchUrl, klookStayUrl } from "@/services/booking";
import { useLivePrices } from "@/lib/livePrices";
import { kkdaySearchUrl, klookSearchUrl, welcomePickupsUrl } from "@/services/affiliate";
import { track } from "@/lib/analytics";

const shortSpan = (s: string, e: string) => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}~${Number(e.slice(5, 7))}/${Number(e.slice(8, 10))}`;


export default function BookPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const q = useFlowQuery();
  const priceVersion = useLivePrices();
  const r = useMemo(() => q ? scoreRegions(q, { includeOutsideAreas: true }).find((x) => x.region.id === id) : undefined, [q, id, priceVersion]);
  const [booked, setBooked] = useState({ flight: false, hotel: false });
  const [tier, setTier] = useState<StayTier | null>(null);
  const [rooms, setRooms] = useState<number | null | undefined>(undefined);
  const [flightPreference, setFlightPreference] = useState<NonNullable<SavedPlan["flightPreference"]>>("any");
  const [flightSheetOpen, setFlightSheetOpen] = useState(false);
  const [error, setError] = useState("");
  const [failedPlan, setFailedPlan] = useState<SavedPlan | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const [isMember, setIsMember] = useState(false);
  useEffect(() => {
    const on = () => setIsMember(!!loadAuth());
    on();
    window.addEventListener(AUTH_EVENT, on);
    return () => window.removeEventListener(AUTH_EVENT, on);
  }, []);
  if (!q) return null;
  if (!r) return <main className="container page"><p className="muted">지역을 찾을 수 없어요.</p></main>;
  const selectedTier = tier ?? q.stay;
  const selectedRooms = rooms === undefined ? q.roomCount : rooms;
  const nextQuery = { ...q, stay: selectedTier, roomCount: selectedRooms };
  const roomInfo = roomEstimate(nextQuery);
  const estimate = estimateTripCost(r.region, nextQuery);
  const days = tripDays(q.startDate, q.endDate);
  const hotels = hotelCandidates(id, selectedTier);
  const dates = shortSpan(q.startDate, q.endDate);
  const travelers = q.adults + q.children.length;

  const makePlan = (): SavedPlan => {
    const board = loadBoard(id, boardKey(id, q)) ?? emptyBoard(id, q);
    const updatedScore = scoreRegions(nextQuery, { includeOutsideAreas: true }).find((x) => x.region.id === id)?.display ?? r.display;
    return { id: `${id}-${q.startDate}-${Date.now().toString(36)}`, schemaVersion: 2, regionId: id, regionName: r.region.name, query: nextQuery, display: updatedScore, booked, flightPreference, createdAt: new Date().toISOString(), board: { ...board, key: boardKey(id, nextQuery) }, prefs: loadPrefs(id) };
  };
  const save = async () => {
    const plan = makePlan();
    const account = currentAccount();
    if (!account) {
      stageTransplantPlan(plan);
      try { sessionStorage.setItem(NEXT_KEY, `/r/${encodeURIComponent(id)}`); } catch {}
      router.push("/account#transplant");
      return;
    }
    const acctPending = !account.uid;
    if (!savePlan(plan)) {
      setFailedPlan(acctPending ? null : plan);
      setError(acctPending ? "계정 확인 중이에요. 잠시 뒤 다시 눌러 주세요." : "이 브라우저에 저장하지 못했어요. 파일로 내려받아 보관해 주세요.");
      return;
    }
    setFailedPlan(null);
    setError("");
    saveQuery(nextQuery);
    track("save", id);
    setSaving("계정에 저장하는 중…");
    await syncPlans();
    const st = planState(plan.id);
    if (st.state === "synced") setSaving("✓ 계정에 저장 완료");
    else if (st.state === "failed") { setSaving(null); setError(`저장 실패${st.error ? `: ${st.error}` : ""}. 내 여행에서 다시 시도할 수 있어요.`); return; }
    else setSaving("⏳ 인터넷 연결이 안 돼 '동기화 대기'로 이 기기에 보관했어요. 연결되면 자동으로 저장돼요.");
    setTimeout(() => router.push("/my-trips"), 900);
  };

  return <main className="container page" style={{ maxWidth: 560 }}>
    <BackButton href={`/r/${id}`} label={`${r.region.name} 일정`} />
    <h1 style={{ fontSize: 24, fontWeight: 900, marginTop: 4 }}>항공·숙소 비교</h1>
    <p className="small muted">{r.region.name} · {fmtDate(q.startDate)} ~ {fmtDate(q.endDate)} · {days - 1}박 {days}일 · {travelers}명</p>
    <div style={{ marginTop: 10 }}><span className="book-autofill-pill">✓ {dates} · {days - 1}박 · {travelers}명 · {roomInfo.rooms}객실 {roomInfo.estimated ? "가정" : "직접 선택"} 적용</span></div>
    <div className="stack" style={{ marginTop: 14 }}>
      <section className={`book-card ${booked.flight ? "done" : ""}`}>
        <div className="row"><Icon name="plane" size={22} /><b style={{ fontSize: 18 }}>항공</b></div>
        <FlightOverview region={r.region} q={nextQuery} flightKrw={estimate.flightKrw} flightBasis={estimate.flightBasis} onOpenSheet={() => setFlightSheetOpen(true)} />
        <label className="field"><span className="label">항공 선호</span><select className="input" aria-label="항공 선호" value={flightPreference} onChange={(e) => setFlightPreference(e.target.value as typeof flightPreference)}><option value="any">상관없음</option><option value="lowcost">저가항공 우선</option><option value="fullservice">일반 항공사 우선</option></select></label>
        <div className="stack" style={{ gap: 8 }}>
          <a className="btn btn-lime btn-lg btn-block" href={agodaFlightUrl(r.region, q)} data-usage-outbound="flight" onClick={() => track("flight", id)} target="_blank" rel="noopener noreferrer sponsored">아고다에서 {dates} 항공권 최저가 보기 <Icon name="link" /></a>
          {agodaFlightHasUnknownChildAge(q) && <p className="xs muted">나이를 입력하지 않은 자녀는 아고다에서 승객 연령 구분을 확인해 주세요.</p>}
          <div className="grid-2">
            <a className="btn btn-block" href={flightAffiliateUrl(r.region, q)} data-usage-outbound="flight" onClick={() => track("flight", id)} target="_blank" rel="noopener noreferrer sponsored">Aviasales <Icon name="link" /></a>
            <a className="btn btn-block" href={flightSearchUrl(r.region, q)} data-usage-outbound="flight" onClick={() => track("flight", id)} target="_blank" rel="noopener noreferrer">스카이스캐너 <Icon name="link" /></a>
          </div>
        </div>
        <label className="check-row"><input type="checkbox" checked={booked.flight} onChange={(e) => setBooked((v) => ({ ...v, flight: e.target.checked }))} />항공권 예약 완료 (직접 확인)</label>
      </section>
      <section className={`book-card ${booked.hotel ? "done" : ""}`}>
        <div className="row"><Icon name="bed" size={22} /><b style={{ fontSize: 18 }}>숙소</b></div>
        <div className="grid-2">
          <label className="field"><span className="label">숙소 수준</span><select className="input" aria-label="숙소 수준" value={selectedTier} onChange={(e) => setTier(e.target.value as StayTier)}>{STAY_TIERS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field"><span className="label">검색할 객실 수</span><select className="input" aria-label="검색할 객실 수" value={selectedRooms ?? "auto"} onChange={(e) => setRooms(e.target.value === "auto" ? null : Number(e.target.value))}><option value="auto">미정(성인 기준 가정)</option>{Array.from({ length: 20 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}개</option>)}</select></label>
        </div>
        <p className="small muted">객실 {roomInfo.rooms}개{roomInfo.estimated ? " (성인 기준 가정)" : " (직접 선택)"} · {days - 1}박 · 숙소 정원은 예약처에서 확인</p>
        {roomScenarioNote(estimate) && <p className="xs muted">{roomScenarioNote(estimate)} · 객실 수를 고르면 예산과 Booking·Agoda·Klook 검색에 그대로 써요.</p>}
        {hotels.length > 0 && <div className="stack" style={{ gap: 8 }}>
          <span className="small bold">추천 숙소 · {selectedTier}</span>
          {hotels.map((h) => <a key={h.name} className="card-soft between" href={hotelSearchUrl(r.region, nextQuery, h.name)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} target="_blank" rel="noopener noreferrer sponsored"><span><b className="small">{hotelKo(h.name)}</b>{hotelKo(h.name) !== h.name && <span className="xs faint" style={{ display: "block" }}>{h.name}</span>}<span className="xs muted" style={{ display: "block" }}>{[h.rating != null ? `★ ${h.rating}` : "", h.reviews != null ? `후기 ${h.reviews.toLocaleString()}` : "", pickPrice(h)].filter(Boolean).join(" · ")}</span></span><span className="xs bold" style={{ color: "var(--navy)" }}>아고다 예약</span><Icon name="link" size={16} /></a>)}
        </div>}
        <div className="stack" style={{ gap: 8 }}>
          <a className="btn btn-lime btn-lg btn-block" href={hotelSearchUrl(r.region, nextQuery)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} target="_blank" rel="noopener noreferrer sponsored">아고다에서 {dates} 숙소 최저가 보기 <Icon name="link" /></a>
          <div className="grid-2">
            <a className="btn btn-block" href={klookStayUrl(r.region, nextQuery)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} target="_blank" rel="noopener noreferrer sponsored">클룩 숙소 <Icon name="link" /></a>
            <a className="btn btn-block" href={bookingComUrl(r.region, nextQuery)} data-usage-outbound="hotel" onClick={() => track("hotel", id)} target="_blank" rel="noopener noreferrer">부킹 <Icon name="link" /></a>
          </div>
        </div>
        <Stay22HotelMap region={r.region} q={nextQuery} defaultOpen />
        <label className="check-row"><input type="checkbox" checked={booked.hotel} onChange={(e) => setBooked((v) => ({ ...v, hotel: e.target.checked }))} />숙소 예약 완료 (직접 확인)</label>
      </section>
      <section className="book-card book-extras" aria-label="현지 투어 · 공항 픽업 · 여행 eSIM">
        <div className="row"><Icon name="sparkle" size={20} /><b style={{ fontSize: 17 }}>현지 투어 · 공항 픽업 · 여행 eSIM</b></div>
        <div className="stack" style={{ gap: 8 }}>
          <div className="grid-2">
            <a className="btn btn-block" href={klookSearchUrl(r.region.searchName)} data-usage-outbound="outbound" onClick={() => track("tour", id)} target="_blank" rel="noopener noreferrer sponsored">클룩 투어 <Icon name="link" /></a>
            <a className="btn btn-block" href={kkdaySearchUrl(r.region.searchName)} data-usage-outbound="outbound" onClick={() => track("tour", id)} target="_blank" rel="noopener noreferrer sponsored">KKday <Icon name="link" /></a>
          </div>
          <a className="btn btn-block" href={welcomePickupsUrl()} data-usage-outbound="outbound" onClick={() => track("pickup", id)} target="_blank" rel="noopener noreferrer sponsored">Welcome Pickups 공항 픽업 <Icon name="link" /></a>
          <EsimoaBookingCard country={r.region.country} regionId={id} compact />
        </div>
      </section>
    </div>
    <p className="small muted" style={{ marginTop: 12 }}>현재 조건 일행 전체 예상 경비: {estimate.partyTotalKrw == null ? "미확인" : `약 ${Math.round(estimate.partyTotalKrw / 10000).toLocaleString()}만원`}</p>
    {estimate.totalKrw == null && estimate.partialPerTravelerKrw != null && <p className="small muted">1인 숙소·식비 소계 약 {Math.round(estimate.partialPerTravelerKrw / 10000).toLocaleString()}만원 · 항공 미포함</p>}
    <p className="book-footnote">예상 경비는 참고용이며 실제 요금은 예약처에서 확정돼요. 일부 링크는 제휴 파트너와 연결되어 추가 비용 없이 서비스 운영에 도움이 됩니다. <Link href="/guide#booking">예약 안내</Link></p>
    {estimate.budgetStatus === "over" && <p role="status" className="small" style={{ color: "var(--danger)" }}>현재 선택은 입력한 전체 예산을 넘는 것으로 추정돼요.</p>}
    {budgetCheckNote(estimate) && <p role="status" className="small muted">{budgetCheckNote(estimate)}</p>}
    {error && <p role="alert" className="small" style={{ color: "var(--danger)" }}>{error}</p>}
    {failedPlan && <button type="button" className="btn btn-block" style={{ marginTop: 8 }} onClick={() => downloadPlan(failedPlan)}>계획 파일 내려받기 (JSON)</button>}
    {saving && <p role="status" className="small" style={{ fontWeight: 700 }}>{saving}</p>}
    <div className="sticky-cta stack" style={{ marginTop: 12 }}>
      <button className={`btn ${isMember ? "btn-primary" : "btn-lime"} btn-lg btn-block`} onClick={save} disabled={!!saving}>
        {isMember ? "일정과 함께 내 여행에 저장" : "간편 가입하고 이 일정표 그대로 저장 →"}
      </button>
    </div>
    {flightSheetOpen && <FlightSheet region={r.region} q={nextQuery} flightKrw={estimate.flightKrw} onClose={() => setFlightSheetOpen(false)} />}
  </main>;
}
