"use client";
import { regionBookingHref } from "@/lib/regionRoutes";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { BookTab } from "@/components/RegionTabs";
import { BackButton, NEXT_KEY } from "@/components/AppShell";
import { GUEST_OPEN, GuestPreview, RankCards } from "@/components/RankList";
import { RegionBoard } from "@/app/r/[id]/client";
import { useWide } from "@/lib/useWide";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { saveQuery, useFlowQuery, loadQuestionPreview, saveQuestionPreview, saveResultThemes, confirmQuestionPreview, confirmedDefaultLabels } from "@/lib/flow";
import { decodeShare } from "@/lib/shareLink";
import { ShareButton } from "@/components/ShareButton";
import { CONCEPTS, type Concept } from "@/data/regionsV1";
import { resultThemes, withResultThemes } from "@/lib/resultThemes";
import type { RegionQuery } from "@/services/regionScore";
import { budgetManwon, perTravelerKrw } from "@/lib/travelBudget";
import { coreInterests, membersOf } from "@/lib/travelParty";
import { scoreRegions, tripDays } from "@/services/regionScore";
import { normalizeTravelAreas, TRAVEL_AREAS } from "@/data/travelAreas";
import { retryLivePrices, useLivePriceStatus } from "@/lib/livePrices";
import { useTripStore } from "@/store/TripStore";

export default function ResultsPage() {
  const router = useRouter();
  // 비회원: 1~3위는 실제로 보여 주고 4위부터 흐린 가짜 카드+가입 안내(형님 11/25). 로그인하면 전체 그대로
  const [member, setMember] = useState<boolean | null>(null);
  useEffect(() => {
    const on = () => setMember(!!loadAuth());
    on();
    window.addEventListener(AUTH_EVENT, on);
    return () => window.removeEventListener(AUTH_EVENT, on);
  }, []);
  const own = useFlowQuery();
  const [home,setHome]=useState<{requested:boolean;snapshot:ReturnType<typeof loadQuestionPreview>;applied:boolean}|null>(null);
  useEffect(()=>{const requested=new URLSearchParams(location.search).get("preview")==="1";setHome({requested,snapshot:requested?loadQuestionPreview():null,applied:false});},[]);
  // 공유받은 링크(?s=): 미리보기로만 보여 주고, '이 조건 사용'을 눌러야 내 조건을 바꾼다(11/25 점검 후 수정)
  const [shared, setShared] = useState<{ q: RegionQuery | null; bad: boolean; applied?: boolean } | null>(null);
  const { showToast } = useTripStore();
  useEffect(() => {
    const s = new URLSearchParams(location.search).get("s");
    if (!s) { setShared({ q: null, bad: false }); return; }
    const sq = decodeShare(s);
    setShared({ q: sq, bad: !sq });
  }, []);
  const draftPreview=!!home?.snapshot&&!home.applied&&!shared?.q;
  const sharedPreview = !!shared?.q && !shared.applied;
  const previewOnly = sharedPreview || draftPreview;
  const confirmDraft=()=>{if(!home?.snapshot)return;confirmQuestionPreview(home.snapshot);setHome({...home,applied:true});router.replace("/results");showToast("이 조건으로 확정했어요.");};
  const applyShared = () => {
    if (!shared?.q) return;
    saveQuery(shared.q);
    setShared({ q: shared.q, bad: false, applied: true });
    router.replace("/results");
    showToast("공유받은 조건으로 바꿨어요.");
  };
  const q = shared === null || home === null ? null : (!shared.applied ? shared.q : null) ?? (draftPreview ? home.snapshot?.q : null) ?? own;
  const defaults = shared?.q && !shared.applied ? [] : draftPreview ? home?.snapshot?.defaults ?? [] : q ? confirmedDefaultLabels(q) : [];
  const { version: priceVersion, status: priceStatus } = useLivePriceStatus();
  const results = useMemo(() => (q ? scoreRegions(q) : []), [q, priceVersion]);
  // PC(넓은 화면): 왼쪽 추천 순위 + 오른쪽 권역 상세(예약·일정·관광지·음식점). 첫 화면 미리보기에서 고른 권역(?r=)부터 연다
  const wide = useWide();
  const [sel, setSel] = useState<string | null>(null);
  const [guestId, setGuestId] = useState<string | null>(null);
  const guestPanel = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (guestId) guestPanel.current?.focus();
  }, [guestId]);
  useEffect(() => { const r = new URLSearchParams(location.search).get("r"); if (r) setSel(r); }, []);
  if(home?.requested&&!home.snapshot&&!shared?.q)return <main className="container page"><p role="status">이 탭의 추천 미리보기를 찾을 수 없어요. 기존 검색 결과는 변경되지 않았어요.</p><Link href="/" className="btn btn-primary">조건 이어서 고르기</Link></main>;
  if (!q || member === null) return (
    <main className="container page" style={{ maxWidth: 560 }} aria-busy="true">
      <p className="small muted" role="status">추천 여행지를 불러오는 중…</p>
      <div className="stack" style={{ marginTop: 12 }}>
        {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 128 }} />)}
      </div>
    </main>
  );
  const { main, sub } = resultThemes(q);
  const changeSub = (sub: Concept | null) => {
    const next = withResultThemes(q, main, sub);
    if (draftPreview && home?.snapshot) {
      setHome({ ...home, snapshot: saveQuestionPreview(next, home.snapshot.progress) });
    } else {
      saveResultThemes(next, defaults);
    }
  };
  const ranked = results.filter((r) => r.status === "ranked").slice(0, 10);
  const pendingBudget = results.filter((r) => r.status === "예산 확인 필요")
    .sort((a, b) => (normalizeTravelAreas(q.preferredAreas).length ? 0 : Number(a.overFlight) - Number(b.overFlight)) || b.score - a.score).slice(0, member ? 10 : Math.max(0, GUEST_OPEN - ranked.length));
  const split = wide && member && ranked.length > 0 && !previewOnly;
  const picked = ranked.some((r) => r.region.id === sel) ? sel! : ranked[0]?.region.id ?? null;
  const guestResult = !member && !sharedPreview && guestId
    ? [...ranked.slice(0, GUEST_OPEN), ...pendingBudget].find((r) => r.region.id === guestId)
    : undefined;
  const open = (id: string) => {
    if (sharedPreview) { showToast("자세히 보려면 먼저 '이 조건 사용'을 눌러 주세요."); return; }
    if (!member) { setGuestId(id); return; }
    router.push(regionBookingHref(id, draftPreview));
  };
  const others = results.filter((r) => (r.status === "데이터 부족" || r.status === "조건 충족 장소 없음") && !r.region.tier);
  const days = tripDays(q.startDate, q.endDate);
  const members = membersOf(q);
  const who = [`성인 ${q.adults}명`, q.children.length ? `자녀 ${q.children.length}명` : "", q.pet ? "반려동물" : ""].filter(Boolean).join(" · ");
  return (
    <main className={split ? "container page pc-split" : "container page"} style={split ? undefined : { maxWidth: 560 }}>
      <div className="pc-list">
      <BackButton href={draftPreview?"/?resume=1":"/"} label="조건 선택" />
      <div className="between">
        <h1 tabIndex={-1} id="results-title" style={{ fontSize: 24, fontWeight: 900 }}>추천 여행지</h1>
        <div className="row-wrap" style={{ gap: 6 }}>
          {ranked.length > 0 && !previewOnly && <ShareButton query={q} title={`${days - 1}박 ${days}일 · ${who} · ${coreInterests(q).join("·")} 여행지 추천`} />}
          <Link href={draftPreview?"/?resume=1":"/"} className="btn btn-sm">{draftPreview?"조건 이어서 고르기":"조건 수정"}</Link>
        </div>
      </div>
      {priceStatus === "error" && <div className="card-soft small row-wrap" style={{ marginTop: 10 }}>
        <p role="status">수집 가격을 불러오지 못했어요. 기존 자료가 있으면 그대로 보여드려요.</p>
        <button type="button" className="btn btn-sm" onClick={retryLivePrices}>수집 가격 다시 불러오기</button>
      </div>}
      {draftPreview&&<div className="card-soft stack" role="status" style={{marginTop:10}}><b>지금까지 고른 조건의 추천 미리보기</b><p className="small muted">여행지를 눌러 먼저 둘러보세요. 확정 전에는 기존 검색이 바뀌지 않아요.</p><div className="row-wrap"><button type="button" className="btn btn-primary btn-sm" onClick={confirmDraft}>이 조건으로 확정</button></div></div>}
      {defaults.length>0&&<div className="card-soft small" role="status" style={{marginTop:10}}><b>기본 조건으로 추천했어요</b><details><summary>적용된 기본값 보기</summary><p>{defaults.join(" · ")}</p></details></div>}
      {!!shared?.q&&!shared.applied && <div className="card-soft stack" role="status" style={{ marginTop: 10, gap: 8 }}>
        <p className="small"><b>공유받은 추천 미리보기예요.</b> 내 조건은 그대로예요. 링크에는 이름·나이·키·보행 조건을 담지 않아서 보낸 사람 화면과 조금 다를 수 있어요.</p>
        <div className="row-wrap" style={{ gap: 6 }}>
          <button type="button" className="btn btn-sm btn-primary" onClick={applyShared}>이 조건 사용</button>
          <Link href="/" className="btn btn-sm">내 조건으로 추천받기</Link>
        </div>
      </div>}
      {shared?.bad && <div className="card-soft small muted" role="status" style={{ marginTop: 10 }}>공유 링크를 열 수 없어서(날짜가 지났거나 주소가 잘림) 내 조건으로 보여 드려요.</div>}
      {(!shared?.q || shared.applied) && <section className="card-soft results-themes" aria-label="추천 테마">
        <div className="between">
          <b>추가 반영 항목</b><span className="small muted">메인 · {main}</span>
        </div>
        <div className="chips" role="group" aria-label="서브 테마 선택">
          <button type="button" className={`toggle-chip ${sub === null ? "on" : ""}`} aria-pressed={sub === null} onClick={() => changeSub(null)}>없음</button>
          {CONCEPTS.filter((c) => c !== main).map((c) =>
            <button key={c} type="button" className={`toggle-chip ${sub === c ? "on also" : ""}`} aria-pressed={sub === c} onClick={() => changeSub(c)}>{c}</button>
          )}
        </div>
        <p className="xs muted">하나만 선택 · 추천과 일정에 함께 반영돼요.</p>
      </section>}
      <p className="small muted" style={{ marginTop: 8 }}>{defaults.length ? "기본값과 선택 조건을 반영한 적합도 추정이에요." : "이번 일행과 여행 조건에 대한 적합도예요. 조건을 바꾸면 순위도 달라져요."}</p>
      <div className="row-wrap" style={{ margin: "10px 0 14px" }}>
        <span className="chip"><Icon name="calendar" />{days - 1}박 {days}일</span>
        <span className="chip"><Icon name="users" />{who}</span>
        {shared?.q && !shared.applied && <span className="chip">{coreInterests(q).join(" + ")}</span>}
        <span className="chip">{q.stay}</span>
        <span className="chip">편도 {q.maxFlightHours==null?"제한 없음":q.maxFlightHours+"시간 희망"}</span>
        {normalizeTravelAreas(q.preferredAreas).map((id) => <span key={id} className="chip">{TRAVEL_AREAS.find((a) => a.id === id)!.label}</span>)}
        {q.totalBudgetKrw != null && <span className="chip">1인 {budgetManwon(perTravelerKrw(q.totalBudgetKrw, membersOf(q).length))}만원 {q.budgetMode === "cap" ? "상한" : "목표"}</span>}
      </div>
      {members.some((m) => m.preferences.length) && <p className="xs muted" style={{ marginBottom: 12 }}>구성원별로 선택한 취향도 함께 반영했어요.</p>}
      {!ranked.length && !pendingBudget.length && <div className="card-soft stack" role="status"><b>현재 조건으로 보여드릴 추천이 없어요.</b><p className="small muted">예산이나 취향을 조정해 보세요. 데이터가 부족한 지역은 실제로 맞지 않는다고 단정하지 않아요.</p><Link href={draftPreview?"/?resume=1":"/"} className="btn btn-sm">조건 다시 선택하기</Link></div>}
      {guestResult && <section ref={guestPanel} tabIndex={-1} className="card-soft stack" aria-label="비회원 여행지 상세" style={{ margin: "14px 0" }}>
        <div className="between"><h2 className="bold">{guestResult.region.name} · 추천과 예약</h2><button type="button" className="btn btn-sm" onClick={() => { setGuestId(null); document.querySelector<HTMLElement>('#results-title')?.focus(); }}>닫기</button></div>
        <ul className="reason-list">{guestResult.reasons.slice(0,3).map((reason) => <li key={reason}>{reason}</li>)}</ul>
        <BookTab key={guestResult.region.id} r={guestResult} q={q} onGuestSave={() => {
          try { sessionStorage.setItem(NEXT_KEY, regionBookingHref(guestResult.region.id, draftPreview)); } catch {}
          router.push("/account#gate");
        }} />
      </section>}
      {!member && ranked.length > 0 ? <div className="stack">
        <RankCards ranked={ranked.slice(0, GUEST_OPEN)} themes={{ main, sub }} budget={q.totalBudgetKrw} travelers={membersOf(q).length} onOpen={open} guest previewOnly={sharedPreview} draftPreview={draftPreview} />
        {ranked.length > GUEST_OPEN && <GuestPreview count={ranked.length - GUEST_OPEN} startRank={GUEST_OPEN + 1} returnTo={draftPreview?"/results?preview=1":undefined} />}
      </div> : <div className="stack">
        <RankCards ranked={ranked} themes={{ main, sub }} budget={q.totalBudgetKrw} travelers={membersOf(q).length} selected={split ? picked : null} onSelect={split ? setSel : undefined} onOpen={open} previewOnly={sharedPreview} draftPreview={draftPreview} />
        {others.map((r) => <div key={r.region.id} className="card-soft small muted">{r.region.name}: {r.status === "데이터 부족" ? "추천에 필요한 자료를 보강하고 있어요." : "등록된 자료에서 조건에 맞는 후보를 찾지 못했어요."}</div>)}
      </div>}
      {pendingBudget.length > 0 && <section className="card-soft stack" aria-label="예산 확인 필요" style={{ marginTop: 14 }}>
        <h2 className="bold">예산 확인 필요</h2>
        <p className="small muted">{ranked.length ? "아래 후보는" : "가격 추정으로 예산 상한을 통과한 추천은 아직 없어요. 아래 후보는"} 예상 총경비를 확인하지 못했어요. 예산을 넘었다는 뜻은 아니에요.</p>
        {pendingBudget.map((r) => {
          const label = `${r.region.name} · ${r.stay.flightBasis !== "month" ? "출발월 직항가 미확인" : "총경비 미확인"}`;
          return sharedPreview || !member
            ? <button type="button" key={r.region.id} className="btn" onClick={() => open(r.region.id)}>{label}</button>
            : <Link key={r.region.id} className="btn" href={regionBookingHref(r.region.id, draftPreview)}>{label} <Icon name="next" /></Link>;
        })}
      </section>}
      </div>
      {split && picked && <aside className="pc-detail" aria-label="선택한 권역 상세"><RegionBoard id={picked} /></aside>}
    </main>
  );
}
