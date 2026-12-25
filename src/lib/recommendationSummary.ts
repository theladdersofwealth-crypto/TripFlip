import { verifiedPlaceName } from "@/data/approvedCatalog";
import type { PlaceV1 } from "@/data/regionsV1";
import { addCalendarDays, calendarDays } from "@/lib/travelDates";
import type { RegionQuery, ScoredPlace } from "@/services/regionScore";

type MonthlyClimate = Record<number, { tmean: number; precipMm: number }>;
export interface RecommendationSummary { weather: string; landmark: string; /** 카드에 쓴 명소 ID(일정과 맞추는 데 씀) */ landmarkId?: string }

export function tripClimate(start: string, end: string, climate?: MonthlyClimate) {
  const days = calendarDays(start, end);
  if (!climate || !Number.isInteger(days) || days < 1 || days > 30) return;
  let temperature = 0, rain = 0;
  for (let i = 0; i < days; i++) {
    const date = addCalendarDays(start, i);
    const year = Number(date.slice(0, 4)), month = Number(date.slice(5, 7));
    const stats = climate[month];
    if (!stats || !Number.isFinite(stats.tmean) || !Number.isFinite(stats.precipMm) || stats.precipMm < 0) return;
    temperature += stats.tmean;
    rain += stats.precipMm / new Date(Date.UTC(year, month, 0)).getUTCDate();
  }
  return { temperature: Math.round(temperature / days), rain: Math.round(rain) };
}

/** 짧은 분류만 쓴다. 실시간 개장 여부나 시설은 추정하지 않는다. */
export function describe(place: PlaceV1): string {
  if (place.id === "hk-peak") return "도시 야경";
  if (place.id === "os-castle") return "역사 명소";
  const tags = place.tags;
  if (tags.includes("야경·야시장")) return /야시장|Night Market/i.test(place.name + place.en) ? "저녁 시장" : "야경 감상";
  const tag = ["역사·문화", "해변·섬", "테마파크", "박물관·미술관", "트레킹·하이킹", "해양", "쇼핑몰·아웃렛", "사진촬영", "시장"].find((t) => tags.includes(t));
  return tag === "사진촬영" ? "사진 명소" : tag ?? "지역 명소";
}

export function recommendationSummary({
  query, climate, scored, landmarkCandidates,
}: {
  query: RegionQuery;
  climate?: MonthlyClimate;
  scored: readonly ScoredPlace[];
  landmarkCandidates: readonly PlaceV1[];
}): RecommendationSummary {
  const stats = tripClimate(query.startDate, query.endDate, climate);
  const weather = stats ? `5년 평균 ${stats.temperature}℃ · 강수 약 ${stats.rain}mm` : "여행 기간 기후 미확인";
  let landmark = "랜드마크 미확인";
  let landmarkId: string | undefined;
  const ordered = [
    ...[...scored].filter((item) => item.score > 0).sort((a, b) => b.score - a.score).map(({ place }) => place),
    ...landmarkCandidates,
  ];
  for (const place of ordered) {
    if (place.dining || !place.concepts.includes("관광")) continue;
    const name = verifiedPlaceName(place);
    if (name) {
      landmark = `${name} · ${describe(place)}`;
      landmarkId = place.id;
      break;
    }
  }
  return { weather, landmark, ...(landmarkId && { landmarkId }) };
}
