// 여행 도구(12/25 OTA 벤치마킹): 동선 지도 열기, 캘린더 파일, D-day, 준비물 체크리스트.
// 서버·유료 API 없이 브라우저에서만 만든다. 모르는 사실(비자·콘센트 모양 등)은 단정하지 않고 "확인" 항목으로 둔다.
import type { PlaceV1 } from "@/data/regionsV1";
import type { DayPrefs, Transport } from "@/lib/flow";
import { pointOf } from "@/lib/geo";
import type { RegionQuery } from "@/services/regionScore";
import type { DayPlan, TimeRow } from "@/services/itineraryV1";

/** 하루 방문 순서(오전 → 점심 → 오후 → 저녁 식사 → 야간). 좌표가 있는 곳만. */
export function dayStops(day: DayPlan): PlaceV1[] {
  const label = (l: string) => day.slots.find((s) => s.label === l)?.place;
  const order = [label("하루") ?? label("오전"), day.meals?.점심, label("오후"), day.meals?.저녁, label("저녁")];
  const out: PlaceV1[] = [];
  for (const p of order) if (p && pointOf(p) && out[out.length - 1]?.id !== p.id) out.push(p);
  return out;
}

const TRAVEL_MODE: Record<Transport, string> = { "택시·그랩": "driving", 렌터카: "driving", 대중교통: "transit", 도보: "walking" };
const coord = (p: PlaceV1) => { const c = pointOf(p)!; return `${c.lat.toFixed(6)},${c.lon.toFixed(6)}`; };

/** 구글 지도 길찾기 주소(키 불필요). 2곳 미만이면 null. 경유지는 구글 지도 URL 한도(9곳) 안에서 자른다. */
export function dayRouteUrl(day: DayPlan, transport: Transport = "택시·그랩"): string | null {
  const stops = dayStops(day);
  if (stops.length < 2) return null;
  const mid = stops.slice(1, -1).slice(0, 9);
  const params = new URLSearchParams({ api: "1", origin: coord(stops[0]), destination: coord(stops[stops.length - 1]), travelmode: TRAVEL_MODE[transport] ?? "driving" });
  if (mid.length) params.set("waypoints", mid.map(coord).join("|"));
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

/** 장소가 한 곳뿐인 날(종일 테마파크 등)은 그 위치를 연다. */
export function dayPlaceUrl(day: DayPlan): string | null {
  const stops = dayStops(day);
  return stops.length === 1 ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coord(stops[0]))}` : null;
}

// ---------- 캘린더(.ics) ----------
const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
const stamp = (date: string, hhmm: string) => `${date.replace(/-/g, "")}T${hhmm.replace(":", "")}00`;
const addDay = (date: string) => { const d = new Date(`${date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

/** 일정 시간표를 캘린더 파일로. 현지 시각 그대로(시간대 없음) 넣어 여행지에서 폰 시계와 맞는다. */
export function buildIcs(regionName: string, days: { date: string; rows: TimeRow[] }[], uidSeed: string): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TripFlip//KO", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(`${regionName} 여행 (트립플립)`)}`];
  let n = 0;
  days.forEach((d, di) => {
    for (const row of d.rows) {
      if ((row.kind !== "visit" && row.kind !== "meal") || !row.end || !/^\d\d:\d\d$/.test(row.time) || !/^\d\d:\d\d$/.test(row.end)) continue;
      // 자정 넘는 종료(예: 23:30~00:30)는 다음 날로 넘긴다.
      const endDate = row.end < row.time ? addDay(d.date) : d.date;
      lines.push("BEGIN:VEVENT", `UID:${uidSeed}-${di + 1}-${n++}@tripflip.co.kr`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`,
        `DTSTART:${stamp(d.date, row.time)}`, `DTEND:${stamp(endDate, row.end)}`, `SUMMARY:${icsText(`[${di + 1}일차] ${row.title}`)}`);
      if (row.sub) lines.push(`DESCRIPTION:${icsText(`${row.sub}\n이동·체류 시간은 예상값이에요.`)}`);
      lines.push("END:VEVENT");
    }
  });
  lines.push("END:VCALENDAR");
  // RFC 5545: 75바이트 넘는 줄은 접는다(한글 안전하게 글자 단위로 근사).
  return lines.map((l) => { const parts: string[] = []; let s = l; while (s.length > 60) { parts.push(s.slice(0, 60)); s = s.slice(60); } parts.push(s); return parts.join("\r\n "); }).join("\r\n") + "\r\n";
}

// ---------- D-day ----------
/** 오늘 기준 여행 상태. today는 YYYY-MM-DD(사용자 기기 날짜). */
export function tripCountdown(startDate: string, endDate: string, today: string): { kind: "before" | "during" | "after"; label: string } {
  const day = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10))) / 86400000;
  const t = day(today), s = day(startDate), e = day(endDate);
  if (t < s) return { kind: "before", label: s - t === 0 ? "D-day" : `D-${s - t}` };
  if (t <= e) return { kind: "during", label: `여행 ${t - s + 1}일차` };
  return { kind: "after", label: "다녀온 여행" };
}
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// ---------- 준비물·출발 전 할 일 ----------
export interface CheckItem { id: string; group: "출발 전 할 일" | "서류·돈" | "전자기기" | "옷·날씨" | "아이" | "건강"; label: string; why?: string }
export interface WeatherHint { judge: string; hot?: boolean; tmax?: number; rainDays?: number }

/** 동행·날씨·테마에 맞춘 체크리스트. 날씨 근거가 없으면 날씨 항목을 만들지 않는다. */
export function buildChecklist(q: RegionQuery, weather?: WeatherHint | null, _prefs?: DayPrefs): CheckItem[] {
  const items: CheckItem[] = [
    { id: "passport-6m", group: "출발 전 할 일", label: "여권 유효기간 확인", why: "많은 나라가 입국일 기준 6개월 이상 남아 있기를 요구해요" },
    { id: "entry-rules", group: "출발 전 할 일", label: "비자·입국 신고 확인 (외교부 해외안전여행)" },
    { id: "esim", group: "출발 전 할 일", label: "eSIM·로밍 준비" },
    { id: "insurance", group: "출발 전 할 일", label: "여행자보험 가입" },
    { id: "money", group: "출발 전 할 일", label: "환전·해외결제 카드 준비" },
    { id: "docs", group: "서류·돈", label: "여권 · 항공권 · 숙소 예약 확인서(캡처)" },
    { id: "card", group: "서류·돈", label: "해외결제 카드 · 소액 현금" },
    { id: "charger", group: "전자기기", label: "충전기 · 보조배터리(기내 휴대)" },
    { id: "adapter", group: "전자기기", label: "멀티어댑터 (여행지 콘센트 모양 확인)" },
  ];
  const kids = q.children ?? [];
  if (kids.length) {
    items.push({ id: "kid-meds", group: "아이", label: "아이 해열제·상비약 · 체온계" });
    items.push({ id: "kid-snack", group: "아이", label: "기내 간식 · 장난감 · 태블릿 영상 미리 받기" });
    if (kids.some((c) => c.band === "영아" || c.band === "유아" || (typeof c.actualAge === "number" && c.actualAge < 6))) {
      items.push({ id: "stroller", group: "아이", label: "휴대용 유모차 (항공사 무료 위탁 여부 확인)" });
      items.push({ id: "diaper", group: "아이", label: "기저귀 · 물티슈 · 여벌옷" });
    }
  }
  if (q.elders) items.push({ id: "elder-meds", group: "건강", label: "부모님 복용약 · 처방전 사본" });
  items.push({ id: "meds", group: "건강", label: "소화제 · 진통제 · 밴드" });
  const themes = new Set<string>([q.main, ...(q.subs ?? []), ...(q.interests ?? [])]);
  if (themes.has("휴양")) items.push({ id: "swim", group: "옷·날씨", label: "수영복 · 래시가드 · 아쿠아슈즈" });
  if (weather && weather.judge !== "미확인") {
    if (/우기/.test(weather.judge) || (weather.rainDays ?? 0) >= 12) items.push({ id: "rain", group: "옷·날씨", label: "우산 · 방수 신발", why: `${weather.judge}${weather.rainDays != null ? ` · 비 온 날 평균 ${Math.round(weather.rainDays)}일` : ""}` });
    if (weather.hot || (weather.tmax ?? 0) >= 30) items.push({ id: "heat", group: "옷·날씨", label: "선크림 · 모자 · 얇은 옷", why: weather.tmax != null ? `낮 최고 평균 ${Math.round(weather.tmax)}℃` : undefined });
    if ((weather.tmax ?? 99) < 10) items.push({ id: "cold", group: "옷·날씨", label: "패딩 · 장갑 · 핫팩", why: weather.tmax != null ? `낮 최고 평균 ${Math.round(weather.tmax)}℃` : undefined });
  }
  return items;
}

export const CHECK_GROUP_ORDER: CheckItem["group"][] = ["출발 전 할 일", "서류·돈", "전자기기", "옷·날씨", "아이", "건강"];

// ---------- 가계부·N빵 ----------
export interface Expense { id: string; title: string; krw: number; payer: number }
/** 누가 얼마를 냈는지로 1/N 정산. 보낼 사람 → 받을 사람 최소 송금 목록(원 단위 반올림). */
export function settle(people: number, expenses: Expense[]): { total: number; share: number; paid: number[]; transfers: { from: number; to: number; krw: number }[] } {
  const paid = Array.from({ length: people }, () => 0);
  for (const e of expenses) if (e.payer >= 0 && e.payer < people && Number.isFinite(e.krw) && e.krw > 0) paid[e.payer] += e.krw;
  const total = paid.reduce((a, b) => a + b, 0);
  const share = people ? total / people : 0;
  const bal = paid.map((p, i) => ({ i, v: p - share }));
  const give = bal.filter((b) => b.v < -0.5).sort((a, b) => a.v - b.v);
  const get = bal.filter((b) => b.v > 0.5).sort((a, b) => b.v - a.v);
  const transfers: { from: number; to: number; krw: number }[] = [];
  let gi = 0, ri = 0;
  while (gi < give.length && ri < get.length) {
    const amt = Math.min(-give[gi].v, get[ri].v);
    if (Math.round(amt) > 0) transfers.push({ from: give[gi].i, to: get[ri].i, krw: Math.round(amt) });
    give[gi].v += amt;
    get[ri].v -= amt;
    if (give[gi].v > -0.5) gi++;
    if (get[ri].v < 0.5) ri++;
  }
  return { total, share: Math.round(share), paid, transfers };
}
/** 정산 참여자 이름: 입력한 구성원 이름(어른 우선), 없으면 "나·동행n" */
export function payerNames(q: RegionQuery): string[] {
  const named = (q.members ?? []).filter((m) => (m.age ?? 99) >= 19).map((m) => m.name?.trim()).filter((n): n is string => !!n);
  if (named.length >= 2) return named;
  const n = Math.max(1, q.adults || 1);
  return Array.from({ length: n }, (_, i) => (i === 0 ? "나" : `동행${i}`));
}
