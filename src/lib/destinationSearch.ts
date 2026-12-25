// 목적지 직접 선택(P1): 빌드 때 만드는 정적 색인(public/search/destinations.json)과 검색 함수.
// 색인 값은 앱에 이미 있는 권역 자료(이름·국가·영문 검색명·공항 코드)와 널리 쓰는 줄임말·표기 차이(src/data/destinationAliases.ts)만 쓴다.
import type { RegionQuery } from "@/services/regionScore";

export const DESTINATION_INDEX_VERSION = 1;
export const DESTINATION_INDEX_URL = "/search/destinations.json";
export const DESTINATION_PLACES_URL = "/search/destination-places.json";

export interface DestinationEntry {
  /** 권역 ID (`/r/{id}`) */
  id: string;
  name: string;
  /** 영문 검색명(권역 자료의 searchName) */
  nameEn: string;
  country: string;
  /** 국가 영문명(scripts/world-regions.json). 자료에 없으면 null */
  countryEn: string | null;
  /** 항공 검색에 쓰는 공항(또는 도시) 코드. 도시 고유 공항이 아닐 수 있다(예: 교토 → KIX) */
  airport: string | null;
  /** 다른 표기: 세계 권역 조회명과 널리 쓰는 줄임말·표기 차이(LA, 라스베가스 등) */
  aliases: string[];
  /** 화면 표시명. 같은 이름의 도시가 여러 나라에 있으면 나라를 붙인다 */
  label: string;
}

export interface DestinationIndex {
  version: number;
  generatedFrom: string;
  entries: DestinationEntry[];
}

/** 등록 장소 이름 → 권역. 미지원 도시 검색 시 '근처 권역' 안내에만 쓴다. [이름, 영문명, 권역ID] */
export type DestinationPlaceRow = [string, string, string];

export interface RegionLike {
  id: string;
  name: string;
  country: string;
  airportCode?: string;
  searchName?: string;
}

const CHO = ["ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ", "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ"];

/** 한글 음절을 초성으로 바꾼다. 한글이 아닌 글자는 그대로 둔다. */
export function chosung(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = ch.charCodeAt(0) - 0xac00;
    out += code >= 0 && code < 11172 ? CHO[Math.floor(code / 588)] : ch;
  }
  return out;
}

const isChosungOnly = (s: string) => s.length > 0 && /^[ㄱ-ㅎ]+$/.test(s);

/** 비교용 정규화: 소문자, 공백·구두점 제거, 라틴 발음 기호 제거 */
export function normalizeSearch(s: string): string {
  // NFKD는 호환 자모(ㄷ)를 조합형 자모로 바꿔 초성 검색을 깨므로 NFD를 쓴다.
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/[\s\-_.,·'’()]/g, "");
}

export function buildDestinationIndex(regions: readonly RegionLike[], countryEn: Readonly<Record<string, string>>, aliasesById: Readonly<Record<string, readonly string[]>> = {}): DestinationIndex {
  const nameCount = new Map<string, number>();
  for (const r of regions) nameCount.set(r.name, (nameCount.get(r.name) ?? 0) + 1);
  const entries = regions.map((r): DestinationEntry => {
    const nameEn = r.searchName ?? "";
    const aliases = [...new Set((aliasesById[r.id] ?? []).filter((a) => a && normalizeSearch(a) !== normalizeSearch(nameEn) && a !== r.name))];
    const code = r.airportCode && /^[a-z]{3}$/i.test(r.airportCode) ? r.airportCode.toUpperCase() : null;
    return {
      id: r.id,
      name: r.name,
      nameEn,
      country: r.country,
      countryEn: countryEn[r.country] ?? null,
      airport: code,
      aliases,
      label: (nameCount.get(r.name) ?? 0) > 1 ? `${r.name}(${r.country})` : r.name,
    };
  });
  return { version: DESTINATION_INDEX_VERSION, generatedFrom: "ALL_REGIONS + scripts/world-regions.json", entries };
}

export interface CountryMatch {
  country: string;
  countryEn: string | null;
  cities: DestinationEntry[];
}

export interface DestinationSearchResult {
  cities: DestinationEntry[];
  countries: CountryMatch[];
}

/** 0 = 일치하지 않음. 클수록 앞에 둔다. */
function cityScore(e: DestinationEntry, raw: string): number {
  const q = normalizeSearch(raw);
  if (!q) return 0;
  const name = normalizeSearch(e.name);
  const en = normalizeSearch(e.nameEn);
  const aliases = e.aliases.map(normalizeSearch);
  if (name === q || en === q || aliases.includes(q)) return 100;
  if (e.airport && q.length === 3 && e.airport.toLowerCase() === q) return 90;
  if (name.startsWith(q) || en.startsWith(q) || aliases.some((a) => a.startsWith(q))) return 80;
  if (isChosungOnly(q) && chosung(name) === q) return 75;
  if (isChosungOnly(q) && chosung(name).startsWith(q)) return 70;
  if (q.length >= 2 && (name.includes(q) || en.includes(q) || aliases.some((a) => a.includes(q)))) return 50;
  if (isChosungOnly(q) && q.length >= 2 && chosung(name).includes(q)) return 40;
  return 0;
}

function countryMatches(e: DestinationEntry, raw: string): boolean {
  const q = normalizeSearch(raw);
  if (!q) return false;
  const ko = normalizeSearch(e.country);
  const en = e.countryEn ? normalizeSearch(e.countryEn) : "";
  if (ko === q || ko.startsWith(q) || (en && (en === q || (q.length >= 2 && en.startsWith(q))))) return true;
  return isChosungOnly(q) && q.length >= 2 && chosung(e.country).startsWith(q);
}

/** 도시는 일치 정도 → 이름순, 국가는 지원 도시 목록과 함께 돌려준다. 다른 곳으로 몰래 바꾸지 않는다. */
export function searchDestinations(index: readonly DestinationEntry[], query: string, limit = 8): DestinationSearchResult {
  const cities = index
    .map((e) => ({ e, s: cityScore(e, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.e.name.localeCompare(b.e.name, "ko"))
    .slice(0, limit)
    .map((x) => x.e);
  const byCountry = new Map<string, CountryMatch>();
  for (const e of index) {
    if (!countryMatches(e, query)) continue;
    const c = byCountry.get(e.country) ?? { country: e.country, countryEn: e.countryEn, cities: [] };
    c.cities.push(e);
    byCountry.set(e.country, c);
  }
  const countries = [...byCountry.values()]
    .map((c) => ({ ...c, cities: [...c.cities].sort((a, b) => a.name.localeCompare(b.name, "ko")) }))
    .sort((a, b) => a.country.localeCompare(b.country, "ko"))
    .slice(0, 4);
  return { cities, countries };
}

/** 지원하지 않는 이름이면 그 이름의 장소가 등록된 권역을 안내한다(대체 선택 아님). */
export function nearbyRegionsForPlace(rows: readonly DestinationPlaceRow[], index: readonly DestinationEntry[], query: string, limit = 3): { place: string; region: DestinationEntry }[] {
  const q = normalizeSearch(query);
  if (q.length < 2) return [];
  const byId = new Map(index.map((e) => [e.id, e]));
  const out: { place: string; region: DestinationEntry }[] = [];
  const seen = new Set<string>();
  for (const exact of [true, false]) {
    for (const [name, en, regionId] of rows) {
      if (seen.has(regionId)) continue;
      const n = normalizeSearch(name), e = normalizeSearch(en);
      const hit = exact ? n === q || e === q : n.startsWith(q) || (q.length >= 3 && e.startsWith(q));
      const region = byId.get(regionId);
      if (!hit || !region) continue;
      seen.add(regionId);
      out.push({ place: name, region });
      if (out.length >= limit) return out;
    }
  }
  return out;
}

/** 저장·공유 값에서 읽은 목적지. 형식이 틀리면 버리고 기존 추천 동작으로 둔다. */
export function normalizeDestination(raw: unknown): RegionQuery["destination"] {
  if (!raw || typeof raw !== "object") return undefined;
  const d = raw as { mode?: unknown; regionId?: unknown };
  return d.mode === "direct" && typeof d.regionId === "string" && /^[A-Za-z0-9-]{1,64}$/.test(d.regionId)
    ? { mode: "direct", regionId: d.regionId } : undefined;
}

/** 검색 전용 필드(destination)를 뺀 조건. 일정판 키(boardKey)·조건 비교에 써서 기존 저장 일정과 고정 칸을 그대로 복원한다. */
export function withoutSearchFields<T extends RegionQuery>(q: T): Omit<T, "destination"> {
  if (!("destination" in q)) return q;
  const { destination: _omit, ...rest } = q;
  return rest;
}

/** 직접 선택 조건으로 바꾼다. 날짜·인원·객실·예산·취향은 그대로 둔다. */
export function withDirectDestination(q: RegionQuery, regionId: string): RegionQuery {
  return { ...q, destination: { mode: "direct", regionId } };
}

/** 추천 모드로 바꾼다. 나머지 조건은 그대로 둔다. */
export function withRecommendMode(q: RegionQuery): RegionQuery {
  return withoutSearchFields(q) as RegionQuery;
}
