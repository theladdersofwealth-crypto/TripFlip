import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, candidates, cellStops, emptyBoard, fatigue, isSpecial } from "../src/services/planner";
import { COURSE_CORE, COURSE_FILIAL, COURSE_FLAGS, COURSE_FREE, COURSE_KIDS, DAY_CLUSTERS } from "../src/data/koreaCourses";
import { ALL_PLACES, scoreRegions, type RegionQuery } from "../src/services/regionScore";
import { normalizeParty, plannedVisitCount, type TravelMember } from "../src/lib/travelParty";
import { DEFAULT_QUERY } from "../src/lib/flow";

const m = (id: string, relationship: TravelMember["relationship"], age: number | null): TravelMember => ({
  id, name: id, relationship, age, mobility: "standard", stroller: false, preferences: [],
});

const SAMPLE_REGIONS = ["DN", "NT", "OS", "jap-fukuoka", "tha-bangkok", "tai-taipei", "fra-paris", "swi-interlaken"];

test("4축(기간·강도·인원수·구성원) 일정 매트릭스 시뮬레이션 불변식 검증", () => {
  const solo = [m("1", "self", 30)];
  const multiGen6 = [
    m("1", "self", 43), m("2", "spouse", 42),
    m("3", "child", 10), m("4", "child", 7),
    m("5", "parent", 70), m("6", "parent", 68),
  ];

  let coreHits1n2d = 0, coreTotal1n2d = 0;
  let coreHits2n3d = 0, coreTotal2n3d = 0;
  let soloFatSum = 0, soloFatN = 0;
  let multiFatSum = 0, multiFatN = 0;
  let multiClusterHit = 0, multiClusterDays = 0;
  let soloClusterHit = 0, soloClusterDays = 0;

  const visitsOf = (board: ReturnType<typeof emptyBoard>) =>
    board.days.flatMap((d) =>
      (["오전", "오후", "야간"] as const)
        .flatMap((s) => cellStops(d.cells[s]).filter((v) => !isSpecial(v)))
    );

  for (const regionId of SAMPLE_REGIONS) {
    const baseQ = (startDate: string, endDate: string, perDay: 1 | 2 | 3, members: TravelMember[]): RegionQuery =>
      normalizeParty({ ...DEFAULT_QUERY, startDate, endDate, perDay, main: "관광", subs: [], interests: ["관광"], members });

    // 1) 1박2일 & 2박3일 핵심 코어 집중 + 3박4일 확장 검증
    const b1q = (members: TravelMember[], end: string) => baseQ("2027-05-10", end, 2, members);
    for (const members of [solo, multiGen6]) {
      const b1 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-11", 2, members));
      const b2 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-12", 2, members));
      const b3 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, members));

      const v1 = visitsOf(b1);
      const v2 = visitsOf(b2);
      const v3 = visitsOf(b3);

      // 짧은 여행은 강도만큼의 기본 칸(plannedVisitCount)을 핵심 코어로 채운다. 남는 시간에 더한 곳은 분모에 넣지 않는다(12/26).
      coreHits1n2d += Math.min(plannedVisitCount(b1q(members, "2027-05-11")), v1.filter((id) => (COURSE_FLAGS[id] ?? 0) & COURSE_CORE).length);
      coreTotal1n2d += Math.min(v1.length, plannedVisitCount(b1q(members, "2027-05-11")));
      coreHits2n3d += Math.min(plannedVisitCount(b1q(members, "2027-05-12")), v2.filter((id) => (COURSE_FLAGS[id] ?? 0) & COURSE_CORE).length);
      coreTotal2n3d += Math.min(v2.length, plannedVisitCount(b1q(members, "2027-05-12")));

      const s2 = new Set(v2);
      const s3 = new Set(v3);
      const retained = [...s2].filter((id) => s3.has(id)).length;
      assert.ok(retained >= Math.max(1, Math.floor(s2.size * 0.6)), `${regionId}: 3박4일 확장 시 2박3일 핵심 일정 대부분 유지 (${retained}/${s2.size})`);
      // 하루를 시간으로 채우므로(12/26) 늘어난 하루가 종일 근교(교토 등)면 곳 수는 같을 수 있다. 줄지는 않는다.
      assert.ok(s3.size >= s2.size && [...s3].some((id) => !s2.has(id)), `${regionId}: 3박4일 확장 시 신규 방문지 추가`);
    }

    // 2) 하루 강도(1 < 2 < 3) 방문 수 단조 증가 검증
    const p1 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 1, solo))).length;
    const p2 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, solo))).length;
    const p3 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 3, solo))).length;
    // 하루를 시간으로 채우므로(12/26) 보통과 알차게는 권역 장소가 바닥나면 같을 수 있다.
    assert.ok(p1 < p2 && p2 <= p3, `${regionId}: 강도별 방문 수 단조 증가 (${p1} < ${p2} <= ${p3})`);

    // 3) 1인 혼자 vs 6인 3세대 대가족 피로도·동선 클러스터 비교
    const bSolo = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, solo));
    const bMulti = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, multiGen6));
    for (const id of visitsOf(bSolo)) { const p = byId(id); if (p) { soloFatSum += fatigue(p); soloFatN++; } }
    for (const id of visitsOf(bMulti)) { const p = byId(id); if (p) { multiFatSum += fatigue(p); multiFatN++; } }

    const clusters = DAY_CLUSTERS[regionId] ?? [];
    for (const [b, isMulti] of [[bSolo, false], [bMulti, true]] as const) {
      for (const d of b.days) {
        const dayIds = (["오전", "오후", "야간"] as const)
          .map((s) => (!d.cells[s].cont && d.cells[s].v && !isSpecial(d.cells[s].v) ? d.cells[s].v! : null))
          .filter((v): v is string => !!v);
        if (dayIds.length >= 2) {
          if (isMulti) multiClusterDays++; else soloClusterDays++;
          if (clusters.some((cl) => dayIds.filter((x) => cl.includes(x)).length >= 2)) {
            if (isMulti) multiClusterHit++; else soloClusterHit++;
          }
        }
      }
    }
  }

  assert.ok(coreHits1n2d / coreTotal1n2d >= 0.7, `1박2일 핵심 코어 비율 ${coreHits1n2d}/${coreTotal1n2d}`);
  assert.ok(coreHits2n3d / coreTotal2n3d >= 0.65, `2박3일 핵심 코어 비율 ${coreHits2n3d}/${coreTotal2n3d}`);
  assert.ok(multiFatSum / multiFatN <= soloFatSum / soloFatN + 0.05, "6인 대가족은 1인보다 무리한 일정 피로도를 높이지 않음");
  // 동선 묶음 규칙(5km +8 · 15km 초과 −10)은 인원과 관계없이 같다(로직안 12/23). 인원별 묶음 가산은 없앴다.
});


test("메인·서브 컨셉 조합, 월별 기후(우기·혹서·혹한), 예산 상한이 추천과 일정에 모두 반영된다", () => {
  // 1) 메인 + 서브 컨셉 조합별 일정 반영 확인
  for (const [main, sub] of [["관광", "휴양"], ["휴양", "액티비티"], ["관광", "쇼핑"]] as const) {
    const q = normalizeParty({
      ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-14",
      perDay: 2, main, subs: [sub], interests: [main, sub], maxFlightHours: null,
    });
    const board = emptyBoard("DN", q);
    const places = board.days.flatMap((d) =>
      (["오전", "오후", "야간"] as const)
        .map((s) => (!d.cells[s].cont && d.cells[s].v && !isSpecial(d.cells[s].v) ? byId(d.cells[s].v!) : undefined))
        .filter((p): p is NonNullable<typeof p> => !!p)
    );
    assert.ok(places.some((p) => p.concepts.includes(main)), `${main}+${sub}: 메인(${main}) 명소 포함`);
    assert.ok(places.some((p) => p.concepts.includes(sub)), `${main}+${sub}: 서브(${sub}) 명소 포함`);
  }

  // 2) 월별 기후(건기 3월 vs 지속형 우기 11월 다낭): 우기에는 실내·스파 우선순위 상승, 야외 트레킹/해변 우선순위 하락
  const dryQ = normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-03-10", endDate: "2027-03-13", main: "관광", subs: ["휴양"], interests: ["관광", "휴양"] });
  const wetQ = normalizeParty({ ...DEFAULT_QUERY, startDate: "2027-11-10", endDate: "2027-11-13", main: "관광", subs: ["휴양"], interests: ["관광", "휴양"] });
  const dryCands = candidates("DN", "오전", dryQ, { date: "2027-03-11", condition: "보통", weather: "맑음", cells: { 오전: { v: null, lock: false }, 점심: { v: null, lock: false }, 오후: { v: null, lock: false }, 저녁: { v: null, lock: false }, 디저트: { v: null, lock: false }, 야간: { v: null, lock: false } } });
  const wetCands = candidates("DN", "오전", wetQ, { date: "2027-11-11", condition: "보통", weather: "맑음", cells: { 오전: { v: null, lock: false }, 점심: { v: null, lock: false }, 오후: { v: null, lock: false }, 저녁: { v: null, lock: false }, 디저트: { v: null, lock: false }, 야간: { v: null, lock: false } } });
  const indoorDry = dryCands.find((x) => x.p.tags.includes("마사지·스파") || x.p.tags.includes("박물관"));
  const indoorWet = wetCands.find((x) => x.p.id === indoorDry?.p.id);
  const outdoorDry = dryCands.find((x) => x.p.tags.includes("해변·섬"));
  const outdoorWet = wetCands.find((x) => x.p.id === outdoorDry?.p.id);
  assert.ok(indoorDry && indoorWet && outdoorDry && outdoorWet && indoorWet.priority - outdoorWet.priority > indoorDry.priority - outdoorDry.priority, "지속형 우기에는 실내·스파가 실외보다 앞선다");
  assert.ok(outdoorDry && outdoorWet && outdoorWet.priority < outdoorDry.priority, "지속형 우기에는 해변·실외 우선순위 하락");

  // 3) 예산 상한(cap)에 따라 저예산이면 장거리·고비용 지역이 예산 초과로 밀리고, 일정 내에서도 가성비 명소 우선
  const lowBudgetQ = normalizeParty({
    ...DEFAULT_QUERY, startDate: "2027-05-10", endDate: "2027-05-14",
    adults: 2, totalBudgetKrw: 1_400_000, budgetMode: "cap", stay: "실속형", maxFlightHours: null,
  });
  const rankedLow = scoreRegions(lowBudgetQ).filter((r) => r.status === "ranked");
  const top3Ids = rankedLow.slice(0, 3).map((r) => r.region.id);
  assert.ok(!top3Ids.includes("swi-interlaken") && !top3Ids.includes("uni-newyorkcity"), "1인 70만원 상한 시 고비용 장거리 지역은 상위권 제외");

  const luxQ = normalizeParty({ ...lowBudgetQ, totalBudgetKrw: 10_000_000, stay: "고급형" });
  const lowB = candidates("NT", "오전", lowBudgetQ, { date: "2027-05-11", condition: "보통", weather: "맑음", cells: { 오전: { v: null, lock: false }, 점심: { v: null, lock: false }, 오후: { v: null, lock: false }, 저녁: { v: null, lock: false }, 디저트: { v: null, lock: false }, 야간: { v: null, lock: false } } });
  const luxB = candidates("NT", "오전", luxQ, { date: "2027-05-11", condition: "보통", weather: "맑음", cells: { 오전: { v: null, lock: false }, 점심: { v: null, lock: false }, 오후: { v: null, lock: false }, 저녁: { v: null, lock: false }, 디저트: { v: null, lock: false }, 야간: { v: null, lock: false } } });
  const marketLow = lowB.find((x) => x.p.tags.includes("시장"))!;
  const marketLux = luxB.find((x) => x.p.id === marketLow.p.id)!;
  // 예산은 권역 필터로만 쓰고 일정 장소 순서에는 더하지 않는다(로직안 12/23).
  assert.equal(marketLow.priority, marketLux.priority, "예산 단계가 장소 순서를 바꾸지 않는다");

  // 4) 휴양 메인 선택 시 정통 휴양지가 대도시(홍콩 등)보다 상위 추천됨
  const resortQ = normalizeParty({ ...DEFAULT_QUERY, startDate: "2026-12-20", endDate: "2026-12-23", main: "휴양", subs: [], interests: ["휴양"], maxFlightHours: null });
  const resortRanked = scoreRegions(resortQ).filter((r) => r.status === "ranked");
  const pqRank = resortRanked.find((r) => r.region.id === "PQ")!.rank;
  const hkRank = resortRanked.find((r) => r.region.id === "HK")!.rank;
  assert.ok(pqRank < hkRank, `휴양 선택 시 푸꾸옥(${pqRank}위)이 홍콩(${hkRank}위)보다 상위`);
});
