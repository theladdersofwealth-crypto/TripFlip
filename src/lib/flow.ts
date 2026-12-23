// 추천 흐름(조건 → 결과 → 일정 → 예약 → 내 여행) 상태. 이 기기 localStorage에만 저장한다.
"use client";
import { useEffect, useState } from "react";
import type { RegionQuery } from "@/services/regionScore";
import { CURRENT_BOARD_REVISION, optimize, repairDaytimeNightVisits, type Board } from "@/services/planner";
import { normalizeParty } from "@/lib/travelParty";
import { QUESTIONS, recommendationDefaults, selectedQuestions, questionIndex, defaultLabels, type Question } from "@/lib/questionFlow";
import { addCalendarDays, calendarDays, travelDateError } from "@/lib/travelDates";
import { normalizeDestination, withoutSearchFields } from "@/lib/destinationSearch";

export type Transport = "택시·그랩" | "대중교통" | "렌터카" | "도보";
export const TRANSPORTS: Transport[] = ["택시·그랩", "대중교통", "렌터카", "도보"];

export interface DayPrefs {
  familyTimes?: Partial<Record<"lunch" | "dinner" | "napStart" | "napEnd", string>>;
  wake: string; // HH:MM
  breakfast: string; // HH:MM
  breakfastMin: number;
  transport: Transport;
  breakfastEnabled?: boolean;
}

export interface SavedPlan {
  syncRevision?: number;
  copyOf?: string;
  updatedAt?: string;
  id: string;
  regionId: string;
  regionName: string;
  query: RegionQuery;
  display: number;
  booked: { flight: boolean; hotel: boolean };
  createdAt: string;
  schemaVersion?: 2;
  board?: Board;
  prefs?: DayPrefs;
  flightPreference?: "any" | "lowcost" | "fullservice";
}

export const DEFAULT_PREFS: DayPrefs = { wake: "07:30", breakfast: "08:00", breakfastMin: 45, transport: "택시·그랩", breakfastEnabled: true };

export const DEFAULT_QUERY: RegionQuery = {
  startDate: "2026-12-20",
  endDate: "2026-12-23",
  adults: 2,
  children: [],
  elders: false,
  pet: false,
  main: "관광",
  subs: ["휴양"],
  perDay: 2,
  price: "상관없음",
  stay: "표준형",
  maxFlightHours: 8,
};

const K = { query: "tripflip.flow.query", homeDraft: "tripflip.flow.home-draft", prefs: "tripflip.flow.prefs", plans: "tripflip.flow.plans", boards: "tripflip.flow.boards" };

// 브라우저 저장이 실패한 값은 이 탭 메모리에 들고 있다가 읽을 때 우선 사용한다.
// (저장 실패 후 예전 저장값·기본값으로 조용히 되돌아가는 문제 방지. 새로고침하면 사라진다.)
const mem = new Map<string, unknown>();
export const STORAGE_FAIL_EVENT = "tripflip:storage-fail";
export const GUEST_TAB_KEY = "tripflip:guest-tab-active";
export const GUEST_PROMPTED_KEY = "tripflip:guest-schedule-prompted";
export const GUEST_LIVE_DRAFT_KEY = "tripflip:guest-live-draft";
export const TRANSPLANT_KEY = "tripflip:transplant-plan";
let liveDraftMemory: SavedPlan | null = null;
let transplantMemory: SavedPlan | null = null;

/** 테스트용: 메모리 대체 저장 비우기 */
export const resetStorageFallback = () => {
  mem.clear();
  previewMemory = null;
  liveDraftMemory = null;
  transplantMemory = null;
};

const hasSession = () => typeof document !== "undefined" && typeof sessionStorage !== "undefined";

function removeKey(key: string) {
  mem.delete(key);
  try {
    if (typeof localStorage !== "undefined") {
      if (typeof localStorage.removeItem === "function") localStorage.removeItem(key);
      else localStorage.setItem(key, "");
    }
  } catch {}
}

function removeSessionKey(key: string) {
  mem.delete(`ss:${key}`);
  try {
    if (hasSession() && typeof sessionStorage.removeItem === "function") {
      sessionStorage.removeItem(key);
    }
  } catch {}
}

function read<T>(key: string, fallback: T): T {
  if (mem.has(key)) return mem.get(key) as T;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, v: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    mem.delete(key);
    return true;
  } catch {
    mem.set(key, JSON.parse(JSON.stringify(v)));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(STORAGE_FAIL_EVENT));
    return false;
  }
}

/** 검색 조건·임시 일정판은 폰(localStorage)에 영구 저장하지 않고 현재 탭 세션(sessionStorage)에만 둔다.
 *  (sessionStorage가 없는 Node 단위 테스트 환경에서만 기존 localStorage 목을 사용한다) */
function readFlow<T>(key: string, fallback: T): T {
  if (!hasSession()) return read(key, fallback);
  const memKey = `ss:${key}`;
  if (mem.has(memKey)) return mem.get(memKey) as T;
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeFlow(key: string, v: unknown): boolean {
  if (!hasSession()) return write(key, v);
  const memKey = `ss:${key}`;
  try {
    sessionStorage.setItem(key, JSON.stringify(v));
    mem.delete(memKey);
    return true;
  } catch {
    mem.set(memKey, JSON.parse(JSON.stringify(v)));
    if (typeof window !== "undefined") window.dispatchEvent(new Event(STORAGE_FAIL_EVENT));
    return false;
  }
}

/** 이전 버전에서 폰 localStorage에 남겼던 검색 조건·초안·임시 일정·비회원 기록을 즉시 삭제한다 */
export function purgeLegacyPhoneStorage() {
  if (!hasSession()) return;
  migrateLegacyTrips(); // 첫 MVP 여행은 지우기 전에 계정의 내 여행으로 옮긴다
  for (const k of [K.query, K.homeDraft, CONFIRMED_DEFAULTS, K.prefs, K.boards, K.plans, GUEST_PLANS_KEY, "tripflip:v1", "tripflip:transplant-plan-backup"]) {
    removeKey(k);
  }
}

/** 저장값의 목적지 직접 선택 값은 형식이 맞을 때만 남긴다(이전 형식에는 없음). */
const withDestination = (q: RegionQuery): RegionQuery => {
  const destination = normalizeDestination(q.destination);
  const rest = withoutSearchFields(q) as RegionQuery;
  return destination ? { ...rest, destination } : rest;
};

const queryShape = (q: RegionQuery | null | undefined): q is RegionQuery =>
  !!q && typeof q.startDate === "string" && typeof q.endDate === "string" && Array.isArray(q.children) && Array.isArray(q.subs);

function committedQuery(): RegionQuery | null {
  purgeLegacyPhoneStorage();
  const raw = readFlow<RegionQuery | null>(K.query, null);
  return queryShape(raw) && !travelDateError(raw) ? normalizeParty(withDestination({ ...DEFAULT_QUERY, ...raw })) : null;
}
export const loadQuery = (): RegionQuery => committedQuery() ?? normalizeParty(DEFAULT_QUERY);
export const QUERY_EVENT = "tripflip:query-changed";
export const saveQuery = (q: RegionQuery) => {
  purgeLegacyPhoneStorage();
  const ok = writeFlow(K.query, q);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(QUERY_EVENT));
  return ok;
};

export type HomeProgress = { open: number | null; question: number; done: boolean[]; choice: number | null; slide?: number; answered?: Question[]; prefilled?: Question[] };
type HomeDraft = { q: RegionQuery; progress: HomeProgress; base: string };

// 홈에서 아직 추천에 적용하지 않은 편집은 기존 결과·일정과 별도. 다른 화면에서 조건을
// 바꿨으면(공유 조건 적용, 예약 저장 등) 예전 홈 초안으로 새 조건을 덮지 않는다.
export function loadHomeDraft(): { q: RegionQuery; progress: HomeProgress | null; hasSearch: boolean } {
  purgeLegacyPhoneStorage();
  const committed = committedQuery();
  const draft = readFlow<HomeDraft | null>(K.homeDraft, null);
  if (draft?.base === JSON.stringify(committed) && queryShape(draft.q)) {
    return { q: normalizeParty(draft.q), progress: draft.progress, hasSearch: !!committed };
  }
  return { q: committed ?? normalizeParty(DEFAULT_QUERY), progress: null, hasSearch: !!committed };
}
export function saveHomeDraft(q: RegionQuery, progress: HomeProgress) {
  purgeLegacyPhoneStorage();
  writeFlow(K.homeDraft, { q, progress, base: JSON.stringify(committedQuery()) });
}
// Preview is tab-local; it never writes the confirmed search or boards.
const PREVIEW_KEY = "tripflip.flow.question-preview";
const CONFIRMED_DEFAULTS = "tripflip.flow.confirmed-defaults";
type QuestionPreview = { q: RegionQuery; progress: HomeProgress; defaults: string[] };
let previewMemory: QuestionPreview | null = null;
export function makeQuestionDraft(resume = false) {
  const snapshot = resume ? loadQuestionPreview() : null;
  // prefilled: 지난 검색에서 가져온 값(이번에 사용자가 직접 고르지 않음). 화면에서 '내가 고른 값'과 구분해 보여준다.
  if (snapshot) return { q:snapshot.q, slide:questionIndex(snapshot.progress.slide), answered:selectedQuestions(snapshot.progress.answered), prefilled:selectedQuestions(snapshot.progress.prefilled) };
  const saved = loadHomeDraft();
  const p = saved.progress;
  if (p && typeof p.slide === "number" && Array.isArray(p.answered)) {
    return { q: saved.q, slide: questionIndex(p.slide), answered: selectedQuestions(p.answered), prefilled: selectedQuestions(p.prefilled) };
  }
  if (!saved.hasSearch && !p) return { q: recommendationDefaults(saved.q), slide:0, answered:[] as Question[], prefilled:[] as Question[] };
  const legacySlide = p?.open === 0 ? p.question : p?.open === 1 ? 4+p.question : p?.open === 2 ? 6+p.question : p?.choice === 2 ? 7 : p?.choice === 1 ? 6 : p?.choice === 0 ? 4 : 0;
  const base = DEFAULT_QUERY, q = saved.q;
  const changed = (a:unknown,b:unknown) => JSON.stringify(a)!==JSON.stringify(b);
  const answered = saved.hasSearch ? [...QUESTIONS] : selectedQuestions([
    ...(changed([q.members,q.adults,q.children,q.elders],[base.members,base.adults,base.children,base.elders])?["who"]:[]),
    ...(changed([q.startDate,q.endDate,q.dateWindow],[base.startDate,base.endDate,base.dateWindow])?["when"]:[]),
    ...(q.preferredAreas?.length?["area"]:[]),
    ...(changed([q.main,q.subs,q.interests],[base.main,base.subs,base.interests])?["vibe"]:[]),
    ...(q.maxFlightHours!==base.maxFlightHours||p?.done?.[1]||p?.open===1&&p.question>0?["flight"]:[]),...(q.perDay!==base.perDay?["intensity"]:[]),
    ...(q.totalBudgetKrw!=null?["budget"]:[]),...(q.stay!==base.stay?["stay"]:[]),...(q.price!==base.price?["price"]:[]),
    ...(q.roomCount!=null?["rooms"]:[]),...(q.pet?["pet"]:[]),
  ]);
  return { q: !answered.includes("flight") ? {...q,maxFlightHours:5} : q, slide:questionIndex(legacySlide), answered, prefilled: saved.hasSearch ? answered : [] as Question[] };
}
export function saveQuestionPreview(q: RegionQuery, progress: HomeProgress) {
  const current=normalizeParty(q);
  const snapshot: QuestionPreview={q:current,progress,defaults:defaultLabels(current,selectedQuestions(progress.answered))};
  try { sessionStorage.setItem(PREVIEW_KEY,JSON.stringify(snapshot)); previewMemory=null; }
  catch { previewMemory=snapshot; }
  saveHomeDraft(q,progress);
  return snapshot;
}
export function loadQuestionPreview(): QuestionPreview | null {
  let snapshot: QuestionPreview | null=previewMemory;
  if(!snapshot) { try { const raw=sessionStorage.getItem(PREVIEW_KEY); snapshot=raw?JSON.parse(raw):null; } catch {} }
  if (!snapshot || !queryShape(snapshot.q) || travelDateError(snapshot.q) || !Array.isArray(snapshot.progress?.answered)) return null;
  const normalizedQ = normalizeParty(snapshot.q);
  return {...snapshot,q:normalizedQ,defaults:defaultLabels(normalizedQ,selectedQuestions(snapshot.progress.answered))};
}
export function confirmQuestionPreview(snapshot: QuestionPreview) {
  saveQuery(snapshot.q);
  saveHomeDraft(snapshot.q,snapshot.progress);
  writeFlow(CONFIRMED_DEFAULTS,{base:JSON.stringify(committedQuery()),defaults:snapshot.defaults});
}
export function saveResultThemes(q: RegionQuery, defaults: string[]) {
  saveQuery(q);
  writeFlow(CONFIRMED_DEFAULTS,{base:JSON.stringify(committedQuery()),defaults});
}
export function confirmedDefaultLabels(q: RegionQuery): string[] {
  const record=readFlow<{base:string;defaults:string[]}|null>(CONFIRMED_DEFAULTS,null);
  return record?.base===JSON.stringify(q) && Array.isArray(record.defaults) ? record.defaults : [];
}
export const loadPrefs = (regionId: string, planId?: string | null) => ({ ...DEFAULT_PREFS, ...((planId ? loadPlans().find((p) => p.id === planId)?.prefs : undefined) ?? readFlow<Record<string, DayPrefs>>(K.prefs, {})[regionId]) });
// Keep the version that the editor actually opened, even if background sync
// refreshes the account cache while the user is looking at the old board.
export function editSnapshot(planId?: string | null) {
  if (!planId) return undefined;
  return loadPlans().find(p => p.id === planId);
}

function saveEdit(id: string, field: "board" | "prefs", value: Board | DayPrefs, opened?: SavedPlan) {
  const current = editSnapshot(id);
  const base = opened?.id === id ? opened : current;
  if (!base) return false;
  const changedElsewhere = !current || JSON.stringify(current[field]) !== JSON.stringify(base[field]);
  const plan = changedElsewhere ? base : current;
  return savePlan({ ...plan, [field]: value, updatedAt: new Date().toISOString() });
}

export function savePrefs(regionId: string, p: DayPrefs, planId?: string | null, opened?: SavedPlan) {
  if (planId) return saveEdit(planId, "prefs", p, opened);
  return writeFlow(K.prefs, { ...readFlow<Record<string, DayPrefs>>(K.prefs, {}), [regionId]: p });
}
/** 일정판(일자별 4칸)은 권역별로 저장. 조건이 바뀌면 key가 달라져 새로 만든다 */
export const loadBoard = (regionId: string, key: string, planId?: string | null) => {
  const saved = planId ? loadPlans().find((p) => p.id === planId)?.board : undefined;
  const b = saved ?? readFlow<Record<string, Board>>(K.boards, {})[regionId];
  if (!b || typeof b.key !== "string") return null;
  // V2의 짧은 키를 사용하던 저장본도 동일한 조건·날짜일 때 고정 칸을 보존한다.
  const prefix = `v3|${regionId}|`;
  if (!key.startsWith(prefix)) return b.key === key ? b : null;
  try {
    const q = JSON.parse(key.slice(prefix.length)) as RegionQuery;
    if (!q || !Array.isArray(q.children) || !Array.isArray(q.subs) || travelDateError(q)) return b.key === key ? b : null;
    if (b.key === key) {
      if (!Array.isArray(b.days)) return b;
      // Refresh stale automatic drafts, not explicitly saved trips. optimize keeps locked stops.
      return !planId && b.revision !== CURRENT_BOARD_REVISION
        ? optimize(b, regionId, q) : repairDaytimeNightVisits(b, regionId, q);
    }
    const sameDays = Array.isArray(b.days) && b.days.length === calendarDays(q.startDate, q.endDate)
      && b.days.every((day, i) => day.date === addCalendarDays(q.startDate, i));
    // A theme-only change refreshes the suggestions without discarding manual locks or editing saved trips.
    if (sameDays && b.key.startsWith(prefix)) {
      const rawPrev = JSON.parse(b.key.slice(prefix.length)) as RegionQuery;
      if (queryShape(rawPrev)) {
        const previous = normalizeParty(rawPrev);
        if (JSON.stringify(previous) === JSON.stringify(normalizeParty(q))) return repairDaytimeNightVisits({ ...b, key }, regionId, q);
        const nonTheme = ({ main, subs, interests, ...rest }: RegionQuery) =>
          Object.entries(rest).sort(([a], [b]) => a.localeCompare(b));
        if (!planId && JSON.stringify(nonTheme(previous)) === JSON.stringify(nonTheme(normalizeParty(q)))) {
          return optimize({ ...b, key, order: b.order ? { perDay: b.order.perDay } : undefined }, regionId, q);
        }
      }
    }
    const companions = q.companions?.length ? q.companions : [
      q.adults === 1 && !q.children.length ? "혼자" : "부부",
      ...(q.elders ? ["부모님"] : []),
      ...(q.children.some((c) => c.band === "영아") ? ["영유아"] : []),
      ...(q.children.some((c) => c.band === "유아" || c.band === "초등") ? ["아이"] : []),
      ...(q.children.some((c) => c.band === "중고등") ? ["10대"] : []),
    ];
    const legacyKey = [regionId, q.startDate, q.endDate, companions.join(","), q.main, q.subs.join(","), q.perDay].join("|");
    if (b.key !== legacyKey || !sameDays) return null;
    return repairDaytimeNightVisits({ ...b, key }, regionId, q);
  } catch { return null; }
};
export function saveBoard(regionId: string, b: Board, planId?: string | null, opened?: SavedPlan) {
  if (planId) return saveEdit(planId, "board", b, opened);
  return writeFlow(K.boards, { ...readFlow<Record<string, Board>>(K.boards, {}), [regionId]: b });
}
const validPlans = (plans: unknown): SavedPlan[] => (Array.isArray(plans) ? plans.filter((p) => p && typeof p.id === "string" && p.query && Array.isArray(p.query.children) && Array.isArray(p.query.subs) && !travelDateError(p.query)).map((p) => ({ ...p, query: normalizeParty(withDestination(p.query)) })) : []);

// ── 내 여행 저장소 ───────────────────────────────────────────
// 비회원: tripflip.guest.plans (이 기기에서 비회원으로 만든 것) + 예전 공용 저장소 tripflip.flow.plans(소유자 불분명, 자동 업로드·삭제 안 함)
// 회원: 계정별로 분리. 서버가 확인한 목록(cache)과 아직 서버 확인 전인 변경(pending)을 따로 둔다.
//   tripflip.acct.<uid>.plans   서버 원본의 사본
//   tripflip.acct.<uid>.pending { puts: {id: {plan, state}}, dels: {id: {state}} }  state = waiting(동기화 대기) | failed(저장 실패)
// 로그아웃·계정 전환하면 그 계정 것은 바로 안 보이고, 대기 변경은 지우지 않고 같은 계정으로 다시 로그인할 때만 재시도한다.
export const GUEST_PLANS_KEY = "tripflip.guest.plans";
export type PendingState = "waiting" | "failed";
export interface Pending { puts: Record<string, { plan: SavedPlan; state: PendingState; error?: string; conflict?: boolean }>; dels: Record<string, { syncRevision?: number; state: PendingState; error?: string }> }
export type PlanState = "synced" | PendingState | "local";
const acctKey = (uid: string, part: "plans" | "pending") => `tripflip.acct.${uid}.${part}`;

/** 지금 로그인한 계정(uid·token). 비회원이면 null, 계정 확인 중이면 { uid: "" } */
export function currentAccount(): { uid: string; token: string } | null {
  try {
    const a = JSON.parse(localStorage.getItem("tripflip:auth") || "null");
    if (!a || typeof a.token !== "string") return null;
    return { uid: typeof a.uid === "string" && /^[a-f0-9]{16}$/.test(a.uid) ? a.uid : "", token: a.token };
  } catch {
    return null;
  }
}

export const loadAccountCache = (uid: string) => validPlans(read<SavedPlan[]>(acctKey(uid, "plans"), []));
export const saveAccountCache = (uid: string, plans: SavedPlan[]) => write(acctKey(uid, "plans"), plans);
export const clearAccountCache = (uid: string) => { try { localStorage.removeItem?.(acctKey(uid, "plans")); } catch {} mem.delete(acctKey(uid, "plans")); };
export function loadPending(uid: string): Pending {
  const p = read<Pending>(acctKey(uid, "pending"), { puts: {}, dels: {} });
  return { puts: p && typeof p.puts === "object" && p.puts ? p.puts : {}, dels: p && typeof p.dels === "object" && p.dels ? p.dels : {} };
}
export const savePending = (uid: string, p: Pending) => write(acctKey(uid, "pending"), p);

export const loadGuestPlans = () => validPlans(read<SavedPlan[]>(GUEST_PLANS_KEY, []));
export const loadLegacyPlans = () => validPlans(read<SavedPlan[]>(K.plans, []));

const byNewest = (a: SavedPlan, b: SavedPlan) => (b.createdAt > a.createdAt ? 1 : b.createdAt < a.createdAt ? -1 : 0);

/** 지금 보이는 '내 여행' (회원이면 그 계정 것만) */
export function loadPlans(): SavedPlan[] {
  const acct = currentAccount();
  if (acct) {
    if (!acct.uid) return []; // 계정 확인 전에는 아무것도 보이지 않게
    const pend = loadPending(acct.uid);
    const puts = Object.values(pend.puts).map((x) => x.plan);
    const ids = new Set(puts.map((p) => p.id));
    return validPlans([...puts, ...loadAccountCache(acct.uid).filter((p) => !ids.has(p.id) && !pend.dels[p.id])]).sort(byNewest);
  }
  const guest = loadGuestPlans();
  const ids = new Set(guest.map((p) => p.id));
  return [...guest, ...loadLegacyPlans().filter((p) => !ids.has(p.id))].sort(byNewest);
}

/** 계획 하나의 저장 상태: synced(계정에 저장됨) · waiting(동기화 대기) · failed(저장 실패) · local(비회원 기기 저장) */
export function planState(id: string): { state: PlanState; error?: string } {
  const acct = currentAccount();
  if (!acct?.uid) return { state: "local" };
  const pend = loadPending(acct.uid);
  const x = pend.puts[id];
  return x ? { state: x.state, error: x.error } : { state: "synced" };
}

/** 저장·삭제가 생기면 알림 → 로그인 회원은 계정에 올림(planSync) */
export const PLANS_CHANGED_EVENT = "tripflip:plans-changed";
const changed = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(PLANS_CHANGED_EVENT)); };

export function savePlan(p: SavedPlan): boolean {
  const acct = currentAccount();
  let ok: boolean;
  if (acct) {
    if (!acct.uid) return false;
    const pend = loadPending(acct.uid);
    const previous = pend.puts[p.id];
    pend.puts[p.id] = previous?.conflict ? { ...previous, plan: p } : { plan: p, state: "waiting" };
    delete pend.dels[p.id];
    ok = savePending(acct.uid, pend);
  } else if (loadLegacyPlans().some((x) => x.id === p.id) && !loadGuestPlans().some((x) => x.id === p.id)) {
    ok = write(K.plans, [p, ...loadLegacyPlans().filter((x) => x.id !== p.id)]); // 예전 저장소 계획은 제자리에서 고침
  } else {
    ok = write(GUEST_PLANS_KEY, [p, ...loadGuestPlans().filter((x) => x.id !== p.id)]);
  }
  changed();
  return ok;
}

/** Keep both edits by assigning the local version a fresh identity. */
export function resolvePlanConflict(id: string, keepCopy: boolean): boolean {
  const uid = currentAccount()?.uid;
  if (!uid) return false;
  const pending = loadPending(uid);
  const local = pending.puts[id];
  if (!local?.conflict) return false;
  if (keepCopy) {
    const now = new Date().toISOString();
    const copy = { ...local.plan, id: crypto.randomUUID(), copyOf: local.plan.copyOf ?? id,
      syncRevision: 0, createdAt: now, updatedAt: now };
    pending.puts[copy.id] = { plan: copy, state: "waiting" };
  }
  delete pending.puts[id];
  const ok = savePending(uid, pending);
  changed();
  return ok;
}

export function removePlan(id: string, revision?: number): boolean {
  const acct = currentAccount();
  let ok: boolean;
  if (acct) {
    if (!acct.uid) return false;
    const pend = loadPending(acct.uid);
    const cached = loadAccountCache(acct.uid).find(p => p.id === id);
    delete pend.puts[id];
    pend.dels[id] = { state: "waiting", syncRevision: revision ?? cached?.syncRevision ?? 0 };
    ok = savePending(acct.uid, pend);
  } else {
    ok = write(GUEST_PLANS_KEY, loadGuestPlans().filter((x) => x.id !== id));
    if (loadLegacyPlans().some((x) => x.id === id)) ok = write(K.plans, loadLegacyPlans().filter((x) => x.id !== id)) && ok; // 사용자가 직접 지운 것만
  }
  changed();
  return ok;
}

/** 비회원으로 만든 여행을 지금 계정으로 옮김(사용자가 '옮기기'를 눌렀을 때만). 예전 공용 저장소 것은 대상 아님 */
export function moveGuestPlansToAccount(ids?: string[]): number {
  const acct = currentAccount();
  if (!acct?.uid) return 0;
  const guest = loadGuestPlans();
  const moving = guest.filter((p) => !ids || ids.includes(p.id));
  if (!moving.length) return 0;
  const pend = loadPending(acct.uid);
  for (const p of moving) { pend.puts[p.id] = { plan: p, state: "waiting" }; delete pend.dels[p.id]; }
  if (!savePending(acct.uid, pend)) return 0;
  write(GUEST_PLANS_KEY, guest.filter((p) => !moving.includes(p)));
  changed();
  return moving.length;
}

/** 로그아웃 시 또는 새 게스트 세션 진입 시 기기에 남은 검색 조건·일정판·비회원 저장 기록을 모두 초기화한다 */
export function resetGuestState() {
  for (const k of [K.query, K.homeDraft, CONFIRMED_DEFAULTS, K.prefs, K.boards, K.plans, GUEST_PLANS_KEY, "tripflip:v1", "tripflip:transplant-plan-backup"]) {
    removeKey(k);
    removeSessionKey(k);
  }
  for (const sk of [PREVIEW_KEY, GUEST_PROMPTED_KEY, GUEST_LIVE_DRAFT_KEY, TRANSPLANT_KEY]) {
    removeSessionKey(sk);
  }
  previewMemory = null;
  liveDraftMemory = null;
  transplantMemory = null;
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(QUERY_EVENT));
    window.dispatchEvent(new Event(PLANS_CHANGED_EVENT));
  }
}

export function clearGuestPrompted() {
  removeSessionKey(GUEST_PROMPTED_KEY);
}

const normalizeTransplantPlan = (raw: unknown): SavedPlan | null => {
  const list = validPlans(raw ? [raw] : []);
  return list[0] ?? null;
};

/** 게스트가 현재 화면에서 보고 있거나 수정한 일정표를 세션 메모리에 임시 기록한다(가입 시 그대로 이식용, 폰 localStorage에는 저장 안 함) */
export function saveGuestScheduleDraft(plan: SavedPlan) {
  purgeLegacyPhoneStorage();
  const valid = normalizeTransplantPlan(plan);
  if (!valid) return;
  liveDraftMemory = valid;
  try {
    if (hasSession()) sessionStorage.setItem(GUEST_LIVE_DRAFT_KEY, JSON.stringify(valid));
  } catch {}
}

export function loadGuestScheduleDraft(): SavedPlan | null {
  if (liveDraftMemory) return normalizeTransplantPlan(liveDraftMemory);
  try {
    if (hasSession()) {
      const raw = sessionStorage.getItem(GUEST_LIVE_DRAFT_KEY);
      if (raw) return normalizeTransplantPlan(JSON.parse(raw));
    }
  } catch {}
  return null;
}

/** 게스트가 '가입하고 이 일정표 저장'을 눌렀을 때 같은 탭 세션으로만 일정을 전달한다(폰 영구 저장 없음) */
export function stageTransplantPlan(plan: SavedPlan): boolean {
  purgeLegacyPhoneStorage();
  const valid = normalizeTransplantPlan(plan);
  if (!valid) return false;
  transplantMemory = valid;
  liveDraftMemory = valid;
  try {
    if (hasSession()) {
      sessionStorage.setItem(TRANSPLANT_KEY, JSON.stringify(valid));
      sessionStorage.setItem(GUEST_LIVE_DRAFT_KEY, JSON.stringify(valid));
    }
  } catch {}
  return true;
}

function readStagedTransplant(): SavedPlan | null {
  if (transplantMemory) return normalizeTransplantPlan(transplantMemory);
  try {
    if (hasSession()) {
      const raw = sessionStorage.getItem(TRANSPLANT_KEY);
      if (raw) {
        const parsed = normalizeTransplantPlan(JSON.parse(raw));
        if (parsed) return parsed;
      }
    }
  } catch {}
  return null;
}

/** 가입·로그인 화면에서 이식 예정인 일정표가 있는지 미리 확인한다 */
export function peekTransplantPlan(): SavedPlan | null {
  return readStagedTransplant() ?? loadGuestScheduleDraft();
}

/** 회원가입·로그인 직후 게스트 상태에서 방금 조회한 일정표를 로그인한 계정으로 그대로 이식한다 */
export function commitTransplantToAccount(): SavedPlan | null {
  const acct = currentAccount();
  if (!acct?.uid) return null;
  const candidate = peekTransplantPlan();
  transplantMemory = null;
  liveDraftMemory = null;
  removeSessionKey(TRANSPLANT_KEY);
  removeSessionKey(GUEST_LIVE_DRAFT_KEY);
  removeSessionKey(GUEST_PROMPTED_KEY);
  purgeLegacyPhoneStorage();
  if (!candidate) return null;
  const existing = loadPlans().find(
    (p) => p.regionId === candidate.regionId
      && p.query.startDate === candidate.query.startDate
      && p.query.endDate === candidate.query.endDate
      && JSON.stringify(p.board?.days ?? null) === JSON.stringify(candidate.board?.days ?? null),
  );
  if (existing) return existing;
  const transplanted: SavedPlan = {
    ...candidate,
    id: `${candidate.regionId}-${candidate.query.startDate}-${Date.now().toString(36)}`,
    createdAt: new Date().toISOString(),
  };
  saveQuery(transplanted.query);
  if (transplanted.board) saveBoard(transplanted.regionId, transplanted.board);
  if (transplanted.prefs) savePrefs(transplanted.regionId, transplanted.prefs);
  if (!savePlan(transplanted)) return null;
  return transplanted;
}

/** 저장된 계획(?plan=)이 있으면 그 조건을, 없으면 마지막 입력 조건을 쓴다 */
export function useFlowQuery(planId?: string | null) {
  const [q, setQ] = useState<RegionQuery | null>(null);
  useEffect(() => {
    const update = () => {
      const plan = planId ? loadPlans().find((p) => p.id === planId) : undefined;
      setQ(plan ? normalizeParty(plan.query) : loadQuery());
    };
    update();
    if (planId) return;
    window.addEventListener(QUERY_EVENT, update);
    return () => window.removeEventListener(QUERY_EVENT, update);
  }, [planId]);
  return q;
}

/** 첫 MVP(/trip)에서 쓰던 여행지 id → 지금 권역 id. 제주는 지금 권역에 없어 옮기지 않는다. */
const LEGACY_REGION: Record<string, string> = { "nha-trang": "NT", "da-nang": "DN", "phu-quoc": "PQ", cebu: "phi-cebucity", okinawa: "jap-naha", bangkok: "tha-bangkok" };
const LEGACY_REGION_NAME: Record<string, string> = { NT: "나트랑", DN: "다낭", PQ: "푸꾸옥", "phi-cebucity": "세부", "jap-naha": "오키나와", "tha-bangkok": "방콕" };
const LEGACY_PER_DAY: Record<string, RegionQuery["perDay"]> = { relaxed: 1, normal: 2, packed: 3 };
const LEGACY_PRICE: Record<string, RegionQuery["price"]> = { value: "저렴", balanced: "보통", premium: "높음" };
const childBandOfAge = (age: number) => (age < 3 ? "영아" : age < 6 ? "유아" : age < 13 ? "초등" : "중고등") as RegionQuery["children"][number]["band"];

interface LegacyTripRecord {
  id?: unknown; title?: unknown; createdAt?: unknown; updatedAt?: unknown; destination?: unknown;
  dates?: { start?: unknown; end?: unknown };
  profile?: { conditions?: { startDate?: unknown; endDate?: unknown; party?: { adults?: unknown; childAges?: unknown }; intensity?: unknown; budget?: unknown } };
}

/** 첫 MVP 형식 여행 하나를 지금 계획 형식으로 바꾼다. 권역·날짜를 알 수 없으면 null(원본은 그대로 둔다). */
export function legacyTripToPlan(t: LegacyTripRecord): SavedPlan | null {
  if (!t || typeof t.id !== "string") return null;
  const regionId = typeof t.destination === "string" ? LEGACY_REGION[t.destination] : undefined;
  if (!regionId) return null;
  const c = t.profile?.conditions;
  const startDate = typeof c?.startDate === "string" ? c.startDate : typeof t.dates?.start === "string" ? t.dates.start : "";
  const endDate = typeof c?.endDate === "string" ? c.endDate : typeof t.dates?.end === "string" ? t.dates.end : "";
  const ages = Array.isArray(c?.party?.childAges) ? c.party.childAges.filter((a): a is number => typeof a === "number" && a >= 0) : [];
  const grown = ages.filter((a) => a >= 18).length;
  const adults = Math.max(1, (typeof c?.party?.adults === "number" ? c.party.adults : 2) + grown);
  const query: RegionQuery = {
    ...DEFAULT_QUERY, startDate, endDate, adults,
    children: ages.filter((a) => a < 18).map((a) => ({ band: childBandOfAge(a), height: null, actualAge: a })),
    perDay: LEGACY_PER_DAY[String(c?.intensity)] ?? DEFAULT_QUERY.perDay,
    price: LEGACY_PRICE[String(c?.budget)] ?? DEFAULT_QUERY.price,
  };
  if (travelDateError(query)) return null;
  const createdAt = typeof t.createdAt === "string" ? t.createdAt : new Date().toISOString();
  return {
    id: t.id, regionId, regionName: LEGACY_REGION_NAME[regionId], query: normalizeParty(query), display: 1,
    booked: { flight: false, hotel: false }, createdAt, updatedAt: typeof t.updatedAt === "string" ? t.updatedAt : createdAt, schemaVersion: 2,
  };
}

/** 첫 MVP 저장소(tripflip:v1)의 여행을 지금 '내 여행'으로 옮긴다. 옮긴 것만 원본에서 빼고, 못 옮긴 것은 그대로 둔다. 옮긴 개수를 돌려준다. */
export function migrateLegacyTrips(): number {
  const s = read<{ trips?: unknown } | null>("tripflip:v1", null);
  const trips = Array.isArray(s?.trips) ? (s.trips as LegacyTripRecord[]) : [];
  if (!trips.length) return 0;
  const acct = currentAccount();
  if (acct && !acct.uid) return 0; // 계정 확인 중이면 다음에
  const have = new Set(loadPlans().map((p) => p.id));
  const left: LegacyTripRecord[] = [];
  let moved = 0;
  for (const t of trips) {
    const plan = legacyTripToPlan(t);
    if (plan && (have.has(plan.id) || savePlan(plan))) moved++;
    else left.push(t);
  }
  if (moved) {
    if (left.length) write("tripflip:v1", { ...s, trips: left });
    else removeKey("tripflip:v1");
  }
  return moved;
}

/** 예전 화면(/trips)에서 만든 계획. 변환·삭제하지 않고 목록에만 함께 보여준다. */
export interface LegacyTrip { id: string; title: string; createdAt: string; updatedAt?: string }
export function loadLegacyTrips(): LegacyTrip[] {
  const s = read<{ trips?: unknown } | null>("tripflip:v1", null);
  const trips = Array.isArray(s?.trips) ? s.trips : [];
  return trips.filter((t): t is LegacyTrip => !!t && typeof (t as LegacyTrip).id === "string")
    .map((t) => ({ id: t.id, title: typeof t.title === "string" ? t.title : "이전 형식 계획", createdAt: t.createdAt, updatedAt: t.updatedAt }));
}

/** 계획 파일(JSON) 검사. 통과하면 계획을, 아니면 이유를 돌려준다. 저장은 하지 않는다. */
export function parsePlanFile(text: string): { plan: SavedPlan } | { error: string } {
  let j: unknown;
  try { j = JSON.parse(text); } catch { return { error: "JSON 파일이 아니에요." }; }
  const o = j as { format?: unknown; version?: unknown; plan?: SavedPlan };
  if (o?.format !== "tripflip-plan") return { error: "TripFlip 계획 파일이 아니에요." };
  if (o.version !== 2) return { error: `지원하지 않는 파일 버전이에요(${String(o.version)}).` };
  const p = o.plan;
  if (!p || typeof p.id !== "string" || typeof p.regionId !== "string" || !p.query || !Array.isArray(p.query.children) || !Array.isArray(p.query.subs)) return { error: "계획 내용이 비어 있거나 손상됐어요." };
  const dateError = travelDateError(p.query);
  if (dateError) return { error: `날짜가 올바르지 않아요: ${dateError}` };
  return { plan: { ...p, booked: { flight: !!p.booked?.flight, hotel: !!p.booked?.hotel } } };
}
