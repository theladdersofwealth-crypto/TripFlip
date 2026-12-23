import type { Concept, PlaceV1 } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";
import { PLACE_FIT } from "@/data/placeFit";
import { COMPANION_BLOCKS } from "@/data/companionBlocks";
import type { ChildBand, Companion, RegionQuery, StayTier } from "@/services/regionScore";

const normalizeStay = (v: unknown): StayTier =>
  v === "실속형" || v === "가성비" || v === "low" ? "실속형"
  : v === "고급형" || v === "프리미엄" || v === "하이엔드" || v === "high" ? "고급형"
  : "표준형";

export type Relationship = "self" | "spouse" | "partner" | "friend" | "child" | "parent" | "parentInLaw" | "other";

/** 관계·나이만으로 취향이나 보행 능력을 확정하지 않는다. */
export interface TravelMember {
  id: string;
  name: string;
  relationship: Relationship;
  age: number | null;
  mobility: "standard" | "limited";
  stroller: boolean;
  preferences: Concept[];
  /** 예전 저장 자료를 읽을 때만 사용. 대표 나이를 실제 나이로 만들지 않는다. */
  childBand?: ChildBand;
  height?: number | null;
}

const BAND: ChildBand[] = ["영아", "유아", "초등", "중고등"];
const CONCEPTS: Concept[] = ["관광", "휴양", "액티비티", "미식", "쇼핑"];
const FIT_INDEX: Record<Companion, number> = { 부부: 1, 연인: 2, 친구: 3, 부모님: 4, 영유아: 5, 아이: 6, "10대": 7, 혼자: 8 };
const count = (v: number) => Number.isFinite(v) ? Math.max(0, Math.min(20, Math.floor(v))) : 0;
const unique = <T,>(values: T[]) => [...new Set(values)];

export function childBandOf(m: TravelMember): ChildBand | null {
  if (m.age != null && Number.isFinite(m.age)) {
    if (m.age >= 18) return null;
    return m.age < 3 ? "영아" : m.age < 6 ? "유아" : m.age < 13 ? "초등" : "중고등";
  }
  return m.relationship === "child" ? m.childBand ?? "초등" : null;
}

export function membersOf(q: RegionQuery): TravelMember[] {
  if (q.members?.length) return q.members;
  const adultCount = count(q.adults);
  const adults: TravelMember[] = Array.from({ length: adultCount }, (_, i) => ({
    id: `legacy-adult-${i + 1}`,
    name: i === 0 ? "나" : `성인 ${i + 1}`,
    relationship: i === 0 ? "self" : i === 1 && q.companions?.includes("부부") ? "spouse" : i === 1 && q.companions?.includes("연인") ? "partner" : q.companions?.includes("친구") ? "friend" : "other",
    age: null,
    mobility: "standard",
    stroller: false,
    preferences: [],
  }));
  return [...adults, ...q.children.map((c, i): TravelMember => ({
    id: `legacy-child-${i + 1}`, name: `자녀 ${i + 1}`, relationship: "child",
    age: c.actualAge ?? null, childBand: c.band, height: c.height,
    mobility: "standard", stroller: false, preferences: [],
  }))];
}

export function memberCompanions(m: TravelMember): Companion[] {
  const band = childBandOf(m);
  if (band) return [band === "영아" ? "영유아" : band === "중고등" ? "10대" : "아이"];
  if (m.relationship === "spouse") return ["부부"];
  if (m.relationship === "partner") return ["연인"];
  if (m.relationship === "friend") return ["친구"];
  if (m.relationship === "parent" || m.relationship === "parentInLaw") return ["부모님"];
  return [];
}

/** 구성원 편집 시 레거시 인원·나이 필드를 함께 갱신한다. 성인 자녀는 성인이다. */
export function normalizeParty(q: RegionQuery): RegionQuery {
  const stay = normalizeStay(q.stay);
  if (!q.members?.length) return q.stay === stay ? q : { ...q, stay };
  const members = q.members.map((m) => ({
    ...m,
    age: m.age == null || !Number.isFinite(m.age) ? null : Math.max(0, Math.min(120, Math.floor(m.age))),
    preferences: unique(m.preferences.filter((p) => CONCEPTS.includes(p))),
  }));
  const children = members.flatMap((m) => {
    const band = childBandOf(m);
    return band ? [{ band, height: m.height ?? null, actualAge: m.age }] : [];
  });
  const companions = unique(members.flatMap(memberCompanions));
  if (members.length === 1 && !children.length) companions.push("혼자");
  return { ...q, stay, members, adults: members.length - children.length, children,
    elders: members.some((m) => m.relationship === "parent" || m.relationship === "parentInLaw"), companions };
}

/** 공통 핵심 취향과 개인 취향은 동등한 여행 목표다. */
export function coreInterests(q: RegionQuery): Concept[] {
  const explicit = [...(q.interests ?? []), ...(q.members?.flatMap((m) => m.preferences) ?? [])];
  return unique(explicit.length ? explicit : [q.main, ...q.subs]);
}

/** 메인 > 서브1 > 서브2 > 서브3… 순서 비중. 구성원 개인 취향만 해당하면 0.5 */
export const ORDER_WEIGHT = [1, 0.8, 0.65, 0.5, 0.4];
export function conceptWeight(concepts: Concept[], q: RegionQuery): number {
  if (q.interests?.length || q.members?.some((m) => m.preferences.length)) {
    const order = q.interests ?? [];
    const idx = order.findIndex((c) => concepts.includes(c));
    if (idx >= 0) return ORDER_WEIGHT[Math.min(idx, ORDER_WEIGHT.length - 1)];
    return concepts.some((c) => coreInterests(q).includes(c)) ? 0.5 : 0;
  }
  return concepts.includes(q.main) ? 1 : concepts.some((c) => q.subs.includes(c)) ? 0.5 : 0;
}

/** 테마 점수(정의서 V3): 메인 100 / 서브 60 / 구성원 개인 취향만 맞음 50 / 해당 없음 20 */
export function themeScore(concepts: Concept[], q: RegionQuery): number {
  if (q.interests?.length || q.members?.some((m) => m.preferences.length)) {
    const order = q.interests ?? [];
    const idx = order.findIndex((c) => concepts.includes(c));
    if (idx === 0) return 100;
    if (idx > 0) return 60;
    return concepts.some((c) => coreInterests(q).includes(c)) ? 50 : 20;
  }
  return concepts.includes(q.main) ? 100 : concepts.some((c) => q.subs.includes(c)) ? 60 : 20;
}

/** 만 2세 미만 영아(나이를 모르면 예전 저장값의 영아 구분)인지 */
export function isInfantMember(m: TravelMember): boolean {
  return m.age != null ? m.age < 2 : m.relationship === "child" && m.childBand === "영아";
}

export interface RoomEstimate {
  /** 예산·예약 링크에 쓰는 객실 수 */
  rooms: number;
  /** 사용자가 고르지 않아 가정한 값인지 */
  estimated: boolean;
  /** 객실 수 미정일 때 비교할 시나리오(오름차순). 지정했으면 그 값 하나 */
  scenarios: number[];
}

/**
 * 객실 수. 사용자가 고르면 그 값을 그대로 쓴다(예산·Booking·Agoda·Klook 공통).
 * 미정이면 비용 가정 시나리오만 만든다: 성인 2명당 1실(기본) ~ 만 2세 이상 전원 2명당 1실.
 * 영아를 객실 인원에 넣어 실 수를 늘리지 않는다. 어느 쪽도 숙소 정원 보장이 아니다.
 */
export function roomEstimate(q: RegionQuery): RoomEstimate {
  if (q.roomCount != null && Number.isInteger(q.roomCount) && q.roomCount > 0 && q.roomCount <= 20)
    return { rooms: q.roomCount, estimated: false, scenarios: [q.roomCount] };
  const members = membersOf(q);
  const adults = members.filter((m) => !childBandOf(m)).length;
  const seated = members.filter((m) => !isInfantMember(m)).length;
  const low = Math.max(1, Math.ceil(adults / 2));
  const high = Math.max(low, Math.ceil(seated / 2));
  return { rooms: low, estimated: true, scenarios: high > low ? [low, high] : [low] };
}

/** 항공편 미확정 단계의 기본 관광 칸. 도착 오전·귀국 오후/저녁은 이동용으로 둔다. */
export function dayVisitCapacity(perDay: 1 | 2 | 3, dayIndex: number, days: number): number {
  if (days < 2) return 0;
  if (dayIndex === days - 1) return 1;
  if (dayIndex === 0) return perDay === 3 ? 2 : 1;
  return perDay;
}

export function plannedVisitCount(q: RegionQuery): number {
  const days = Math.round((Date.parse(q.endDate) - Date.parse(q.startDate)) / 86400000) + 1;
  if (!Number.isFinite(days) || days < 2 || days > 30) return 0;
  return Array.from({ length: days }, (_, i) => dayVisitCapacity(q.perDay, i, days)).reduce((a, b) => a + b, 0);
}

export function partyFlags(q: RegionQuery): string[] {
  const out = ["항공편 확정 전 도착·귀국일 관광 시간은 기본 가정이에요"];
  const room = roomEstimate(q);
  if (room.estimated) out.push(room.scenarios.length > 1
    ? `객실 수 미정: ${room.scenarios[0]}실 기준으로 계산했고 ${room.scenarios.at(-1)}실이 필요할 수도 있어요. 숙소 정원·아동 정책은 미확인이에요`
    : `객실 수 미정: ${room.rooms}실 기준 비용 가정이며, 숙소 정원·아동 정책은 미확인이에요`);
  else out.push("선택한 객실 수의 실제 숙박 가능 인원은 예약처에서 확인해야 해요");
  if (membersOf(q).some((m) => m.relationship === "child" && m.age === null)) out.push("자녀 실제 나이 미확인: 항공·숙소의 아동 요금은 확인이 필요해요");
  return out;
}

/** 나이대만 있는 구형 계획에는 일과를 강제하지 않는다. */
export function hasYoungChild(q: RegionQuery) {
  return membersOf(q).some(m => m.age != null && m.age >= 0 && m.age < 5);
}

/** 공유 링크·구형 저장본의 연령대만으로 만 5세 미만이라고 단정하지 않는다. */
export function needsYoungChildConfirmation(q: RegionQuery) {
  return !hasYoungChild(q) && membersOf(q).some(m => m.age == null && (childBandOf(m) === "영아" || childBandOf(m) === "유아"));
}

/** 장소 피로 1~5. 구성원 8유형 자료가 없으면 체류시간·태그로 계산한다. */
export function placeFatigue(p: PlaceV1): number {
  const f = PLACE_FIT[p.id]?.[0];
  if (f) return f;
  if (p.tags.some((t) => ["트레킹·하이킹", "스키"].includes(t))) return 4;
  const stay = PLACE_ATTRS[p.id]?.[1] ?? 120;
  return stay >= 300 ? 4 : stay >= 180 ? 3 : stay >= 90 ? 2 : 1;
}

/** 동행 계수 표(로직안 12/23): 아이 적합 상/중/하/미확인 */
const KID_FACTOR = {
  young: { 상: 1, 중: 0.8, 하: 0.5, 미확인: 0.8 },
  child: { 상: 1, 중: 0.9, 하: 0.7, 미확인: 0.9 },
} as const;
type AgeGroup = "young" | "child" | "grown";
function ageGroup(m: TravelMember): AgeGroup {
  if (m.age != null && Number.isFinite(m.age)) return m.age < 5 ? "young" : m.age < 13 ? "child" : "grown";
  const band = childBandOf(m);
  return band === "영아" || band === "유아" ? "young" : band === "초등" ? "child" : "grown";
}

/**
 * 동행 적합(정의서 V3 + 12/23 형님 결정).
 * - 구성원 8유형 판정에서 누구 한 명이라도 0점(불가)이면 blockedBy. 판정 자료가 없는 장소는 막지 않는다.
 * - 나머지는 구성원별 계수 중 가장 낮은 값(가장 힘든 사람 기준)을 점수에 곱한다.
 */
export function personalFit(p: PlaceV1, q: RegionQuery): { factor: number; flags: string[]; blockedBy?: Companion } {
  const members = membersOf(q);
  const flags: string[] = [];
  const row = PLACE_FIT[p.id];
  const kid = (PLACE_ATTRS[p.id]?.[2] ?? "미확인") as keyof typeof KID_FACTOR.young;
  const tiring = placeFatigue(p) >= 4;
  let blockedBy: Companion | undefined;
  const solo = members.length === 1 && !childBandOf(members[0]);
  const fits = members.map((m) => {
    const types: Companion[] = solo ? ["혼자", ...memberCompanions(m)] : memberCompanions(m);
    if (row && !blockedBy) blockedBy = types.find((c) => row[FIT_INDEX[c]] === 0);
    if (!blockedBy) blockedBy = types.find((c) => COMPANION_BLOCKS[p.id]?.block.includes(c));
    const group = ageGroup(m);
    let fit = 1;
    if (group !== "grown") {
      // 구성원 8유형 판정이 있으면 그 점수(4~5 상 · 3 중 · 1~2 하)를 아이 적합보다 우선한다.
      const own = types.map((c) => row?.[FIT_INDEX[c]]).find((v): v is number => typeof v === "number" && v > 0);
      const tier = own != null ? (own >= 4 ? "상" : own === 3 ? "중" : "하") : kid;
      fit = KID_FACTOR[group][tier];
      if (tier === "미확인") flags.push("아이 동행 적합도 미확인: 보수적으로 계산했어요");
      if (group === "young" && tiring) fit *= 0.8;
    }
    if (m.stroller) {
      fit *= 0.9;
      flags.push(`${p.name}: 유모차 접근 가능 여부 미확인 · 감점`);
    }
    const elder = m.relationship === "parent" || m.relationship === "parentInLaw" || m.mobility === "limited";
    if (elder && tiring) fit *= 0.7;
    if (m.mobility === "limited" && (p.longWalk || p.steep === true)) {
      fit *= 0.6;
      flags.push(`${p.name}: 보행 부담을 줄이려는 구성원에게 장시간 도보·급경사 부담이 있어요`);
    }
    return fit;
  });
  if (blockedBy) flags.push(`${blockedBy} 동행 불가 판정 장소예요`);
  return { factor: fits.length ? Math.min(...fits) : 1, flags: unique(flags), ...(blockedBy && { blockedBy }) };
}

export const CHILD_BANDS = BAND;
