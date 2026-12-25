"use client";
import { useEffect } from "react";
import { subIdFor, withSubId } from "@/lib/affiliateSubId";

/** 제휴 링크를 누르는(또는 우클릭으로 새 탭 여는) 순간 화면·버튼·여행지 Sub-ID를 붙인다. */
export function AffiliateSubId() {
  useEffect(() => {
    const tag = (e: Event) => {
      const a = e.target instanceof Element ? e.target.closest("a[href]") : null;
      if (!(a instanceof HTMLAnchorElement)) return;
      const next = withSubId(a.href, subIdFor(location.pathname, a.dataset.usageOutbound));
      if (next !== a.href) a.href = next;
    };
    const events = ["click", "auxclick", "contextmenu"] as const;
    for (const ev of events) document.addEventListener(ev, tag, true);
    return () => { for (const ev of events) document.removeEventListener(ev, tag, true); };
  }, []);
  return null;
}
