// 검색 로봇이 자바스크립트 없이도 읽도록, 여행지 페이지 HTML에 미리 넣는 요약(12/25 점검: 본문이 "불러오는 중…" 96자뿐).
// 빌드 때 한 번 계산하는 서버 컴포넌트라 화면 번들에는 들어가지 않는다. 사용자 조건과 무관한 기본 예시다.
import Link from "next/link";
import { WORLD_WEATHER, WORLD_WEATHER_SOURCE } from "@/data/worldWeather";
import { PILOT_TWIN_OF } from "@/data/placeRules";
import { DEFAULT_QUERY } from "@/lib/flow";
import { normalizeParty } from "@/lib/travelParty";
import { addCalendarDays } from "@/lib/travelDates";
import { byId, cellLabel, emptyBoard, isSpecial, landmarkCandidates, placesOf } from "@/services/planner";
import { ALL_REGIONS, estimateFlightHours, gatewayNote } from "@/services/regions";
import type { RegionQuery } from "@/services/regionScore";

const DAY_SLOTS = [["오전", "오전"], ["점심", "점심"], ["오후", "오후"], ["저녁", "저녁"], ["야간", "밤"]] as const;
const GRADE_RANK: Record<string, number> = { S: 0, A: 1, B: 2, C: 3, D: 4 };

/** 빌드한 날 기준 다음 달 10일 출발 3박 4일, 성인 2명, 관광 위주 */
function sampleQuery(today = new Date()): RegionQuery {
  const y = today.getUTCFullYear(), m = today.getUTCMonth() + 1;
  const start = `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-10`;
  return normalizeParty({ ...DEFAULT_QUERY, startDate: start, endDate: addCalendarDays(start, 3), adults: 2, children: [], members: undefined, main: "관광", subs: [], interests: ["관광"], perDay: 2, maxFlightHours: null, preferredAreas: [] } as RegionQuery) as RegionQuery;
}

export function RegionGuide({ id }: { id: string }) {
  const region = ALL_REGIONS.find((r) => r.id === id);
  if (!region) return null;
  const hours = estimateFlightHours(id);
  const gateway = gatewayNote(id);
  const sights = (() => {
    const core = landmarkCandidates(id);
    const rest = placesOf(id).filter((p) => !p.dining && p.concepts.includes("관광") && !core.includes(p))
      .sort((a, b) => (GRADE_RANK[a.grade ?? "D"] ?? 4) - (GRADE_RANK[b.grade ?? "D"] ?? 4));
    return [...core, ...rest].slice(0, 10);
  })();
  const climate = WORLD_WEATHER[PILOT_TWIN_OF[id] ?? id];
  const q = sampleQuery();
  const board = emptyBoard(id, q);
  return (
    <details className="card region-guide" style={{ marginTop: 16 }}>
      <summary><h2 style={{ display: "inline", fontSize: 16 }}>{region.name} 여행 정보 · 명소 · 기후 · 예시 일정</h2></summary>
      <p className="small muted">
        {region.name}({region.country}){hours != null ? ` · 인천에서 비행 약 ${hours}시간(거리 기준)` : ""}{gateway ? ` · ${gateway}` : ""}
      </p>
      {sights.length > 0 && <>
        <h3 className="small" style={{ marginTop: 12 }}>{region.name} 대표 명소</h3>
        <ul className="small">
          {sights.map((p) => <li key={p.id}>{p.name}{p.en && p.en !== p.name ? ` (${p.en})` : ""}</li>)}
        </ul>
      </>}
      {climate && <>
        <h3 className="small" style={{ marginTop: 12 }}>{region.name} 월별 기후</h3>
        <table className="xs" style={{ width: "100%", borderCollapse: "collapse" }}>
          <caption className="xs muted" style={{ textAlign: "left" }}>{WORLD_WEATHER_SOURCE} · 예보가 아니에요</caption>
          <thead><tr><th>월</th><th>평균 기온</th><th>평균 최고</th><th>강수량</th><th>비 온 날</th></tr></thead>
          <tbody>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const w = climate[m];
              if (!w) return null;
              return <tr key={m}><td>{m}월</td><td>{Math.round(w.tmean)}℃</td><td>{w.tmax != null ? `${Math.round(w.tmax)}℃` : "미확인"}</td><td>{Math.round(w.precipMm)}mm</td><td>{w.rainDays != null ? `약 ${Math.round(w.rainDays)}일` : "미확인"}</td></tr>;
            })}
          </tbody>
        </table>
      </>}
      <h3 className="small" style={{ marginTop: 12 }}>{region.name} 3박 4일 예시 일정</h3>
      <p className="xs muted">성인 2명 · {Number(q.startDate.slice(5, 7))}월 출발 · 관광 위주 기본 조건이에요. 시기·동행·취향을 넣으면 다시 짜 드려요.</p>
      <ol className="small">
        {board.days.map((d, i) => {
          const items = DAY_SLOTS.flatMap(([slot, label]) => {
            const c = d.cells[slot];
            if (!c?.v || c.cont) return [];
            if (isSpecial(c.v) && !/자유식|식사/.test(cellLabel(c.v)) && i !== 0 && i !== board.days.length - 1) return [];
            return [`${label} ${cellLabel(c.v)}${!isSpecial(c.v) && byId(c.v)?.dining ? "(식당)" : ""}`];
          });
          return <li key={d.date}>{i + 1}일차: {items.join(" → ") || "자유 일정"}</li>;
        })}
      </ol>
      <p className="small" style={{ marginTop: 12 }}>항공·숙소 예상 경비는 날짜와 인원을 넣으면 최근 수집한 가격으로 계산해 드려요.</p>
      <p className="small" style={{ marginTop: 8 }}><Link href="/">내 조건으로 {region.name} 일정 짜기 →</Link></p>
    </details>
  );
}
