"use client";
import { PlaceBoundary } from "@/components/PlaceBoundary";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { BackButton } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { DEFAULT_PREFS, TRANSPORTS, editSnapshot, loadPrefs, savePrefs, useFlowQuery } from "@/lib/flow";
import { loadBoard } from "@/lib/boards";
import type { DayPrefs, Transport } from "@/lib/flow";
import { hasYoungChild, needsYoungChildConfirmation } from "@/lib/travelParty";
import { DEFAULT_FAMILY_TIMES, buildTimetable, fmtDate } from "@/services/itineraryV1";
import { boardKey, emptyBoard, toDayPlan } from "@/services/planner";
import { scoreRegion } from "@/services/regionScore";
import { useLivePrices } from "@/lib/livePrices";
import { dayPlaceUrl, dayRouteUrl } from "@/lib/tripTools";

const times = (from: string, to: string) => {
  const out: string[] = [];
  for (let m = Number(from.slice(0, 2)) * 60; m <= Number(to.slice(0, 2)) * 60; m += 30) out.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${m % 60 ? "30" : "00"}`);
  return out;
};
const WAKE = times("05:00", "10:00");
const BREAKFAST = times("06:00", "10:30");

/** 권역·일차. 정적 껍데기(/r/_/day/_)로 들어온 경우 실제 주소(/r/<권역>/day/<n>)에서 읽는다. */
function useDayRoute() {
  const params = useParams<{ id: string; n: string }>();
  const fromPath = params.id === "_" && typeof window !== "undefined" ? window.location.pathname.split("/") : null;
  return { id: fromPath ? decodeURIComponent(fromPath[2] ?? "") : params.id, n: fromPath ? (fromPath[4] ?? "") : params.n };
}

function DayInner() {
  const { id, n } = useDayRoute();
  const sp = useSearchParams();
  const plan = sp.get("plan");
  const q = useFlowQuery(plan);
  // 확인은 현재 화면에서만 사용한다. 공유 조건이나 다른 여행의 저장 설정에 나이를 쓰지 않는다.
  const [confirmed, setConfirmed] = useState(false);
  const [prefs, setPrefs] = useState<DayPrefs>(DEFAULT_PREFS);
  const opened = useRef<ReturnType<typeof editSnapshot>>(undefined);
  useEffect(() => {
    opened.current = editSnapshot(plan);
    setPrefs(loadPrefs(id, plan));
  }, [id, plan]);
  const update = (p: Partial<DayPrefs>) => {
    const next = { ...prefs, ...p };
    setPrefs(next);
    savePrefs(id, next, plan, opened.current);
    opened.current = editSnapshot(plan);
  };

  const priceVersion = useLivePrices();
  const r = useMemo(() => (q ? scoreRegion(q, id) : undefined), [q, id, priceVersion]);
  const days = useMemo(() => {
    if (!q) return [];
    const b = loadBoard(id, boardKey(id, q), plan) ?? emptyBoard(id, q);
    return b.days.map((d, i) => toDayPlan(d, i + 1, b.order));
  }, [q, id, plan]);
  if (!q) return null;
  const dayNo = Number(n);
  const day = days[dayNo - 1];
  if (!r || !day) return <p className="muted">일정을 찾을 수 없어요.</p>;
  const canConfirm = needsYoungChildConfirmation(q);
  const rows = buildTimetable(day, prefs, q, confirmed);
  const suffix = plan ? `?plan=${plan}` : "";
  const routeUrl = dayRouteUrl(day, prefs.transport);
  const placeUrl = routeUrl ? null : dayPlaceUrl(day);

  return (
    <>
      <BackButton href={`/r/${id}${suffix}`} label={`${r.region.name} 일정`} />
      <header className="travel-heading">
        <div>
          <p className="travel-heading-meta">{r.region.name}</p>
          <h1>{dayNo}일차 시간표</h1>
          <p className="travel-heading-meta">{fmtDate(day.date)}</p>
        </div>
        <div className="row">
          {dayNo > 1 && <a className="icon-btn" aria-label="이전 날" href={`/r/${id}/day/${dayNo - 1}${suffix}`}><Icon name="back" /></a>}
          {dayNo < days.length && <a className="icon-btn" aria-label="다음 날" href={`/r/${id}/day/${dayNo + 1}${suffix}`}><Icon name="next" /></a>}
        </div>
      </header>

      <details className="travel-disclosure day-preferences">
        <summary className="travel-disclosure-heading"><span><b>시간표 설정</b><small>기상 {prefs.wake} · {prefs.transport}</small></span></summary>
        <div className="stack">
          {canConfirm && <label className="check-row">
            <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
            자녀 나이가 없어 이 화면에서만 확인해요. 만 5세 미만 자녀와 함께해요.
          </label>}
          {(hasYoungChild(q) || (canConfirm && confirmed)) && <details>
            <summary>만 5세 미만 동행 · 식사 시간과 낮잠(선택)</summary>
            <p className="small">모든 여행일에 적용해요. 식사는 한 시간씩이에요. 낮잠 시각을 넣으면 점심 뒤 숙소에서 쉬었다가 다시 나가요.</p>
            <div className="grid-2">
              {(["lunch", "napStart", "napEnd", "dinner"] as const).map(key =>
                <label key={key} className="field">
                  {{ lunch: "점심 시간", dinner: "저녁 시간", napStart: "낮잠 시작(선택)", napEnd: "낮잠 종료(선택)" }[key]}
                  <input type="time" className="input" value={prefs.familyTimes?.[key] || DEFAULT_FAMILY_TIMES[key]}
                    onChange={e => update({ familyTimes: { ...prefs.familyTimes, [key]: e.target.value } })} />
                </label>)}
            </div>
          </details>}
          <label className="check-row"><input type="checkbox" checked={prefs.breakfastEnabled !== false} onChange={(e) => update({ breakfastEnabled: e.target.checked })} /> 조식을 먹어요</label>
          <div className="grid-2">
            <label className="field">
              <span className="label">기상 시간</span>
              <select className="input" aria-label="기상 시간" value={prefs.wake} onChange={(e) => update({ wake: e.target.value })}>{WAKE.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <label className="field">
              <span className="label">조식 시간</span>
              <select className="input" aria-label="조식 시간" disabled={prefs.breakfastEnabled === false} value={prefs.breakfast} onChange={(e) => update({ breakfast: e.target.value })}>{BREAKFAST.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
          </div>
          <div className="grid-2">
            <label className="field">
              <span className="label">조식 소요</span>
              <select className="input" aria-label="조식 소요" disabled={prefs.breakfastEnabled === false} value={prefs.breakfastMin} onChange={(e) => update({ breakfastMin: Number(e.target.value) })}>
                {[30, 45, 60, 90].map((m) => <option key={m} value={m}>{m}분</option>)}
              </select>
            </label>
            <label className="field">
              <span className="label">이동 방법</span>
              <select className="input" aria-label="이동 방법" value={prefs.transport} onChange={(e) => update({ transport: e.target.value as Transport })}>{TRANSPORTS.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
          </div>
          <p className="xs muted">바꾼 설정은 {r.region.name} 모든 일차에 적용돼요.</p>
        </div>
      </details>

      {routeUrl && <a className="btn btn-block" style={{ marginTop: 12 }} href={routeUrl} target="_blank" rel="noopener noreferrer">구글 지도로 오늘 동선 열기 <Icon name="link" /></a>}
      {placeUrl && <a className="btn btn-block" style={{ marginTop: 12 }} href={placeUrl} target="_blank" rel="noopener noreferrer">구글 지도로 오늘 장소 보기 <Icon name="link" /></a>}
      <div className="tt timetable-list">
        {rows.map((row, i) => (
          <div key={i} className={`tt-row ${row.kind}`}>
            <span className="tm">{row.time}</span>
            <span className="ln"><i /></span>
            <div className="bd">
              <b>{row.title}</b>{row.end && <span className="xs faint"> ~{row.end}</span>}
              {row.sub && <div className="xs muted">{row.sub}</div>}
            </div>
          </div>
        ))}
      </div>
      <p className="xs faint">이동·체류 시간은 실측 전 예상값이고 운영시간은 미확인이에요. 항공편·숙소 위치 확정 후 실제 가용시간과 동선을 확인해 주세요.</p>
    </>
  );
}

export default function DayPage() {
  return (
    <main className="container page itinerary-view day-view">
      <Suspense>
        <DayBoundary />
      </Suspense>
    </main>
  );
}

function DayBoundary() {
  const { id } = useDayRoute();
  return <PlaceBoundary region={id}><DayInner /></PlaceBoundary>;
}
