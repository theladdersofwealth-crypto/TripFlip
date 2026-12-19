"use client";
// 직접 고른 여행지 카드. 순위 대신 적합도·날씨·예상 경비(참고가)·경고를 보여 주고, 예산 초과·자료 부족이어도 막지 않는다.
import Link from "next/link";
import { Icon } from "@/components/Icon";
import { budgetCheckNote, roomScenarioNote } from "@/lib/budgetNotes";
import { regionBookingHref } from "@/lib/regionRoutes";
import type { RegionResult } from "@/services/regionScore";

const STATUS_NOTE: Partial<Record<RegionResult["status"], string>> = {
  "데이터 부족": "추천에 필요한 장소 자료가 아직 부족해요. 일정은 만들 수 있지만 빈칸이 생길 수 있어요.",
  "조건 충족 장소 없음": "선택한 취향에 맞는 등록 장소를 찾지 못했어요. 일정은 만들 수 있어요.",
  "볼거리 부족": "여행 기간에 비해 등록된 볼거리가 적어요.",
  "예산 밖": "예상 경비가 희망 예산이나 물가 조건을 벗어나요. 경고만 하고 일정은 그대로 만들 수 있어요.",
  "물가 미확인": "현지 물가 자료가 없어 물가 조건을 확인하지 못했어요.",
  "예산 확인 필요": "경비 근거가 부족해 예산 안에 드는지 확정하지 않았어요.",
};

export function directPickWarnings(r: RegionResult, budget: number | null | undefined): string[] {
  const out: string[] = [];
  const status = STATUS_NOTE[r.status];
  if (status) out.push(status);
  if (r.overFlight && r.flightHours != null) out.push(`희망 비행시간 초과 · 편도 약 ${r.flightHours}시간(거리 추정)`);
  const check = budgetCheckNote(r.stay);
  if (check) out.push(check);
  else if (budget != null && r.stay.budgetStatus === "over" && r.status !== "예산 밖") out.push("예상 경비가 희망 예산을 넘어요");
  if (r.stay.partyTotalKrw == null) out.push("예상 총경비 미확인 · 항공·숙소·식비 중 참고가가 없는 항목이 있어요");
  if (r.weather.judge === "미확인") out.push("이 시기 기후 유형은 미확인이에요");
  else if (r.weather.adj < 0) out.push(`${r.weather.month}월 ${r.weather.judge}`);
  if (r.admissionNeedsCheck) out.push("일부 장소 입장 조건 확인 필요");
  return out;
}

export function DirectPickCard({ r, budget, travelers, selected = false, onSelect, onOpen, previewOnly = false, draftPreview = false }: { r: RegionResult; budget: number | null | undefined; travelers: number; selected?: boolean; onSelect?: () => void; onOpen: (id: string) => void; previewOnly?: boolean; draftPreview?: boolean }) {
  const warnings = directPickWarnings(r, budget);
  const rooms = roomScenarioNote(r.stay);
  const man = (krw: number) => `${Math.round(krw / 10000).toLocaleString()}만원`;
  return <article style={{ paddingTop: 14, paddingBottom: 14 }} className={`rank-card direct-card ${selected ? "picked" : ""}`} aria-current={selected || undefined} aria-label={`직접 고른 여행지 ${r.region.name}`}>
    <div className="between">
      <div>
        <span className="rank-pill">직접 고른 여행지{r.status === "ranked" ? ` · 추천 ${r.rank}위` : ""}</span>
        <h3 style={{ fontSize: 20, fontWeight: 900, margin: "6px 0 0" }}>{r.region.name}</h3>
        <p className="small muted">{r.region.country}{r.flightHours != null ? ` · 편도 약 ${r.flightHours}시간(거리 추정)` : ""}</p>
      </div>
      {r.status !== "데이터 부족" && r.status !== "조건 충족 장소 없음" && Number.isFinite(r.display) && <span className="rank-match"><b className="rank-score">{Math.round(r.display)}</b>점 적합</span>}
    </div>
    <div className="rank-stats">
      <div><span>날씨</span><b>{r.weather.judge === "미확인" ? "기후 미확인" : `${r.weather.month}월 ${r.weather.judge}`}</b></div>
      <div><span>1인 예상 경비(참고가)</span><b>{r.stay.totalKrw != null ? `약 ${man(r.stay.totalKrw)}` : r.stay.partialPerTravelerKrw != null ? `숙소·식비 약 ${man(r.stay.partialPerTravelerKrw)}` : "미확인"}</b></div>
      {r.stay.partyTotalKrw != null && travelers > 1 && <div><span>{travelers}인 합계</span><b>약 {man(r.stay.partyTotalKrw)}</b></div>}
    </div>
    {rooms && <span className="xs muted">{rooms}</span>}
    {warnings.length > 0 && <ul className="reason-list" aria-label="확인할 점">{warnings.map((w) => <li key={w} className="warn">⚠ {w}</li>)}</ul>}
    <p className="xs muted">경고는 참고용이에요. 직접 고른 곳은 막지 않고 일정을 만들어요.</p>
    {previewOnly || onSelect
      ? <button type="button" className="btn btn-primary btn-sm" onClick={() => (onSelect && !previewOnly ? onSelect() : onOpen(r.region.id))}>일정표 보기 <Icon name="next" size={16} /></button>
      : <Link href={regionBookingHref(r.region.id, draftPreview)} className="btn btn-primary btn-sm">일정표 보기 <Icon name="next" size={16} /></Link>}
  </article>;
}
