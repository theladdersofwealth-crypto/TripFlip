import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, candidates, courseBonus, emptyBoard, fatigue, isSpecial } from "../src/services/planner";
import { COURSE_CORE, COURSE_FILIAL, COURSE_FLAGS, COURSE_FREE, COURSE_KIDS, DAY_CLUSTERS } from "../src/data/koreaCourses";
import { ALL_PLACES, scoreRegions, type RegionQuery } from "../src/services/regionScore";
import { normalizeParty, type TravelMember } from "../src/lib/travelParty";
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
        .map((s) => (!d.cells[s].cont && d.cells[s].v && !isSpecial(d.cells[s].v) ? d.cells[s].v! : null))
        .filter((v): v is string => !!v)
    );

  for (const regionId of SAMPLE_REGIONS) {
    const baseQ = (startDate: string, endDate: string, perDay: 1 | 2 | 3, members: TravelMember[]): RegionQuery =>
      normalizeParty({ ...DEFAULT_QUERY, startDate, endDate, perDay, main: "관광", subs: [], interests: ["관광"], members });

    // 1) 1박2일 & 2박3일 핵심 코어 집중 + 3박4일 확장 검증
    for (const members of [solo, multiGen6]) {
      const b1 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-11", 2, members));
      const b2 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-12", 2, members));
      const b3 = emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, members));

      const v1 = visitsOf(b1);
      const v2 = visitsOf(b2);
      const v3 = visitsOf(b3);

      coreHits1n2d += v1.filter((id) => (COURSE_FLAGS[id] ?? 0) & COURSE_CORE).length;
      coreTotal1n2d += v1.length;
      coreHits2n3d += v2.filter((id) => (COURSE_FLAGS[id] ?? 0) & COURSE_CORE).length;
      coreTotal2n3d += v2.length;

      const s2 = new Set(v2);
      const s3 = new Set(v3);
      const retained = [...s2].filter((id) => s3.has(id)).length;
      assert.ok(retained >= Math.max(1, Math.floor(s2.size * 0.6)), `${regionId}: 3박4일 확장 시 2박3일 핵심 일정 대부분 유지 (${retained}/${s2.size})`);
      assert.ok(s3.size > s2.size, `${regionId}: 3박4일 확장 시 신규 방문지 추가`);
    }

    // 2) 하루 강도(1 < 2 < 3) 방문 수 단조 증가 검증
    const p1 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 1, solo))).length;
    const p2 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 2, solo))).length;
    const p3 = visitsOf(emptyBoard(regionId, baseQ("2027-05-10", "2027-05-13", 3, solo))).length;
    assert.ok(p1 < p2 && p2 < p3, `${regionId}: 강도별 방문 수 단조 증가 (${p1} < ${p2} < ${p3})`);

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
  assert.ok(multiClusterHit / multiClusterDays >= soloClusterHit / soloClusterDays, "다인원 대가족은 동선 클러스터 묶임률이 높음");
});

test("courseBonus가 기간·인원수·3세대 시너지에 따라 정확히 차등 가산된다", () => {
  const core = ALL_PLACES.find((p) => (COURSE_FLAGS[p.id] ?? 0) & COURSE_CORE)!;
  const shortTrip = courseBonus(core, core.region, ["부부"], "맑음", 1, [], { totalDays: 2, partySize: 2, perDay: 2 });
  const longTrip = courseBonus(core, core.region, ["부부"], "맑음", 1, [], { totalDays: 5, partySize: 2, perDay: 2 });
  assert.ok(shortTrip > longTrip, "짧은 일정일수록 핵심 코어 가산점이 높음");

  const familyBoth = ALL_PLACES.find((p) => ((COURSE_FLAGS[p.id] ?? 0) & (COURSE_FILIAL | COURSE_KIDS)) === (COURSE_FILIAL | COURSE_KIDS))!;
  const synergy = courseBonus(familyBoth, familyBoth.region, ["부모님", "아이"], "맑음", 2, [], { totalDays: 4, partySize: 5, perDay: 2 });
  const single = courseBonus(familyBoth, familyBoth.region, ["부모님"], "맑음", 2, [], { totalDays: 4, partySize: 3, perDay: 2 });
  assert.ok(synergy > single, "3세대(부모님+아이) 교집합 시너지 반영");

  const freeOnly = ALL_PLACES.find((p) => ((COURSE_FLAGS[p.id] ?? 0) & (COURSE_FREE | COURSE_CORE)) === COURSE_FREE)!;
  const soloFree = courseBonus(freeOnly, freeOnly.region, ["혼자"], "맑음", 3, [], { totalDays: 4, partySize: 1, perDay: 3 });
  const groupFree = courseBonus(freeOnly, freeOnly.region, ["부부"], "맑음", 3, [], { totalDays: 4, partySize: 2, perDay: 3 });
  assert.ok(soloFree > groupFree, "1인 혼자 여행은 자유일정·숨은 명소 보너스 추가");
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
