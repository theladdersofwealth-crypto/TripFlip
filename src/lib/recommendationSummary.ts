import { verifiedPlaceName } from "@/data/approvedCatalog";
import type { Concept, PlaceV1 } from "@/data/regionsV1";
import { coreInterests, membersOf } from "@/lib/travelParty";
import type { RegionQuery, RegionResult, ScoredPlace } from "@/services/regionScore";

const SUMMARY_LIMIT = 64;

function companionLabel(q: RegionQuery): string {
  if (q.pet) return "반려동물 동행";
  if (q.children.length) return "아이와";
  if (q.elders || q.companions?.includes("부모님")) return "부모님과";
  if (q.companions?.includes("연인")) return "연인과";
  if (q.companions?.includes("부부")) return "부부가";
  if (q.companions?.includes("친구")) return "친구와";
  return membersOf(q).length === 1 ? "혼자" : "일행과";
}

function diningNames(places: readonly PlaceV1[], q: RegionQuery, budget: RegionResult["stay"]["budgetStatus"]): string[] {
  // 식당 점수는 권역 단위다. 개별 식당의 품질이나 실제 가격을 단정하지 않는다.
  const preferred = q.price === "저렴" || budget === "over" ? "저" : q.price === "높음" ? "고" : q.price === "보통" ? "중" : null;
  return places.flatMap(({ dining }) => {
    const record = dining?.mapRecord;
    if (record?.status !== "confirmed") return [];
    const name = record.nameKo || record.nameLocal;
    return name ? [{ name, preferred: preferred != null && record.priceLevel === preferred }] : [];
  }).sort((a, b) => Number(b.preferred) - Number(a.preferred)).map(({ name }) => name);
}

export function recommendationSummary({
  query, regionName, climate, scored, meals, budgetStatus,
}: {
  query: RegionQuery;
  regionName: string;
  climate?: { tmean: number; precipMm: number };
  scored: readonly ScoredPlace[];
  meals: readonly PlaceV1[];
  budgetStatus: RegionResult["stay"]["budgetStatus"];
}): string | undefined {
  const { tmean, precipMm } = climate ?? {};
  const month = Number(query.startDate.slice(5, 7));
  if (!(month >= 1 && month <= 12) || tmean == null || !Number.isFinite(tmean) ||
      precipMm == null || !Number.isFinite(precipMm) || precipMm < 0) return;

  const weather = `${month}월 ${regionName}: 5년 평균 ${Math.round(tmean)}℃·강수 ${Math.round(precipMm)}mm.`;
  const places = scored.flatMap(({ place, score }) => {
    const name = score > 0 && !place.dining ? verifiedPlaceName(place) : undefined;
    return name ? [{ name, score, themes: place.concepts }] : [];
  }).sort((a, b) => b.score - a.score);
  const dining = diningNames(meals, query, budgetStatus);
  const themes = coreInterests(query);
  const namesByTheme = new Map(themes.map((theme) => [
    theme, [...new Set(theme === "미식" ? [...dining, ...places.filter((p) => p.themes.includes(theme)).map((p) => p.name)]
      : places.filter((p) => p.themes.includes(theme)).map((p) => p.name))],
  ]));
  const picks: { theme: Concept; name: string }[] = [];
  const format = (items: typeof picks) => {
    if (!items.length) return weather;
    const [first, second] = items;
    const detail = second && second.theme === first.theme
      ? `${first.theme} 후보: ${first.name}·${second.name}`
      : items.map(({ theme, name }) => `${theme} 후보: ${name}`).join(" · ");
    return `${weather} ${companionLabel(query)} ${detail}.`;
  };
  // 먼저 테마를 하나씩 반영하고, 여유가 있으면 두 번째 장소를 더한다.
  for (let round = 0; round < 2 && picks.length < 2; round++) {
    for (const theme of themes) {
      const name = namesByTheme.get(theme)?.find((name) =>
        !picks.some((p) => p.name === name) && format([...picks, { theme, name }]).length <= SUMMARY_LIMIT);
      if (name) picks.push({ theme, name });
      if (picks.length === 2) break;
    }
  }
  return format(picks);
}
