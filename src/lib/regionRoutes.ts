// 추천 카드 클릭 시 설득(일정표·도시 매력) 탭부터 먼저 연다.
export function regionBookingHref(regionId: string, draftPreview = false): string {
  return `/r/${encodeURIComponent(regionId)}${draftPreview ? "?preview=1" : ""}`;
}
