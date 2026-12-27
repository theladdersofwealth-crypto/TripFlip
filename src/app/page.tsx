"use client";
import { Suspense, useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { CompanionChooser } from "@/components/CompanionChooser";
import { DateEditor } from "@/components/DateEditor";
import { CONCEPTS } from "@/data/regionsV1";
import { TRAVEL_AREAS, normalizeTravelAreas, type TravelArea } from "@/data/travelAreas";
import { resultThemes, withResultThemes } from "@/lib/resultThemes";
import type { Concept } from "@/data/regionsV1";
import { DEFAULT_QUERY, GUEST_TAB_KEY, clearGuestPrompted, makeQuestionDraft, purgeLegacyPhoneStorage, resetGuestState, resumeGuestState, saveQuery } from "@/lib/flow";
import { recommendationDefaults, QUESTIONS, type Question } from "@/lib/questionFlow";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { membersOf, normalizeParty } from "@/lib/travelParty";
import { calendarDays, travelDateError } from "@/lib/travelDates";
import { track } from "@/lib/analytics";
import { FlagBg, flagSrc } from "@/components/FlagBg";
import { HERO_PHOTOS } from "@/data/heroPhotos";
import { ALL_REGIONS, estimateFlightHours } from "@/services/regions";
import type { RegionQuery } from "@/services/regionScore";
import { DestinationSearch } from "@/components/DestinationSearch";
import { withDirectDestination, withRecommendMode } from "@/lib/destinationSearch";
import { resolveRegion } from "@/lib/resolveRegion";
import { HomeExamples } from "@/components/HomeExamples";

const PRICE_STEP = QUESTIONS.indexOf("price");
const STAY_STEP = QUESTIONS.indexOf("stay");

// 첫 화면 콘텐츠(11/27 형님: "맨 처음 버전처럼 뭐가 좀 있어야"). 10/27 첫 버전 구성(대표 문구·큰 시작 버튼·넘겨보는 여행지·테마로 시작하기)을 기준으로 채운다.
// 여행지 카드는 '인기' 순위 데이터가 없어서 순위를 매기지 않고, 앱에 있는 권역 중 가까운 곳 위주로 고정 노출. 비행시간은 기존 추정값(estimateFlightHours).
const HOME_REGIONS = ["NT", "DN", "OS", "HK", "PQ", "tha-bangkok", "jap-tokyo", "tai-taipei"];
const THEMES: { c: Concept; icon: string; sub: string }[] = [
  { c: "관광", icon: "compass", sub: "명소·랜드마크 중심" },
  { c: "휴양", icon: "umbrella", sub: "리조트·해변에서 쉬기" },
  { c: "액티비티", icon: "sparkles", sub: "체험·투어·물놀이" },
  { c: "미식", icon: "utensils", sub: "확인된 식당 기준 맛집" },
  { c: "쇼핑", icon: "card", sub: "시장·쇼핑 거리" },
];
const HOW = [
  { t: "조건 선택", d: "동행·날짜·테마", icon: "calendar" },
  { t: "여행지 비교", d: "예산·비행시간", icon: "compass" },
  { t: "일정·예약", d: "항공·숙소 확인", icon: "plane" },
];
export default function Home() {
  return <Suspense fallback={null}><HomeInner /></Suspense>;
}
function HomeInner() {
  const resumeParam = useSearchParams().get("resume") === "1";
  const router = useRouter();
  const [q, setQ] = useState<RegionQuery | null>(null);
  const ready = q !== null;
  const [pending, startTransition] = useTransition();
  const [flying, setFlying] = useState(false);
  const [slide,setSlide]=useState(0);
  const [answered,setAnswered]=useState<Question[]>([]);
  const [prefilled,setPrefilled]=useState<Question[]>([]);
  // 첫 화면은 홈. 질문 팝업은 사용자가 시작 버튼을 누르거나 추천 미리보기에서 돌아올 때만 연다.
  const [show,setShow]=useState(false);
  const [memberNick, setMemberNick] = useState<string | null>(null);
  // 직접 고르기 / 추천받기. 전환해도 같은 조건(q: 날짜·인원·객실·예산·취향)을 그대로 쓴다.
  const [mode, setMode] = useState<"recommend" | "direct">("recommend");
  const [directId, setDirectId] = useState<string | null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const body=useRef<HTMLDivElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{
    purgeLegacyPhoneStorage();
    const syncHome = (resumeFlag: boolean) => {
      const auth = loadAuth();
      setMemberNick(auth?.nick ?? null);
      if (!auth) {
        try {
          if (!sessionStorage.getItem(GUEST_TAB_KEY)) {
            resumeGuestState();
            sessionStorage.setItem(GUEST_TAB_KEY, "1");
          }
        } catch {
          resetGuestState();
        }
      }
      if (resumeFlag) {
        const draft = makeQuestionDraft(true);
        setQ(draft.q);
        const picked = resolveRegion(draft.q.destination?.regionId);
        setMode(picked ? "direct" : "recommend");
        setDirectId(picked?.id ?? null);
        setSlide(draft.slide === PRICE_STEP ? STAY_STEP : draft.slide);
        setAnswered(draft.answered);
        setPrefilled(draft.prefilled);
        return;
      }
      setQ({ ...recommendationDefaults(DEFAULT_QUERY), maxFlightHours: null });
      setSlide(0);
      setAnswered([]);
      setPrefilled([]);
    };
    // 링크로 들어오면 이 effect가 주소 갱신보다 먼저 돌 수 있어 location 대신 라우터 값을 본다.
    const resume = resumeParam;
    if(resume) router.replace("/", { scroll: false });
    syncHome(resume);
    if(resume)setShow(true);
    const onAuth = () => syncHome(false);
    window.addEventListener(AUTH_EVENT, onAuth);
    return () => window.removeEventListener(AUTH_EVENT, onAuth);
  },[]);
  useEffect(()=>{
    const el=dialog.current;
    if(!ready||!show||!el)return;
    if(!el.open)el.showModal();
    const old=document.body.style.overflow;document.body.style.overflow="hidden";
    return ()=>{if(el.open)el.close();document.body.style.overflow=old;};
  },[ready,show]);
  useEffect(()=>{body.current?.scrollTo({top:0});heading.current?.focus();},[show,ready]);
  if (!q) return null;
  const dateError = travelDateError(q);
  const days = calendarDays(q.startDate, q.endDate);
  const members = membersOf(q);
  const { main } = resultThemes(q);
  const selectedAreas = normalizeTravelAreas(q.preferredAreas);
  const hasAdult = members.some((m) => m.age === null ? m.relationship !== "child" : m.age >= 18);
  const partyError = !hasAdult ? "성인 구성원을 한 명 이상 입력해 주세요." : members.some((m) => m.relationship === "child" && m.age === null) ? "자녀의 만 나이를 입력해 주세요." : null;
  const budgetError = q.totalBudgetKrw != null && (!Number.isFinite(q.totalBudgetKrw) || q.totalBudgetKrw <= 0) ? "1인당 예산은 0보다 큰 금액으로 입력해 주세요." : null;
  const error = dateError || partyError || budgetError;
  const mark=(k:Question)=>{setAnswered(old=>old.includes(k)?old:[...old,k]);setPrefilled(old=>old.filter(x=>x!==k));};
  const picked=(k:Question)=>answered.includes(k)&&!prefilled.includes(k);
  const toggleArea = (area: TravelArea) => {
    mark("area");
    const next = normalizeTravelAreas(selectedAreas.includes(area) ? selectedAreas.filter((a) => a !== area) : [...selectedAreas, area]);
    setQ((old) => (old ? { ...old, preferredAreas: next.length ? next : undefined } : old));
  };
  const pickMain = (c: Concept) => {
    mark("vibe");
    setQ((old) => (old ? withResultThemes(old, c, null) : old));
  };
  const go=()=>{
    if(error||pending||flying)return;
    // 테마를 이번에 고치지 않았으면 기존 취향(interests)을 그대로 두고 목적지만 뺀다.
    const nextQ = withRecommendMode(themeEdited ? withResultThemes(q, resultThemes(q).main, resultThemes(q).sub) : q);
    saveQuery(nextQ);
    clearGuestPrompted();
    track("search",undefined,undefined,selectedAreas);
    setFlying(true);
    startTransition(()=>router.push("/results"));
  };
  const directRegion = mode === "direct" ? resolveRegion(directId) : null;
  const themeEdited = picked("vibe");
  // 직접 고른 도시는 예산·자료 부족이어도 막지 않는다(경고는 일정 화면에서). 날짜·인원 입력 오류만 확인한다.
  const goDirect=()=>{
    if(!directRegion||error||pending||flying)return;
    saveQuery(withDirectDestination(themeEdited ? withResultThemes(q, resultThemes(q).main, resultThemes(q).sub) : q, directRegion.id));
    clearGuestPrompted();
    track("search",directRegion.id);
    setFlying(true);
    startTransition(()=>router.push(`/r/${encodeURIComponent(directRegion.id)}`));
  };
  const switchMode=(next:"recommend"|"direct")=>{setMode(next);if(next==="recommend")setShow(false);};
  const openWithTheme=(c:Concept)=>{
    setMode("recommend");
    mark("vibe");setQ(old=>old?withResultThemes(old,c,null):old);
    setSlide(0);setShow(true);
  };
  const homeRegions=HOME_REGIONS.map(id=>ALL_REGIONS.find(r=>r.id===id)).filter((r):r is NonNullable<typeof r>=>!!r);
  return <main className="container page discovery-form home">
    <section className={`home-hero${mode==="direct"?" is-direct":""}`}>
      <div className="home-hero-bg" aria-hidden="true">
        <img className="home-hero-photo" src={HERO_PHOTOS["home-hero"].src} alt="" decoding="async" />
        <div className="home-hero-scrim" />
      </div>
      <p className="home-eyebrow">나에게 맞는 여행을 발견하다</p>
      <h1>어디로 떠나볼까요?</h1>
      <div className="home-mode" role="group" aria-label="여행지 정하는 방법">
        <button type="button" className={`home-mode-btn ${mode==="direct"?"on":""}`} aria-pressed={mode==="direct"} onClick={()=>switchMode("direct")}>직접 고르기</button>
        <button type="button" className={`home-mode-btn ${mode==="recommend"?"on":""}`} aria-pressed={mode==="recommend"} onClick={()=>switchMode("recommend")}>추천받기</button>
      </div>
      {mode==="recommend" ? <>
        <p className="home-intro">언제·누구와·어떤 분위기인지 딱 3가지만 고르면 갈 만한 여행지를 순위로 추천하고 사진 일정표까지 바로 짜 드려요.</p>
        <button type="button" className="btn btn-primary btn-lg btn-block home-cta" onClick={()=>setShow(true)}><Icon name="plane"/> 여행지 추천 받기</button>
      </> : <div className="home-direct card-soft">
        <p className="home-intro">가고 싶은 곳이 있다면 바로 찾아 날짜·인원만 정하고 일정표를 만들어요.</p>
        <DestinationSearch selectedId={directId} onSelect={(e)=>{setDirectId(e.id);setShow(true);}} />
        {directRegion && <button type="button" className="btn btn-primary btn-lg btn-block home-cta" onClick={()=>setShow(true)}><Icon name="calendar"/> {directRegion.name} 날짜·인원 정하기</button>}
      </div>}
      <p className="home-cta-note">{memberNick ? `마음에 드는 일정표는 ${memberNick} 님 계정에 안전하게 저장돼요.` : "가입 없이 358개 여행지 추천 · 비회원 기록은 이 기기에 7일 임시 보관돼요."}</p>
    </section>
    <nav className="home-links" aria-label="바로가기">
      <Link href="/my-trips" className="home-link"><Icon name="suitcase"/><span><b>내 여행</b><small>{memberNick ? "저장한 일정 보기" : "로그인하고 저장한 일정 보기"}</small></span><Icon name="next" size={16}/></Link>
    </nav>
    <HomeExamples />
    <section className="home-sec" aria-labelledby="home-how">
      <h2 id="home-how">이렇게 추천해요</h2>
      <ol className="home-how">{HOW.map((h)=><li key={h.t}><span className="home-how-icon"><Icon name={h.icon} size={18}/></span><b>{h.t}</b><p>{h.d}</p></li>)}</ol>
    </section>
    <section className="home-sec" aria-labelledby="home-dest">
      <div className="between"><h2 id="home-dest">넘겨보며 발견하기</h2><span className="xs muted">누르면 일정과 실시간 숙소 가격을 바로 확인해요 · 비행은 편도 기준</span></div>
      <div className="home-dest">{homeRegions.map(r=>{
        const h=estimateFlightHours(r.id);
        const photo=HERO_PHOTOS[r.id];
        const flag=flagSrc(r.country);
        const inner=<>
          <div className="home-dest-media">
            {photo
              ? <img className="home-dest-photo" src={photo.src} alt="" loading="lazy" decoding="async" aria-hidden="true" />
              : <FlagBg country={r.country} en={r.searchName} fallback={r.tone}/>}
            {photo && flag && <img className="rank-flag home-dest-flag" src={flag} alt="" loading="lazy" decoding="async" aria-hidden="true" />}
            <span className="home-dest-pill" aria-hidden="true">{r.country}</span>
          </div>
          <div className="home-dest-body">
            <span className="home-dest-name">{r.name}</span>
            <span className="home-dest-sub">{r.country}{h!=null?` · 인천에서 약 ${h}시간`:""}</span>
            <span className="home-dest-foot" aria-hidden="true">
              <span>일정·예상 경비 보기</span>
              <span>→</span>
            </span>
          </div>
        </>;
        return <Link key={r.id} href={`/r/${r.id}`} className="home-dest-card">{inner}</Link>;
      })}</div>
      <p className="xs faint home-photo-credit">배경 사진: <Link href="/guide#sources">위키미디어 공용</Link> (CC BY / CC0)</p>
    </section>
    <section className="home-sec" aria-labelledby="home-theme">
      <h2 id="home-theme">테마로 시작하기</h2>
      <div className="home-themes">{THEMES.map(t=><button key={t.c} type="button" className="home-theme" onClick={()=>openWithTheme(t.c)}><Icon name={t.icon} size={22}/><b>{t.c}</b><small>{t.sub}</small></button>)}</div>
    </section>
    {show && <dialog ref={dialog} className="question-dialog quick-dialog" aria-labelledby="slide-title" onCancel={e=>{e.preventDefault();setShow(false);}}>
      <div className="question-panel">
        <header className="question-head">
          <div className="between">
            <span className="step-badge">✨ 3초 퀵 추천</span>
            <button type="button" className="icon-btn" aria-label="질문 닫기" onClick={()=>setShow(false)}>×</button>
          </div>
          <h2 id="slide-title" ref={heading} tabIndex={-1}>{directRegion ? `${directRegion.name} 일정 만들기` : "딱 3가지만 골라주세요"}</h2>
          <p className="xs muted">{directRegion ? `${directRegion.country} · 직접 고른 여행지예요. 예산 초과나 자료 부족은 일정 화면에서 경고로만 알려 드려요.` : "비행시간·숙소 수준·예산은 다음 화면 상단에서 실시간으로 조절할 수 있어요."}</p>
        </header>
        <div ref={body} className="question-scroll quick-sheet-body">
          <section className="quick-sec">
            <span className="quick-sec-title">1. 누구랑 가나요?</span>
            <CompanionChooser members={members} error={partyError} tag={picked("who")?null:prefilled.includes("who")?"지난 조건":null} onChange={(nx) => { mark("who"); if(nx.length!==members.length)setAnswered(old=>old.filter(k=>k!=="rooms")); setQ(normalizeParty({ ...q, members: nx, ...(nx.length !== members.length ? { roomCount: null } : {}) })); }} />
          </section>
          <section className="quick-sec">
            <div className="between">
              <span className="quick-sec-title">2. 언제 떠나요?</span>
              {!dateError && <span className="xs bold" style={{ color: "var(--navy)" }}>{days - 1}박 {days}일</span>}
            </div>
            <DateEditor query={q} onChange={(value)=>{mark("when");setQ(value);}} />
            {dateError && <p className="small form-error" role="alert">{dateError}</p>}
          </section>
          <section className="quick-sec">
            <span className="quick-sec-title">3. 가장 중요한 테마 1개</span>
            <div className="chips">{CONCEPTS.map((c) => <button key={c} type="button" aria-label={`메인 ${c}`} className={`toggle-chip ${main === c ? "on lime-chip" : ""}`} aria-pressed={main === c} onClick={() => pickMain(c)}>{c}</button>)}</div>
          </section>
          <details className="quick-more">
            <summary>희망 지역 · 반려동물 미리 고르기 (선택){selectedAreas.length ? ` · ${selectedAreas.length}곳 선택됨` : ""}</summary>
            <div className="stack" style={{ marginTop: 10 }}>
              <div className="chips" role="group" aria-label="가고 싶은 지역 선택">
                <button type="button" className={`toggle-chip ${selectedAreas.length === 0 ? "on" : ""}`} aria-pressed={selectedAreas.length === 0} onClick={() => { mark("area"); setQ((old) => (old ? { ...old, preferredAreas: undefined } : old)); }}>상관없음</button>
                {TRAVEL_AREAS.map((a) => <button key={a.id} type="button" className={`toggle-chip ${selectedAreas.includes(a.id) ? "on" : ""}`} aria-pressed={selectedAreas.includes(a.id)} onClick={() => toggleArea(a.id)}>{a.label}</button>)}
              </div>
              <label className="check-row small"><input type="checkbox" checked={q.pet} onChange={(e) => { mark("pet"); setQ((old) => (old ? { ...old, pet: e.target.checked } : old)); }} />반려동물 동반</label>
            </div>
          </details>
          {error && <p className="small form-error" role="alert">{error}</p>}
        </div>
        <footer className="question-actions quick-actions">
          {directRegion
            ? <button type="button" className="btn btn-lime btn-lg btn-block" disabled={!!error||pending||flying} onClick={goDirect}><Icon name="calendar"/> {directRegion.name} 일정 만들기 →</button>
            : <button type="button" className="btn btn-lime btn-lg btn-block" disabled={!!error||pending||flying} onClick={go}><Icon name="plane"/> 맞춤 여행지 순위 바로 보기 →</button>}
        </footer>
        {flying&&<span className="sr-only" role="status">{directRegion?"일정을 만드는 중…":"여행지를 찾는 중…"}</span>}
      </div>
    </dialog>}
  </main>;
}
