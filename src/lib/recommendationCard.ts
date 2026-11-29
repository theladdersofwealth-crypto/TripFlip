import type { Concept } from "@/data/regionsV1";
import type { RegionResult } from "@/services/regionScore";

type CardEvidence = Pick<RegionResult, "top" | "diningFit">;

/** Display existing evidence without changing the rank or promising itinerary availability. */
export function recommendationCardReasons(result: CardEvidence, main: Concept, sub: Concept | null): string[] {
  const used = new Set<string>();
  return (sub && sub !== main ? [main, sub] : [main]).map((theme) => {
    if (theme === "미식") {
      const count = result.diningFit?.verifiedCount;
      return count ? `미식 · 확인된 식당·카페 등 ${count}곳` : "미식 · 확인된 식당 자료 없음";
    }
    const match = result.top.find(({ place }) => place.concepts.includes(theme) && !used.has(place.name));
    if (!match) {
      return result.top.some(({ place }) => place.concepts.includes(theme))
        ? `${theme} · 위에 나온 장소와 겹쳐요`
        : `${theme} · 추천에 반영된 장소 없음`;
    }
    used.add(match.place.name);
    return `${theme} · ${match.place.name}`;
  });
}
