"use client";
import { useState } from "react";
import type { RegionV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";
import { stay22HotelMapUrl } from "@/services/booking";
import { BookingAffiliateBadge } from "@/components/BookingAffiliateBadge";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";

/** Stay22 실시간 숙소 지도·가격 비교 위젯 (클릭 시 로드해 초기 렌더·오프라인 테스트 부하 방지) */
export function Stay22HotelMap({ region, q }: { region: RegionV1; q: RegionQuery }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button
        type="button"
        className="btn btn-block"
        aria-expanded={open}
        onClick={() => {
          if (!open) track("hotel", region.id);
          setOpen((v) => !v);
        }}
      >
        <Icon name="pin" size={16} />
        {open ? "실시간 숙소 지도·가격 접기" : "실시간 숙소 지도·가격 보기"}
        <BookingAffiliateBadge />
      </button>
      {open && (
        <>
          <iframe
            src={stay22HotelMapUrl(region, q)}
            title={`${region.name} 실시간 숙소 지도·가격`}
            loading="lazy"
            style={{ width: "100%", height: 420, border: "1px solid var(--line)", borderRadius: 12, background: "var(--surface)" }}
          />
          <p className="xs muted">
            Booking.com · Expedia · Agoda · Trip.com 등의 실시간 요금과 위치를 함께 비교할 수 있어요. (성인 {Math.max(1, q.adults)}명 기준)
          </p>
        </>
      )}
    </div>
  );
}
