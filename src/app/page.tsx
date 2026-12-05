"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { CompanionChooser } from "@/components/CompanionChooser";
import { DateEditor } from "@/components/DateEditor";
import { CONCEPTS } from "@/data/regionsV1";
import { TRAVEL_AREAS, normalizeTravelAreas, type TravelArea } from "@/data/travelAreas";
import { resultThemes, withResultThemes } from "@/lib/resultThemes";
import type { Concept } from "@/data/regionsV1";
import { DEFAULT_QUERY, GUEST_TAB_KEY, clearGuestPrompted, makeQuestionDraft, purgeLegacyPhoneStorage, resetGuestState, saveQuery } from "@/lib/flow";
import { recommendationDefaults, QUESTIONS, type Question } from "@/lib/questionFlow";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { membersOf, normalizeParty } from "@/lib/travelParty";
import { calendarDays, travelDateError } from "@/lib/travelDates";
import { track } from "@/lib/analytics";
import { FlagBg, flagSrc } from "@/components/FlagBg";
import { HERO_PHOTOS } from "@/data/heroPhotos";
import { ALL_REGIONS, estimateFlightHours } from "@/services/regionScore";
import type { RegionQuery } from "@/services/regionScore";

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
const HOW: { t: string; d: string }[] = [
  { t: "3초 조건 고르기", d: "누구와 · 언제 · 메인 테마 딱 3가지만 고르면 바로 맞춤 순위를 계산해요." },
  { t: "실시간 필터 & 비교", d: "비행시간·숙소 수준·예산을 칩 하나로 바꾸며 358개 여행지 순위를 즉시 비교해요." },
  { t: "타임라인 일정 · 예약", d: "사진 타임라인 일정표를 먼저 둘러보고, 날짜·인원이 자동 입력된 숙소·항공을 확인해요." },
];
export default function Home() {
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
            resetGuestState();
            sessionStorage.setItem(GUEST_TAB_KEY, "1");
          }
        } catch {
          resetGuestState();
        }
      }
      if (resumeFlag) {
        const draft = makeQuestionDraft(true);
        setQ(draft.q);
        setSlide(draft.slide === PRICE_STEP ? STAY_STEP : draft.slide);
        setAnswered(draft.answered);
        setPrefilled(draft.prefilled);
        return;
      }
      setQ(recommendationDefaults(DEFAULT_QUERY));
      setSlide(0);
      setAnswered([]);
      setPrefilled([]);
    };
    const resume = new URLSearchParams(location.search).get("resume")==="1";
    if(resume) history.replaceState(history.state,"","/");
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
    const { main, sub } = resultThemes(q);
    const nextQ = withResultThemes(q, main, sub);
    saveQuery(nextQ);
    clearGuestPrompted();
    track("search",undefined,undefined,selectedAreas);
    setFlying(true);
    startTransition(()=>router.push("/results"));
  };
  const openWithTheme=(c:Concept)=>{
    mark("vibe");setQ(old=>old?withResultThemes(old,c,null):old);
    setSlide(0);setShow(true);
  };
  const homeRegions=HOME_REGIONS.map(id=>ALL_REGIONS.find(r=>r.id===id)).filter((r):r is NonNullable<typeof r>=>!!r);
  return <main className="container page discovery-form home">
    <section className="home-hero">
      <img className="home-hero-photo" src={HERO_PHOTOS["home-hero"].src} alt="" aria-hidden="true" decoding="async" />
      <div className="home-hero-scrim" aria-hidden="true" />
      <p className="home-eyebrow">나에게 맞는 여행을 발견하다</p>
      <h1>어디로 떠나볼까요?</h1>
      <p className="home-intro">언제·누구와·어떤 분위기인지 딱 3가지만 고르면 갈 만한 여행지를 순위로 추천하고 사진 일정표까지 바로 짜 드려요.</p>
      <button type="button" className="btn btn-primary btn-lg btn-block home-cta" onClick={()=>setShow(true)}><Icon name="plane"/> 여행지 추천 받기</button>
      <p className="home-cta-note">{memberNick ? `마음에 드는 일정표는 폰이 아닌 ${memberNick} 님 계정에 안전하게 저장돼요.` : "가입 없이 358개 여행지 추천 · 게스트 기록은 폰에 남지 않고 계정에만 저장돼요."}</p>
    </section>
    <nav className="home-links" aria-label="바로가기">
      <Link href="/my-trips" className="home-link"><Icon name="suitcase"/><span><b>{memberNick ? "내 여행 보기" : "내 여행 (계정 전용)"}</b><small>{memberNick ? "계정에 저장된 일정 열기" : "로그인 후 계정에 저장된 일정 열기"}</small></span><Icon name="next" size={16}/></Link>
      <Link href="/guide" className="home-link"><Icon name="info"/><span><b>자주 묻는 질문</b><small>가격·예약·데이터 출처 안내</small></span><Icon name="next" size={16}/></Link>
    </nav>
    <section className="home-sec" aria-labelledby="home-how">
      <h2 id="home-how">이렇게 추천해요</h2>
      <ol className="home-how">{HOW.map((h,i)=><li key={h.t}><span className="home-how-n">{i+1}</span><b>{h.t}</b><p>{h.d}</p></li>)}</ol>
    </section>
    <section className="home-sec" aria-labelledby="home-dest">
      <div className="between"><h2 id="home-dest">넘겨보며 발견하기</h2><span className="xs muted">누르면 일정과 실시간 숙소 가격을 바로 확인해요 · 비행은 편도 추정</span></div>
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
              <span>일정·실시간 가격 보기</span>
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
          <h2 id="slide-title" ref={heading} tabIndex={-1}>딱 3가지만 골라주세요</h2>
          <p className="xs muted">비행시간·숙소 수준·예산은 다음 화면 상단에서 실시간으로 조절할 수 있어요.</p>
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
          <button type="button" className="btn btn-lime btn-lg btn-block" disabled={!!error||pending||flying} onClick={go}><Icon name="plane"/> 맞춤 여행지 순위 바로 보기 →</button>
        </footer>
        {flying&&<span className="sr-only" role="status">여행지를 찾는 중…</span>}
      </div>
    </dialog>}
  </main>;
}
