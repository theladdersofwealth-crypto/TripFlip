"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GUEST_TAB_KEY, PLANS_CHANGED_EVENT, STORAGE_FAIL_EVENT, resetGuestState, resumeGuestState } from "@/lib/flow";
import { trackPage } from "@/lib/analytics";
import { AUTH_EVENT, loadAuth, refreshAuth } from "@/lib/account";
import { syncPlans } from "@/lib/planSync";
import { Icon } from "./Icon";
import { MemberUsageTracker } from "./MemberUsageTracker";
import { AffiliateSubId } from "./AffiliateSubId";
import { useTripStore } from "@/store/TripStore";

const NAV = [
  { href: "/", label: "여행지 추천", icon: "plane" },
  { href: "/my-trips", label: "내 여행", icon: "suitcase" },
  { href: "/guide", label: "안내", icon: "info" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { toast } = useTripStore();
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    const on = () => setSaveFailed(true);
    window.addEventListener(STORAGE_FAIL_EVENT, on);
    return () => window.removeEventListener(STORAGE_FAIL_EVENT, on);
  }, []);
  useEffect(() => { trackPage(path); }, [path]);
  // 간편 회원: 로그인 닉네임 표시. 가입 안내는 첫 방문 팝업 대신 추천 결과(흐린 카드)에서만 한다(11/25)
  const [nick, setNick] = useState<string | null>(null);
  // 권역 일정·예약 화면은 회원만(형님 결정 11/24). 추천 결과(/results)는 비회원에게 흐리게 보여 주고 가입 안내(결과 화면에서 처리)
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const blocked = ready && membersOnly(path) && !nick;
  const hide = membersOnly(path) && (!ready || !nick);
  useEffect(() => {
    if (!blocked) return;
    try { sessionStorage.setItem(NEXT_KEY, path + location.search); } catch {}
    router.replace("/account#gate");
  }, [blocked, path, router]);

  useEffect(() => {
    // 비회원(게스트)이 새 창·탭으로 처음 진입할 때: 같은 기기에서 7일 안에 쓴 기록이면 되살리고, 아니면 초기화한다.
    if (!loadAuth()) {
      try {
        if (!sessionStorage.getItem(GUEST_TAB_KEY)) {
          resumeGuestState();
          sessionStorage.setItem(GUEST_TAB_KEY, "1");
        }
      } catch {
        resetGuestState();
      }
    }
    // 로그인·계정 전환, 여행 저장·삭제, 인터넷 다시 연결 때 그 계정과 맞춘다
    const on = () => {
      const auth = loadAuth();
      setNick(auth?.nick ?? null);
      if (auth) {
        try { sessionStorage.removeItem(GUEST_TAB_KEY); } catch {}
        void syncPlans();
      } else {
        try { sessionStorage.setItem(GUEST_TAB_KEY, "1"); } catch {}
      }
    };
    const onPlans = () => { if (loadAuth()) void syncPlans(); };
    setNick(loadAuth()?.nick ?? null);
    setReady(true);
    refreshAuth().then(() => { if (loadAuth()) void syncPlans(); });
    window.addEventListener(AUTH_EVENT, on);
    window.addEventListener(PLANS_CHANGED_EVENT, onPlans);
    window.addEventListener("online", onPlans);
    return () => { window.removeEventListener(AUTH_EVENT, on); window.removeEventListener(PLANS_CHANGED_EVENT, onPlans); window.removeEventListener("online", onPlans); };
  }, []);
  const isActive = (href: string) => (href === "/" ? !/^\/(my-trips|guide|legal|data-status)/.test(path) : href === "/guide" ? /^\/(guide|legal|data-status)/.test(path) : path.startsWith(href));
  return (
    <>
      <MemberUsageTracker path={path} />
      <AffiliateSubId />
      <header className={path === "/" ? "header header-home" : "header"}>
        <div className="container header-inner">
          <Link href="/" className="header-logo" aria-label="TripFlip 홈">
            <span className="header-wordmark" aria-hidden="true">Trip<em>Flip.</em></span>
          </Link>
          <div className="header-right">
            <nav className="header-nav" aria-label="주 메뉴">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className={isActive(n.href) ? "active" : ""} aria-current={path === n.href ? "page" : undefined}>{n.label}</Link>
              ))}
            </nav>
            {!path.startsWith("/admin") && <Link href="/account" className="header-account">{nick ? `${nick} 님` : "로그인"}</Link>}
          </div>
        </div>
      </header>
      {saveFailed && (
        <div className="save-warning" role="alert">
          <p><b>이 브라우저에 저장하지 못했어요.</b> 지금 입력한 내용은 이 창에서 그대로 쓰지만, 새로고침하거나 창을 닫으면 사라져요. 로그인하면 저장할 때 계정에 보관돼요.</p>
          <button type="button" className="icon-btn" aria-label="안내 닫기" onClick={() => setSaveFailed(false)}>×</button>
        </div>
      )}
      {hide ? <main className="container page"><p className="muted small">{ready ? "회원만 볼 수 있어요. 로그인 화면으로 이동해요…" : "불러오는 중…"}</p></main> : children}
      {!path.startsWith("/admin") && (
        <footer className="site-footer">
          <div><Link href="/guide">안내</Link>·<Link href="/legal/terms">이용약관</Link>·<Link href="/legal/privacy"><b>개인정보처리방침</b></Link>·<Link href="/guide#legal">문의</Link></div>
          <p><Link href="/guide#booking">예약·제휴 안내</Link></p>
        </footer>
      )}
      <nav className="bottom-nav" aria-label="주요 메뉴">
        {NAV.map((n) => (
          <Link key={n.href} href={n.href} className={isActive(n.href) ? "active" : ""} aria-current={path === n.href ? "page" : undefined}>
            <Icon name={n.icon} />
            {n.label}
          </Link>
        ))}
      </nav>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

export const NEXT_KEY = "tripflip:after-login";
/** 상세·일정·예약 화면은 비회원도 바로 이용할 수 있다 */
export const membersOnly = (_path: string) => false;

export function BackButton({ href, label = "뒤로" }: { href?: string; label?: string }) {
  if (href) return <Link href={href} className="back-btn"><Icon name="back" />{label}</Link>;
  return <button className="back-btn" onClick={() => history.back()}><Icon name="back" />{label}</button>;
}
