"use client";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/Icon";
import { flagSrc } from "@/components/FlagBg";
import { HERO_PHOTOS } from "@/data/heroPhotos";
import { clearGuestPrompted, saveQuery } from "@/lib/flow";
import { track } from "@/lib/analytics";
import type { HomeExample, HomeExamplesFile } from "@/lib/homeExamples";

// 첫 화면 예시 카드: 빌드 때 실제 엔진으로 만든 결과(public/search/home-examples.json)만 보여 준다.
// 자료를 못 불러오면 칸 자체를 숨긴다(빈 카드·지어낸 값 없음).
export function HomeExamples() {
  const router = useRouter();
  const [examples, setExamples] = useState<HomeExample[] | null>(null);
  const [pick, setPick] = useState(0);
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    let alive = true;
    fetch("/search/home-examples.json")
      .then((r) => (r.ok ? r.json() as Promise<HomeExamplesFile> : null))
      .then((f) => { if (alive) setExamples(f?.examples?.filter((e) => e.top?.length) ?? []); })
      .catch(() => { if (alive) setExamples([]); });
    return () => { alive = false; };
  }, []);
  if (examples === null) return <section className="home-sec home-example" aria-busy="true" aria-label="실제 추천 결과 미리보기 불러오는 중">
    <div className="between"><h2>실제 추천 결과 미리보기</h2><span className="xs muted">예시 불러오는 중…</span></div>
    <div className="skeleton" style={{ height: 340, borderRadius: 24 }} />
  </section>;
  if (!examples.length) return null;
  const ex = examples[Math.min(pick, examples.length - 1)];
  const [first, ...rest] = ex.top;
  const photo = HERO_PHOTOS[first.id];
  const flag = flagSrc(first.country);
  const open = () => {
    if (pending) return;
    saveQuery(ex.query);
    clearGuestPrompted();
    track("search", first.id);
    startTransition(() => router.push(`/r/${encodeURIComponent(first.id)}`));
  };
  return <section className="home-sec home-example" aria-labelledby="home-example">
    <h2 id="home-example">실제 추천 결과 미리보기</h2>
    <div className="home-example-tabs" role="tablist" aria-label="예시 여행자">
      {examples.map((e, i) => <button key={e.id} type="button" role="tab" aria-selected={i === pick} className={`toggle-chip ${i === pick ? "on" : ""}`} onClick={() => setPick(i)}>{e.label}</button>)}
    </div>
    <article className="home-example-card" role="tabpanel" aria-label={`${ex.label} 예시`}>
      <p className="home-example-cond"><Icon name="users" size={14}/> {ex.who} · {ex.condition}</p>
      <div className="home-example-content">
        <div className="home-example-summary">
          <div className="home-example-top">
            <div className="home-example-media">
              {photo && <img src={photo.src} alt="" loading="lazy" decoding="async" aria-hidden="true" />}
              {flag && <img className="rank-flag home-example-flag" src={flag} alt="" loading="lazy" decoding="async" aria-hidden="true" />}
            </div>
            <div className="home-example-head">
              <span className="home-example-rank">추천 1위</span>
              <b className="home-example-name">{first.name}</b>
              <span className="xs muted">{first.country} · <b className="home-example-score">{first.score}</b>점 매칭</span>
            </div>
          </div>
          {(ex.weather || ex.landmark) && <ul className="home-example-why">
            {ex.weather && <li><Icon name="sun" size={14}/> {ex.condition.split(" · ")[0]} {ex.weather}</li>}
            {ex.landmark && <li><Icon name="pin" size={14}/> {ex.landmark}</li>}
          </ul>}
          {rest.length > 0 && <p className="xs muted home-example-rest">다음 후보: {rest.map((r) => `${r.rank}위 ${r.name}`).join(" · ")}</p>}
        </div>
        {ex.day.stops.length > 0 && <div className="home-example-day">
          <span className="home-example-day-title">{ex.day.no}일차 일정 미리보기</span>
          <ol>{ex.day.stops.map((s) => <li key={s.slot} className={s.meal ? "meal" : ""}>
            <span className="home-example-slot">{s.slot}</span>
            <span className="home-example-stop">{s.meal && <Icon name="utensils" size={12}/>} {s.label}</span>
          </li>)}</ol>
        </div>}
      </div>
      <button type="button" className="btn home-example-action" disabled={pending} onClick={open}><Icon name="calendar"/> 이 예시 일정 전체 보기</button>
      <p className="xs faint home-example-note">항공·숙소 시세와 조건에 따라 순위와 일정은 달라질 수 있어요.</p>
    </article>
  </section>;
}
