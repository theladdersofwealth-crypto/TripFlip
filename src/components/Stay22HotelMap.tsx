"use client";
import { useState } from "react";
import type { RegionV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";
import { stay22HotelMapUrl } from "@/services/booking";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";

/** Stay22 실시간 숙소 지도·가격 비교 위젯 (기본 펼침으로 실시간 가격 핀 바로 노출) */
export function Stay22HotelMap({ region, q, defaultOpen = true }: { region: RegionV1; q: RegionQuery; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="stay22-wrap">
      <div className="stay22-head">
        <div className="stack" style={{ gap: 2 }}>
          <span className="row small bold" style={{ gap: 6 }}>
            <Icon name="pin" size={16} />
            실시간 숙소 지도 · 최저가 비교
          </span>
          <span className="xs muted">Agoda · Booking · Expedia · Trip.com (성인 {Math.max(1, q.adults)}명 기준)</span>
        </div>
        <button
          type="button"
          className="btn btn-sm"
          aria-expanded={open}
          onClick={() => {
            if (!open) track("hotel", region.id);
            setOpen((v) => !v);
          }}
        >
          {open ? "지도 접기" : "지도 펼치기"}
        </button>
      </div>
      {open && (
        <div className="stay22-frame">
          <iframe
            src={stay22HotelMapUrl(region, q)}
            title={`${region.name} 실시간 숙소 지도·가격`}
            loading="lazy"
            style={{ width: "100%", height: 390, border: 0, display: "block", background: "var(--soft)" }}
          />
        </div>
      )}
    </div>
  );
}
