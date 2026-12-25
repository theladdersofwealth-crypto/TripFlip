"use client";
// 수집 서버(tripflip-collector)가 매번 다시 계산하는 최근 평균가를 앱이 열릴 때 읽어 온다.
// 오프라인이면 직항 확인 스냅샷과 기존 숙소 자료로 돌아간다.
import { useEffect, useSyncExternalStore } from "react";
import { WORLD_REGIONS } from "@/data/worldV1";
import { KRW_PER_USD } from "@/data/worldPrices";
import directFlightReference from "@/data/directFlightReference.json";

export const SUMMARY_URL = "https://tripflip-collector.ohysky0127.workers.dev/summary";
const CACHE_KEY = "tripflip:live-prices:v1";
const FRESH_MS = 60 * 60 * 1000;

export interface LiveSummary {
  updatedAt: string;
  windowDays: number;
  observed?: Record<string, string>;
  days: { flight: number; hotel: number };
  counts: { flightSnapshots: number; hotelBatches: number };
  /** 도착 도시코드 → { "YYYY-MM": [원, 표본수] } */
  flights: Record<string, Record<string, [number, number, "trim10"?]>>;
  /** 선택: 도착 코드 → { "출발일/귀국일": [원, 표본수] }. 출발일·체류일이 같은 직항 왕복 표본 */
  flightDates?: Record<string, Record<string, [number, number]>>;
  /** 권역(시범 5곳 NT·HK·OS·DN·PQ, 나머지는 권역 id) → [[USD, 표본수]] 숙소별 평균, 싼 순. 품질 기준 통과 숙소만 */
  hotels: Record<string, [number, number, string?][]>;
  v?: number;
  flightMode?: "nonstop";
  /** 최근 수집한 원/달러 기준 환율(ECB Frankfurter). 없으면 앱 정적 환율로 폴백 */
  fx?: { krwPerUsd: number; observedAt?: string | null; source?: string };
  /** 숙소 기준을 낮춘 권역 id와 그 기준 문구 */
  relaxed?: string[];
  relaxedRule?: string;
}

let live: LiveSummary | null = null;
let request: Promise<void> | null = null;
let fetchedAt: number | null = null;
const isRecord = (v: unknown): v is Record<string, unknown> => v != null && typeof v === "object" && !Array.isArray(v);
function isSummary(v: unknown): v is LiveSummary {
  return isRecord(v) && v.v === 2 && isRecord(v.flights) && isRecord(v.hotels)
    && Object.values(v.flights).every(isRecord)
    && Object.values(v.hotels).every((rows) => Array.isArray(rows) && rows.every(Array.isArray))
    && (v.relaxed == null || Array.isArray(v.relaxed))
    && (v.flightDates == null || (isRecord(v.flightDates) && Object.values(v.flightDates).every(isRecord)));
}
export function setLiveSummary(s: LiveSummary | null) {
  live = isSummary(s) ? s : null;
}
export function liveSummary() {
  return live;
}

/** 최근 수집 환율이 유효하면 사용하고, 없으면 기존 정적 환율(KRW_PER_USD)로 폴백한다. */
export function currentKrwPerUsd(): { rate: number; source: "live" | "static"; observedAt: string | null } {
  const rate = live?.fx?.krwPerUsd;
  if (typeof rate === "number" && Number.isFinite(rate) && rate > 500 && rate < 5000) {
    return { rate, source: "live", observedAt: typeof live?.fx?.observedAt === "string" ? live.fx.observedAt : null };
  }
  return { rate: KRW_PER_USD, source: "static", observedAt: null };
}

// 공항 → 여행사 도시 코드 (scripts/build-world-prices.mjs 와 같은 표)
const CITY: Record<string, string> = { hnd: "TYO", nrt: "TYO", kix: "OSA", cxr: "NHA", pvg: "SHA", pek: "BJS", jfk: "NYC", cdg: "PAR", fco: "ROM", lhr: "LON", cgk: "JKT", mxp: "MIL", yyz: "YTO", yul: "YMQ", sai: "REP", kti: "PNH", xiy: "SIA", cts: "SPK", mfm: "MFM" };
const AIRPORT = new Map(WORLD_REGIONS.map((r) => [r.id, r.airportCode]));
const PILOT_CODE: Record<string, string> = { "jap-osaka": "OS", "vie-nhatrang": "NT", "hon-hongkong": "HK", "vie-danang": "DN", "vie-phuquoc": "PQ" };

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

/** 권역의 도착 공항 코드(대문자)와 여행사 도시 코드. 공항을 모르면 null */
export function flightCodes(regionKey: string): { airport: string; city: string } | null {
  const ap = AIRPORT.get(regionKey);
  return ap ? { airport: ap.toUpperCase(), city: CITY[ap] ?? ap.toUpperCase() } : null;
}

/**
 * 경비에 넣은 항공 값이 무엇인지
 * - date: 출발일·귀국일(체류일)이 같은 직항 왕복 표본
 * - month: 출발월 최저가(월 최저 참고가). 실제 날짜 요금의 하한 참고값이라 확정 예산 탈락 판정에 쓰지 않는다
 * - median: 다른 달 최저가의 중간값(예산 미반영)
 */
export interface LiveFlightInfo { code: string; observedAt?: string | null; krw: number; basis: "date" | "month" | "median"; month: string | null; samples: number; method?: "trim10"; dates?: string }
type FlightMonths = Record<string, Record<string, readonly (number | string | undefined)[]>>;
type FlightDates = Record<string, Record<string, readonly (number | undefined)[]>>;
const validSample = (v: unknown): v is readonly [number, number, ...unknown[]] =>
  Array.isArray(v) && typeof v[0] === "number" && Number.isFinite(v[0]) && v[0] > 0 && typeof v[1] === "number" && Number.isInteger(v[1]) && v[1] > 0;
function dateInfo(dates: FlightDates | undefined, regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  const codes = flightCodes(regionKey);
  if (!codes || !dates || !startDate || !endDate) return null;
  const key = `${startDate}/${endDate}`;
  // 공항 코드 표본을 도시 코드 표본보다 우선한다.
  const code = validSample(dates[codes.airport]?.[key]) ? codes.airport : codes.city;
  const hit = dates[code]?.[key];
  return validSample(hit) ? { code, krw: Number(hit[0]), basis: "date", month: startDate.slice(0, 7), samples: Number(hit[1]), dates: key } : null;
}
function nonstopInfo(data: FlightMonths, regionKey: string, startDate?: string): LiveFlightInfo | null {
  const codes = flightCodes(regionKey);
  if (!codes) return null;
  const months: Record<string, readonly (number | string | undefined)[]> = {};
  const used: Record<string, string> = {};
  for (const code of [codes.city, codes.airport]) {
    for (const [month, row] of Object.entries(data[code] ?? {})) {
      if (!validSample(row)) continue;
      months[month] = row;
      used[month] = code;
    }
  }
  const m = startDate?.slice(0, 7);
  if (m && months[m]) return { code: used[m], krw: Number(months[m][0]), basis: "month", month: m, samples: Number(months[m][1]), ...(months[m][2] === "trim10" ? { method: "trim10" as const } : {}) };
  const vals = Object.values(months).map((v) => Number(v[0]));
  return vals.length ? { code: [...new Set(Object.values(used))].join("/"), krw: Math.round(median(vals) / 1000) * 1000, basis: "median", month: null, samples: Object.values(months).reduce((s, v) => s + Number(v[1]), 0) } : null;
}
export function liveFlightInfo(regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  // 기존 캐시에는 경유가 섞였을 수 있으므로 숙소만 계속 읽는다.
  if (live?.flightMode !== "nonstop") return null;
  const info = dateInfo(live.flightDates, regionKey, startDate, endDate) ?? nonstopInfo(live.flights, regionKey, startDate);
  if (!info) return null;
  const period = info.dates ?? info.month;
  return { ...info, observedAt: period ? live.observed?.[`${info.code}|${period}`] ?? null : null };
}
export function liveFlightKrw(regionKey: string, startDate?: string): number | null {
  return liveFlightInfo(regionKey, startDate)?.krw ?? null;
}
const staticReference = directFlightReference as { flights: FlightMonths; dates?: FlightDates };
export function staticFlightInfo(regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  const info = dateInfo(staticReference.dates, regionKey, startDate, endDate) ?? nonstopInfo(staticReference.flights, regionKey, startDate);
  return info ? { ...info, observedAt: STATIC_FLIGHT_COLLECTED_AT } : null;
}
/**
 * 출발월 항공 최저가 표본이 MIN_CODES곳 이상 있는 마지막 달(YYYY-MM). 수집이 몇 달 앞까지만 돼서
 * 그 뒤 출발은 예산 비교가 "미확인"이 된다(12/25 점검: 6월 이후 0곳). 날짜 고르는 화면에서 미리 알리는 데 쓴다.
 */
export function flightCoverageMonth(minCodes = 10): string | null {
  const count = new Map<string, Set<string>>();
  const add = (data: FlightMonths | undefined) => {
    for (const [code, months] of Object.entries(data ?? {})) for (const [month, row] of Object.entries(months)) {
      if (!/^\d{4}-\d{2}$/.test(month) || !validSample(row)) continue;
      if (!count.has(month)) count.set(month, new Set());
      count.get(month)!.add(code);
    }
  };
  add(staticReference.flights);
  if (live?.flightMode === "nonstop") add(live.flights);
  const months = [...count].filter(([, codes]) => codes.size >= minCodes).map(([m]) => m).sort();
  return months.at(-1) ?? null;
}

/** 날짜 일치 표본 > 같은 출발월(최근 수집 > 정적) > 다른 달 순으로 고른다. */
export function bestFlightReference(regionKey: string, startDate: string, endDate?: string) {
  const recent = liveFlightInfo(regionKey, startDate, endDate);
  const stored = staticFlightInfo(regionKey, startDate, endDate);
  for (const basis of ["date", "month"] as const) {
    if (recent?.basis === basis) return { info: recent, source: "live" as const };
    if (stored?.basis === basis) return { info: stored, source: "static" as const };
  }
  return recent ? { info: recent, source: "live" as const } : { info: stored, source: "static" as const };
}

export interface CheaperDate { start: string; end: string; krw: number; samples: number; saveKrw: number; refBasis: "date" | "month" }
/**
 * 같은 박수로 출발일만 앞뒤 windowDays 안에서 옮겼을 때 최근 수집 직항 왕복 표본이 더 싼 날짜(싼 순, 최대 limit개).
 * 비교 기준은 내 날짜 표본(있으면) 또는 출발월 참고가(하한)이고, 15% 이상·3만원 이상 쌀 때만 보여 준다. 최근 수집본이 없으면 빈 배열.
 */
export function cheaperDates(regionKey: string, startDate: string, endDate: string, today: string, windowDays = 10, limit = 2): CheaperDate[] {
  const codes = flightCodes(regionKey);
  const dates = live?.flightMode === "nonstop" ? live.flightDates : undefined;
  if (!codes || !dates) return [];
  const ref = liveFlightInfo(regionKey, startDate, endDate);
  if (!ref || (ref.basis !== "date" && ref.basis !== "month")) return [];
  const dayNo = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / 86400000;
  const nights = dayNo(endDate) - dayNo(startDate);
  const best = new Map<string, CheaperDate>();
  for (const code of [codes.airport, codes.city]) {
    for (const [key, row] of Object.entries(dates[code] ?? {})) {
      if (!validSample(row)) continue;
      const [s, e] = key.split("/");
      if (!s || !e || s === startDate || dayNo(e) - dayNo(s) !== nights) continue;
      if (dayNo(s) <= dayNo(today) || Math.abs(dayNo(s) - dayNo(startDate)) > windowDays) continue;
      const krw = Number(row[0]);
      const saveKrw = ref.krw - krw;
      if (saveKrw < 30000 || krw > ref.krw * 0.85) continue;
      if (!best.has(key) || best.get(key)!.krw > krw) best.set(key, { start: s, end: e, krw, samples: Number(row[1]), saveKrw, refBasis: ref.basis });
    }
  }
  return [...best.values()].sort((a, b) => a.krw - b.krw).slice(0, limit);
}

/** 결과에 남기는 항공 표본 수준 */
export interface FlightSampleLevel {
  level: "date" | "month" | "other-month" | "none";
  samples: number;
  /** 월 최저가는 실제 날짜 요금의 하한 참고값이다 */
  lowerBound: boolean;
}
export function flightSampleLevel(info: LiveFlightInfo | null): FlightSampleLevel {
  if (!info) return { level: "none", samples: 0, lowerBound: false };
  return { level: info.basis === "median" ? "other-month" : info.basis, samples: info.samples, lowerBound: info.basis === "month" };
}
export const STATIC_FLIGHT_COLLECTED_AT = directFlightReference.collectedAt;

/** 권역의 품질 기준(총점 4.5↑·리뷰 300↑) 통과 숙소 1박 평균 최저가(USD), 싼 순. 5곳 미만이면 null */
export function liveHotelPrices(regionKey: string): number[] | null {
  const list = live?.hotels[PILOT_CODE[regionKey] ?? regionKey];
  if (!list) return null;
  const prices = list.map(([usd]) => usd).filter((usd) => usd > 0).sort((a, b) => a - b);
  return prices.length >= 5 ? prices : null;
}

/** 권역의 숙소별 최근 평균 1박 최저가 [USD, 표본수, 숙소 키], 싼 순. 키가 없는 옛 요약이면 null */
export function liveHotelEntries(regionKey: string): { usd: number; samples: number; key: string }[] | null {
  const list = live?.hotels[PILOT_CODE[regionKey] ?? regionKey];
  if (!list || !list.some((x) => typeof x[2] === "string")) return null;
  return list.filter((x): x is [number, number, string] => x[0] > 0 && typeof x[2] === "string").map(([usd, samples, key]) => ({ usd, samples, key })).sort((a, b) => a.usd - b.usd);
}

/** 숙소 기준을 낮춰 계산한 권역이면 안내 문구, 아니면 null */
export function relaxedNotice(regionKey: string): string | null {
  const id = PILOT_CODE[regionKey] ?? regionKey;
  return live?.relaxed?.includes(id) ? `숙소가 적은 지역이라 숙소 기준을 ${live.relaxedRule || "4.0점·후기 100개 이상"}으로 낮춰 계산했어요.` : null;
}

function readCache(): { at: number; data: LiveSummary } | null {
  try {
    const v = JSON.parse(localStorage.getItem(CACHE_KEY) ?? "null");
    return v && Number.isFinite(v.at) && isSummary(v.data) ? v : null;
  } catch {
    return null;
  }
}


type SummaryStatus = "idle" | "loading" | "ready" | "error";
const initialState: { version: number; status: SummaryStatus } = { version: 0, status: "idle" };
let state = initialState;
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
const getSnapshot = () => state;
const getServerSnapshot = () => initialState;
function publish(status: SummaryStatus, changed = false) {
  if (state.status === status && !changed) return;
  state = { status, version: state.version + Number(changed) };
  listeners.forEach((listener) => listener());
}

function loadSummary() {
  if (request) return request;
  if (fetchedAt !== null && Date.now() - fetchedAt < FRESH_MS) return;
  const cached = readCache();
  if (cached && !live) {
    setLiveSummary(cached.data);
    const fresh = cached.data.flightMode === "nonstop" && Date.now() - cached.at < FRESH_MS;
    if (fresh) fetchedAt = cached.at;
    publish(fresh ? "ready" : state.status, true);
    if (fresh) return;
  }

  // 진행 중인 요청만 공유한다. 실패하면 마지막으로 읽은 가격을 유지하고 다음 진입/버튼에서 재시도한다.
  request = Promise.resolve().then(async () => {
    try {
      const response = await fetch(SUMMARY_URL, { signal: AbortSignal.timeout(6000), cache: "no-cache" });
      const data: unknown = response.ok ? await response.json() : null;
      if (!isSummary(data)) throw new Error("Price summary unavailable");
      setLiveSummary(data);
      fetchedAt = Date.now();
      try { localStorage.setItem(CACHE_KEY, JSON.stringify({ at: fetchedAt, data })); } catch {}
      publish("ready", true);
    } catch {
      publish("error");
    } finally {
      request = null;
    }
  });
  publish("loading");
  return request;
}

/** 최근 수집 가격의 상태와, 재계산에 쓸 버전 번호를 공유한다. */
export function useLivePriceStatus() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  useEffect(() => { void loadSummary(); }, []);
  return snapshot;
}

export function useLivePrices(): number {
  return useLivePriceStatus().version;
}

export function retryLivePrices() {
  if (state.status === "error") void loadSummary();
}

export interface PriceEvidence {
  source: string;
  observedAt: string | null;
  level: string;
  estimated: boolean;
  taxIncluded: boolean | null;
  expired: boolean;
}
function evidence(source: string, observedAt: string | null, level: string, estimated: boolean, recent: boolean): PriceEvidence {
  // 유효 기간은 수집기 집계에만 적용한다. 구형 요약 자체가 오래된 경우도 제외하되,
  // 갱신일을 개별 관측일로 표시하지 않는다. 정적 자료와 추정치는 기존 예산 참고값이다.
  const days = live?.windowDays;
  const age = Date.now() - Date.parse(observedAt ?? live?.updatedAt ?? "");
  const expired = recent && days != null && days > 0 && age >= days * 864e5;
  return { source, observedAt, level, estimated, taxIncluded: null, expired };
}
export function flightEvidence(info: LiveFlightInfo | null, source: "live" | "static") {
  const recent = source === "live";
  const period = info?.dates ?? info?.month;
  const observedAt = info?.observedAt ?? null;
  const level = info ? `${info.code} · ${period ?? "다른 달 중간값"} · ${info.basis === "month" ? "월 최저 참고가 · " : ""}표본 ${info.samples}건` : "표본 없음";
  return { ...evidence("Travelpayouts " + (recent ? "집계" : "정적"), observedAt, level, info?.basis !== "date", recent), code: info?.code ?? null, period };
}
export function hotelEvidence(regionKey: string, recent: boolean, count: number, estimated = false, hotelKey?: string) {
  if (estimated) return evidence("지역 숙박비 참고가", null, "실측 표본 없음", true, false);
  if (!recent) return evidence("Xotelo 정적", count ? "2026-10-31" : null, count ? `1박 가격대 · ${count}곳` : "표본 없음", false, false);
  const id = PILOT_CODE[regionKey] ?? regionKey;
  const rows = (live?.hotels[id] ?? []).filter(([usd,,key]) => usd > 0 && (!hotelKey || key === hotelKey));
  const dates = rows.map(([,,key]) => live?.observed?.[`${id}|${key}`]);
  // 숙소별 최신 표본 중 가장 이른 날을 유효성 기준으로 쓴다.
  const date = dates.length && dates.every(Boolean) ? dates.sort()[0] ?? null : null;
  return evidence(rows.length > 1 ? "Xotelo 집계(숙소별 최신 관측일 중 가장 이른 날)" : "Xotelo 집계", date, `1박 평균 · ${rows.length}곳 · ${rows.reduce((n,row) => n + row[1], 0)}건`, false, true);
}
export function priceEvidenceText(p: PriceEvidence) {
  return [p.source, p.level, p.observedAt ? "관측 " + p.observedAt : "관측일 미확인", p.level === "표본 없음" ? "가격 미확인" : p.estimated ? "참고가" : "수집 참고가",
    p.taxIncluded == null ? "세금 포함 미확인" : p.taxIncluded ? "세금 포함" : "세금 별도",
    p.expired ? "기간 만료" : ""].filter(Boolean).join(" · ");
}
