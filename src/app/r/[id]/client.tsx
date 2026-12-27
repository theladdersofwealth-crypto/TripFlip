"use client";
import { PlaceBoundary } from "@/components/PlaceBoundary";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { BackButton, NEXT_KEY } from "@/components/AppShell";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { Icon } from "@/components/Icon";
import { PlaceThumb, ThumbCredit, usePlaceImage, useThumbRef } from "@/components/PlaceThumb";
import { DiningMapDetails, DiningStatusBadge } from "@/components/DiningMapDetails";
import { CONCEPTS } from "@/data/regionsV1";
import type { Concept, PlaceV1 } from "@/data/regionsV1";
import { coreInterests } from "@/lib/travelParty";
import { GUEST_PROMPTED_KEY, editSnapshot, confirmQuestionPreview, loadPrefs, loadQuestionPreview, saveBoard, saveGuestScheduleDraft, savePlan, saveQuery, stageTransplantPlan, useFlowQuery } from "@/lib/flow";
import { loadBoard } from "@/lib/boards";
import { syncPlans } from "@/lib/planSync";
import { track } from "@/lib/analytics";
import { fmtDate } from "@/services/itineraryV1";
import type { Board, Condition, DayWeather, ScheduleOrder, SlotKey } from "@/services/planner";
import { MEAL_STYLES, REST, boardKey, byId, candidates, cellLabel, cellStops, companionsOf, completeBoard, emptyBoard, isAllDay, isSpecial, landmarkOverview, optimize, scheduleQuery, slotsForDay, travelMin, isNearbyCourse, leaveTimeLabel, whyLine } from "@/services/planner";
import { hasCheckedPoint, legMinutes, stayMinutes, type Stop } from "@/services/travelTime";
import type { MealStyle } from "@/services/planner";
import { PILOT_TWIN_OF, scoreRegion, tripDays } from "@/services/regionScore";
import { cheaperDates, useLivePrices } from "@/lib/livePrices";
import { localToday } from "@/lib/tripTools";
import { TripTools } from "@/components/TripTools";
import { BookTab, FoodTab, REGION_TABS, SightsTab, TabBar, MacauDayTrip, isTicketPlace } from "@/components/RegionTabs";
import { klookSearchUrl } from "@/services/affiliate";
import { HERO_PHOTOS } from "@/data/heroPhotos";
import type { RegionTab } from "@/components/RegionTabs";
import { directPickWarnings } from "@/components/DirectPickCard";
import { isMapOnlyDining } from "@/data/diningFlags";
import { gatewayNote } from "@/services/regions";

const CONDITIONS: Condition[] = ["보통", "피곤", "매우 피곤"];
const WEATHERS: DayWeather[] = ["맑음", "비", "강풍"];

function slotKind(k: string, v: string | null) {
  if (v && isSpecial(v)) return "rest";
  if (k === "점심" || k === "저녁") return "meal";
  if (k === "디저트") return "dessert";
  if (k === "야간") return "night";
  return "sight";
}

/** regionId가 있으면 PC 추천 결과 오른쪽 칸에 끼워 넣는 모드(주소·뒤로가기 없음) */
function BoardInner({ regionId }: { regionId?: string }) {
  const params = useParams<{ id: string }>();
  const id = regionId ?? params.id;
  const embedded = !!regionId;
  const sp = useSearchParams();
  const plan = sp.get("plan");
  const router = useRouter();
  const own = useFlowQuery(plan);
  const preview = !embedded && !plan && sp.get("preview") === "1";
  const [snapshot, setSnapshot] = useState<ReturnType<typeof loadQuestionPreview> | undefined>(undefined);
  useEffect(() => {
    if (preview) setSnapshot(loadQuestionPreview());
  }, [preview]);
  const q = preview ? snapshot?.q : own;
  const priceVersion = useLivePrices();
  const r = useMemo(() => (q ? scoreRegion(q, id) : undefined), [q, id, priceVersion]);
  const opened = useRef<ReturnType<typeof editSnapshot>>(undefined);
  const [board, setBoard] = useState<Board | null>(null);
  const [pick, setPick] = useState<{ di: number; slot: SlotKey } | null>(null);
  const [toast, setToast] = useState("");
  const [isMember, setIsMember] = useState<boolean | null>(null);
  const [guestPromptOpen, setGuestPromptOpen] = useState(false);
  const [savingAccount, setSavingAccount] = useState(false);
  const tabParam = sp.get("tab") as RegionTab | null;
  const [tab, setTabState] = useState<RegionTab>(tabParam && REGION_TABS.includes(tabParam) ? tabParam : "일정");
  const setTab = (t: RegionTab) => {
    setTabState(t);
    if (embedded) { document.querySelector(".pc-detail")?.scrollTo({ top: 0 }); return; }
    const u = new URL(location.href);
    if (t === "일정") u.searchParams.delete("tab"); else u.searchParams.set("tab", t);
    history.replaceState(history.state, "", u.toString());
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const on = () => {
      const m = !!loadAuth();
      setIsMember(m);
      if (m) setGuestPromptOpen(false);
    };
    on();
    window.addEventListener(AUTH_EVENT, on);
    return () => window.removeEventListener(AUTH_EVENT, on);
  }, []);

  useEffect(() => {
    if (!q) return;
    opened.current = editSnapshot(plan);
    setBoard(completeBoard((preview ? null : loadBoard(id, boardKey(id, q), plan)) ?? emptyBoard(id, q)));
  }, [q, id, plan, preview]);

  useEffect(() => {
    if (isMember !== false || plan || preview || !q || !board || !r) return;
    saveGuestScheduleDraft({
      id: `${id}-${q.startDate}-draft`,
      schemaVersion: 2,
      regionId: id,
      regionName: r.region.name,
      query: q,
      display: r.display,
      booked: { flight: false, hotel: false },
      createdAt: new Date().toISOString(),
      board,
      prefs: loadPrefs(id),
    });
  }, [isMember, plan, preview, id, q, board, r]);

  // 가입 안내는 일정 화면에 들어오자마자 띄우지 않는다(예약 버튼을 가림). 게스트가 '저장'을 누를 때만 연다.
  if (preview && snapshot === null) return <>
    <BackButton href="/" label="조건 선택" />
    <p role="status">이 탭의 추천 미리보기를 찾을 수 없어요. 기존 검색 결과는 변경되지 않았어요.</p>
  </>;
  if (!q || !board) return null;
  if (!r) return <p className="muted">일정을 만들 수 없는 지역이에요.</p>;

  const landmarks = tab === "일정" ? landmarkOverview(id, board) : [];
  const schedule = scheduleQuery(q, board.order);
  // 시간표와 같은 교통수단으로 구간 이동시간을 보여준다.
  const dayTransport = loadPrefs(id, plan).transport;
  const mainTheme = schedule.interests?.[0] ?? schedule.main;
  const subTheme = (schedule.interests ?? schedule.subs).find((theme) => theme !== mainTheme);
  const update = (b: Board) => {
    if (preview) return;
    setBoard(b);
    saveBoard(id, b, plan, opened.current);
    opened.current = editSnapshot(plan);
  };
  const setDay = (di: number, patch: Partial<Board["days"][number]>) => update({ ...board, days: board.days.map((d, i) => (i === di ? { ...d, ...patch } : d)) });
  const setCell = (di: number, slot: SlotKey, v: string | null, lock = true) => {
    const d = board.days[di];
    // 반나절 칸의 대표 장소만 바꾸고, 이어서 들르는 곳(more)은 그대로 둔다. 종일·특수 칸이 되면 함께 비운다.
    const keepMore = (slot === "오전" || slot === "오후" || slot === "야간") && v && !isSpecial(v) && !(byId(v) && isAllDay(byId(v)!))
      ? (d.cells[slot].more ?? []).filter((x) => x !== v) : [];
    const cells = { ...d.cells, [slot]: { v, lock, ...(keepMore.length ? { more: keepMore } : {}) } };
    // 종일 장소를 고르면 오전·오후를 함께 쓰고, 이어진 칸을 바꾸면 이어짐을 푼다
    const p = v ? byId(v) : undefined;
    const allDay = p && isAllDay(p);
    if (slot === "오전" && allDay && d.cells["오후"].lock && d.cells["오후"].v !== v) {
      setToast("오후에 고정한 일정이 있어요. 오후 고정을 먼저 풀어주세요.");
      setTimeout(() => setToast(""), 2500);
      return;
    }
    if (slot === "오전" && allDay) cells["오후"] = { v, lock, cont: true };
    if (slot === "오전" && !allDay && d.cells["오후"].cont) cells["오후"] = { v: null, lock: false };
    if (slot === "오후" && d.cells["오전"].v === d.cells["오후"].v && d.cells["오후"].cont) cells["오전"] = { v: null, lock: false };
    setDay(di, { cells });
  };
  /** 이어서 들르는 곳 하나 빼기(그 칸은 고정해 다시 추천해도 유지) */
  const removeStop = (di: number, slot: SlotKey, stop: string) => {
    const c = board.days[di].cells[slot];
    const more = (c.more ?? []).filter((x) => x !== stop);
    setDay(di, { cells: { ...board.days[di].cells, [slot]: { v: c.v, lock: true, ...(more.length ? { more } : {}) } } });
  };
  const reopt = () => {
    update(optimize(board, id, q));
    setToast("고정한 칸은 두고 나머지를 다시 짰어요");
    setTimeout(() => setToast(""), 2200);
  };
  /** 비 오는 날 플랜 B: 그날 날씨만 바꾸고 그날의 고정 안 한 칸만 다시 짠다. 다른 날은 그대로 둔다. */
  const swapWeather = (di: number, weather: DayWeather) => {
    const held = { ...board, days: board.days.map((d, i) => i === di ? { ...d, weather }
      : { ...d, cells: Object.fromEntries(Object.entries(d.cells).map(([k, c]) => [k, { ...c, lock: true }])) as typeof d.cells }) };
    const next = optimize(held, id, q);
    update({ ...board, days: board.days.map((d, i) => (i === di ? next.days[i] : d)) });
    const changed = (Object.keys(next.days[di].cells) as SlotKey[]).filter((k) => next.days[di].cells[k]?.v !== board.days[di].cells[k]?.v).length;
    setToast(weather === "비"
      ? changed ? `${di + 1}일차 ${changed}칸을 비 와도 괜찮은 곳 위주로 바꿨어요` : `${di + 1}일차는 바꿀 실외 일정이 없어요 · 고정한 칸은 그대로예요`
      : changed ? `${di + 1}일차를 맑은 날 기준으로 다시 짰어요` : `${di + 1}일차를 맑은 날로 되돌렸어요`);
    setTimeout(() => setToast(""), 2200);
  };
  const applyOrder = (patch: ScheduleOrder) => {
    update(optimize({ ...board, order: { ...board.order, ...patch } }, id, q));
  };
  const reset = () => update(optimize({ ...emptyBoard(id, q), order: board.order }, id, q));
  const comps = companionsOf(q);
  const dismissGuestPrompt = () => {
    try { sessionStorage.setItem(GUEST_PROMPTED_KEY, "1"); } catch {}
    setGuestPromptOpen(false);
  };
  const goTransplant = () => {
    const planToSave = {
      id: `${id}-${q.startDate}-${Date.now().toString(36)}`,
      schemaVersion: 2 as const,
      regionId: id,
      regionName: r.region.name,
      query: q,
      display: r.display,
      booked: { flight: false, hotel: false },
      createdAt: new Date().toISOString(),
      board,
      prefs: loadPrefs(id),
    };
    stageTransplantPlan(planToSave);
    try {
      sessionStorage.setItem(GUEST_PROMPTED_KEY, "1");
      sessionStorage.setItem(NEXT_KEY, `/r/${encodeURIComponent(id)}`);
    } catch {}
    setGuestPromptOpen(false);
    router.push("/account#transplant");
  };
  const saveDirectToAccount = async (booked: { flight: boolean; hotel: boolean } = { flight: false, hotel: false }) => {
    if (savingAccount) return;
    const newPlan = {
      id: `${id}-${q.startDate}-${Date.now().toString(36)}`,
      schemaVersion: 2 as const,
      regionId: id,
      regionName: r.region.name,
      query: q,
      display: r.display,
      booked,
      createdAt: new Date().toISOString(),
      board,
      prefs: loadPrefs(id),
    };
    if (!savePlan(newPlan)) {
      setToast("계정 확인 중이에요. 잠시 뒤 다시 눌러 주세요.");
      setTimeout(() => setToast(""), 2400);
      return;
    }
    setSavingAccount(true);
    track("save", id);
    await syncPlans();
    setSavingAccount(false);
    setToast("✓ 내 계정에 일정표를 저장했어요!");
    setTimeout(() => setToast(""), 2400);
    router.replace(`/r/${encodeURIComponent(id)}?plan=${encodeURIComponent(newPlan.id)}`);
  };
  const confirm = (goToSave = false) => {
    if (!preview || !snapshot) return;
    confirmQuestionPreview(snapshot);
    if (goToSave) {
      router.push(`/book/${encodeURIComponent(id)}`);
    } else {
      const search = tab === "일정" ? "" : `?tab=${encodeURIComponent(tab)}`;
      router.replace(`/r/${encodeURIComponent(id)}${search}`);
    }
  };

  return (
    <>
      {!embedded && <BackButton href={plan ? "/my-trips" : preview ? "/results?preview=1" : "/results"} label={plan ? "내 여행" : "추천 목록"} />}
      {HERO_PHOTOS[id] && (
        <figure className="region-photo-banner">
          <img src={HERO_PHOTOS[id].src} alt={`${r.region.name} 풍경`} decoding="async" />
          <figcaption className="region-photo-credit">
            <a href={HERO_PHOTOS[id].link} target="_blank" rel="noopener noreferrer">
              사진: {HERO_PHOTOS[id].credit} · {HERO_PHOTOS[id].license}
            </a>
          </figcaption>
        </figure>
      )}
      <div className="between" style={{ marginTop: 4 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 900 }}>{r.region.name}</h1>
          <p className="small muted">{r.region.country} · 동행 {comps.join(" · ")}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <span className="rank-score" style={{ fontSize: 26 }}>{Math.round(r.display)}</span><span className="small muted">점</span>
        </div>
      </div>
      <div className="region-quick-chips" aria-label="여행지 핵심 요약">
        {r.flightHours != null && <span className="region-quick-chip">✈ 편도 약 {r.flightHours}시간(거리 기준)</span>}
        {gatewayNote(r.region.id) && <span className="region-quick-chip">🚌 {gatewayNote(r.region.id)}</span>}
        {r.weather.judge !== "미확인" && <span className="region-quick-chip">☀ {r.weather.month}월 {r.weather.judge}</span>}
        <span className="region-quick-chip accent">
          💰 1인 예상 {r.stay.totalKrw != null ? `약 ${Math.round(r.stay.totalKrw / 10000).toLocaleString()}만원` : "실시간 확인"}
        </span>
      </div>
      {!preview && (() => {
        const cheaper = cheaperDates(PILOT_TWIN_OF[id] ?? id, q.startDate, q.endDate, localToday());
        if (!cheaper.length) return null;
        const md = (d: string) => fmtDate(d);
        return <div className="card-soft small" style={{ marginTop: 10 }} aria-label="더 싼 출발일">
          <b>✈ 출발일만 옮기면 항공이 더 싸요</b>
          {cheaper.map((c) => <div key={c.start}>같은 {tripDays(q.startDate, q.endDate) - 1}박 · <b>{md(c.start)} ~ {md(c.end)}</b> 1인 직항 왕복 약 {Math.round(c.krw / 10000).toLocaleString()}만원 <span className="muted">({Math.round(c.saveKrw / 10000).toLocaleString()}만원↓)</span></div>)}
          <p className="xs muted" style={{ marginTop: 4 }}>최근 수집한 직항 왕복 표본과 {cheaper[0].refBasis === "date" ? "내 날짜 표본" : "출발월 참고가"}을 비교했어요. 예약 시점 가격은 달라질 수 있어요.</p>
        </div>;
      })()}

      {!embedded && q.destination?.regionId === id && (() => {
        const warnings = directPickWarnings(r, q.totalBudgetKrw, q.maxFlightHours ?? null);
        return <details className="card-soft small" style={{ marginTop: 10 }} open={warnings.length > 0 && warnings.length <= 2}>
          <summary><b>직접 고른 여행지</b>{warnings.length ? ` · 확인할 점 ${warnings.length}가지` : ""}</summary>
          {warnings.length > 0 && <ul className="reason-list">{warnings.map((w) => <li key={w}>⚠ {w}</li>)}</ul>}
          <p className="xs muted">경고는 참고용이에요. 일정은 그대로 만들 수 있어요.{!plan && !preview && <> <Link href="/results">비슷한 다른 곳 보기</Link></>}</p>
        </details>;
      })()}
      {preview && <div className="card-soft stack" style={{ marginTop: 10 }}>
        <p className="small"><b>추천 미리보기</b> · 확정하기 전에도 둘러볼 수 있어요.</p>
        <div className="row-wrap"><button type="button" className="btn btn-sm" onClick={() => confirm()}>이 조건으로 확정</button></div>
      </div>}
      <TabBar tab={tab} onTab={setTab} />
      {tab === "예약" && <BookTab r={r} q={q} onConfirmDraft={preview ? () => confirm(true) : undefined} onGuestSave={isMember === false && !plan ? goTransplant : undefined} onSaveDirect={isMember === true && !plan && !preview ? (booked) => void saveDirectToAccount(booked) : undefined} onPatchQuery={!plan && !preview ? (patch) => saveQuery({ ...q, ...patch }) : undefined} savingDirect={savingAccount} />}
      {tab === "관광지" && <SightsTab r={r} />}
      {tab === "음식점" && <FoodTab r={r} />}
      {tab === "일정" && <>
      {landmarks.length > 0 && <section className="landmark-strip" aria-label="대표 명소">
        <div className="between" style={{ gap: 8 }}>
          <h2 className="xs bold" style={{ margin: 0, color: "var(--navy)" }}>📍 대표 명소 {landmarks.length}곳</h2>
          <button type="button" className="text-button xs" onClick={() => setTab("관광지")}>전체 보기 ›</button>
        </div>
        <ul className="landmark-chips" aria-label="대표 명소 목록">
          {landmarks.map((p) => (
            <li key={p.id} className={`landmark-chip${p.day === null ? " unscheduled" : ""}`}>
              <span>{p.name}</span>
              <span className="muted">{p.day !== null ? ` · ${p.day}일차` : " · 미포함"}</span>
            </li>
          ))}
        </ul>
      </section>}
      {isMember === false && !plan && !preview && (
        <div className="guest-unsaved-strip" role="status">
          <span>🔒 비회원 일정은 이 기기에 7일 임시 보관돼요</span>
          <button type="button" className="guest-unsaved-btn" onClick={() => setGuestPromptOpen(true)}>계정에 영구 저장 ›</button>
        </div>
      )}
      {isMember === true && !plan && !preview && (
        <div className="guest-unsaved-strip" role="status">
          <span>☁ 보고 계신 일정표를 내 계정에 바로 보관할 수 있어요</span>
          <button type="button" className="guest-unsaved-btn" disabled={savingAccount} onClick={() => void saveDirectToAccount()}>
            {savingAccount ? "계정에 저장 중…" : "내 계정에 저장 ›"}
          </button>
        </div>
      )}
      {!preview && <div className="itinerary-quick-bar" aria-label="일정 빠른 도구">
        <button type="button" className="quick-pill primary" onClick={reopt}><Icon name="sparkle" size={14} /> 다시 추천</button>
        <button type="button" className="quick-pill" onClick={reset}>처음부터</button>
        <button type="button" className="quick-pill" onClick={() => document.getElementById("trip-tools")?.scrollIntoView({ behavior: "smooth", block: "start" })}>📸 이미지·캘린더·N빵 ▾</button>
      </div>}
      {!preview ? <details className="card-soft itinerary-settings">
        <summary>
          <span>⚙ 맞춤 설정 · {coreInterests(schedule).join("+")} · {["", "여유", "보통", "알차게"][schedule.perDay]}{board.days.length > 1 ? ` · 귀국 ${board.order?.returnFlight ?? "13:30 기본"}` : ""}</span>
        </summary>
        <div className="stack" style={{ marginTop: 10, gap: 8 }}>
          {board.days.length > 1 && <div className="stack" style={{ gap: 4 }}>
            <label className="field"><span className="label">귀국 비행기 출발 시각 (현지)</span>
              <div className="row" style={{ gap: 8 }}>
                <input type="time" className="input" aria-label="귀국 비행기 출발 시각" value={board.order?.returnFlight ?? ""}
                  onChange={(e) => applyOrder({ returnFlight: e.target.value || undefined })} />
                {board.order?.returnFlight && <button type="button" className="btn" onClick={() => applyOrder({ returnFlight: undefined })}>지우기</button>}
              </div>
            </label>
            <p className="xs muted">{board.order?.returnFlight
              ? `마지막 날은 ${leaveTimeLabel(board.order)}에 숙소에서 공항으로 출발하도록 짰어요(비행 3시간 30분 전).`
              : "넣으면 마지막 날 일정을 비행 시각에 맞춰 채워요. 안 넣으면 13:30 공항 이동으로 잡아요."}</p>
          </div>}
          <label className="field"><span className="label">메인 테마</span>
            <select className="input" value={mainTheme} onChange={(e) => {
              const theme = e.target.value as Concept;
              applyOrder({ themes: [theme, subTheme === theme ? undefined : subTheme] });
            }}>{CONCEPTS.map((theme) => <option key={theme}>{theme}</option>)}</select>
          </label>
          <label className="field"><span className="label">서브 테마</span>
            <select className="input" value={subTheme ?? ""} onChange={(e) => applyOrder({ themes: [mainTheme, (e.target.value || undefined) as Concept | undefined] })}>
              <option value="">없음</option>{CONCEPTS.filter((theme) => theme !== mainTheme).map((theme) => <option key={theme}>{theme}</option>)}
            </select>
          </label>
          <label className="field"><span className="label">일정 강도</span>
            <select className="input" value={schedule.perDay} onChange={(e) => applyOrder({ perDay: Number(e.target.value) as 1 | 2 | 3 })}>
              <option value="1">여유롭게 · 오전만</option><option value="2">보통 · 오전+오후</option><option value="3">알차게 · 밤까지</option>
            </select>
          </label>
          <p className="xs muted">이 일정의 장소만 다시 정렬해요. 고정한 칸과 여행지 추천 순위는 그대로예요.</p>
        </div>
      </details> : <p className="small" style={{ marginTop: 8 }}>일정 테마 · {coreInterests(q).join(" + ")}</p>}
      <p className="xs muted" style={{ marginTop: 8 }}>{preview ? "일정을 수정하거나 저장하려면 이 조건을 확정해 주세요." : "일정 칸을 누르면 장소를 바꾸거나 고정할 수 있어요."}</p>

      {id==="HK"&&<MacauDayTrip/>}
      <nav className="day-jump" aria-label="일차 바로가기">
        {board.days.map((d, di) => (
          <button key={d.date} type="button" onClick={() => document.getElementById(`day-${di + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
            <b>{di + 1}일차</b><span>{fmtDate(d.date)}</span>
          </button>
        ))}
      </nav>

      <div className="stack" style={{ marginTop: 12 }}>
        {board.days.map((d, di) => {
          const daySlots = slotsForDay(d, schedule);
          return (
            <div key={d.date} id={`day-${di + 1}`} className="day-card">
              <div className="between" style={{ width: "100%" }}>
                <b>{di + 1}일차 <span className="muted small">· {fmtDate(d.date)}</span></b>
                {!preview && <span className="row" style={{ gap: 10 }}>
                  <button type="button" className="xs" style={{ background: "none", border: 0, padding: 0, color: "var(--navy)", fontWeight: 700, cursor: "pointer" }}
                    aria-label={d.weather === "비" ? `${di + 1}일차 맑은 날 일정으로` : `${di + 1}일차 비 오면 실내 위주로`}
                    onClick={() => swapWeather(di, d.weather === "비" ? "맑음" : "비")}>{d.weather === "비" ? "☀ 맑은 날로" : "☔ 비 오면?"}</button>
                  <a href={`/r/${id}/day/${di + 1}${plan ? `?plan=${plan}` : ""}`} className="xs" style={{ color: "var(--teal-dark)", fontWeight: 700 }}>시간표 <Icon name="next" size={12} /></a>
                </span>}
              </div>
              {!preview && <details className="day-options"><summary aria-label={`${di + 1}일차 하루 설정`}>하루 설정 <span className="xs muted">{d.condition} · {d.weather}</span></summary><div className="board-ctl">
                <select aria-label="컨디션" value={d.condition} onChange={(e) => setDay(di, { condition: e.target.value as Condition })}>
                  {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                </select>
                <select aria-label="날씨" value={d.weather} onChange={(e) => setDay(di, { weather: e.target.value as DayWeather })}>
                  {WEATHERS.map((w) => <option key={w}>{w}</option>)}
                </select>
                <select aria-label={`${di + 1}일차 음식 종류`} value={d.mealStyle ?? "any"} onChange={(e) => setDay(di, { mealStyle: e.target.value as MealStyle })}>
                  {MEAL_STYLES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
                <label className="small"><input type="checkbox" checked={d.dessert ?? false} onChange={(e) => setDay(di, { dessert: e.target.checked })} /> 디저트 추가</label>
              </div>
              <p className="xs muted">설정을 바꾼 뒤 일정 다시 추천을 누르면 선택하지 않은 칸에 반영돼요.</p></details>}
              <div className="v2-timeline">
                {daySlots.map((k, si) => {
                  const c = d.cells[k];
                  const kind = slotKind(k, c.v);
                  const p = c.v && !isSpecial(c.v) ? byId(c.v) : undefined;
                  const nextSlot = daySlots[si + 1];
                  const nextCell = nextSlot ? d.cells[nextSlot] : undefined;
                  // 시간표와 같은 기준: 관광지 사이 구간만, 직전 관광지(없으면 거점)에서 다음 관광지까지 legMinutes.
                  const visitSlot = (slot?: string) => slot === "오전" || slot === "오후" || slot === "야간";
                  const nextP = visitSlot(nextSlot) && nextCell?.v && !isSpecial(nextCell.v) && !nextCell.cont ? byId(nextCell.v) : undefined;
                  const prevVisit = nextP ? daySlots.slice(0, si + 1).reverse().find((slot) => visitSlot(slot) && d.cells[slot].v && !isSpecial(d.cells[slot].v)) : undefined;
                  // 식사 칸 바로 다음 관광은 시간표처럼 좌표 있는 식당에서 이어서 간다.
                  const mealHere = (k === "점심" || k === "저녁") && p?.lat != null && p.lon != null ? p : undefined;
                  const prevStop: Stop = mealHere ?? ((prevVisit && byId(cellStops(d.cells[prevVisit]).at(-1) ?? d.cells[prevVisit].v!)) || "base");
                  const nextLeg = nextP ? legMinutes(prevStop, nextP, dayTransport, id) : undefined;
                  const isLast = si === daySlots.length - 1;
                  const label = !c.v && (k === "야간" || k === "디저트") ? "추천 후보 보강 필요 · 직접 선택 가능" : cellLabel(c.v);
                  return (
                    <div key={k} className="tl-slot-row">
                      <div className="tl-rail" aria-hidden="true">
                        <span className={`tl-dot ${kind}`} />
                        {!isLast && <span className="tl-line" />}
                      </div>
                      <div className={`v2-slot-wrap${isLast ? " last" : ""}`}>
                        <BoardCell
                          k={k}
                          p={p}
                          cont={!!c.cont}
                          locked={!!c.lock}
                          special={isSpecial(c.v)}
                          label={label}
                          why={p && !c.cont ? whyLine(p, schedule, d) : null}
                          cls={`board-cell v2-slot slot-${kind} ${c.lock ? "locked" : ""}`}
                          onClick={preview ? undefined : () => setPick({ di, slot: k })}
                        />
                        {p && !c.cont && isTicketPlace(p) && (
                          <div style={{ marginTop: 4, display: "flex", justifyContent: "flex-end" }}>
                            <a
                              href={klookSearchUrl(`${r.region.searchName} ${p.en || p.name}`)}
                              target="_blank"
                              rel="noopener noreferrer sponsored"
                              data-usage-outbound="outbound"
                              className="xs"
                              style={{ color: "var(--navy)", fontWeight: 700, textDecoration: "none", padding: "2px 8px", borderRadius: 999, background: "var(--soft)" }}
                              onClick={(e) => { e.stopPropagation(); track("tour", id); }}
                            >
                              🎟 입장권·투어 보기 (클룩) ›
                            </a>
                          </div>
                        )}
                        {!c.cont && cellStops(c).slice(1).map((sid, mi, rest) => {
                          const sp = byId(sid);
                          if (!sp) return null;
                          const from = byId(mi === 0 ? c.v! : rest[mi - 1]);
                          const leg = from ? legMinutes(from, sp, dayTransport, id) : undefined;
                          return (
                            <div key={sid} className="tl-extra-stop">
                              {leg && <div className="tl-move-row"><span className="tl-move-pill">이동 약 {leg.minutes}분{leg.estimated ? " · 좌표 미확인" : ""}</span></div>}
                              <div className="tl-extra-card">
                                <span className="slot-pill">{k}</span>
                                <b className="tl-extra-name">{sp.name}</b>
                                <span className="xs muted">머무는 시간 약 {stayMinutes(sp, false)}분</span>
                                {!preview && <button type="button" className="xs tl-extra-remove" aria-label={`${di + 1}일차 ${k} ${sp.name} 빼기`} onClick={() => removeStop(di, k, sid)}>빼기</button>}
                              </div>
                            </div>
                          );
                        })}
                        {!isLast && nextP && (
                          <div className="tl-move-row">
                            <span className="tl-move-pill">이동 약 {nextLeg!.minutes}분{nextLeg!.estimated ? " · 좌표 미확인" : ""}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="xs faint" style={{ marginTop: 8 }}>사진: 위키미디어 공용(작가·라이선스는 관광지 탭 &gt; 상세 보기). 사진 없는 곳은 색 블록으로 보여요.</p>
      {!preview && <TripTools regionId={id} regionName={r.region.name} board={board} query={schedule} prefs={loadPrefs(id, plan)} weather={r.weather} storageKey={plan ?? board.key} />}
      </>}

      {tab !== "예약" && !plan && (
        <div className="sticky-conversion-bar">
          <div className="sticky-conv-copy">
            <span className="sticky-conv-meta">
              {fmtDate(q.startDate)}~{fmtDate(q.endDate)} ({tripDays(q.startDate, q.endDate) - 1}박) · {q.adults + q.children.length}명
            </span>
            <b className="sticky-conv-price">
              1인 {r.stay.totalKrw != null ? `약 ${Math.round(r.stay.totalKrw / 10000).toLocaleString()}만원` : "실시간 확인"}
            </b>
          </div>
          <button type="button" className="btn btn-lime btn-sm sticky-conv-btn" onClick={() => setTab("예약")}>
            예약 보기 <Icon name="next" size={14} />
          </button>
        </div>
      )}

      {pick && (
        <PickSheet
          regionId={id}
          board={board}
          di={pick.di}
          slot={pick.slot}
          q={schedule}
          onClose={() => setPick(null)}
          onMealStyle={(mealStyle) => setDay(pick.di, { mealStyle })}
          onPick={(v, lock) => {
            setCell(pick.di, pick.slot, v, lock);
            setPick(null);
          }}
          onToggleLock={() => {
            const c = board.days[pick.di].cells[pick.slot];
            const cells = { ...board.days[pick.di].cells, [pick.slot]: { ...c, lock: !c.lock } };
            if ((pick.slot === "오전" || pick.slot === "오후") && cells["오후"].cont && cells["오전"].v === cells["오후"].v) {
              cells["오전"] = { ...cells["오전"], lock: !c.lock };
              cells["오후"] = { ...cells["오후"], lock: !c.lock };
            }
            setDay(pick.di, { cells });
            setPick(null);
          }}
        />
      )}
      {guestPromptOpen && isMember === false && !plan && !preview && (
        <div className="center-modal-back" onClick={dismissGuestPrompt}>
          <div className="center-modal guest-transplant-modal" role="dialog" aria-modal="true" aria-labelledby="guest-prompt-title" onClick={(e) => e.stopPropagation()}>
            <div className="between">
              <span className="step-badge">🔒 게스트 일정 보관 안내</span>
              <button type="button" className="icon-btn" aria-label="안내 닫기" onClick={dismissGuestPrompt}>×</button>
            </div>
            <h3 id="guest-prompt-title" style={{ fontSize: 19, fontWeight: 900, lineHeight: 1.35 }}>
              방금 만든 {r.region.name} 일정표,<br />계정에 저장해 둘까요?
            </h3>
            <p className="small muted" style={{ lineHeight: 1.6 }}>
              게스트(비회원) 일정은 이 기기·브라우저에만 7일 동안 남고, 다른 기기에서는 볼 수 없어요. 지금 간편 회원가입·로그인하시면 보고 계신 <b>{r.region.name} {tripDays(q.startDate, q.endDate) - 1}박 {tripDays(q.startDate, q.endDate)}일 일정표</b>를 내 계정에 그대로 이식해 드려요.
            </p>
            <div className="center-modal-foot" style={{ marginTop: 4 }}>
              <button type="button" className="btn btn-lime btn-lg btn-block" onClick={goTransplant}>
                간편 가입하고 이 일정표 그대로 저장 →
              </button>
              <button type="button" className="btn btn-ghost btn-block small muted" onClick={dismissGuestPrompt}>
                계정 없이 계속 볼게요
              </button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function PickSheet({ regionId, board, di, slot, q, onClose, onPick, onToggleLock, onMealStyle }: {
  regionId: string; board: Board; di: number; slot: SlotKey;
  q: NonNullable<ReturnType<typeof useFlowQuery>>;
  onClose: () => void; onPick: (v: string | null, lock: boolean) => void;
  onToggleLock: () => void; onMealStyle: (style: MealStyle) => void;
}) {
  const d = board.days[di];
  const cur = d.cells[slot];
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(8);
  const dialogRef = useRef<HTMLDivElement>(null);
  const meal = slot === "점심" || slot === "저녁" || slot === "디저트";
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    return () => { document.body.style.overflow = overflow; previous?.focus(); };
  }, []);
  const list = candidates(regionId, slot, q, d).filter((x) => !query || [x.p.name, x.p.en, x.p.dining?.cuisine ?? "", x.p.tags.join(" ")].join(" ").toLowerCase().includes(query.toLowerCase()));
  return <div className="sheet-back" onClick={onClose}>
    <div ref={dialogRef} className="sheet choice-sheet" role="dialog" aria-modal="true" aria-label={`${di + 1}일차 ${slot} 바꾸기`} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      if (e.key !== "Tab") return;
      const controls = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href], summary") ?? []).filter((el) => el.getClientRects().length > 0);
      const first = controls[0], last = controls.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }}>
      <div className="between"><div><h2 className="choice-title">{meal ? slot === "디저트" ? "카페·디저트 고르기" : "어디서 먹을까요?" : "어디를 가볼까요?"}</h2><p className="xs muted">{di + 1}일차 · {slot}</p></div><button type="button" className="icon-btn" aria-label="닫기" onClick={onClose}>×</button></div>
      <input className="input choice-search" aria-label="후보 이름 또는 태그 검색" placeholder={meal ? "식당 이름이나 음식 검색" : "장소 이름 검색"} value={query} onChange={(e) => { setQuery(e.target.value); setShown(8); }} />
      {meal && slot !== "디저트" && <div className="choice-filters" aria-label="음식 종류 필터">{MEAL_STYLES.map((style) => <button type="button" key={style.value} className={`toggle-chip ${(d.mealStyle ?? "any") === style.value ? "on" : ""}`} aria-pressed={(d.mealStyle ?? "any") === style.value} onClick={() => { onMealStyle(style.value); setShown(8); }}>{style.value === "any" ? "전체" : style.label}</button>)}</div>}
      <div className="choice-meta"><span className="xs muted">후보 {list.length}곳{meal ? " · 동선 주변부터" : " · 테마·강도·날짜·동선 기준"}</span><button type="button" className="text-button xs" onClick={() => onPick(meal ? "meal" : REST, true)}>{meal ? "식당은 나중에" : "숙소 휴식"}</button></div>
      <div className="sheet-list choice-list">
        {list.length === 0 && <div className="choice-empty"><b>{meal ? "이 종류의 후보가 아직 부족해요" : "조건에 맞는 후보가 없어요"}</b><p className="small muted">{meal ? "전체를 선택해 다른 식당을 보거나, 나중에 정할 수 있어요." : "검색어를 줄이거나 휴식 시간으로 남겨보세요."}</p></div>}
        {list.slice(0, shown).map(({ p, e, allDay, distance }) => {
          const selected = cur.v === p.id;
          const location = meal ? distance?.km == null ? "위치 확인 필요" : `${distance.from} 기준 직선 약 ${distance.km < 1 ? Math.round(distance.km * 1000) + "m" : distance.km.toFixed(1) + "km"}` : `${hasCheckedPoint(p) ? `거점에서 이동 약 ${travelMin(p)}분` : "좌표 미확인 · 이동시간 참고"} · ${isNearbyCourse(p) ? "근교 코스 · 종일" : allDay ? "종일" : p.tags.slice(0, 2).join("·")}`;
          return <ChoiceItem key={p.id} p={p} className={`choice-card ${selected ? "selected" : ""}`}>{(img) => <>
            <button type="button" className="choice-main" disabled={!!e.blockedBy} onClick={() => onPick(p.id, true)}><PlaceThumb p={p} img={img} size={60} /><span className="choice-copy"><b>{p.name}</b>{meal && p.dining?.mapRecord && <span><DiningStatusBadge place={p} /></span>}{p.wikiBoost && <span className="xs" style={{ color: "var(--teal, #0f8b8d)", fontWeight: 700 }}>🔥 위키 조회수 상위</span>}<span className="small muted">{meal ? p.dining?.cuisine ?? (slot === "디저트" ? "카페·디저트" : "식당") : [e.label, whyLine(p, q, d)].filter(Boolean).join(" · ")}</span><span className="xs muted">{location}</span></span><span className="choice-select">{selected ? "선택됨" : "선택"}</span></button>
            <details className="choice-detail"><summary>정보·출처</summary><div className="xs muted">
              {meal && e.parts.filter(part => /가격대|고가/.test(part)).map(part => <p key={part}>{part}</p>)}
              {meal && p.dining?.mapRecord ? <DiningMapDetails place={p} /> : <>
                {p.dining?.address && <p>{p.dining.address}</p>}
                <p>{meal ? "영업시간·가격·아기의자·키즈메뉴는 방문 전에 확인해 주세요." : e.parts.join(" · ") || "이동·체류시간과 적합도는 참고용이에요."}</p>
                {isMapOnlyDining(p) ? <><p>지도 등록 식당 · 조회 {p.dining!.checkedAt}. Overture Maps에 영업 중으로 등록된 곳이고 맛·평판 근거는 없어요.</p><a href={p.dining!.sourceUrl!} target="_blank" rel="noopener noreferrer">Overture Maps 출처</a></> : p.dining?.sourceUrl ? <><p>가이드 등록 자료 · 조회 {p.dining.checkedAt}. 음식 종류는 설명에 따른 분류예요.</p><a href={p.dining.sourceUrl} target="_blank" rel="noopener noreferrer">{p.dining.source} 원문</a><span> · CC BY-SA 4.0</span></> : <p>기존 후보 자료 · 현장 정보 확인 필요</p>}
                <ThumbCredit img={img} />
              </>}
            </div></details>
          </>}</ChoiceItem>;
        })}
        {shown < list.length && <button type="button" className="btn btn-block" onClick={() => setShown((n) => n + 8)}>후보 더 보기 ({list.length - shown}곳)</button>}
      </div>
      <div className="choice-footer"><button type="button" className="text-button xs" onClick={onToggleLock}>{cur.lock ? "선택 고정 풀기" : "현재 일정 고정"}</button>{meal && <a className="xs muted" href="/dining/catalog.json" target="_blank" rel="noopener noreferrer">자료: Wikivoyage · CC BY-SA 4.0</a>}</div>
    </div>
  </div>;
}

/** 일정판 한 칸: 타임라인 옆 정사각 썸네일(64x64) + 슬롯 태그 + 장소명/특징을 한눈에 보여 준다 */
function BoardCell({ k, p, cont, locked, special, label, why, cls, onClick }: {
  k: string;
  why?: string | null;
  p?: PlaceV1;
  cont?: boolean;
  locked?: boolean;
  special?: boolean;
  label: string;
  cls: string;
  onClick?: () => void;
}) {
  const ref = useThumbRef();
  const img = usePlaceImage(p ?? NO_PLACE, ref);
  if (!p) {
    return (
      <button type="button" className={`${cls} is-empty`} disabled={!onClick} onClick={onClick}>
        <span className="v2-slot-copy">
          <span className="v2-slot-top">
            <span className="slot-pill">{k}</span>
            {locked && <span className="lock-badge"><Icon name="lock" size={12} />고정</span>}
            {onClick && <span className="v2-slot-swap">변경 ›</span>}
          </span>
          <span className={`v2-slot-title${special ? " muted" : ""}`}>{cont ? `${label} · 계속` : label}</span>
        </span>
      </button>
    );
  }
  return (
    <button ref={ref as unknown as React.RefObject<HTMLButtonElement>} type="button" className={`${cls} has-thumb`} disabled={!onClick} onClick={onClick}>
      <PlaceThumb p={p} img={img} size={64} />
      <span className="v2-slot-copy">
        <span className="v2-slot-top">
          <span className="slot-pill">{k}</span>
          {locked && <span className="lock-badge"><Icon name="lock" size={12} />고정</span>}
          {onClick && <span className="v2-slot-swap">교체 ›</span>}
        </span>
        <b className={`v2-slot-title${cont ? " muted" : ""}`}>{cont ? `${label} · 계속` : label}</b>
        {!cont && (
          why
            ? <span className="xs v2-slot-tags">{why}</span>
            : p.dining?.cuisine
            ? <span className="xs muted">{p.dining.cuisine}</span>
            : p.tags.length > 0
              ? <span className="xs v2-slot-tags">{p.tags.slice(0, 2).map((t) => `#${t}`).join(" ")}</span>
              : null
        )}
      </span>
    </button>
  );
}
const NO_PLACE = { id: "", region: "", name: "", en: "", concepts: [], tags: [], travel: "", penalty: 0, grade: null } as PlaceV1;

/** 일정 고르기 카드 한 장: 썸네일 조회용 ref를 잡아 둔다 */
function ChoiceItem({ p, className, children }: { p: PlaceV1; className: string; children: (img: ReturnType<typeof usePlaceImage>) => React.ReactNode }) {
  const ref = useThumbRef();
  const img = usePlaceImage(p, ref);
  return <article ref={ref} className={className}>{children(img)}</article>;
}

/** PC(넓은 화면) 추천 결과의 오른쪽 상세 칸 */
export function RegionBoard({ id }: { id: string }) {
  return <Suspense><PlaceBoundary region={id}><BoardInner key={id} regionId={id} /></PlaceBoundary></Suspense>;
}

export default function BoardPage() {
  return (
    <main className="container page" style={{ maxWidth: 560 }}>
      <Suspense>
        <PlaceBoundary><BoardInner /></PlaceBoundary>
      </Suspense>
    </main>
  );
}
