import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PREFS,
  DEFAULT_QUERY,
  GUEST_PLANS_KEY,
  commitTransplantToAccount,
  loadHomeDraft,
  loadLegacyTrips,
  loadPending,
  loadPlans,
  loadPrefs,
  loadQuery,
  peekTransplantPlan,
  resetGuestState,
  resumeGuestState,
  GUEST_KEEP_KEY,
  resetStorageFallback,
  saveAccountCache,
  saveBoard,
  saveGuestScheduleDraft,
  saveHomeDraft,
  savePlan,
  savePrefs,
  saveQuery,
  stageTransplantPlan,
  type SavedPlan,
} from "../src/lib/flow";
import { loadBoard } from "../src/lib/boards";
import { logout } from "../src/lib/account";
import { boardKey, emptyBoard } from "../src/services/planner";

const localMap = new Map<string, string>();
const sessionMap = new Map<string, string>();
const UID_A = "1111111111111111";
const UID_B = "2222222222222222";

const loginAs = (uid: string | null) => {
  if (uid) localMap.set("tripflip:auth", JSON.stringify({ token: `tok-${uid}`, nick: "테스터", uid }));
  else localMap.delete("tripflip:auth");
};

beforeEach(() => {
  localMap.clear();
  sessionMap.clear();
  resetStorageFallback();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => localMap.get(k) ?? null,
      setItem: (k: string, v: string) => { localMap.set(k, v); },
      removeItem: (k: string) => { localMap.delete(k); },
    },
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => sessionMap.get(k) ?? null,
      setItem: (k: string, v: string) => { sessionMap.set(k, v); },
      removeItem: (k: string) => { sessionMap.delete(k); },
    },
  });
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {},
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { dispatchEvent: () => true },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "sessionStorage");
  Reflect.deleteProperty(globalThis, "document");
});

test("로그아웃하면 기기에 남은 검색 조건·홈 초안·일정판·비회원 일정까지 모두 초기화된다", async () => {
  const customQuery = { ...DEFAULT_QUERY, startDate: "2027-06-10", endDate: "2027-06-14", stay: "고급형" as const };
  savePlan({
    id: "guest-old",
    regionId: "DN",
    regionName: "다낭",
    query: customQuery,
    display: 88,
    booked: { flight: false, hotel: false },
    createdAt: "2026-12-01",
  });
  localMap.set("tripflip:v1", JSON.stringify({ trips: [{ id: "legacy-1", title: "예전 여행", createdAt: "2026-10-01" }] }));

  loginAs(UID_A);
  saveQuery(customQuery);
  saveHomeDraft(customQuery, { open: 0, question: 0, done: [true, false, false], choice: null, slide: 0, answered: ["who", "when"] });
  const customBoard = emptyBoard("NT", customQuery);
  customBoard.days[0].cells["오전"] = { v: "nt-ponagar", lock: true };
  saveBoard("NT", customBoard);
  savePrefs("NT", { ...DEFAULT_PREFS, wake: "06:30" });
  saveAccountCache(UID_A, [{
    id: "acct-plan",
    regionId: "NT",
    regionName: "나트랑",
    query: customQuery,
    display: 92,
    booked: { flight: true, hotel: false },
    createdAt: "2026-12-05",
  }]);

  // 검색 조건·임시 일정판은 폰(localStorage)에 저장되지 않고 탭 세션에만 머물며, 이전 버전 잔재도 즉시 삭제됨
  localMap.set("tripflip.flow.query", JSON.stringify(customQuery));
  localMap.set("tripflip.flow.home-draft", JSON.stringify({ q: customQuery }));
  saveQuery(customQuery);
  assert.equal(localMap.get("tripflip.flow.query"), undefined);
  assert.equal(localMap.get("tripflip.flow.home-draft"), undefined);

  globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true }))) as typeof fetch;
  await logout();

  assert.equal(loadPlans().length, 0);
  assert.equal(loadLegacyTrips().length, 0);
  assert.equal(localMap.get(GUEST_PLANS_KEY), undefined);
  assert.equal(loadHomeDraft().hasSearch, false);
  assert.equal(loadQuery().stay, DEFAULT_QUERY.stay);
  assert.equal(loadBoard("NT", boardKey("NT", customQuery)), null);
  assert.equal(loadPrefs("NT").wake, DEFAULT_PREFS.wake);
});

test("게스트 상태에서 조회·수정한 일정표는 가입 직후 로그인 계정에 그대로 이식되고 임시 기록은 비워진다", () => {
  resetGuestState();
  const q = { ...DEFAULT_QUERY, startDate: "2027-07-01", endDate: "2027-07-04", main: "휴양" as const };
  const board = emptyBoard("NT", q);
  board.days[1].cells["오전"] = { v: "nt-ponagar", lock: true };
  const guestViewed: SavedPlan = {
    id: "NT-2027-07-01-draft",
    schemaVersion: 2,
    regionId: "NT",
    regionName: "나트랑",
    query: q,
    display: 91,
    booked: { flight: false, hotel: false },
    createdAt: "2026-12-05T07:00:00.000Z",
    board,
    prefs: { ...DEFAULT_PREFS, wake: "08:30" },
  };

  saveGuestScheduleDraft(guestViewed);
  assert.equal(peekTransplantPlan()?.regionName, "나트랑");
  assert.equal(stageTransplantPlan(guestViewed), true);

  // 소셜 OAuth 완료되어 회원 로그인 성공
  loginAs(UID_A);
  const transplanted = commitTransplantToAccount();
  assert.ok(transplanted);
  assert.equal(transplanted.regionId, "NT");
  assert.equal(transplanted.regionName, "나트랑");
  assert.deepEqual(transplanted.board?.days[1].cells["오전"], { v: "nt-ponagar", lock: true });

  // 내 여행 목록과 동기화 대기 큐에 정확히 이식됨
  const acctPlans = loadPlans();
  assert.equal(acctPlans.length, 1);
  assert.equal(acctPlans[0].id, transplanted.id);
  assert.ok(loadPending(UID_A).puts[transplanted.id]);
  assert.equal(loadBoard("NT", boardKey("NT", q), transplanted.id)?.days[1].cells["오전"].v, "nt-ponagar");
  assert.equal(loadPrefs("NT", transplanted.id).wake, "08:30");

  // 임시 이식 초안은 소비되어 다른 계정 로그인 시 중복 이식되지 않음
  assert.equal(peekTransplantPlan(), null);
  loginAs(UID_B);
  assert.equal(commitTransplantToAccount(), null);
  assert.equal(loadPlans().length, 0);
});

test("비회원 기록은 같은 기기에서 7일 안이면 새 탭에서 되살리고, 7일이 지나면 지운다", () => {
  const customQuery = { ...DEFAULT_QUERY, startDate: "2027-06-10", endDate: "2027-06-14" };
  saveQuery(customQuery);
  assert.ok(localMap.has(GUEST_KEEP_KEY));
  const savedAt = JSON.parse(localMap.get(GUEST_KEEP_KEY)!).savedAt as number;
  // 새 탭: 세션 저장공간은 비어 있다
  sessionMap.clear();
  resetStorageFallback();
  assert.equal(resumeGuestState(savedAt + 6 * 86400000), true);
  assert.equal(loadQuery().startDate, "2027-06-10");
  sessionMap.clear();
  resetStorageFallback();
  assert.equal(resumeGuestState(savedAt + 8 * 86400000), false);
  assert.equal(localMap.has(GUEST_KEEP_KEY), false);
  assert.equal(loadQuery().startDate, DEFAULT_QUERY.startDate);
});

test("로그인한 회원의 조건은 비회원 보관 칸에 복사하지 않는다", () => {
  loginAs(UID_A);
  saveQuery({ ...DEFAULT_QUERY, startDate: "2027-06-10", endDate: "2027-06-14" });
  assert.equal(localMap.has(GUEST_KEEP_KEY), false);
});
