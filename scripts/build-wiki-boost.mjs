// 위키 조회수로 AI 등급을 한 단계 올리는 목록을 만든다. 정의서 V3 §2-3 (2026-11-05 형님 확정).
// 규칙: 조회수(한국어+영어, 최근 12개월)가 조회수 있는 장소 중 상위 5%면 AI 등급 한 단계 올림. 내림은 없음. S는 그대로.
// 2026-12-24 추가: 권역 안 조회수 1~3위(연 3만 회 이상)도 한 단계 올림. 전체 5%에 못 드는 도시의 대표 명소(교토 금각사·방콕 왓아룬 등)가
// AI 등급(B) 때문에 덜 알려진 A급 장소에 밀리던 문제를 막는다. 전체 기준으로 이미 올린 곳은 한 번만 올린다.
// 입력: data 브랜치 wiki-pageviews/YYYY-MM.json (git show origin/data:wiki-pageviews/2026-10.json > /tmp/wp.json)
// 사용: node scripts/build-wiki-boost.mjs /tmp/wp.json
import { readFile, writeFile } from "node:fs/promises";

const TOP = 0.05;
const UP = { A: "S", B: "A", C: "B", D: "C" };
const src = JSON.parse(await readFile(process.argv[2], "utf8"));
const s = await readFile(new URL("../src/data/worldV1.ts", import.meta.url), "utf8");
const a = s.indexOf("[", s.indexOf("const WORLD_PLACES_RAW"));
let depth = 0, inStr = false, j = a;
for (; j < s.length; j++) {
  const c = s[j];
  if (c === '"' && s[j - 1] !== "\\") inStr = !inStr;
  if (inStr) continue;
  if (c === "[") depth++;
  else if (c === "]" && --depth === 0) break;
}
const places = JSON.parse(s.slice(a, j + 1));
const rows = places
  .map((p) => { const r = src.places[p.id]; return { id: p.id, grade: p.grade, views: (r?.ko?.views ?? 0) + (r?.en?.views ?? 0) }; })
  .filter((r) => r.views > 0)
  .sort((x, y) => y.views - x.views);
const cut = Math.ceil(rows.length * TOP);
const boost = Object.fromEntries(rows.slice(0, cut).filter((r) => UP[r.grade]).map((r) => [r.id, UP[r.grade]]));
const views = Object.fromEntries(rows.filter((r) => r.views >= 1000).map((r) => [r.id, Math.round(r.views / 1000)]));
const REGION_TOP = 3, REGION_MIN_VIEWS = 30000;
const regionOf = Object.fromEntries(places.map((p) => [p.id, p.region]));
const byRegion = {};
for (const r of rows) (byRegion[regionOf[r.id]] ??= []).push(r);
let regional = 0;
for (const list of Object.values(byRegion)) {
  for (const r of list.slice(0, REGION_TOP)) {
    if (r.views < REGION_MIN_VIEWS || boost[r.id] || !UP[r.grade]) continue;
    boost[r.id] = UP[r.grade];
    regional++;
  }
}

await writeFile(new URL("../src/data/wikiBoost.ts", import.meta.url), `// scripts/build-wiki-boost.mjs 결과물. 손으로 고치지 말 것.
// 위키백과 조회수(${src.period.start}~${src.period.end}, 한국어+영어, 사람 조회) 상위 5%(${cut}/${rows.length}곳)면 AI 등급 한 단계 올림. 내림 없음.
// 권역 안 조회수 1~${REGION_TOP}위(연 ${REGION_MIN_VIEWS.toLocaleString("en-US")}회 이상)도 한 단계 올림(${regional}곳).
// 출처: Wikidata sitelinks(CC0) + Wikimedia Pageviews API. 등급 자체는 여전히 추정값이다.
import type { Grade } from "@/data/regionsV1";

export const WIKI_BOOST: Record<string, Grade> = ${JSON.stringify(boost, null, 0).replaceAll(',"', ',\n  "')};

/** 같은 점수 장소의 순서용: 위키백과 조회수(한국어+영어, 천 회 단위, 1천 회 이상만). 점수에는 더하지 않는다. */
export const WIKI_VIEWS_K: Record<string, number> = ${JSON.stringify(views, null, 0).replaceAll(',"', ',\n  "')};
export const wikiViewsK = (id: string) => WIKI_VIEWS_K[id] ?? 0;

/** 올린 장소에는 wikiBoost 표시를 붙인다(화면에 "위키 조회수 상위" 배지). */
export function applyWikiBoost<T extends { id: string; grade: Grade | null }>(p: T): T & { wikiBoost?: true } {
  const g = WIKI_BOOST[p.id];
  return g && p.grade ? { ...p, grade: g, wikiBoost: true } : p;
}
`);
console.log({ withViews: rows.length, top: cut, regional, boosted: Object.keys(boost).length });
