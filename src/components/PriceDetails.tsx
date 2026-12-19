import type { RegionResult } from "@/services/regionScore";
import { priceEvidenceText } from "@/lib/livePrices";

export function PriceDetails({ stay }: { stay: RegionResult["stay"] }) {
  return <details className="xs muted" onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
    <summary>가격 출처·관측일</summary>
    <p>항공 · {priceEvidenceText(stay.priceSource.flightInfo)}</p>
    <p>숙소 · {priceEvidenceText(stay.priceSource.hotelInfo)}</p>
  </details>;
}
