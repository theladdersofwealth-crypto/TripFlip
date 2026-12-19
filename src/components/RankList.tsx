"use client";
import { regionBookingHref } from "@/lib/regionRoutes";
import { budgetCheckNote } from "@/lib/budgetNotes";
import Link from "next/link";
import { NEXT_KEY } from "@/components/AppShell";
import { Icon } from "@/components/Icon";
import { FlagBg, flagSrc } from "@/components/FlagBg";
import { HERO_PHOTOS } from "@/data/heroPhotos";
import { recommendationCardReasons } from "@/lib/recommendationCard";
import type { Concept } from "@/data/regionsV1";
import { PILOT_TWIN_OF, type RegionResult } from "@/services/regionScore";
import { verifiedRegionCenter } from "@/data/approvedCatalog";

const HERO = [
  "#173b2d,#2f604b",
  "#1e4537,#4d6e58",
  "#143328,#3b6a55",
  "#2a4236,#61795c",
  "#3d4a36,#6e7f5a",
  "#1c3a32,#42685b",
];
function heroBg(country: string) {
  let h = 0;
  for (const ch of country) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `linear-gradient(135deg,${HERO[h % HERO.length]})`;
}
function budgetLine(total: number | null, budget: number | null | undefined, travelers: number) {
  if (budget == null) return "예산 미정";
  if (total == null) return "예산 비교 미확인";
  const delta = budget - total;
  if (!delta) return "예산과 같아요";
  const diff = Math.round(Math.abs(delta) / Math.max(1, travelers) / 10000);
  const amount = diff ? `${diff.toLocaleString()}만원` : "1만원 미만";
  return `1인 기준 ${amount} ${delta > 0 ? "여유" : "초과"}`;
}

export function priceNote(s?: { flight: string; hotel: string; updatedAt: string | null }) {
  if (!s || !s.updatedAt || (s.flight !== "live" && s.hotel !== "live")) return "예상 경비는 10/31 수집 가격과 식비 가정으로 계산했어요.";
  const d = new Date(s.updatedAt);
  return `예상 경비의 ${s.flight === "live" ? "항공" : ""}${s.flight === "live" && s.hotel === "live" ? "·" : ""}${s.hotel === "live" ? "숙소" : ""} 가격은 최근 2주 수집한 최저가의 평균이에요(${d.getMonth() + 1}/${d.getDate()} 갱신). 실제 예약가는 달라요.`;
}

/** 비회원에게 실제로 공개하는 순위 수(형님 결정 11/25: 1~3위 공개, 4위부터 가입) */
export const GUEST_OPEN = 3;

/** 비회원용 흐린 결과: 공개분 이후(4위부터) 실제 여행지 이름·점수·경비는 화면(DOM)에 넣지 않고 모양만 같은 가짜 카드를 흐리게 보여 준다.
 *  count = 가려진 곳 수, startRank = 가짜 카드의 첫 순위 번호 */
export function GuestPreview({ count, startRank = 1, beforeGo, returnTo = "/results" }: { count: number; startRank?: number; beforeGo?: () => void; returnTo?: string }) {
  const goAccount = (hash: string) => {
    beforeGo?.();
    try { sessionStorage.setItem(NEXT_KEY, returnTo); } catch {}
    location.assign(`/account${hash}`);
  };
  const n = Math.max(1, Math.min(count, 4));
  return <div className="guest-wrap">
    <div className="guest-blur" aria-hidden>
      {Array.from({ length: n }, (_, i) => <article key={i} className={`rank-card ${startRank + i === 1 ? "first" : ""}`}>
        <div className="rank-hero" style={{ background: `linear-gradient(135deg,${HERO[i % HERO.length]})` }}>
          <div className="between" style={{ width: "100%" }}>
            <span className="rank-pill">{startRank + i === 1 ? "🏆 " : ""}{startRank + i}위 추천</span>
            <span className="rank-match"><b className="rank-score">??</b>점 매칭</span>
          </div>
          <div className="rank-hero-name">○○○○</div>
          <div className="rank-hero-sub">○○ · ○월 ○○</div>
        </div>
        <div className="rank-stats">
          <div><span>1인 예상 경비</span><b>약 ○○○만원</b></div>
          <div><span>예산 대비</span><b>○○만원 여유</b></div>
          <div><span>일정 준비</span><b>○○ 가능</b></div>
        </div>
        <span className="small bold">추천 이유</span>
        <ul className="reason-list"><li>○○○○ ○○○ ○○○○○ ○○</li><li>○○○ ○○○○ ○○○○</li></ul>
      </article>)}
    </div>
    <div className="guest-gate" role="dialog" aria-label="가입 안내">
      <b style={{ fontSize: 18 }}>🔒 {startRank > 1 ? `${startRank}위부터 ${count}곳 더 있어요` : `추천 여행지 ${count}곳을 찾았어요`}</b>
      <p className="small muted">{startRank > 1 ? `가입하면 ${startRank}위부터 나머지 추천과 각 여행지의 예약·일정·관광지·음식점을 볼 수 있어요.` : "가입하면 추천 여행지를 볼 수 있어요."} 구글·카카오·네이버 계정으로 가입하거나 로그인할 수 있어요. 가입·로그인하면 이 결과로 바로 돌아와요.</p>
      <button type="button" className="btn btn-primary btn-block" onClick={() => goAccount("")}>30초 가입하고 보기</button>
      <button type="button" className="btn btn-block" onClick={() => goAccount("#login")}>소셜 계정으로 로그인</button>
    </div>
  </div>;
}

/** 추천 순위 카드 목록. onSelect가 있으면(PC 2단) 페이지 이동 대신 오른쪽 상세를 바꾼다 */
export function RankCards({ ranked, themes, budget, travelers, selected, onSelect, onOpen, guest = false, previewOnly = false, draftPreview = false, pendingPrice = false }: { ranked: RegionResult[]; themes: { main: Concept; sub: Concept | null }; budget: number | null | undefined; travelers: number; selected?: string | null; onSelect?: (id: string) => void; onOpen: (id: string) => void; guest?: boolean; previewOnly?: boolean; draftPreview?: boolean; pendingPrice?: boolean }) {
  const go = (id: string) => (!previewOnly && onSelect ? onSelect(id) : onOpen(id));
  const detailStyle = { color: "var(--navy)", fontWeight: 700 };
  const detailLabel = <>일정표 · 매력 먼저 보기 <Icon name="next" size={16} /></>;
  return <>
        {ranked.map((r, i) => {
          const summary = pendingPrice ? null : r.cardSummary;
          const photo = HERO_PHOTOS[r.region.id];
          const flag = flagSrc(r.region.country);
          const flightHasBasis = r.flightHours != null && Number.isFinite(r.flightHours)
            && verifiedRegionCenter(PILOT_TWIN_OF[r.region.id] ?? r.region.id);
          const flightWarning = flightHasBasis ? `희망 비행시간 초과 (편도 약 ${r.flightHours}시간, 거리 기준)` : "비행시간 미확인";
          const warnings = [r.overFlight ? flightWarning : null, r.weather.judge === "스콜성 우기" ? `${r.weather.month}월 스콜성 우기` : null].filter(Boolean);
          return (
          <article key={r.region.id} className={`rank-card reveal ${!pendingPrice && i === 0 ? "first" : ""} ${selected === r.region.id ? "picked" : ""}`} aria-current={selected === r.region.id || undefined} style={{ animationDelay: `${i * 0.08}s` }} onClick={() => go(r.region.id)}>
            <div className="rank-hero">
              {photo ? (
                <div className="rank-bg has-photo" aria-hidden="true">
                  <img className="rank-photo" src={photo.src} alt="" loading="lazy" decoding="async" />
                </div>
              ) : (
                <FlagBg country={r.region.country} en={r.region.searchName} fallback={heroBg(r.region.country)} />
              )}
              <div className="between" style={{ width: "100%" }}>
                <span className="rank-pill">{pendingPrice ? "여행지 후보" : <>{i === 0 ? "🏆 " : ""}{r.rank}위 추천{!summary && r.weather.judge === "좋음" ? ` · ${r.weather.month}월 날씨 좋음` : ""}</>}</span>
                <div className="row" style={{ gap: 6 }}>
                  {photo && flag && <img className="rank-mini-flag" src={flag} alt="" loading="lazy" decoding="async" aria-hidden="true" />}
                  {!pendingPrice && Number.isFinite(r.display) && <span className="rank-match"><b className="rank-score">{Math.round(r.display)}</b>점 매칭</span>}
                </div>
              </div>
              <div className="rank-hero-name">{r.region.name}</div>
              <div className="rank-hero-sub">{r.region.country}{r.flightHours != null ? ` · 직항 약 ${r.flightHours}시간` : ""}{!summary && ` · ${r.weather.judge === "미확인" ? "기후 미확인" : `${r.weather.month}월 ${r.weather.judge}`}`}</div>
              {summary && <div className="rank-summary">
                <span title="최근 5년의 월별 기후를 여행일수로 환산한 값이며 예보가 아니에요.">{summary.weather}</span>
                <span title={summary.landmark}>{summary.landmark}</span>
              </div>}
            </div>
            {!summary && <ul className="reason-list" aria-label="테마별 추천 근거">
              {recommendationCardReasons(r, themes.main, themes.sub).map((reason) => <li key={reason}>{reason}</li>)}
            </ul>}
            {!pendingPrice && <div className="rank-brief">
              <div className="stack" style={{ gap: 2 }}>
                <b className="small">
                  {r.stay.totalKrw != null
                    ? `1인 예상 경비 약 ${Math.round(r.stay.totalKrw / 10000).toLocaleString()}만원`
                    : r.stay.partialPerTravelerKrw != null
                      ? `1인 숙소·식비 약 ${Math.round(r.stay.partialPerTravelerKrw / 10000).toLocaleString()}만원`
                      : "1인 예상 경비 미확인"}
                </b>
                {r.stay.partyTotalKrw != null && travelers > 1 && <span className="xs muted rank-brief-sub">{travelers}인 합계 약 {Math.round(r.stay.partyTotalKrw / 10000).toLocaleString()}만원{r.stay.infantExcludedCount > 0 ? ` (영아 ${r.stay.infantExcludedCount}명 유아 운임 별도)` : ""}</span>}
                {r.stay.totalKrw == null && r.stay.partialPerTravelerKrw != null && <span className="xs muted rank-brief-sub">항공권 별도 · 예약 탭에서 실시간 확인</span>}
              </div>
              <span className={`xs ${r.stay.budgetStatus === "over" ? "warn" : r.stay.budgetStatus === "within" ? "ok" : "muted"}`}>{budgetCheckNote(r.stay) ?? budgetLine(r.stay.partyTotalKrw, budget, travelers)}</span>
            </div>}
            {pendingPrice && budgetCheckNote(r.stay) && <span className="xs muted">{budgetCheckNote(r.stay)}</span>}
            {warnings.length > 0 && <span className="xs warn">⚠ {warnings.join(" · ")}</span>}
            {r.region.id==="HK"&&<span className="xs muted">마카오 당일치기 별도 선택 · 홍콩 시내 일정에는 포함하지 않아요</span>}
            {r.admissionNeedsCheck && <span className="xs muted">일부 장소 입장 조건 확인 필요</span>}
            {r.sightseeing.relaxed && <span className="xs muted">여유로운 일정 중심</span>}
            {previewOnly || guest ? (
              <button type="button" className="row small rank-detail-link" style={{ ...detailStyle, background: "none", borderLeft: 0, borderRight: 0, borderBottom: 0, textAlign: "left" }} onClick={(e) => { e.stopPropagation(); go(r.region.id); }}>{detailLabel}</button>
            ) : (
              <Link href={regionBookingHref(r.region.id, draftPreview)} className="row small rank-detail-link" style={detailStyle} onClick={(e) => { e.stopPropagation(); if (onSelect) { e.preventDefault(); onSelect(r.region.id); } }}>{detailLabel}</Link>
            )}
          </article>
          );
        })}
  </>;
}
