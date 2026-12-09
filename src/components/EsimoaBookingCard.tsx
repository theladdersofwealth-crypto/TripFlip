import { Icon } from "@/components/Icon";
import { track } from "@/lib/analytics";
import { esimoaPlansLink } from "@/services/esimoa";

export function EsimoaBookingCard({ country, regionId, compact = false }: { country: string; regionId?: string; compact?: boolean }) {
  const link = esimoaPlansLink(country);
  const btn = (
    <a className="btn btn-block" href={link.href} target="_blank"
      rel={link.affiliate ? "noopener noreferrer sponsored" : "noopener noreferrer"} data-usage-outbound="outbound"
      onClick={() => track("esim", regionId)}>
      {link.filtered ? `${country} eSIM 요금제 보기` : "이심모아에서 eSIM 요금제 찾기"} <Icon name="link" />
    </a>
  );
  if (compact) return btn;
  return <section className="book-card" aria-label="여행 eSIM">
    <div className="row"><Icon name="card" size={20} /><b>여행 eSIM</b></div>
    {btn}
  </section>;
}
