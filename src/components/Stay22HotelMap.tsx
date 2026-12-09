"use client";
import { useState } from "react";
import type { RegionV1 } from "@/data/regionsV1";
import type { RegionQuery } from "@/services/regionScore";
import { stay22HotelMapUrl } from "@/services/booking";
import { roomEstimate } from "@/lib/travelParty";
import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";

/** Stay22 실시간 숙소 지도·가격 비교 위젯. 가족(자녀 동반)이나 복수 객실 조건에서는 성인 1객실 기준 가격 혼동을 막기 위해 기본 접힘과 안내를 제공한다. */
export function Stay22HotelMap({ region, q, defaultOpen = true }: { region: RegionV1; q: RegionQuery; defaultOpen?: boolean }) {
  const adults = Math.max(1, q.adults);
  const childrenCount = q.children.length;
  const rooms = roomEstimate(q).rooms;
  const isFamilyOrMultiRoom = childrenCount > 0 || rooms > 1;
  const [open, setOpen] = useState(defaultOpen && !isFamilyOrMultiRoom);
  return (
    <div className="stay22-wrap">
      <div className="stay22-head">
        <div className="stack" style={{ gap: 2 }}>
          <span className="row small bold" style={{ gap: 6 }}>
            <Icon name="pin" size={16} />
            실시간 숙소 지도 · 최저가 비교
          </span>
          <span className="xs muted">Agoda · Booking · Expedia · Trip.com (지도는 성인 {adults}명·1객실 기준)</span>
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
          {open ? "지도 접기" : isFamilyOrMultiRoom ? "성인 기준 지도 펼치기" : "지도 펼치기"}
        </button>
      </div>
      {isFamilyOrMultiRoom && (
        <p className="xs muted" style={{ padding: "8px 12px", margin: 0, borderTop: "1px solid var(--line)" }}>
          실시간 지도는 성인 {adults}명·1객실 기준 참고가예요.{" "}
          {childrenCount > 0 ? `자녀 ${childrenCount}명` : ""}
          {childrenCount > 0 && rooms > 1 ? " · " : ""}
          {rooms > 1 ? `${rooms}객실` : ""} 포함 정확한 요금은 위 아고다·클룩·부킹 버튼에서 확인해 주세요.
        </p>
      )}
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
