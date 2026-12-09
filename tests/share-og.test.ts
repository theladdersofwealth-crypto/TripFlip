import test from "node:test";
import assert from "node:assert/strict";
import { encodeShare } from "../src/lib/shareLink";
import type { RegionQuery } from "../src/services/regionScore";
// @ts-expect-error Cloudflare Pages Function 공용 ESM 모듈
import { buildShareOgMeta, isSocialCrawler } from "../functions/_shareOg.mjs";

test("카카오톡 등 주요 SNS 크롤러만 동적 OG 대상으로 판별한다", () => {
  assert.equal(isSocialCrawler("facebookexternalhit/1.1"), true);
  assert.equal(isSocialCrawler("kakaotalk-scrap/1.0"), true);
  assert.equal(isSocialCrawler("Slackbot-LinkExpanding 1.0"), true);
  assert.equal(isSocialCrawler("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), false);
  assert.equal(isSocialCrawler(""), false);
});

test("공유 링크 쿼리로 개인정보 없이 동적 OG 메타를 생성한다", () => {
  const q: RegionQuery = {
    startDate: "2027-05-10",
    endDate: "2027-05-13",
    adults: 2,
    children: [{ band: "유아", height: 102, actualAge: 4 }],
    elders: false,
    pet: false,
    main: "휴양",
    subs: ["미식"],
    interests: ["휴양", "미식"],
    preferredAreas: ["southeast-asia"],
    perDay: 2,
    price: "상관없음",
    stay: "표준형",
    totalBudgetKrw: 3500000,
    members: [
      { id: "m1", name: "홍길동", relationship: "self", age: 38, mobility: "limited", stroller: true, preferences: ["휴양"] },
      { id: "m2", name: "김영희", relationship: "spouse", age: 36, mobility: "standard", stroller: false, preferences: ["미식"] },
      { id: "m3", name: "홍민수", relationship: "child", age: 4, mobility: "standard", stroller: true, preferences: [] },
    ],
  };
  const encoded = encodeShare(q);
  const meta = buildShareOgMeta(`https://www.tripflip.co.kr/results?s=${encoded}&r=vie-danang`);
  assert.ok(meta);
  assert.equal(meta.title, "3박 4일 · 성인 2명·자녀 1명 · 휴양·미식 여행지 추천 | 트립플립");
  assert.match(meta.description, /5\/10~5\/13/);
  assert.match(meta.description, /동남아/);
  assert.equal(meta.image, "https://www.tripflip.co.kr/hero/vie-danang.webp");
  // 개인정보(이름·정확한 나이·예산)는 OG 텍스트에 포함되지 않는다
  assert.doesNotMatch(meta.title + meta.description, /홍길동|김영희|홍민수|350|102|4세/);
});

test("깨진 공유 파라미터는 null을 반환해 기본 정적 HTML로 폴백한다", () => {
  assert.equal(buildShareOgMeta("https://www.tripflip.co.kr/results"), null);
  assert.equal(buildShareOgMeta("https://www.tripflip.co.kr/results?s=!!!invalid!!!"), null);
});
