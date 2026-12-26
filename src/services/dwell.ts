// 장소 성격별 체류 시간(분). 관광지라고 일괄 1~2시간을 잡지 않는다.
// 사진만 찍는 곳은 짧게, 둘러보는 곳은 중간, 체험·물놀이·쇼핑은 길게 잡는다.
// 기준 예시(형님 나트랑 일정): 혼쫑곶·침향탑·대성당 20분, 롱선사 25분, 참탑·담시장·야시장 30분,
// 공예마을 60분, 마트 60~120분, 머드배스 120분, 테마파크 종일.
// 실측이 아니라 장소 종류·등급으로 정한 기준값이다. AI 추정 체류(PLACE_ATTRS)는 넘지 않는 상한으로만 쓴다.
import type { PlaceV1 } from "@/data/regionsV1";
import { PLACE_ATTRS } from "@/data/placeAttrs";

export type DwellKind = "사진" | "관람" | "시장" | "박물관" | "자연" | "체험" | "쇼핑" | "물놀이" | "스파" | "야경" | "카페" | "긴 활동";

/** 둘러보는 곳(유적·자연·전망)은 유명할수록 오래 본다. 체험·쇼핑·물놀이는 등급과 무관하게 활동 시간으로 본다. */
const GRADE_FACTOR = { S: 2.5, A: 1.5, B: 1, C: 0.8, D: 0.7 } as const;
const gradeFactor = (p: PlaceV1) => (p.grade ? GRADE_FACTOR[p.grade] : 1);
const PHOTO_NAME = /곶|동상|성당|교회|광장|거리|다리|브릿지|문$|게이트|기념탑|타워|탑\(|조형|벽화|전망|포토|cape|statue|cathedral|church|square|street|bridge|gate|monument|mural|viewpoint/i;
const round5 = (m: number) => Math.round(m / 5) * 5;

export function dwellKind(p: PlaceV1): DwellKind {
  const t = new Set(p.tags);
  const text = `${p.name} ${p.en}`;
  if (t.has("골프") || t.has("스키") || t.has("트레킹·하이킹") || t.has("테마파크")) return "긴 활동";
  if (t.has("온천") || t.has("마사지·스파")) return "스파";
  if (t.has("박물관")) return "박물관";
  if (t.has("체험")) return "체험";
  if (t.has("해변·섬") || t.has("해양")) return "물놀이";
  if (t.has("쇼핑몰·아웃렛")) return "쇼핑";
  if (t.has("시장")) return "시장";
  if (t.has("야경·야시장")) return "야경";
  if (t.has("카페·디저트")) return "카페";
  // 사진 위주: 사진촬영 태그가 붙은 B·C급, 또는 이름이 곶·성당·광장·다리·동상처럼 잠깐 보는 곳(S급 제외)
  // 공원·호수처럼 자연경관이 붙은 B급은 걸어서 둘러보는 곳이라 사진 위주로 보지 않는다.
  const photoTagged = t.has("사진촬영") && (p.grade === "C" || p.grade === "D" || (p.grade === "B" && !t.has("자연경관")));
  if (p.grade !== "S" && (photoTagged || PHOTO_NAME.test(text))) return "사진";
  if (t.has("자연경관")) return "자연";
  return "관람";
}

const BASE: Record<DwellKind, number> = {
  사진: 20, 관람: 30, 시장: 30, 박물관: 60, 자연: 45, 체험: 60, 쇼핑: 90, 물놀이: 120, 스파: 120, 야경: 45, 카페: 45, "긴 활동": 180,
};
const SCALED = new Set<DwellKind>(["관람", "박물관", "자연", "시장", "야경"]);

/** 반나절 일정 안에서 한 장소에 머무는 시간(분). 종일 장소는 stayMinutes(fullDay)가 따로 다룬다. */
export function visitMinutes(p: PlaceV1): number {
  const kind = dwellKind(p);
  let m = BASE[kind] * (SCALED.has(kind) ? gradeFactor(p) : 1);
  if (kind === "사진" && p.grade === "A") m = 30;
  const ai = PLACE_ATTRS[p.id]?.[1];
  // 왕궁·대형 유적·대형 박물관처럼 AI가 2시간 반 이상으로 본 둘러보기 장소는 그 60%까지 늘린다(최대 3시간).
  if (ai && ai >= 150 && SCALED.has(kind) && kind !== "시장") m = Math.max(m, Math.min(ai * 0.6, 180));
  if (ai) m = Math.min(m, ai);
  return Math.max(20, Math.min(240, round5(m)));
}
