import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, emptyBoard, isSpecial, sameSiteIds } from "../src/services/planner";
import { scoreRegions, type RegionQuery } from "../src/services/regionScore";
import { estimateFlightHours, gatewayNote } from "../src/services/regions";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
import { DEFAULT_QUERY } from "../src/lib/flow";
import { alignCardLandmarks, scheduledSightIds } from "../src/lib/cardLandmark";
import { subIdFor, withSubId } from "../src/lib/affiliateSubId";
import { flightCoverageNote } from "../src/components/DateEditor";

const m = (id: string, relationship: TravelMember["relationship"], age: number): TravelMember => ({ id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [] });
const couple = [m("1", "self", 33), m("2", "spouse", 32)];
const q = normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-14", perDay: 2, main: "관광", subs: [], interests: ["관광"], members: couple, maxFlightHours: null }) as RegionQuery;
const visits = (id: string) => emptyBoard(id, q).days.flatMap((d) => (["오전", "오후", "야간"] as const)
  .flatMap((k) => d.cells[k].v && !d.cells[k].cont && !isSpecial(d.cells[k].v) ? [d.cells[k].v!] : []));

test("도착 공항이 먼 권역은 공항 도시와 이동 거리를 알린다", () => {
  assert.match(gatewayNote("vie-sapa") ?? "", /^하노이 공항 도착 · 직선 약 2\d\dkm 이동$/);
  assert.match(gatewayNote("uzb-samarkand") ?? "", /타슈켄트/);
  assert.equal(gatewayNote("vie-hanoi"), null);
  assert.ok(estimateFlightHours("vie-sapa")! <= estimateFlightHours("vie-hanoi")! + 0.5);
});

test("레기스탄 광장과 그 광장을 둘러싼 마드라사를 다른 날 따로 넣지 않는다", () => {
  const ids = new Set(["uzb-samarkand-558", "uzb-samarkand-x9", "uzb-samarkand-x10", "uzb-samarkand-x11"]);
  assert.ok(sameSiteIds(byId("uzb-samarkand-558")!).includes("uzb-samarkand-x9"));
  assert.ok(visits("uzb-samarkand").filter((id) => ids.has(id)).length <= 1);
  assert.ok(visits("chi-beijing").filter((id) => id === "chi-beijing-x16" || id === "chi-beijing-710").length <= 1);
});

test("추천 카드 대표 명소는 실제 일정에 들어간 곳이다", () => {
  const ranked = alignCardLandmarks(scoreRegions(q), q, 10).filter((r) => r.status === "ranked").slice(0, 10);
  for (const r of ranked) assert.ok(scheduledSightIds(r.region.id, q).includes(r.cardSummary!.landmarkId!), r.region.id);
  const sh = scoreRegions(q).find((r) => r.region.id === "chi-shanghai")!;
  alignCardLandmarks([sh], q);
  assert.notEqual(sh.cardSummary?.landmark, "랜드마크 미확인");
});

test("제휴 링크에 화면·버튼·여행지 Sub-ID를 붙인다", () => {
  const sid = subIdFor("/book/vie-danang", "hotel");
  assert.equal(sid, "tf_book_hotel_vie-danang");
  assert.match(withSubId("https://www.tkqlhce.com/click-101921886-17095166?url=https%3A%2F%2Fwww.agoda.com", sid), /&sid=tf_book_hotel_vie-danang$/);
  assert.match(withSubId("https://tp.media/r?marker=798059&p=4110&u=x", sid), /sub_id=tf_book_hotel_vie-danang/);
  assert.equal(withSubId("https://www.google.com/maps", sid), "https://www.google.com/maps");
});

test("항공 가격 수집 범위를 넘는 출발월은 날짜 고를 때 알린다", () => {
  assert.equal(flightCoverageNote("2027-04-10", "2027-05"), null);
  assert.match(flightCoverageNote("2027-10-01", "2027-05") ?? "", /2027년 5월 출발까지만/);
  assert.equal(flightCoverageNote("2027-10-01", null), null);
});
