"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { Empty } from "@/components/ui";
import { currentAccount, loadPending, resolvePlanConflict, loadPlans, peekTransplantPlan, planState, purgeLegacyPhoneStorage, removePlan, stageTransplantPlan } from "@/lib/flow";
import type { SavedPlan } from "@/lib/flow";
import { fmtDate } from "@/lib/travelDates";
import { tripDays } from "@/services/regions";
import { PLANS_SYNCED_EVENT, syncPlans } from "@/lib/planSync";
import { AUTH_EVENT, loadAuth } from "@/lib/account";
import { localToday, tripCountdown } from "@/lib/tripTools";

export default function MyTripsPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<SavedPlan[] | null>(null);
  const [member, setMember] = useState<string | null>(null);
  const [guestDraft, setGuestDraft] = useState<SavedPlan | null>(null);
  const [deleteWarning, setDeleteWarning] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => {
    purgeLegacyPhoneStorage();
    const on = (event?: Event) => {
      setDeleteWarning(Boolean(event?.type === PLANS_SYNCED_EVENT && (event as CustomEvent<string[]>).detail?.length));
      const auth = loadAuth();
      setMember(auth?.nick ?? null);
      setPlans(auth ? loadPlans() : []);
      setGuestDraft(auth ? null : peekTransplantPlan());
      setTick((n) => n + 1);
    };
    on();
    if (loadAuth()) void syncPlans();
    window.addEventListener(PLANS_SYNCED_EVENT, on);
    window.addEventListener(AUTH_EVENT, on);
    return () => { window.removeEventListener(PLANS_SYNCED_EVENT, on); window.removeEventListener(AUTH_EVENT, on); };
  }, []);
  if (!plans) return null;

  if (!member) {
    const draftDays = guestDraft ? tripDays(guestDraft.query.startDate, guestDraft.query.endDate) : 0;
    return (
      <main className="container page" style={{ maxWidth: 560 }}>
        <h1 style={{ fontSize: 24, fontWeight: 900 }}>내 여행</h1>
        <p className="xs muted" style={{ marginTop: 4 }}>게스트 상태에서는 조회한 여행 조건과 일정표가 이 기기에만 7일 동안 남아요. 계정에 저장하면 다른 기기에서도 볼 수 있어요.</p>
        {guestDraft ? (
          <div className="transplant-banner" style={{ marginTop: 16 }}>
            <span className="step-badge">🔒 아직 저장되지 않은 일정표</span>
            <b style={{ fontSize: 18 }}>{guestDraft.regionName} · {draftDays - 1}박 {draftDays}일</b>
            <p className="small muted">창을 닫으면 이 일정표가 사라져요. 지금 간편 가입·로그인하면 방금 조회한 일정표를 내 계정에 그대로 이식해 드려요.</p>
            <button
              type="button"
              className="btn btn-lime btn-lg btn-block"
              style={{ marginTop: 4 }}
              onClick={() => {
                stageTransplantPlan(guestDraft);
                router.push("/account#transplant");
              }}
            >
              간편 가입하고 이 일정표 그대로 저장 →
            </button>
          </div>
        ) : (
          <Empty
            icon="suitcase"
            title="저장된 일정은 회원 전용이에요"
            desc="게스트(비회원) 상태에서는 여행 기록이 남지 않아요. 간편 가입·로그인하면 추천받은 일정표를 내 계정에 보관하고 다른 기기에서도 열어볼 수 있어요."
            action={<Link href="/account" className="btn btn-lime">간편 가입 · 로그인하기</Link>}
          />
        )}
      </main>
    );
  }

  const uid = currentAccount()?.uid;
  const pending = uid ? loadPending(uid) : null;
  const originals = new Set(plans.map(p => p.copyOf).filter(Boolean));
  return (
    <main className="container page" style={{ maxWidth: 560 }}>
      <h1 style={{ fontSize: 24, fontWeight: 900 }}>내 여행</h1>
      <p className="xs muted">{member} 님 계정에 자동 저장돼요 · 다른 기기에서 로그인하면 그대로 보여요.</p>
      {deleteWarning && <p role="alert">다른 기기에서 수정한 여행은 삭제하지 않았어요. 최신 일정을 확인해 주세요.</p>}
      {plans.length === 0 ? (
        <Empty icon="suitcase" title="아직 저장된 여행이 없어요" desc="추천받은 지역을 예약하고 저장하면 여기에 모여요." action={<Link href="/" className="btn btn-primary">여행지 추천받기</Link>} />
      ) : (
        <div className="stack" style={{ marginTop: 14 }}>
          {plans.map((p) => {
            const d = tripDays(p.query.startDate, p.query.endDate);
            return (
              <div key={p.id} className="card stack" style={{ gap: 10 }}>
                <Link href={`/r/${p.regionId}?plan=${p.id}`} className="between">
                  <div>
                    <div className="row-wrap">
                      <span style={{ fontSize: 19, fontWeight: 800 }}>{p.regionName}</span>
                      {pending?.puts[p.id]?.conflict ? <span className="badge badge-warn">이 기기의 수정본</span>
                        : p.copyOf ? <span className="badge badge-free">수정본</span>
                        : originals.has(p.id) ? <span className="badge badge-muted">원본</span> : null}
                      <CountdownBadge plan={p} />
                    </div>
                    <div className="small muted">{fmtDate(p.query.startDate)} ~ {fmtDate(p.query.endDate)} · {d - 1}박 {d}일 · {p.query.adults + p.query.children.length}명</div>
                    <PlanTime plan={p} pending={!!pending?.puts[p.id]} />
                    {!pending?.puts[p.id]?.conflict && <SyncBadge id={p.id} />}
                  </div>
                  <Icon name="next" />
                </Link>
                <div className="row-wrap">
                  <span className={`badge ${p.booked.flight ? "badge-ok" : "badge-muted"}`}>항공 {p.booked.flight ? "예약 완료" : "미예약"}</span>
                  <span className={`badge ${p.booked.hotel ? "badge-ok" : "badge-muted"}`}>숙소 {p.booked.hotel ? "예약 완료" : "미예약"}</span>
                  <span className="badge badge-muted">추천 {Math.round(p.display)}점</span>
                </div>
                {pending?.puts[p.id]?.conflict ? <div className="stack" role="alert">
                  <p>{pending.puts[p.id].error} 이 기기의 수정본을 별도 여행으로 저장할 수 있어요.</p>
                  <button className="btn btn-primary" onClick={() => { resolvePlanConflict(p.id, true); setPlans(loadPlans()); }}>수정본을 새 여행으로 저장</button>
                  <button className="btn btn-ghost" onClick={() => {
                    if (window.confirm("이 기기의 수정본을 버리고 계정 상태를 적용할까요?")) {
                      resolvePlanConflict(p.id, false);
                      setPlans(loadPlans());
                    }
                  }}>이 기기의 수정본 버리기</button>
                </div> : <div className="between"><span /><button className="btn btn-sm btn-ghost" onClick={() => { removePlan(p.id, p.syncRevision); setPlans(loadPlans()); }}>삭제</button></div>}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}

const dateTime = new Intl.DateTimeFormat("ko-KR", {
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function PlanTime({ plan, pending }: { plan: SavedPlan; pending: boolean }) {
  const edited = typeof plan.updatedAt === "string" && Number.isFinite(Date.parse(plan.updatedAt));
  const stamp = edited ? plan.updatedAt : plan.createdAt;
  if (!stamp || !Number.isFinite(Date.parse(stamp))) return null;
  const label = edited ? (pending ? "이 기기에서 수정" : "마지막 수정") : "최초 저장";
  return <div className="xs muted" style={{ marginTop: 4 }}>
    {label} <time dateTime={stamp}>{dateTime.format(new Date(stamp))}</time>
  </div>;
}

function SyncBadge({ id }: { id: string }) {
  const st = planState(id);
  if (st.state === "synced") return <span className="chip chip-ok xs" style={{ marginTop: 4 }}>✓ 계정에 저장됨</span>;
  if (st.state === "waiting") return <span className="chip chip-unknown xs" style={{ marginTop: 4 }}>⏳ 동기화 대기 · 연결되면 자동 저장</span>;
  if (st.state === "failed") return <span className="chip chip-no xs" style={{ marginTop: 4, color: "var(--danger)" }} onClick={(e) => { e.preventDefault(); void syncPlans(); }}>⚠ 저장 실패{st.error ? ` · ${st.error}` : ""} (눌러서 다시)</span>;
  return null;
}

function CountdownBadge({ plan }: { plan: SavedPlan }) {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => setToday(localToday()), []);
  if (!today) return null;
  const c = tripCountdown(plan.query.startDate, plan.query.endDate, today);
  return <span className={`badge ${c.kind === "before" ? "badge-free" : c.kind === "during" ? "badge-ok" : "badge-muted"}`}>{c.label}</span>;
}
