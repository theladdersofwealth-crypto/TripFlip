import type { PlaceV1, RegionV1 } from "@/data/regionsV1";
import type { RegionQuery, StayTier } from "@/services/regionScore";
import { normalizeStayTier, PILOT_TWIN_OF } from "@/services/regionScore";
import { childBandOf, membersOf, roomEstimate } from "@/lib/travelParty";
import { bookingDates, calendarDays } from "@/lib/travelDates";
import { HOTELS } from "@/data/worldHotels";
import type { HotelRow } from "@/data/worldHotels";
import { AGODA_CITY } from "@/data/agodaCities";
import { agodaFlightsUrl, aviasalesSearchUrl, CJ, cjActive, cjLink, klookHotelDetailUrl, klookHotelPrefilled, klookHotelUrl, stay22MapUrl } from "@/services/affiliate";
import { verifiedRegionCenter } from "@/data/approvedCatalog";
import { liveHotelEntries } from "@/lib/livePrices";
import { HOTEL_NAMES } from "@/data/hotelNames";
import { HOTEL_KO } from "@/data/hotelKo";

export const STAY_TIERS: StayTier[] = ["실속형", "표준형", "고급형"];

/** 권역 내 품질 기준(4.5↑·후기 300↑) 통과 숙소를 가격 순 3등분으로 나눈 숙소 수준별 후보 */
const TIER_RANGE: Record<StayTier, [number, number]> = { 실속형: [0, 1 / 3], 표준형: [1 / 3, 2 / 3], 고급형: [2 / 3, 1.01] };

export interface HotelPick {
  name: string;
  key: string | null; // 트립어드바이저 숙소 키
  rating: number | null;
  reviews: number | null;
  /** 최근 2주 수집한 1박 최저가 평균(USD). 10/31 자료만 있으면 null */
  nightUsd: number | null;
  samples: number | null;
  /** 10/31 수집 1박 가격대(USD) */
  lo: number | null;
  hi: number | null;
}

const inBand = <T,>(sorted: T[], tier: StayTier) => {
  const [from, to] = TIER_RANGE[tier];
  return sorted.filter((_, i) => i / sorted.length >= from && i / sorted.length < to);
};

/**
 * 숙소 수준별 추천 숙소 최대 3곳. 경비에 넣는 1박 값(구간 중간값)과 가까운 숙소부터.
 * 최근 수집 가격(숙소 키 포함)이 있으면 그 목록에서 고르고 — 경비 계산과 같은 목록이라 값이 맞는다 —, 없으면 10/31 자료에서 고른다.
 */
export function hotelCandidates(regionId: string, rawTier: StayTier): HotelPick[] {
  const tier = normalizeStayTier(rawTier);
  const key = PILOT_TWIN_OF[regionId] ?? regionId;
  const statics = (HOTELS[key] ?? []).filter((h) => h[1] >= 4.5 && h[2] >= 300);
  const byName = new Map(statics.map((h) => [h[0], h]));
  const live = liveHotelEntries(key);
  if (live && live.length >= 5) {
    const band = inBand(live, tier);
    if (band.length) {
      const m = Math.floor(band.length / 2);
      const center = band.length % 2 ? band[m].usd : (band[m - 1].usd + band[m].usd) / 2;
      return band.filter((h) => HOTEL_NAMES[h.key]).sort((a, b) => Math.abs(a.usd - center) - Math.abs(b.usd - center) || b.samples - a.samples).slice(0, 3).map((h) => {
        const name = HOTEL_NAMES[h.key];
        const s = byName.get(name);
        return { name, key: h.key, rating: s?.[1] ?? null, reviews: s?.[2] ?? null, nightUsd: h.usd, samples: h.samples, lo: s?.[3] ?? null, hi: s?.[4] ?? null };
      });
    }
  }
  const sorted = [...statics].sort((a, b) => a[3] + a[4] - b[3] - b[4]);
  const band = inBand(sorted, tier);
  const mid = (h: HotelRow) => (h[3] + h[4]) / 2;
  const center = band.length ? mid(band[Math.floor(band.length / 2)]) : 0;
  return band.sort((a, b) => Math.abs(mid(a) - center) - Math.abs(mid(b) - center) || b[1] - a[1]).slice(0, 3)
    .map(([name, rating, reviews, lo, hi]) => ({ name, key: HOTEL_KO[name]?.[1] || null, rating, reviews, nightUsd: null, samples: null, lo, hi }));
}

/** 정확한 나이가 없는 기존 연령대 정보는 외부 예약처에 임의 나이로 전달하지 않는다. */
export function childAgesForBooking(q: RegionQuery): number[] | null {
  const children = membersOf(q).filter((m) => childBandOf(m) !== null);
  return children.some((m) => m.age == null) ? null : children.map((m) => m.age!);
}

export function flightSearchUrl(region: RegionV1, q: RegionQuery) {
  if (!/^[a-z]{3}$/i.test(region.airportCode)) return "https://www.skyscanner.co.kr/transport/flights/";
  const dates = bookingDates(q.startDate, q.endDate);
  if (!dates) return "https://www.skyscanner.co.kr/transport/flights/";
  const ymd = (date: string) => date.slice(2).replaceAll("-", "");
  const ages = childAgesForBooking(q);
  const params = new URLSearchParams({ adultsv2: String(q.adults) });
  if (ages?.length) params.set("childrenv2", ages.join("|"));
  return `https://www.skyscanner.co.kr/transport/flights/icn/${region.airportCode.toLowerCase()}/${ymd(dates.startDate)}/${ymd(dates.endDate)}/?${params}`;
}

/**
 * 항공 메인: 부킹닷컴 항공(CJ 딥링크, 주문당 2달러). 2026-12-19 Edge에서 확인한 형식만 쓴다:
 *   flights.booking.com/flights/ICN.AIRPORT-CXR.AIRPORT/?type=ROUNDTRIP&adults=2&cabinClass=ECONOMY&children=5,8
 *     &from=ICN.AIRPORT&to=CXR.AIRPORT&depart=2027-01-13&return=2027-01-17&sort=BEST&locale=ko
 * (CJ로 감싼 링크도 같은 검색 결과·탑승객 4명으로 열림). 자녀 나이를 모르면 children 을 보내지 않는다.
 */
export const BOOKING_FLIGHTS_HOME = "https://flights.booking.com/?locale=ko";
export function bookingFlightUrl(region: RegionV1, q: RegionQuery) {
  const dates = bookingDates(q.startDate, q.endDate);
  const to = region.airportCode;
  if (!/^[a-z]{3}$/i.test(to) || !dates) return cjLink(BOOKING_FLIGHTS_HOME, CJ.booking);
  const from = "ICN.AIRPORT", dest = `${to.toUpperCase()}.AIRPORT`;
  const params = new URLSearchParams({ type: "ROUNDTRIP", adults: String(Math.min(9, Math.max(1, q.adults))), cabinClass: "ECONOMY" });
  const ages = childAgesForBooking(q);
  if (ages?.length) params.set("children", ages.join(","));
  params.set("from", from);
  params.set("to", dest);
  params.set("depart", dates.startDate);
  params.set("return", dates.endDate);
  params.set("sort", "BEST");
  params.set("locale", "ko");
  return cjLink(`https://flights.booking.com/flights/${from}-${dest}/?${params}`, CJ.booking);
}
/** 나이를 입력하지 않은 자녀가 있어 부킹 항공에 자녀가 전달되지 않는지 */
export const bookingFlightMissingChildAge = (q: RegionQuery) => q.children.length > 0 && childAgesForBooking(q) == null;

/** 렌터카: 부킹닷컴 한국어 렌터카 첫 화면(CJ 딥링크). 픽업 장소·시간은 부킹에서 직접 고른다. */
export const BOOKING_CARS_KO = "https://www.booking.com/cars/index.ko.html";
export const bookingCarsUrl = () => cjLink(BOOKING_CARS_KO, CJ.booking);

/** 아고다 항공 기준: 만 12세 이상 성인, 만 2~11세 아동, 만 2세 미만 유아. */
export function agodaFlightUrl(region: RegionV1, q: RegionQuery) {
  let adults = 0, children = 0, infants = 0;
  for (const m of membersOf(q)) {
    const band = childBandOf(m);
    if (!band || (m.age != null && m.age >= 12) || band === "중고등") adults++;
    else if (m.age != null && m.age < 2) infants++;
    else children++;
  }
  return agodaFlightsUrl({ from: "ICN", to: region.airportCode, startDate: q.startDate, endDate: q.endDate, adults, children, infants });
}
export const agodaFlightHasUnknownChildAge = (q: RegionQuery) =>
  membersOf(q).some((m) => m.age == null && childBandOf(m) !== null);

/** 항공권 보조: Aviasales(Travelpayouts 제휴) 왕복 검색 */
export function flightAffiliateUrl(region: RegionV1, q: RegionQuery) {
  return aviasalesSearchUrl({ from: "ICN", to: region.airportCode, startDate: q.startDate, endDate: q.endDate, adults: q.adults, childAges: childAgesForBooking(q), childCount: q.children.length });
}

/** 부킹닷컴이 CJ 제휴 링크로 열리는지 */
export const bookingComAffiliate = () => cjActive(CJ.booking);

/** 부킹닷컴 한국어 검색(CJ 딥링크, 값이 없으면 일반 링크): 숙소 이름·날짜·인원·객실이 입력된 채로 열린다 */
export function bookingComUrl(region: RegionV1, q: RegionQuery, name?: string) {
  const dates = bookingDates(q.startDate, q.endDate);
  const params = new URLSearchParams({ ss: name ?? region.searchName, group_adults: String(Math.max(1, q.adults)), group_children: String(q.children.length), no_rooms: String(roomEstimate(q).rooms), lang: "ko" });
  if (dates) { params.set("checkin", dates.startDate); params.set("checkout", dates.endDate); }
  for (const a of childAgesForBooking(q) ?? []) params.append("age", String(a));
  return cjLink(`https://www.booking.com/searchresults.ko.html?${params}`, CJ.booking);
}

/**
 * 아고다 숙소 검색(CJ 딥링크). 아고다는 도시 번호(city)가 있어야 목적지·날짜·인원이 채워진 결과를 연다.
 * 주소 형식은 형님이 11/25 준 다카마쓰 검색 결과 주소에서 확인한 파라미터만 쓴다:
 *   /ko-kr/search?city=88749&checkIn=2027-01-13&checkOut=2027-01-19&los=6&rooms=1&adults=2&children=1&childages=4&textToSearch=…
 * 도시 번호를 모르는 권역은 textToSearch 만 보내는데, 이 경우 아고다가 홈으로 보낸다(번호 확보 전까지).
 * 숙소 이름(name)은 도시 번호가 있으면 쓰지 않는다: 그 도시 검색 결과(날짜·인원 입력됨)로 연다.
 */
export function hotelSearchUrl(region: RegionV1, q: RegionQuery, name?: string) {
  const nights = calendarDays(q.startDate, q.endDate) - 1;
  const city = agodaCityId(region.id);
  const params = new URLSearchParams();
  if (city) params.set("city", String(city));
  // Forward the user's selected dates. Do not shift old dates or drop distant dates.
  if (Number.isFinite(nights) && nights > 0) {
    params.set("checkIn", q.startDate);
    params.set("checkOut", q.endDate);
    params.set("los", String(nights));
  }
  params.set("rooms", String(roomEstimate(q).rooms));
  params.set("adults", String(q.adults));
  params.set("children", String(q.children.length));
  const ages = childAgesForBooking(q);
  if (ages?.length) params.set("childages", ages.join(","));
  params.set("textToSearch", name ?? (city ? region.name : region.searchName));
  return cjLink(`https://www.agoda.com/ko-kr/search?${params}`, CJ.agoda);
}
/** 아고다 도시 번호를 아는 권역인지(목적지·날짜·인원이 채워져 열리는지) */
export const agodaCityId = (regionId: string): number | undefined => AGODA_CITY[regionId] ?? AGODA_CITY[PILOT_TWIN_OF[regionId] ?? ""];

/** 클룩 호텔(제휴). 도시 번호를 아는 권역은 날짜·인원·객실이 채워져 열린다. */
export function klookStayUrl(region: RegionV1, q: RegionQuery) {
  return klookHotelUrl(region.id, { startDate: q.startDate, endDate: q.endDate, adults: q.adults, children: q.children.length, rooms: roomEstimate(q).rooms });
}
/** 그 숙소의 클룩 상세(제휴). 클룩 번호를 모르는 숙소는 null. */
export function klookHotelStayUrl(name: string, q: RegionQuery) {
  return klookHotelDetailUrl(name, { startDate: q.startDate, endDate: q.endDate, adults: q.adults, children: q.children.length, rooms: roomEstimate(q).rooms });
}
export const klookStayPrefilled = (region: RegionV1) => klookHotelPrefilled(region.id);

/** Stay22 실시간 숙소 지도·가격 위젯 주소(권역 좌표/검색명·날짜·인원 전달) */
export function stay22HotelMapUrl(region: RegionV1, q: RegionQuery) {
  const key = PILOT_TWIN_OF[region.id] ?? region.id;
  const center = verifiedRegionCenter(region.id) ?? verifiedRegionCenter(key);
  return stay22MapUrl({
    address: region.searchName,
    lat: center?.lat,
    lng: center?.lon,
    startDate: q.startDate,
    endDate: q.endDate,
    adults: Math.max(1, q.adults),
    campaign: region.id,
  });
}

/** 지도 검색은 좌표가 있으면 좌표를, 없으면 주소나 권역명을 함께 전달한다. */
export function placeMapUrl(p: PlaceV1, regionSearchName?: string): string {
  const name = (p.dining?.mapRecord?.nameLocal || p.en || p.name).trim();
  const extra = (p.dining?.address || regionSearchName || "").trim();
  const query = p.lat != null && p.lon != null
    ? `${p.lat},${p.lon}`
    : extra && !name.toLowerCase().includes(extra.toLowerCase())
      ? `${name} ${extra}` : name;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
