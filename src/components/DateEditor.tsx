"use client";
import type { RegionQuery } from "@/services/regionScore";
import { RangeCalendar } from "@/components/RangeCalendar";
import { flightCoverageMonth, useLivePrices } from "@/lib/livePrices";

/** 출발월이 항공 가격 수집 범위를 넘으면 미리 알리는 문구. 범위 안이면 null */
export function flightCoverageNote(startDate: string, coverage: string | null): string | null {
  if (!coverage || !/^\d{4}-\d{2}/.test(startDate) || startDate.slice(0, 7) <= coverage) return null;
  const [y, m] = coverage.split("-").map(Number);
  return `항공권 가격은 ${y}년 ${m}월 출발까지만 모여 있어요. 이 날짜는 항공 값이 다른 달 참고가로 들어가, 예산 안에 드는지는 "미확인"으로 보여요. 실제 요금은 예약 화면에서 확인해 주세요.`;
}

// 출발일 → 귀국일 두 번 누르면 끝. 박수는 따로 묻지 않고 날짜에서 계산(11/24 형님)
export function DateEditor({ query, onChange }: { query: RegionQuery; onChange: (query: RegionQuery) => void }) {
  useLivePrices();
  const note = flightCoverageNote(query.startDate, flightCoverageMonth());
  return <>
    <RangeCalendar start={query.startDate} end={query.endDate} onChange={(startDate, endDate) => onChange({ ...query, startDate, endDate, dateWindow: undefined })} />
    {note && <p className="xs warn" role="note" style={{ marginTop: 8 }}>⚠ {note}</p>}
  </>;
}
