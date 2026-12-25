// 같은 종류 장소 쏠림 막기(12/25 형님: "나트랑 무슨 죄다 스파에 머드배스야?").
// 자동 일정이 한 여행에 같은 종류를 몇 번까지 넣는지 정한다. 직접 고른·고정한 칸은 막지 않는다.
import type { PlaceV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";

export type VisitKind = "스파·온천" | "해변" | "쇼핑몰" | "시장";

// 온천 태그여도 몸을 담그지 않고 구경하는 곳(지옥 순례·지열 공원·계곡)은 관광지로 본다.
const SPA_SIGHT = /지옥|지열|계곡|쿠이라우|jigoku|hells?\b|geotherm|valley|kuirau/i;
const SPA_NAME = /머드|사우나|하맘|mud ?(bath|pool)|sauna|hammam/i;
const BEACH_NAME = /해변|비치|해수욕장|beach|playa|praia|plage|spiaggia/i;

export function visitKind(p: PlaceV1): VisitKind | null {
  const text = `${p.name} ${p.en}`;
  if ((p.tags.includes("마사지·스파") || p.tags.includes("온천") || SPA_NAME.test(text)) && !SPA_SIGHT.test(text)) return "스파·온천";
  if (p.tags.includes("해변·섬") && BEACH_NAME.test(text)) return "해변";
  if (p.tags.includes("쇼핑몰·아웃렛")) return "쇼핑몰";
  if (p.tags.includes("시장") && !p.tags.includes("야경·야시장")) return "시장";
  return null;
}

/**
 * 한 여행에 자동으로 넣는 같은 종류 최대 수.
 * - 스파·온천: 1곳(6일 이상 2곳). 다른 후보가 없어도 넘기지 않는다(strict).
 * - 해변: 2곳, 휴양 테마면 하루 2일에 1곳꼴(5일 3곳). 쇼핑몰·시장: 2곳, 쇼핑이 메인 테마면 3곳.
 *   이 셋은 다른 후보가 없을 때만 넘긴다(빈 칸보다는 낫다).
 */
export function kindLimit(kind: VisitKind, q: RegionQuery, days: number): { max: number; strict: boolean } {
  const themes = q.interests ?? [q.main, ...(q.subs ?? [])];
  if (kind === "스파·온천") return { max: days >= 6 ? 2 : 1, strict: true };
  if (kind === "해변") return { max: themes.includes("휴양") ? Math.max(2, Math.ceil(days / 2)) : 2, strict: false };
  return { max: q.main === "쇼핑" ? 3 : 2, strict: false };
}

export function kindCounter(q: RegionQuery, days: number) {
  const counts = new Map<VisitKind, number>();
  const over = (p: PlaceV1, strictOnly: boolean) => {
    const k = visitKind(p);
    if (!k) return false;
    const { max, strict } = kindLimit(k, q, days);
    if (strictOnly && !strict) return false;
    return (counts.get(k) ?? 0) >= max;
  };
  return {
    add(p: PlaceV1) { const k = visitKind(p); if (k) counts.set(k, (counts.get(k) ?? 0) + 1); },
    /** strict 종류(스파·온천)만 본다: 후보에서 아예 뺄 때 */
    blocked: (p: PlaceV1) => over(p, true),
    /** 모든 종류: 다른 후보가 있으면 뒤로 미룰 때 */
    full: (p: PlaceV1) => over(p, false),
  };
}
