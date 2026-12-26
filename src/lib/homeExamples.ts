import type { Concept } from "@/data/regionsV1";
import { normalizeParty, type TravelMember } from "@/lib/travelParty";
import { addCalendarDays } from "@/lib/travelDates";
import { DEFAULT_QUERY } from "@/lib/flow";
import { scoreRegions, type RegionQuery } from "@/services/regionScore";
import { alignCardLandmark } from "@/lib/cardLandmark";
import { cellLabel, cellStops, emptyBoard, isSpecial, NEARBY_MEAL, PARK_MEAL, TRIP_MEAL, type SlotKey } from "@/services/planner";

// 첫 화면 "이렇게 추천해 드려요" 예시 카드(12/25 형님 ㄱㄱ).
// 손으로 쓴 결과가 아니라, 빌드할 때 실제 추천 엔진(scoreRegions)과 일정 엔진(emptyBoard)을 돌린 값을 그대로 보여 준다.
// 결과 파일: public/search/home-examples.json (scripts/build-home-examples.ts, npm run search:index에 포함)

export interface HomeExamplePersona {
  id: string;
  /** 탭에 보이는 짧은 이름 */
  label: string;
  /** 조건 설명 앞부분(동행) */
  who: string;
  month: number;
  nights: number;
  themes: [Concept, Concept];
  members: TravelMember[];
}

const member = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember =>
  ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });

export const HOME_EXAMPLE_PERSONAS: HomeExamplePersona[] = [
  { id: "family", label: "아이 둘 가족", who: "부부 + 아이 둘(만 5세·2세)", month: 11, nights: 3, themes: ["관광", "휴양"],
    members: [member("me", "self", 37), member("spouse", "spouse", 35), member("kid1", "child", 5), member("kid2", "child", 2)] },
  { id: "couple", label: "커플", who: "커플 2명", month: 3, nights: 3, themes: ["휴양", "관광"],
    members: [member("me", "self", 31), member("partner", "partner", 30)] },
  { id: "parents", label: "부모님과", who: "부모님(70대) 모시고 3명", month: 4, nights: 3, themes: ["미식", "관광"],
    members: [member("me", "self", 40), member("dad", "parent", 70), member("mom", "parent", 68)] },
];

export interface HomeExampleStop { slot: SlotKey; label: string; meal: boolean; free: boolean }
export interface HomeExample {
  id: string;
  label: string;
  who: string;
  /** "11월 · 3박 4일 · 관광·휴양" */
  condition: string;
  query: RegionQuery;
  top: { rank: number; id: string; name: string; country: string; score: number }[];
  weather: string | null;
  landmark: string | null;
  /** 첫 온전한 날(2일차) 일정 */
  day: { no: number; stops: HomeExampleStop[] };
}
export interface HomeExamplesFile { builtAt: string; examples: HomeExample[] }

const pad = (n: number) => String(n).padStart(2, "0");

/** 기준일로부터 3주 이상 남은 가장 가까운 그 달 10일. 빌드할 때마다 지난 날짜가 되지 않게 한다. */
export function exampleStartDate(month: number, today: string): string {
  const year = Number(today.slice(0, 4));
  const minStart = addCalendarDays(today, 21);
  for (const y of [year, year + 1, year + 2]) {
    const d = `${y}-${pad(month)}-10`;
    if (d >= minStart) return d;
  }
  return `${year + 2}-${pad(month)}-10`;
}

export function exampleQuery(p: HomeExamplePersona, today: string): RegionQuery {
  const startDate = exampleStartDate(p.month, today);
  return normalizeParty({
    ...DEFAULT_QUERY, startDate, endDate: addCalendarDays(startDate, p.nights),
    main: p.themes[0], subs: [p.themes[1]], interests: [...p.themes], perDay: 2, maxFlightHours: 8,
    members: p.members, totalBudgetKrw: null,
  });
}

const DAY_SLOTS: SlotKey[] = ["오전", "점심", "오후", "저녁", "야간"];
const FREE = new Set([NEARBY_MEAL, PARK_MEAL, TRIP_MEAL]);

export function buildHomeExample(p: HomeExamplePersona, today: string): HomeExample | null {
  const query = exampleQuery(p, today);
  const ranked = scoreRegions(query).filter((r) => r.status === "ranked").slice(0, 3);
  const first = ranked[0];
  if (!first) return null;
  const board = emptyBoard(first.region.id, query);
  const dayIndex = board.days.length > 2 ? 1 : 0;
  const cells = board.days[dayIndex].cells;
  const stops = DAY_SLOTS.flatMap((slot): HomeExampleStop[] => {
    const cell = cells[slot];
    if (!cell?.v || cell.cont) return [];
    const meal = slot === "점심" || slot === "저녁";
    if (isSpecial(cell.v) && !FREE.has(cell.v)) return [];
    return [{ slot, label: meal ? cellLabel(cell.v) : cellStops(cell).map(cellLabel).join(" → ") || cellLabel(cell.v), meal, free: FREE.has(cell.v) }];
  });
  alignCardLandmark(first, query);
  const summary = first.cardSummary;
  return {
    id: p.id, label: p.label, who: p.who,
    condition: `${p.month}월 · ${p.nights}박 ${p.nights + 1}일 · ${p.themes.join("·")}`,
    query,
    top: ranked.map((r) => ({ rank: r.rank, id: r.region.id, name: r.region.name, country: r.region.country, score: Math.round(r.display) })),
    weather: summary && !summary.weather.includes("미확인") ? summary.weather : null,
    landmark: summary && !summary.landmark.includes("미확인") ? summary.landmark : null,
    day: { no: dayIndex + 1, stops },
  };
}

export function buildHomeExamples(today: string): HomeExamplesFile {
  return {
    builtAt: today,
    examples: HOME_EXAMPLE_PERSONAS.map((p) => buildHomeExample(p, today)).filter((x): x is HomeExample => !!x),
  };
}
