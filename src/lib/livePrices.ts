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
export interface LiveFlightInfo { krw: number; basis: "date" | "month" | "median"; month: string | null; samples: number; method?: "trim10"; dates?: string }
type FlightMonths = Record<string, Record<string, readonly (number | string | undefined)[]>>;
type FlightDates = Record<string, Record<string, readonly (number | undefined)[]>>;
const validSample = (v: unknown): v is readonly [number, number, ...unknown[]] =>
  Array.isArray(v) && typeof v[0] === "number" && Number.isFinite(v[0]) && v[0] > 0 && typeof v[1] === "number" && Number.isInteger(v[1]) && v[1] > 0;
function dateInfo(dates: FlightDates | undefined, regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  const codes = flightCodes(regionKey);
  if (!codes || !dates || !startDate || !endDate) return null;
  const key = `${startDate}/${endDate}`;
  // 공항 코드 표본을 도시 코드 표본보다 우선한다.
  const hit = [dates[codes.airport]?.[key], dates[codes.city]?.[key]].find(validSample);
  return hit ? { krw: Number(hit[0]), basis: "date", month: startDate.slice(0, 7), samples: Number(hit[1]), dates: key } : null;
}
function nonstopInfo(data: FlightMonths, regionKey: string, startDate?: string): LiveFlightInfo | null {
  const codes = flightCodes(regionKey);
  if (!codes) return null;
  const months = Object.fromEntries(Object.entries({ ...data[codes.airport], ...data[codes.city] }).filter(([, v]) => validSample(v)));
  const m = startDate?.slice(0, 7);
  if (m && months[m]) return { krw: Number(months[m][0]), basis: "month", month: m, samples: Number(months[m][1]), ...(months[m][2] === "trim10" ? { method: "trim10" as const } : {}) };
  const vals = Object.values(months).map((v) => Number(v[0]));
  return vals.length ? { krw: Math.round(median(vals) / 1000) * 1000, basis: "median", month: null, samples: Object.values(months).reduce((s, v) => s + Number(v[1]), 0) } : null;
}
export function liveFlightInfo(regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  // 기존 캐시에는 경유가 섞였을 수 있으므로 숙소만 계속 읽는다.
  if (live?.flightMode !== "nonstop") return null;
  return dateInfo(live.flightDates, regionKey, startDate, endDate) ?? nonstopInfo(live.flights, regionKey, startDate);
}
export function liveFlightKrw(regionKey: string, startDate?: string): number | null {
  return liveFlightInfo(regionKey, startDate)?.krw ?? null;
}
const staticReference = directFlightReference as { flights: FlightMonths; dates?: FlightDates };
export function staticFlightInfo(regionKey: string, startDate?: string, endDate?: string): LiveFlightInfo | null {
  return dateInfo(staticReference.dates, regionKey, startDate, endDate) ?? nonstopInfo(staticReference.flights, regionKey, startDate);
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
