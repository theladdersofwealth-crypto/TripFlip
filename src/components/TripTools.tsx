"use client";
// 여행 도구: 일정표 이미지 저장·캘린더 넣기·준비물 체크리스트 (12/25 OTA 벤치마킹, 0원·브라우저 전용)
import { useEffect, useMemo, useState } from "react";
import type { DayPrefs } from "@/lib/flow";
import type { RegionQuery } from "@/services/regionScore";
import type { Board } from "@/services/planner";
import { ARRIVE, isLeaveDay, toDayPlan } from "@/services/planner";
import { buildTimetable, fmtDate } from "@/services/itineraryV1";
import { CHECK_GROUP_ORDER, buildChecklist, buildIcs, payerNames, settle, type Expense, type WeatherHint } from "@/lib/tripTools";

interface Props { regionId: string; regionName: string; board: Board; query: RegionQuery; prefs: DayPrefs; weather?: WeatherHint | null; storageKey: string }

function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 하루 요약 줄: "오전 A · 점심 B · 오후 C …" */
export function dayLines(board: Board): { title: string; items: string[] }[] {
  return board.days.map((d, i) => {
    const p = toDayPlan(d, i + 1, board.order);
    const items: string[] = [];
    const names = (l: string) => p.slots.filter((s) => s.label === l).map((s) => s.place.name).join(" → ");
    if (p.arrival) items.push("도착·체크인");
    const am = names("하루") || names("오전");
    if (am) items.push(`${p.fullDay ? "하루" : "오전"} ${am}`);
    if (p.meals?.점심) items.push(`점심 ${p.meals.점심.name}`);
    const pm = names("오후");
    if (pm) items.push(`오후 ${pm}`);
    if (p.meals?.저녁) items.push(`저녁 ${p.meals.저녁.name}`);
    const night = names("저녁");
    if (night) items.push(`야간 ${night}`);
    if (isLeaveDay(d)) items.push("공항 이동");
    if (!items.length && d.cells["오전"].v !== ARRIVE) items.push("자유 일정");
    return { title: `${i + 1}일차 · ${fmtDate(d.date)}`, items };
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > max && line) { out.push(line); line = ch.trimStart(); } else line += ch;
  }
  if (line) out.push(line);
  return out;
}

async function renderImage(regionName: string, q: RegionQuery, board: Board): Promise<Blob | null> {
  const W = 1080, PAD = 64, FONT = "'Pretendard', 'Apple SD Gothic Neo', 'Noto Sans KR', 'Malgun Gothic', sans-serif";
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const days = dayLines(board);
  // 높이를 먼저 계산한다.
  const layout: { kind: "day" | "item"; text: string }[] = [];
  ctx.font = `500 34px ${FONT}`;
  for (const d of days) {
    layout.push({ kind: "day", text: d.title });
    for (const it of d.items) for (const l of wrap(ctx, `· ${it}`, W - PAD * 2 - 20)) layout.push({ kind: "item", text: l });
  }
  const H = 300 + layout.reduce((h, l) => h + (l.kind === "day" ? 86 : 50), 0) + 110;
  canvas.width = W;
  canvas.height = H;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#102F54";
  ctx.fillRect(0, 0, W, 240);
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText(regionName, PAD, 120);
  const nights = board.days.length - 1;
  ctx.font = `500 34px ${FONT}`;
  ctx.fillText(`${fmtDate(q.startDate)} ~ ${fmtDate(q.endDate)} · ${nights}박 ${board.days.length}일 · ${q.adults + q.children.length}명`, PAD, 186);
  let y = 300;
  for (const l of layout) {
    if (l.kind === "day") {
      y += 30;
      ctx.fillStyle = "#00ACB8";
      ctx.font = `800 40px ${FONT}`;
      ctx.fillText(l.text, PAD, y);
      y += 56;
    } else {
      ctx.fillStyle = "#1f2937";
      ctx.font = `500 34px ${FONT}`;
      ctx.fillText(l.text, PAD + 20, y);
      y += 50;
    }
  }
  ctx.fillStyle = "#6b7280";
  ctx.font = `500 28px ${FONT}`;
  ctx.fillText("트립플립 tripflip.co.kr · 이동·운영시간은 현지에서 확인해 주세요", PAD, H - 50);
  return new Promise((res) => canvas.toBlob((b) => res(b), "image/png"));
}

export function TripTools({ regionId, regionName, board, query, prefs, weather, storageKey }: Props) {
  const [busy, setBusy] = useState(false);
  const items = useMemo(() => buildChecklist(query, weather), [query, weather]);
  const key = `tripflip:checklist:${storageKey}`;
  const [done, setDone] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { setDone(JSON.parse(localStorage.getItem(key) || "{}")); } catch { setDone({}); }
  }, [key]);
  const toggle = (id: string) => {
    const next = { ...done, [id]: !done[id] };
    setDone(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* 저장 공간 없음: 화면에서만 유지 */ }
  };
  const doneCount = items.filter((i) => done[i.id]).length;

  const saveImage = async () => {
    setBusy(true);
    try {
      const blob = await renderImage(regionName, query, board);
      if (!blob) return;
      const name = `TripFlip-${regionId}-${query.startDate}.png`;
      const file = new File([blob], name, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        try { await nav.share({ files: [file], title: `${regionName} 여행 일정` }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
      }
      saveBlob(blob, name);
    } finally { setBusy(false); }
  };

  const saveCalendar = () => {
    const days = board.days.map((d, i) => ({ date: d.date, rows: buildTimetable(toDayPlan(d, i + 1, board.order), prefs, query) }));
    const ics = buildIcs(regionName, days, `${regionId}-${query.startDate}`);
    saveBlob(new Blob([ics], { type: "text/calendar;charset=utf-8" }), `TripFlip-${regionId}-${query.startDate}.ics`);
  };

  return (
    <section id="trip-tools" className="card-soft stack" style={{ marginTop: 16, gap: 10, scrollMarginTop: 72 }} aria-label="여행 도구">
      <b>여행 도구</b>
      <div className="grid-2">
        <button type="button" className="btn" disabled={busy} onClick={() => void saveImage()}>{busy ? "만드는 중…" : "일정표 이미지 저장·공유"}</button>
        <button type="button" className="btn" onClick={saveCalendar}>내 캘린더에 넣기</button>
      </div>
      <p className="xs muted">이미지는 카톡으로 바로 보낼 수 있어요. 캘린더는 현지 시각 그대로 들어가요.</p>
      <details>
        <summary>준비물·출발 전 할 일 <span className="xs muted">{doneCount}/{items.length}</span></summary>
        <div className="stack" style={{ gap: 10, marginTop: 8 }}>
          {CHECK_GROUP_ORDER.map((g) => {
            const list = items.filter((i) => i.group === g);
            if (!list.length) return null;
            return (
              <div key={g} className="stack" style={{ gap: 4 }}>
                <span className="xs muted" style={{ fontWeight: 700 }}>{g}</span>
                {list.map((i) => (
                  <label key={i.id} className="check-row">
                    <input type="checkbox" checked={!!done[i.id]} onChange={() => toggle(i.id)} />
                    <span>{i.label}{i.why && <span className="xs muted"> · {i.why}</span>}
                      {i.id === "entry-rules" && <> <a className="xs" href="https://www.0404.go.kr" target="_blank" rel="noopener noreferrer">바로가기 ›</a></>}
                    </span>
                  </label>
                ))}
              </div>
            );
          })}
          <p className="xs faint">이 기기에만 체크 상태가 저장돼요.</p>
        </div>
      </details>
      <ExpenseBook names={payerNames(query)} storageKey={storageKey} />
    </section>
  );
}

const won = (n: number) => `${Math.round(n).toLocaleString()}원`;

/** 여행 가계부·N빵(트리플·완더로그 벤치마킹). 이 기기에만 저장. */
function ExpenseBook({ names, storageKey }: { names: string[]; storageKey: string }) {
  const key = `tripflip:expenses:${storageKey}`;
  const [list, setList] = useState<Expense[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [payer, setPayer] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(key) || "[]"); setList(Array.isArray(v) ? v : []); } catch { setList([]); }
  }, [key]);
  const save = (next: Expense[]) => {
    setList(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* 저장 공간 없음: 화면에서만 유지 */ }
  };
  const krw = Number(amount.replace(/[^0-9]/g, ""));
  const add = () => {
    if (!krw) return;
    save([...list, { id: `${Date.now()}`, title: title.trim() || "지출", krw, payer: Math.min(payer, names.length - 1) }]);
    setTitle("");
    setAmount("");
  };
  const r = settle(names.length, list);
  const summary = [`[트립플립 정산] 총 ${won(r.total)} · 1인 ${won(r.share)}`, ...r.transfers.map((t) => `${names[t.from]} → ${names[t.to]} ${won(t.krw)}`)].join("\n");
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* 복사 권한 없음 */ }
  };
  return (
    <details>
      <summary>여행 가계부 · N빵 정산 <span className="xs muted">{list.length ? `총 ${won(r.total)}` : `${names.length}명`}</span></summary>
      <div className="stack" style={{ gap: 8, marginTop: 8 }}>
        <div className="grid-2">
          <input className="input" aria-label="지출 항목" placeholder="항목 (예: 저녁)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <input className="input" aria-label="지출 금액" inputMode="numeric" placeholder="금액(원)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="grid-2">
          <select className="input" aria-label="낸 사람" value={payer} onChange={(e) => setPayer(Number(e.target.value))}>
            {names.map((n, i) => <option key={i} value={i}>{n} 냄</option>)}
          </select>
          <button type="button" className="btn btn-teal" disabled={!krw} onClick={add}>추가</button>
        </div>
        {list.map((e) => (
          <div key={e.id} className="between small">
            <span>{e.title} <span className="xs muted">· {names[e.payer] ?? "?"}</span></span>
            <span className="row" style={{ gap: 8 }}>{won(e.krw)}<button type="button" className="btn btn-sm btn-ghost" aria-label={`${e.title} 삭제`} onClick={() => save(list.filter((x) => x.id !== e.id))}>삭제</button></span>
          </div>
        ))}
        {list.length > 0 && <div className="card stack" style={{ gap: 4 }}>
          <b className="small">총 {won(r.total)} · 1인 {won(r.share)}</b>
          {r.transfers.length ? r.transfers.map((t, i) => <span key={i} className="small">{names[t.from]} → {names[t.to]} <b>{won(t.krw)}</b></span>) : <span className="xs muted">보낼 돈이 없어요.</span>}
          {names.length > 1 && <button type="button" className="btn btn-sm" onClick={() => void copy()}>{copied ? "복사했어요" : "정산 결과 복사 (카톡 붙여넣기)"}</button>}
        </div>}
        <p className="xs faint">원화로 적어 주세요. 이 기기에만 저장돼요.</p>
      </div>
    </details>
  );
}
