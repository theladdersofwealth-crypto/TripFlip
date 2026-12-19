// TripFlip 가격 수집 Worker (Cloudflare 무료 플랜)
// - 항공권: Travelpayouts Data API, 하루 4회 → KV flight-prices/날짜_UTC시
// - 숙소: Xotelo /api/rates, 고정 목록(hotels.json) × 체크인 14/30/60일 뒤 → KV hotel-rates/날짜/part-NN
// - 위키 조회수: 매월 2일 5분마다 45건 → KV wiki-pageviews/YYYY-MM/part-NNN (권역 물가는 Xotelo 목록 고장으로 보류)
// - 평균가: 수집마다 agg/flight|hotel/날짜 에 더하고 최근 14일로 summary/latest 갱신 → GET /summary
// - 공개 읽기: GET /summary, GET /flight-latest (앱용)
// - 잠긴 읽기(헤더 x-read-key 또는 &k= = 시크릿 READ_KEY): /list?prefix=..., /get?key=..., /hotel-rates?date=YYYY-MM-DD, /wiki-pageviews, /discover
import HOTELS from "./hotels.json";
import WIKI from "./wiki-titles.json";
import { flightCollectionScope } from "./flight-scope.js";
import { buildSummary, mergeFlightAgg, mergeHotelAgg, SUMMARY_DAYS } from "./summary.js";
import TARGETS from "./discover-targets.json";
import TA_HINTS from "./ta-hints.json";
import EN_NAMES from "./en-names.json";
import { RELAXED, discoverRegion, discoverBySearch } from "./discover.js";

const FIELDS = ["destination", "departure_at", "return_at", "price", "airline", "transfers", "return_transfers", "duration"];
const ORIGIN = "ICN";
const AHEAD_DAYS = [14, 30, 60];
const BATCH = 40; // 묶음당 숙소 요청 수 (재시도 포함 외부 요청 50회 이하)
const START_MIN = 30; // 00:30 UTC(09:30 KST)부터
const TTL = 60 * 60 * 24 * 400; // 약 13개월 보관

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ymd = (d) => d.toISOString().slice(0, 10);

// ---------- 항공권 ----------
async function fetchMonth(token, destination, month) {
  const p = new URLSearchParams({ origin: ORIGIN, ...(destination ? { destination } : {}), departure_at: month, currency: "krw", market: "kr", sorting: "price", one_way: "false", direct: "true", limit: "1000", token });
  try {
    const res = await fetch(`https://api.travelpayouts.com/aviasales/v3/prices_for_dates?${p}`, { signal: AbortSignal.timeout(20000) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) return { error: `${res.status} ${body.error ?? ""}`.trim() };
    return { rows: (body.data ?? []).map((t) => FIELDS.map((f) => t[f] ?? null)) };
  } catch (e) {
    return { error: String(e?.message ?? e) };
  }
}
async function collectFlights(env, now) {
  if (!env.TRAVELPAYOUTS_TOKEN) throw new Error("TRAVELPAYOUTS_TOKEN 없음");
  const { worldMonths, routes } = flightCollectionScope(now);
  const result = { collectedAt: now.toISOString(), source: "Travelpayouts Aviasales Data API (최근 48시간 검색 캐시)", origin: ORIGIN, currency: "KRW", fields: FIELDS, routes: {}, world: { months: {} } };
  for (const { airport: code, name, months } of routes) {
    const route = { name, months: {} };
    for (const m of months) {
      const r = await fetchMonth(env.TRAVELPAYOUTS_TOKEN, code, m);
      route.months[m] = r.error ? { error: r.error } : r.rows;
    }
    result.routes[code] = route;
  }
  for (const m of worldMonths) {
    const r = await fetchMonth(env.TRAVELPAYOUTS_TOKEN, null, m);
    result.world.months[m] = r.error ? { error: r.error } : r.rows;
  }
  const key = `flight-prices/${ymd(now)}_${String(now.getUTCHours()).padStart(2, "0")}`;
  await env.DATA.put(key, JSON.stringify(result), { expirationTtl: TTL });
  await env.DATA.put("flight-latest-key", key); // 앱이 읽는 /flight-latest 가 목록 조회 없이 찾도록
  await refreshFx(env, now);
  await addFlightAgg(env, now, result);
  await rebuildSummary(env, now);
  return key;
}

// ---------- 환율 (무료 ECB Frankfurter API, 하루 1회) ----------
async function refreshFx(env, now) {
  const today = ymd(now);
  const cur = await getJson(env, "fx/latest");
  if (cur && cur.fetchedDay === today && typeof cur.krwPerUsd === "number") return cur;
  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=KRW", {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return cur;
    const body = await res.json().catch(() => null);
    const rate = body?.rates?.KRW;
    if (typeof rate !== "number" || !Number.isFinite(rate) || rate <= 500 || rate >= 5000) return cur;
    const next = {
      krwPerUsd: Math.round(rate * 10) / 10,
      observedAt: typeof body?.date === "string" ? body.date : today,
      fetchedDay: today,
      source: "ECB (Frankfurter)",
    };
    await env.DATA.put("fx/latest", JSON.stringify(next), { expirationTtl: AGG_TTL });
    return next;
  } catch {
    return cur;
  }
}

// ---------- 평균가 (앱이 읽는 값) ----------
// 수집할 때마다 날짜별 합계(agg/…/날짜)에 더하고, 최근 SUMMARY_DAYS일 합계로 summary/latest 를 다시 만든다.
// 큰 원본을 다시 읽지 않아 무료 플랜 CPU 한도 안에서 돈다.
const AGG_TTL = 60 * 60 * 24 * 60;
async function getJson(env, key) {
  const v = await env.DATA.get(key);
  return v ? JSON.parse(v) : null;
}
async function addFlightAgg(env, now, result) {
  const key = `agg/flight-direct/${ymd(now)}`;
  await env.DATA.put(key, JSON.stringify(mergeFlightAgg(await getJson(env, key), result)), { expirationTtl: AGG_TTL });
}
async function addHotelAgg(env, now, rows) {
  const key = `agg/hotel/${ymd(now)}`;
  await env.DATA.put(key, JSON.stringify(mergeHotelAgg(await getJson(env, key), rows)), { expirationTtl: AGG_TTL });
}
async function rebuildSummary(env, now) {
  const fd = [], hd = [];
  for (let i = 0; i < SUMMARY_DAYS; i++) {
    const d = ymd(new Date(now.getTime() - i * 864e5));
    const [a, b] = await Promise.all([getJson(env, `agg/flight-direct/${d}`), getJson(env, `agg/hotel/${d}`)]);
    if (a) fd.push({ ...a, observedAt: d });
    if (b) hd.push({ ...b, observedAt: d });
  }
  if (!fd.length) {
    // 첫 직항 집계 전에는 기존 합계 대신 원본 한 회차를 다시 거른다.
    const key = await env.DATA.get("flight-latest-key");
    const raw = key ? await getJson(env, key) : null;
    if (raw && now.getTime() - Date.parse(raw.collectedAt) < SUMMARY_DAYS * 864e5) fd.push({ ...mergeFlightAgg(null, raw), observedAt: raw.collectedAt });
  }
  const ext = await getJson(env, "hotels-ext");
  const fx = await getJson(env, "fx/latest");
  const relaxed = Object.entries(ext?.regions ?? {}).filter(([, r]) => r.relaxed).map(([id]) => id);
  await env.DATA.put("summary/latest", JSON.stringify(buildSummary(fd, hd, now, relaxed, RELAXED.label, fx)));
}

// ---------- 숙소 ----------
function hotelJobs(now, ext) {
  const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const stay = (n) => ({ chkIn: ymd(new Date(base + n * 864e5)), chkOut: ymd(new Date(base + (n + 1) * 864e5)) });
  const stays = AHEAD_DAYS.map(stay);
  const rotate = Math.floor(base / 864e5) % AHEAD_DAYS.length; // 시범 외 권역은 하루 1회, 14·30·60일 뒤를 날마다 돌아가며
  const jobs = [];
  const all = { ...HOTELS.regions, ...Object.fromEntries(Object.entries(ext?.regions ?? {}).map(([id, r]) => [id, { ...r, stays: 1 }])) };
  for (const [region, r] of Object.entries(all)) {
    const mine = r.stays === 1 ? [stays[rotate]] : stays;
    for (const [key] of r.hotels) for (const s of mine) jobs.push({ region, key, ...s });
  }
  return { stays, jobs };
}
async function rates(key, chkIn, chkOut, budget) {
  const url = `https://data.xotelo.com/api/rates?hotel_key=${key}&chk_in=${chkIn}&chk_out=${chkOut}&currency=USD`;
  let last;
  for (let i = 0; i < 2 && budget.left > 0; i++) {
    budget.left--;
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      const text = await res.text();
      let body = null;
      try { body = JSON.parse(text); } catch {}
      if (res.ok && body && !body.error) return { ok: true, rates: body.result?.rates ?? [] };
      last = { http: res.status, error: body?.error ?? null, snippet: text.slice(0, 160) };
      if (!(res.status === 429 || res.status >= 500)) break;
    } catch (e) {
      last = { network: String(e?.message ?? e) };
    }
    await sleep(3000);
  }
  return { ok: false, ...last };
}
async function collectHotelBatch(env, now, index, size = BATCH) {
  const { stays, jobs } = hotelJobs(now, await getJson(env, "hotels-ext"));
  const slice = jobs.slice(index * size, index * size + size);
  if (!slice.length) return null;
  const budget = { left: 48 };
  const rows = [];
  const errors = [];
  for (const j of slice) {
    const out = await rates(j.key, j.chkIn, j.chkOut, budget);
    if (!out.ok) { errors.push({ key: j.key, chk_in: j.chkIn, ...out }); }
    else {
      const list = out.rates.filter((x) => typeof x.rate === "number" && x.rate > 0);
      const min = list.reduce((a, b) => (a && a.rate <= b.rate ? a : b), null);
      rows.push([j.region, j.key, j.chkIn, min?.rate ?? null, min?.name ?? null, list.map((x) => [x.code, x.rate])]);
    }
    await sleep(800);
  }
  const key = `hotel-rates/${ymd(now)}/part-${String(index).padStart(2, "0")}`;
  const total = Math.ceil(jobs.length / BATCH);
  await env.DATA.put(key, JSON.stringify({ collectedAt: now.toISOString(), index, total, stays, requests: slice.length, failed: errors.length, rows, errors: errors.slice(0, 5) }), { expirationTtl: TTL });
  await addHotelAgg(env, now, rows);
  if (index === total - 1) await rebuildSummary(env, now);
  return key;
}
async function mergedHotelRates(env, date, offset = 0, limit = 40) {
  const list = await env.DATA.list({ prefix: `hotel-rates/${date}/` });
  const names = list.keys.map((k) => k.name).sort();
  const parts = [];
  for (const k of names.slice(offset, offset + limit)) parts.push(JSON.parse(await env.DATA.get(k)));
  if (!parts.length) return null;
  const total = parts[0].total;
  const regions = {};
  let req = 0, fail = 0;
  for (const p of parts) {
    req += p.requests; fail += p.failed;
    for (const [region, ...row] of p.rows) {
      regions[region] ??= { name: HOTELS.regions[region]?.name, hotels: HOTELS.regions[region]?.hotels.length, rows: [] };
      regions[region].rows.push(row);
    }
  }
  for (const r of Object.values(regions)) r.priced = r.rows.filter((x) => x[2] != null).length;
  const status = names.length < total ? "partial" : fail / req >= 0.5 ? "failed" : "complete";
  // 무료 플랜은 요청 하나에 조각 40개까지 읽는다. 더 있으면 nextOffset 으로 이어서 부른다.
  const nextOffset = offset + limit < names.length ? offset + limit : null;
  return { collectedAt: parts[0].collectedAt, source: "Xotelo /api/rates (TripAdvisor 기반, 비공식). 고정 숙소 목록", currency: "USD", priceUnit: "1박 객실(세금 미포함일 수 있음)", stays: parts[0].stays, fields: ["key", "chk_in", "min_rate", "min_provider", "rates"], status, parts: `${names.length}/${total}`, shown: `${offset}-${offset + parts.length}`, nextOffset, requests: req, failedRequests: fail, regions };
}


// ---------- 위키 조회수 (매월 2일, 5분마다 45건) ----------
const WIKI_BATCH = 45;
function wikiPeriod(now) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
  const start = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - 11, 1));
  const f = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");
  return { start: f(start), end: f(end), label: end.toISOString().slice(0, 7) };
}
async function collectWikiBatch(env, now, index) {
  const p = wikiPeriod(now);
  const slice = WIKI.jobs.slice(index * WIKI_BATCH, (index + 1) * WIKI_BATCH);
  if (!slice.length) return null;
  const rows = [];
  const errors = [];
  for (const [id, w, title] of slice) {
    const t = encodeURIComponent(title.replaceAll(" ", "_"));
    try {
      const r = await fetch(`https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/${w}.wikipedia/all-access/user/${t}/monthly/${p.start}/${p.end}`, { headers: { "User-Agent": "TripFlip/0.1 (https://tripflip.ohysky0127.workers.dev; data collection)", Accept: "application/json" }, signal: AbortSignal.timeout(15000) });
      if (r.status === 404) rows.push([id, w, title, 0]);
      else if (!r.ok) errors.push(`${w}:${title} ${r.status}`);
      else rows.push([id, w, title, ((await r.json()).items ?? []).reduce((s, x) => s + x.views, 0)]);
    } catch (e) {
      errors.push(`${w}:${title} ${e?.message ?? e}`);
    }
    await sleep(200);
  }
  const key = `wiki-pageviews/${p.label}/part-${String(index).padStart(3, "0")}`;
  await env.DATA.put(key, JSON.stringify({ period: p, index, total: Math.ceil(WIKI.jobs.length / WIKI_BATCH), rows, errors }), { expirationTtl: TTL });
  return key;
}
// 예전 형식(wiki-pageviews/YYYY-MM.json)으로 합친다
async function mergedWiki(env, label) {
  const list = await env.DATA.list({ prefix: `wiki-pageviews/${label}/` });
  if (!list.keys.length) return null;
  const places = {};
  for (const [id, qid] of Object.entries(WIKI.qid)) places[id] = { qid, ko: null, en: null };
  let period, total, errors = [];
  for (const k of list.keys) {
    const part = JSON.parse(await env.DATA.get(k.name));
    period = part.period; total = part.total; errors = errors.concat(part.errors);
    for (const [id, w, title, views] of part.rows) places[id][w] = { title, views };
  }
  const v = Object.values(places);
  return { source: "Wikimedia Pageviews API (user agent, all-access, monthly sum). 문서 제목은 2026-10 위키데이터 기준 고정", generatedAt: new Date().toISOString(), period: { start: period.start, end: period.end }, parts: `${list.keys.length}/${total}`, summary: { places: v.length, koArticle: v.filter((r) => r.ko).length, enArticle: v.filter((r) => r.en).length, errors: errors.length }, errors: errors.slice(0, 50), places };
}

// ---------- 숙소 목록 찾기 (목록이 없던 권역) ----------
const DISCOVER_PER_RUN = 8;
const DISCOVER_VERSION = 4; // 2: 가격대 요구 제거 + 도시 번호 힌트, 3: 영문 이름 검색으로 번호 찾기
async function discoverStep(env, now) {
  const state = (await getJson(env, "discover/state")) ?? { done: {} };
  // 찾는 방식이 바뀌면(v) 이전에 실패한 곳을 다시 시도한다
  if (state.v !== DISCOVER_VERSION) { state.done = Object.fromEntries(Object.entries(state.done).filter(([, d]) => d.ok)); state.v = DISCOVER_VERSION; }
  const ext = (await getJson(env, "hotels-ext")) ?? { regions: {} };
  const today = ymd(now);
  const budget = { left: 44 };
  let n = 0;
  for (const t of TARGETS) {
    if (n >= DISCOVER_PER_RUN || budget.left < 4) break;
    const d = state.done[t.id];
    if (d && (d.ok || d.tries >= 3 || d.day === today)) continue; // 실패한 곳은 하루 한 번만, 3번까지 다시 시도
    let res = await discoverRegion(t, budget, TA_HINTS);
    if (res.retry) break;
    if (false && !(res.ok && res.hotels.length) && EN_NAMES[t.id]) { // Xotelo 검색은 RapidAPI 전용(401)이라 쓰지 않는다
      const bySearch = await discoverBySearch(t, EN_NAMES[t.id], budget, [t.ta, ...(TA_HINTS[t.id] ?? []), res.ta].filter(Boolean));
      if (bySearch.retry) break;
      if (bySearch.ok && bySearch.hotels.length) res = bySearch;
      else res = { ...res, error: `${res.error ?? "기준 미달"} → ${bySearch.error ?? "검색도 실패"}` };
    }
    n++;
    const tries = (d?.tries ?? 0) + (res.ok ? 0 : 1);
    if (res.ok && res.hotels.length) {
      ext.regions[t.id] = { name: t.name, ta: res.ta, relaxed: res.relaxed, hotels: res.hotels, discoveredAt: now.toISOString() };
      state.done[t.id] = { ok: true, day: today, relaxed: res.relaxed, hotels: res.hotels.length, passed: res.passed, scanned: res.scanned };
    } else {
      state.done[t.id] = { ok: false, day: today, tries, error: res.error ?? (res.ok ? `기준을 낮춰도 ${RELAXED.label} 숙소가 5곳 미만 (스캔 ${res.scanned}곳)` : "알 수 없음"), ...(res.ok ? { scanned: res.scanned, passed: res.passed } : {}) };
    }
  }
  await env.DATA.put("hotels-ext", JSON.stringify(ext));
  await env.DATA.put("discover/state", JSON.stringify(state));
  return n;
}

// ---------- 진입점 ----------
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export default {
  async scheduled(event, env, ctx) {
    const now = new Date(event.scheduledTime);
    if (event.cron.startsWith("0 0,6,12,18")) {
      console.log("항공권 저장", await collectFlights(env, now));
      return;
    }
    if (event.cron.endsWith(" 2 * *")) {
      const idx = (now.getUTCHours() * 60 + now.getUTCMinutes()) / 5;
      const key = Number.isInteger(idx) ? await collectWikiBatch(env, now, idx) : null;
      if (key) console.log("위키 저장", key);
      return;
    }
    const minutes = now.getUTCHours() * 60 + now.getUTCMinutes() - START_MIN;
    if (minutes < 0 || minutes % 5) return;
    const key = await collectHotelBatch(env, now, minutes / 5);
    if (key) console.log("숙소 저장", key);
    // 오늘 숙소 묶음이 끝난 뒤 남는 5분 칸에서 숙소 목록 없던 권역을 회당 8곳씩 찾는다
    else console.log("숙소 목록 찾기", await discoverStep(env, now));
  },
  async fetch(req, env) {
    // 헤더 x-read-key 또는 주소 뒤 &k=… (/get 의 ?key= 는 데이터 이름이라 겹치지 않게 k. GPT·제미나이에 주소째 줄 수 있게)
    const canRead = (r, e) => !!e.READ_KEY && safeEqual(r.headers.get("x-read-key") || new URL(r.url).searchParams.get("k") || "", e.READ_KEY);
    const u = new URL(req.url);
    const json = (v, s = 200) => new Response(JSON.stringify(v), { status: s, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } });
    // 수동 실행(점검용): 헤더 x-run-key 가 시크릿 RUN_KEY 와 같을 때만
    if (u.pathname === "/run") {
      if (!env.RUN_KEY || req.headers.get("x-run-key") !== env.RUN_KEY) return json({ error: "권한 없음" }, 403);
      const now = new Date();
      const job = u.searchParams.get("job");
      if (job === "flight") return json({ saved: await collectFlights(env, now) });
      if (job === "wiki") return json({ saved: await collectWikiBatch(env, now, Number(u.searchParams.get("i") ?? 0)) });
      if (job === "hotel") return json({ saved: await collectHotelBatch(env, now, Number(u.searchParams.get("i") ?? 0), Number(u.searchParams.get("n") ?? BATCH)) });
      // 예전 원본으로 날짜별 합계 다시 만들기: job=backfill&date=YYYY-MM-DD (그 날짜 합계를 덮어씀)
      if (job === "backfill") {
        const date = u.searchParams.get("date") ?? "";
        const fl = await env.DATA.list({ prefix: `flight-prices/${date}_` });
        let fa = null;
        for (const k of fl.keys) fa = mergeFlightAgg(fa, await getJson(env, k.name));
        if (fa) await env.DATA.put(`agg/flight-direct/${date}`, JSON.stringify(fa), { expirationTtl: AGG_TTL });
        const hl = await env.DATA.list({ prefix: `hotel-rates/${date}/` });
        let ha = null;
        for (const k of hl.keys) ha = mergeHotelAgg(ha, (await getJson(env, k.name)).rows);
        if (ha) await env.DATA.put(`agg/hotel/${date}`, JSON.stringify(ha), { expirationTtl: AGG_TTL });
        return json({ date, flightSnapshots: fa?.snapshots ?? 0, hotelBatches: ha?.batches ?? 0 });
      }
      if (job === "summary") { await rebuildSummary(env, now); return json({ ok: true }); }
      return json({ error: "job=flight|hotel|wiki|backfill|summary" }, 400);
    }
    // 원본 데이터 조회는 잠금: x-read-key 헤더나 &k= 가 시크릿 READ_KEY 와 같을 때만 (앱은 /summary·/flight-latest만 씀)
    const locked = ["/list", "/get", "/hotel-rates", "/wiki-pageviews", "/discover"];
    if (locked.includes(u.pathname) && !canRead(req, env)) return json({ error: "권한 없음" }, 403);
    // 앱이 읽는 최신 항공 스냅샷 1개 (실제 항공편 팝업)
    if (u.pathname === "/flight-latest") {
      let key = await env.DATA.get("flight-latest-key");
      if (!key) {
        let cursor, keys = [];
        do {
          const r = await env.DATA.list({ prefix: "flight-prices/", cursor });
          keys = keys.concat(r.keys.map((k) => k.name));
          cursor = r.list_complete ? undefined : r.cursor;
        } while (cursor);
        key = keys.filter((k) => /^flight-prices\/\d{4}-\d{2}-\d{2}_\d{2}$/.test(k)).sort().at(-1);
        if (key) await env.DATA.put("flight-latest-key", key);
      }
      const v = key ? await env.DATA.get(key) : null;
      return v ? new Response(v, { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=1800" } }) : json({ error: "없음" }, 404);
    }
    if (u.pathname === "/list") {
      const r = await env.DATA.list({ prefix: u.searchParams.get("prefix") ?? "", cursor: u.searchParams.get("cursor") ?? undefined });
      return json({ keys: r.keys.map((k) => k.name), cursor: r.list_complete ? null : r.cursor });
    }
    if (u.pathname === "/get") {
      const v = await env.DATA.get(u.searchParams.get("key") ?? "");
      return v ? new Response(v, { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } }) : json({ error: "없음" }, 404);
    }
    // 앱이 읽는 최근 평균가 (수집할 때마다 갱신)
    if (u.pathname === "/summary") {
      const v = await env.DATA.get("summary/latest");
      return v ? new Response(v, { headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=600" } }) : json({ error: "없음" }, 404);
    }
    if (u.pathname === "/discover") {
      const st = (await getJson(env, "discover/state")) ?? { done: {} };
      const ext = (await getJson(env, "hotels-ext")) ?? { regions: {} };
      const e = Object.entries(st.done);
      return json({ targets: TARGETS.length, tried: e.length, ok: e.filter(([, v]) => v.ok).length, strict: Object.values(ext.regions).filter((r) => !r.relaxed).length, relaxed: Object.values(ext.regions).filter((r) => r.relaxed).length, failed: Object.fromEntries(e.filter(([, v]) => !v.ok).map(([k, v]) => [k, v.error])) });
    }
    if (u.pathname === "/hotel-rates") {
      const v = await mergedHotelRates(env, u.searchParams.get("date") ?? ymd(new Date()), Number(u.searchParams.get("offset") ?? 0));
      return v ? json(v) : json({ error: "없음" }, 404);
    }
    if (u.pathname === "/wiki-pageviews") {
      const v = await mergedWiki(env, u.searchParams.get("month") ?? wikiPeriod(new Date()).label);
      return v ? json(v) : json({ error: "없음" }, 404);
    }
    return json({ ok: true, routes: ["/summary", "/flight-latest"] });
  },
};
