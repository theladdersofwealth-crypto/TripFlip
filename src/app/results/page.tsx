"use client";
import { usePlaceData } from "@/components/PlaceBoundary";
import { regionBookingHref } from "@/lib/regionRoutes";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { NEXT_KEY } from "@/components/AppShell";
import { RankCards } from "@/components/RankList";
import { RegionBoard } from "@/app/r/[id]/client";
import { useWide } from "@/lib/useWide";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { useRouter } from "next/navigation";
import { saveQuery, useFlowQuery, loadQuestionPreview, saveQuestionPreview, saveResultThemes, confirmQuestionPreview, confirmedDefaultLabels } from "@/lib/flow";
import { decodeShare } from "@/lib/shareLink";
import { ShareButton } from "@/components/ShareButton";
import { CONCEPTS, type Concept } from "@/data/regionsV1";
import { resultThemes, withResultThemes } from "@/lib/resultThemes";
import type { IntensityV1, RegionQuery, StayTier } from "@/services/regionScore";
import { budgetManwon, perTravelerKrw, totalBudgetFromManwon } from "@/lib/travelBudget";
import { coreInterests, membersOf } from "@/lib/travelParty";
import { scoreRegion, scoreRegions, tripDays } from "@/services/regionScore";
import { normalizeTravelAreas, travelAreaOf, TRAVEL_AREAS, type TravelArea } from "@/data/travelAreas";
import { retryLivePrices, useLivePriceStatus } from "@/lib/livePrices";
import { useTripStore } from "@/store/TripStore";
import { DirectPickCard } from "@/components/DirectPickCard";
import { alignCardLandmarks } from "@/lib/cardLandmark";
import { directRegionOf, resolveRegion } from "@/lib/resolveRegion";

export default function ResultsPage() {
  const router = useRouter();
  // 비회원도 10위까지 그대로 보여 준다(12/25 결정: 가입 전에 가치를 먼저 보게)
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
  const areas = normalizeTravelAreas(q?.preferredAreas);
  const scopes = areas.length ? areas.map(area => "area-" + area) : ["all"];
  const directRegion = directRegionOf(q);
  const pickedArea = directRegion && travelAreaOf(directRegion.country);
  if (areas.length && directRegion && (!pickedArea || !areas.includes(pickedArea))) scopes.push(directRegion.id);
  const waiting = usePlaceData(q ? scopes.join(",") : "");
  const ready = !waiting;
  const results = useMemo(() => (q && ready ? alignCardLandmarks(scoreRegions(q), q) : []), [q, priceVersion, ready]);
  // 직접 고른 여행지: 추천 순위·지역 필터와 무관하게 따로 계산해 맨 위 카드로 보여 준다(순위 대체 아님).
  const direct = useMemo(() => {
    if (!ready || !q || !directRegion) return null;
    return results.find((r) => r.region.id === directRegion.id) ?? scoreRegion(q, directRegion.id) ?? null;
  }, [q, directRegion, results, ready]);
  // PC(넓은 화면): 왼쪽 추천 순위 + 오른쪽 권역 상세(예약·일정·관광지·음식점). 첫 화면 미리보기에서 고른 권역(?r=)부터 연다
  const wide = useWide();
  const [sel, setSel] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [moreFiltersOpen, setMoreFiltersOpen] = useState(false);
  useEffect(() => { const r = new URLSearchParams(location.search).get("r"); if (r) setSel(r); }, []);
  if(home?.requested&&!home.snapshot&&!shared?.q)return <main className="container page"><p role="status">이 탭의 추천 미리보기를 찾을 수 없어요. 기존 검색 결과는 변경되지 않았어요.</p><Link href="/" className="btn btn-primary">조건 이어서 고르기</Link></main>;
  if (q && waiting) return waiting;
  if (!q || member === null) return (
    <main className="container page" style={{ maxWidth: 560 }} aria-busy="true">
      <p className="small muted" role="status">추천 여행지를 불러오는 중…</p>
      <div className="stack" style={{ marginTop: 12 }}>
        {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 128 }} />)}
      </div>
    </main>
  );
  const { main, sub } = resultThemes(q);
  const patchQuery = (patch: Partial<RegionQuery>) => {
    const next = { ...q, ...patch };
    if (draftPreview && home?.snapshot) {
      setHome({ ...home, snapshot: saveQuestionPreview(next, home.snapshot.progress) });
    } else {
      saveQuery(next);
    }
  };
  const changeSub = (sub: Concept | null) => {
    const next = withResultThemes(q, main, sub);
    if (draftPreview && home?.snapshot) {
      setHome({ ...home, snapshot: saveQuestionPreview(next, home.snapshot.progress) });
    } else {
      saveResultThemes(next, defaults);
    }
  };
  const selectedAreas = normalizeTravelAreas(q.preferredAreas);
  const toggleArea = (area: TravelArea) => {
    const next = normalizeTravelAreas(selectedAreas.includes(area) ? selectedAreas.filter((a) => a !== area) : [...selectedAreas, area]);
    patchQuery({ preferredAreas: next.length ? next : undefined });
  };
  // 직접 고른 곳은 위 카드에만 보이고 '다른 곳' 목록에서는 뺀다(중복 방지). 순위 번호는 원래 순위를 유지한다.
  const directId = direct?.region.id ?? null;
  const directRank = direct && direct.status === "ranked" ? results.find((r) => r.region.id === direct.region.id && r.status === "ranked" && r.rank > 0)?.rank ?? null : null;
  const ranked = results.filter((r) => r.status === "ranked" && r.region.id !== directId).slice(0, 10);
  const pendingBudget = results.filter((r) => r.status === "예산 확인 필요" && r.region.id !== directId)
    .sort((a, b) => (normalizeTravelAreas(q.preferredAreas).length ? 0 : Number(a.overFlight) - Number(b.overFlight)) || b.score - a.score).slice(0, 10);
  const split = wide && (ranked.length > 0 || !!direct) && !previewOnly;
  // 순위 밖 도시(?r=, 직접 고른 곳, 예산 확인 필요 후보)를 골라도 첫 결과로 되돌리지 않는다.
  const picked = resolveRegion(sel)?.id ?? direct?.region.id ?? ranked[0]?.region.id ?? null;
  const open = (id: string) => {
    if (sharedPreview) { showToast("자세히 보려면 먼저 '이 조건 사용'을 눌러 주세요."); return; }
    router.push(regionBookingHref(id, draftPreview));
  };
  const others = results.filter((r) => (r.status === "데이터 부족" || r.status === "조건 충족 장소 없음") && !r.region.tier);
  const days = tripDays(q.startDate, q.endDate);
  const members = membersOf(q);
  const who = [`성인 ${q.adults}명`, q.children.length ? `자녀 ${q.children.length}명` : "", q.pet ? "반려동물" : ""].filter(Boolean).join(" · ");
  const budgetLabel = q.totalBudgetKrw != null
    ? `1인 ${budgetManwon(perTravelerKrw(q.totalBudgetKrw, members.length))}만원${q.budgetMode === "cap" ? " 이하" : " 기준"}`
    : "예산 제한 없음";
  return (
    <main className={split ? "container page results-view pc-split" : "container page results-view"}>
      <div className="pc-list">
      <header className="travel-heading">
        <div>
          <h1 tabIndex={-1} id="results-title">{direct ? "직접 고른 여행지" : "추천 여행지"}</h1>
          <p className="travel-heading-meta">{days - 1}박 {days}일 · {who} · 메인 {main}{shared?.q && !shared.applied && ` · ${q.stay} · ${budgetLabel}`}</p>
        </div>
        <div className="travel-heading-actions">
          {ranked.length > 0 && !previewOnly && <ShareButton query={q} title={`${days - 1}박 ${days}일 · ${who} · ${coreInterests(q).join("·")} 여행지 추천`} />}
          <Link href="/?resume=1" className="btn btn-sm">{draftPreview?"조건 이어서 고르기":"조건 수정"}</Link>
        </div>
      </header>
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
      {(!shared?.q || shared.applied) && <section className="live-filter-bar" aria-label="실시간 조건 필터">
        <details className="travel-disclosure" open={filtersOpen} onToggle={e => setFiltersOpen(e.currentTarget.open)}>
          <summary className="travel-disclosure-heading">
            <span><b>필터</b><small>{q.maxFlightHours ? `비행 ${q.maxFlightHours}시간 이내` : "비행시간 전체"} · {q.stay} · {budgetLabel}</small></span>
          </summary>
          <div className="filter-body">
            <div className="filter-row">
              <span className="filter-label">비행</span>
              <div className="filter-chips-wrap">
                <div className="filter-chips" role="group" aria-label="최대 비행시간">
                  {([
                    { label: "전체", v: null },
                    { label: "3시간 이내", v: 3 },
                    { label: "5시간 이내", v: 5 },
                    { label: "8시간 이내", v: 8 },
                    { label: "12시간 이내", v: 12 },
                  ] as const).map((f) => (
                    <button key={f.label} type="button" className={`filter-chip ${(q.maxFlightHours ?? null) === f.v ? "on" : ""}`} aria-pressed={(q.maxFlightHours ?? null) === f.v} onClick={() => patchQuery({ maxFlightHours: f.v })}>{f.label}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">숙소</span>
              <div className="filter-chips-wrap">
                <div className="filter-chips" role="group" aria-label="숙소 수준 필터">
                  {(["실속형", "표준형", "고급형"] as StayTier[]).map((st) => (
                    <button key={st} type="button" className={`filter-chip ${q.stay === st ? "on" : ""}`} aria-pressed={q.stay === st} onClick={() => patchQuery({ stay: st })}>{st}</button>
                  ))}
                </div>
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">예산</span>
              <div className="filter-chips-wrap">
                <div className="filter-chips" role="group" aria-label="1인 예산 상한">
                  {([
                    { label: "제한 없음", man: null },
                    { label: "~80만원", man: 80 },
                    { label: "~120만원", man: 120 },
                    { label: "~200만원", man: 200 },
                    { label: "~300만원", man: 300 },
                  ] as const).map((b) => {
                    const curMan = q.totalBudgetKrw != null ? Math.round(perTravelerKrw(q.totalBudgetKrw, members.length) / 10000) : null;
                    const active = b.man === null ? q.totalBudgetKrw == null : curMan === b.man && q.budgetMode === "cap";
                    return (
                      <button key={b.label} type="button" className={`filter-chip ${active ? "on lime" : ""}`} aria-pressed={active}
                        onClick={() => patchQuery(b.man == null ? { totalBudgetKrw: null } : { totalBudgetKrw: totalBudgetFromManwon(String(b.man), members.length), budgetMode: "cap" })}>
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <details className="filter-more" open={moreFiltersOpen} onToggle={e => setMoreFiltersOpen(e.currentTarget.open)}>
              <summary>세부 필터 더보기{sub || selectedAreas.length ? ` · ${[sub, selectedAreas.length ? `지역 ${selectedAreas.length}곳` : null].filter(Boolean).join(" · ")}` : ""}</summary>
              <div className="stack" style={{ gap: 10, marginTop: 10 }}>
                <div>
                  <div className="between">
                    <span className="xs bold muted">1인 예산 직접 설정</span>
                    <span className="xs bold" style={{ color: "var(--navy)" }}>
                      {q.totalBudgetKrw != null ? `최대 ${Math.round(perTravelerKrw(q.totalBudgetKrw, members.length) / 10000).toLocaleString()}만원` : "제한 없음"}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label="1인 예산 직접 설정 (만원)"
                    min={50}
                    max={500}
                    step={10}
                    value={q.totalBudgetKrw != null ? Math.min(500, Math.max(50, Math.round(perTravelerKrw(q.totalBudgetKrw, members.length) / 10000))) : 200}
                    onChange={(e) => patchQuery({ totalBudgetKrw: totalBudgetFromManwon(e.target.value, members.length), budgetMode: "cap" })}
                    className="budget-range"
                  />
                  <div className="between xs faint"><span>50만원</span><span>250만원</span><span>500만원</span></div>
                </div>
                <div>
                  <span className="xs bold muted">서브 테마 추가 (1개)</span>
                  <div className="chips" role="group" aria-label="서브 테마 선택" style={{ marginTop: 6 }}>
                    <button type="button" className={`toggle-chip ${sub === null ? "on" : ""}`} aria-pressed={sub === null} onClick={() => changeSub(null)}>없음</button>
                    {CONCEPTS.filter((c) => c !== main).map((c) =>
                      <button key={c} type="button" className={`toggle-chip ${sub === c ? "on also" : ""}`} aria-pressed={sub === c} onClick={() => changeSub(c)}>{c}</button>
                    )}
                  </div>
                </div>
                <div>
                  <span className="xs bold muted">하루 일정 강도</span>
                  <div className="filter-chips" style={{ marginTop: 6 }}>
                    {([
                      { v: 1 as IntensityV1, label: "여유 · 오전만" },
                      { v: 2 as IntensityV1, label: "보통 · 오전+오후" },
                      { v: 3 as IntensityV1, label: "알차게 · 밤까지" },
                    ]).map((it) => (
                      <button key={it.v} type="button" className={`filter-chip ${q.perDay === it.v ? "on" : ""}`} aria-pressed={q.perDay === it.v} onClick={() => patchQuery({ perDay: it.v })}>{it.label}</button>
                    ))}
                  </div>
                </div>
                <div>
                  <span className="xs bold muted">가고 싶은 지역</span>
                  <div className="chips" style={{ marginTop: 6 }}>
                    <button type="button" className={`toggle-chip ${selectedAreas.length === 0 ? "on" : ""}`} aria-pressed={selectedAreas.length === 0} onClick={() => patchQuery({ preferredAreas: undefined })}>전체</button>
                    {TRAVEL_AREAS.map((a) => (
                      <button key={a.id} type="button" className={`toggle-chip ${selectedAreas.includes(a.id) ? "on" : ""}`} aria-pressed={selectedAreas.includes(a.id)} onClick={() => toggleArea(a.id)}>{a.label}</button>
                    ))}
                  </div>
                </div>
              </div>
            </details>
          </div>
        </details>
      </section>}
      {q.destination && !directRegion && <div className="card-soft small" role="status" style={{ marginTop: 10 }}>직접 고른 여행지를 찾을 수 없어 추천 목록만 보여 드려요. 다른 곳으로 바꾸지 않았어요.</div>}
      {direct && <section aria-labelledby="direct-pick-title" style={{ marginTop: 12 }}>
        <h2 id="direct-pick-title" className="bold" style={{ marginBottom: 8 }}>직접 고른 곳</h2>
        <DirectPickCard r={direct} rank={directRank} budget={q.totalBudgetKrw} maxFlightHours={q.maxFlightHours ?? null} travelers={members.length} selected={split ? picked === direct.region.id : false} onSelect={split ? () => setSel(direct.region.id) : undefined} onOpen={open} previewOnly={sharedPreview} draftPreview={draftPreview} />
        <a href="#recommend-list" className="btn btn-sm" style={{ marginTop: 8 }}>비슷한 다른 곳 보기</a>
      </section>}
      {direct && <h2 id="recommend-list" tabIndex={-1} className="bold" style={{ margin: "18px 0 8px" }}>추천 목록 · 조건이 비슷한 다른 곳</h2>}
      {members.some((m) => m.preferences.length) && <p className="xs muted" style={{ marginBottom: 12 }}>구성원별로 선택한 취향도 함께 반영했어요.</p>}
      {!ranked.length && !pendingBudget.length && <div className="card-soft stack" role="status"><b>현재 조건으로 보여드릴 추천이 없어요.</b><p className="small muted">예산이나 취향을 조정해 보세요. 데이터가 부족한 지역은 실제로 맞지 않는다고 단정하지 않아요.</p><Link href="/?resume=1" className="btn btn-sm">조건 다시 선택하기</Link></div>}
      <div className="results-cards">
        <RankCards ranked={ranked} themes={{ main, sub }} budget={q.totalBudgetKrw} travelers={membersOf(q).length} selected={split ? picked : null} onSelect={split ? setSel : undefined} onOpen={open} previewOnly={sharedPreview} draftPreview={draftPreview} />
        {others.length > 0 && <details className="travel-disclosure results-secondary"><summary>추천 판단이 어려운 여행지 · {others.length}곳</summary>
          <ul>{others.map(r => <li key={r.region.id}><b>{r.region.name}</b> · {r.status}</li>)}</ul>
        </details>}
      </div>
      {pendingBudget.length > 0 && <section className="card-soft stack" aria-label="예산 확인 필요" style={{ marginTop: 14 }}>
        <h2 className="bold">예산 확인 필요 · {pendingBudget.length}곳</h2>
        <p className="small muted">출발월 직항 기준가나 객실 정원 정보가 부족해 예산 충족 여부를 확인하기 어려운 여행지예요. 카드에서 사유를 확인할 수 있어요.</p>
        <RankCards ranked={pendingBudget} themes={{ main, sub }} budget={q.totalBudgetKrw} travelers={members.length} selected={split ? picked : null} onSelect={split ? setSel : undefined} onOpen={open} previewOnly={sharedPreview} draftPreview={draftPreview} pendingPrice />
      </section>}
      {!member && ranked.length > 0 && (
        <div className="card-soft between" style={{ marginTop: 14 }}>
          <div className="stack" style={{ gap: 2 }}>
            <b className="small">내 여행으로 저장하고 다른 기기에서도 이어보기</b>
            <span className="xs muted">로그인하면 만든 일정과 조건을 계정에서 바로 꺼내 볼 수 있어요.</span>
          </div>
          <Link href="/account" className="btn btn-sm" onClick={() => { try { sessionStorage.setItem(NEXT_KEY, draftPreview ? "/results?preview=1" : "/results"); } catch {} }}>로그인</Link>
        </div>
      )}
      {ranked.length > 0 && <p className="xs faint" style={{ marginTop: 10 }}>비행시간은 인천 출발 직선거리 기준 참고치이며, 예상 경비는 항공·숙소 참고가와 식비 가정 기준이에요(현지 교통·입장료·보험 별도).</p>}
      </div>
      {split && picked && <aside className="pc-detail" aria-label="선택한 권역 상세"><RegionBoard id={picked} /></aside>}
    </main>
  );
}
