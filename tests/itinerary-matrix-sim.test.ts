import { test } from "node:test";
import assert from "node:assert/strict";
import { byId, courseBonus, emptyBoard, fatigue, isSpecial } from "../src/services/planner";
import { COURSE_CORE, COURSE_FILIAL, COURSE_FLAGS, COURSE_FREE, COURSE_KIDS, DAY_CLUSTERS } from "../src/data/koreaCourses";
import { ALL_PLACES, type RegionQuery } from "../src/services/regionScore";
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
