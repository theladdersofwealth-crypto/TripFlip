"use client";
// 직접 고른 여행지 카드. 순위 대신 적합도·날씨·예상 경비(참고가)·경고를 보여 주고, 예산 초과·자료 부족이어도 막지 않는다.
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { PriceDetails } from "@/components/PriceDetails";
import { roomScenarioNote } from "@/lib/budgetNotes";
import { directPickWarnings } from "@/lib/directPick";
export { directPickWarnings };
import { regionBookingHref } from "@/lib/regionRoutes";
import type { RegionResult } from "@/services/regionScore";
import { gatewayNote } from "@/services/regions";

/** rank: 지금 보이는 추천 목록 안의 순위(없으면 순위 표시 없음). 지역 필터 밖에서 계산한 결과의 rank 값은 쓰지 않는다. */
export function DirectPickCard({ r, rank, budget, maxFlightHours, travelers, selected = false, onSelect, onOpen, previewOnly = false, draftPreview = false }: { r: RegionResult; rank?: number | null; budget: number | null | undefined; maxFlightHours?: number | null; travelers: number; selected?: boolean; onSelect?: () => void; onOpen: (id: string) => void; previewOnly?: boolean; draftPreview?: boolean }) {
  const warnings = directPickWarnings(r, budget, maxFlightHours);
  const farePeople = Math.max(1, travelers - r.stay.infantExcludedCount);
  const rooms = roomScenarioNote(r.stay);
  const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;
  return <article style={{ paddingTop: 14, paddingBottom: 14 }} className={`rank-card direct-card ${selected ? "picked" : ""}`} aria-current={selected || undefined} aria-label={`직접 고른 여행지 ${r.region.name}`}>
    <div className="between">
      <div>
        <span className="rank-pill">직접 고른 여행지{rank ? ` · 추천 ${rank}위` : ""}</span>
        <h3 style={{ fontSize: 20, fontWeight: 900, margin: "6px 0 0" }}>{r.region.name}</h3>
        <p className="small muted">{r.region.country}{r.flightHours != null ? ` · 편도 약 ${r.flightHours}시간(거리 기준)` : ""}{gatewayNote(r.region.id) ? ` · ${gatewayNote(r.region.id)}` : ""}</p>
      </div>
      {r.status !== "데이터 부족" && r.status !== "조건 충족 장소 없음" && Number.isFinite(r.display) && <span className="rank-match"><b className="rank-score">{Math.round(r.display)}</b>점 적합</span>}
    </div>
    <div className="rank-stats">
      <div><span>날씨</span><b>{r.weather.judge === "미확인" ? "기후 미확인" : `${r.weather.month}월 ${r.weather.judge}`}</b></div>
      <div><span>1인 예상 경비(참고가)</span><b>{r.stay.totalKrw != null ? `약 ${man(r.stay.totalKrw)}` : r.stay.partialPerTravelerKrw != null ? `숙소·식비 약 ${man(r.stay.partialPerTravelerKrw)}` : "미확인"}</b></div>
      {r.stay.partyTotalKrw != null && farePeople > 1 && <div><span>{farePeople}인 합계{r.stay.infantExcludedCount > 0 ? ` (영아 ${r.stay.infantExcludedCount}명 별도)` : ""}</span><b>약 {man(r.stay.partyTotalKrw)}</b></div>}
    </div>
    {rooms && <span className="xs muted">{rooms}</span>}
    <PriceDetails stay={r.stay} />
    {warnings.length > 0 && <ul className="reason-list" aria-label="확인할 점">{warnings.map((w) => <li key={w} className="warn">⚠ {w}</li>)}</ul>}
    <p className="xs muted">경고는 참고용이에요. 직접 고른 곳은 막지 않고 일정을 만들어요.</p>
    {previewOnly || onSelect
      ? <button type="button" className="btn btn-primary btn-sm" onClick={() => (onSelect && !previewOnly ? onSelect() : onOpen(r.region.id))}>일정표 보기 <Icon name="next" size={16} /></button>
      : <Link href={regionBookingHref(r.region.id, draftPreview)} className="btn btn-primary btn-sm">일정표 보기 <Icon name="next" size={16} /></Link>}
  </article>;
}
