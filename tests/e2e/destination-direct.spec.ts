import { expect, test, type Page } from "@playwright/test";
import { encodeShare } from "../../src/lib/shareLink";
import { boardKey, emptyBoard, REST } from "../../src/services/planner";
import type { SavedPlan } from "../../src/lib/flow";
import type { RegionQuery } from "../../src/services/regionScore";
import { pickDates, quickSheet, readSessionQuery } from "./helpers";

const base: RegionQuery = {
  startDate: "2027-05-10", endDate: "2027-05-13", adults: 2, children: [],
  elders: false, pet: false, main: "관광", subs: ["휴양"], perDay: 2,
  price: "상관없음", stay: "표준형", maxFlightHours: 8,
};

const localOnly = (page: Page) => page.route("**/*", (route) => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());

async function pickDestination(page: Page, text: string, option: RegExp) {
  await page.getByRole("button", { name: "직접 고르기", exact: true }).click();
  const box = page.getByRole("combobox", { name: "여행지 검색" });
  await box.fill(text);
  await expect(page.getByRole("listbox", { name: "여행지 검색 결과" })).toBeVisible();
  await page.getByRole("option", { name: option }).first().click();
}

test("직접 고르기 ↔ 추천받기 전환에도 날짜·인원·테마가 유지되고, 직접 고른 도시는 /r/{id}로 간다", async ({ page }) => {
  await localOnly(page);
  await page.addInitScript(() => localStorage.setItem("tripflip:auth", JSON.stringify({ token: "e2e", nick: "e2e" })));
  await page.goto("/");
  // 추천 모드에서 날짜·테마를 고른 뒤 닫는다
  await page.getByRole("button", { name: "여행지 추천 받기", exact: true }).click();
  await pickDates(page, ["2027-05-07", "2027-05-11"]);
  await quickSheet(page).getByRole("button", { name: "메인 미식", exact: true }).click();
  await quickSheet(page).getByRole("button", { name: "질문 닫기" }).click();

  // 직접 고르기: 초성으로 검색해 키보드로 고른다
  await page.getByRole("button", { name: "직접 고르기", exact: true }).click();
  await expect(page.getByRole("button", { name: "직접 고르기", exact: true })).toHaveAttribute("aria-pressed", "true");
  const box = page.getByRole("combobox", { name: "여행지 검색" });
  await box.fill("ㄷㅋ");
  await expect(box).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("option", { name: /^도쿄/ })).toBeVisible();
  // 첫 후보가 도쿄가 되도록 정확한 이름으로 좁힌 뒤 Enter
  await box.fill("도쿄");
  await expect(page.getByRole("option").first()).toContainText("도쿄");
  await box.press("Enter");
  const sheet = page.getByRole("dialog", { name: "도쿄 일정 만들기" });
  await expect(sheet).toBeVisible();
  await expect(sheet.locator("span.xs.bold", { hasText: "4박 5일" })).toBeVisible();
  await expect(sheet.getByRole("button", { name: "메인 미식", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: /도쿄 일정 만들기 →/ }).click();
  await expect(page).toHaveURL(/\/r\/jap-tokyo$/);
  await expect(page.getByRole("heading", { name: "도쿄", level: 1 })).toBeVisible();
  await expect(page.getByText("직접 고른 여행지", { exact: true })).toBeVisible();
  expect(await readSessionQuery(page)).toMatchObject({ startDate: "2027-05-07", endDate: "2027-05-11", main: "미식", destination: { mode: "direct", regionId: "jap-tokyo" } });

  // 결과 화면: 직접 고른 카드와 추천 목록이 분리된다
  await page.goto("/results");
  await expect(page.getByRole("heading", { name: "직접 고른 곳" })).toBeVisible();
  const directCard = page.getByRole("article", { name: "직접 고른 여행지 도쿄" });
  await expect(directCard).toBeVisible();
  await directCard.getByText("가격 출처·관측일", { exact: true }).click();
  await expect(directCard.getByText(/^항공 · /)).toBeVisible();
  await expect(page.getByRole("heading", { name: /추천 목록/ })).toBeVisible();

  // 조건 수정 → 직접 모드로 이어서 열리고, 추천받기로 바꾸면 같은 조건으로 추천한다
  await page.goto("/?resume=1");
  await expect(page.getByRole("dialog", { name: "도쿄 일정 만들기" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "질문 닫기" }).click();
  await page.getByRole("button", { name: "추천받기", exact: true }).click();
  await page.getByRole("button", { name: "여행지 추천 받기", exact: true }).click();
  await expect(quickSheet(page).locator("span.xs.bold", { hasText: "4박 5일" })).toBeVisible();
  await quickSheet(page).getByRole("button", { name: /맞춤 여행지 순위 바로 보기/ }).click();
  await expect(page).toHaveURL(/\/results$/);
  const q = await readSessionQuery(page);
  expect(q).toMatchObject({ startDate: "2027-05-07", endDate: "2027-05-11", main: "미식" });
  expect(q.destination).toBeUndefined();
  await expect(page.getByRole("heading", { name: "직접 고른 곳" })).toHaveCount(0);
});

test("나라를 고르면 지원 도시 목록이 펼쳐지고, 미지원 이름은 다른 곳으로 바꾸지 않는다", async ({ page }) => {
  await localOnly(page);
  await page.goto("/");
  await page.getByRole("button", { name: "직접 고르기", exact: true }).click();
  const box = page.getByRole("combobox", { name: "여행지 검색" });
  await box.fill("일본");
  await page.getByRole("option", { name: /^일본 나라/ }).click();
  await expect(page.getByText(/일본 · 지원 도시 \d+곳/)).toBeVisible();
  await expect(page.getByRole("option", { name: /^오사카/ })).toBeVisible();
  await box.fill("없는여행지이름");
  await expect(page.getByText("‘없는여행지이름’은(는) 아직 준비 중인 여행지예요.")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("기존 일정판의 고정 칸은 같은 조건으로 직접 골라 열어도 그대로 복원된다", async ({ page }) => {
  await localOnly(page);
  await page.addInitScript(() => localStorage.setItem("tripflip:auth", JSON.stringify({ token: "e2e", nick: "e2e" })));
  await page.addInitScript((q) => {
    if (!sessionStorage.getItem("tripflip.flow.query")) sessionStorage.setItem("tripflip.flow.query", JSON.stringify(q));
  }, base);
  // 목적지 기능 전 방식(추천 → 상세)으로 연 일정에서 2일차 오전을 고정한다
  await page.goto("/r/NT");
  const morning = page.locator(".day-card").nth(1).getByRole("button", { name: /^오전/ });
  await morning.click();
  await page.getByRole("dialog", { name: "2일차 오전 바꾸기" }).getByRole("button", { name: "숙소 휴식", exact: true }).click();
  await expect(morning).toContainText("숙소 휴식");
  // 같은 조건으로 직접 고르기
  await page.goto("/?resume=1");
  await page.getByRole("dialog").getByRole("button", { name: "질문 닫기" }).click();
  await pickDestination(page, "나트랑", /^나트랑/);
  await page.getByRole("dialog", { name: "나트랑 일정 만들기" }).getByRole("button", { name: /나트랑 일정 만들기 →/ }).click();
  await expect(page).toHaveURL(/\/r\/NT$/);
  expect((await readSessionQuery(page)).destination).toEqual({ mode: "direct", regionId: "NT" });
  await expect(page.locator(".day-card").nth(1).getByRole("button", { name: /^오전/ })).toContainText("숙소 휴식");
});

test("목적지 필드가 없는 예전 저장 계획을 고정 칸까지 그대로 복원한다", async ({ page }) => {
  const auth = { uid: "0123456789abcdef", token: "e2e", nick: "e2e" };
  const board = emptyBoard("NT", base);
  board.key = boardKey("NT", base);
  board.days[1].cells["오전"] = { v: REST, lock: true };
  const legacy: SavedPlan = { id: "legacy-nt", regionId: "NT", regionName: "나트랑", query: base, display: 70, booked: { flight: false, hotel: false }, createdAt: "2026-11-30T00:00:00.000Z", schemaVersion: 2, board };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/me") return route.fulfill({ headers, json: { ok: true, uid: auth.uid, nick: auth.nick } });
    if (url.pathname === "/plans") return route.fulfill({ headers, json: { ok: true, uid: auth.uid, plans: [legacy], saved: [], deleted: [], gone: [], rejected: [] } });
    return route.abort();
  });
  await page.addInitScript(({ auth, legacy }) => {
    localStorage.setItem("tripflip:auth", JSON.stringify(auth));
    localStorage.setItem(`tripflip.acct.${auth.uid}.plans`, JSON.stringify([legacy]));
  }, { auth, legacy });
  await page.goto(`/r/NT?plan=${legacy.id}`);
  await expect(page.getByRole("heading", { name: "나트랑", level: 1 })).toBeVisible();
  await expect(page.locator(".day-card").nth(1).getByRole("button", { name: /^오전/ })).toContainText("숙소 휴식");
  await expect(page.getByText("직접 고른 여행지", { exact: true })).toHaveCount(0);
});

test("직접 고른 저장 계획을 열면 현재 검색 결과로 가는 '비슷한 다른 곳 보기' 링크를 숨긴다", async ({ page }) => {
  const auth = { uid: "0123456789abcdef", token: "e2e", nick: "e2e" };
  const q: RegionQuery = { ...base, destination: { mode: "direct", regionId: "NT" } };
  const board = emptyBoard("NT", q);
  const plan: SavedPlan = { id: "direct-nt", regionId: "NT", regionName: "나트랑", query: q, display: 70, booked: { flight: false, hotel: false }, createdAt: "2026-12-19T00:00:00.000Z", schemaVersion: 2, board };
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === "127.0.0.1") return route.continue();
    const headers = { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "content-type" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname === "/me") return route.fulfill({ headers, json: { ok: true, uid: auth.uid, nick: auth.nick } });
    if (url.pathname === "/plans") return route.fulfill({ headers, json: { ok: true, uid: auth.uid, plans: [plan], saved: [], deleted: [], gone: [], rejected: [] } });
    return route.abort();
  });
  await page.addInitScript(({ auth, plan, other }) => {
    localStorage.setItem("tripflip:auth", JSON.stringify(auth));
    localStorage.setItem(`tripflip.acct.${auth.uid}.plans`, JSON.stringify([plan]));
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify(other));
  }, { auth, plan, other: { ...base, startDate: "2027-06-01", endDate: "2027-06-05" } });
  await page.goto(`/r/NT?plan=${plan.id}`);
  await page.locator("details", { hasText: "직접 고른 여행지" }).evaluate((el) => { (el as HTMLDetailsElement).open = true; });
  await expect(page.getByText(/경고는 참고용이에요/)).toBeVisible();
  await expect(page.getByRole("link", { name: "비슷한 다른 곳 보기" })).toHaveCount(0);
});

test("PC 결과에서 순위 밖 도시(?r=)를 열어도 첫 결과로 되돌아가지 않는다", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await localOnly(page);
  // 희망 지역을 동남아로 좁혀 일본 권역은 추천 순위에 들어올 수 없게 한다
  await page.addInitScript((q) => {
    if (!sessionStorage.getItem("tripflip.flow.query")) sessionStorage.setItem("tripflip.flow.query", JSON.stringify(q));
  }, { ...base, preferredAreas: ["southeast-asia"] });
  await page.goto("/results?r=jap-takamatsu");
  const detail = page.getByRole("complementary", { name: "선택한 권역 상세" });
  await expect(detail.getByRole("heading", { name: "다카마쓰", level: 1 })).toBeVisible();
});

test("공유 링크: 직접 고른 목적지를 담은 링크와 예전 링크 모두 연다", async ({ page }) => {
  await localOnly(page);
  await page.addInitScript(() => localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" })));
  await page.goto(`/results?s=${encodeShare({ ...base, destination: { mode: "direct", regionId: "jap-tokyo" } })}`);
  await expect(page.getByText(/공유받은 추천 미리보기예요/)).toBeVisible();
  await expect(page.getByRole("article", { name: "직접 고른 여행지 도쿄" })).toBeVisible();
  await page.getByRole("button", { name: "이 조건 사용", exact: true }).click();
  await expect(page).toHaveURL(/\/results$/);
  expect((await readSessionQuery(page)).destination).toEqual({ mode: "direct", regionId: "jap-tokyo" });

  await page.goto(`/results?s=${encodeShare(base)}`);
  await expect(page.getByText(/공유받은 추천 미리보기예요/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "직접 고른 곳" })).toHaveCount(0);
  await expect(page.locator(".rank-card").first()).toBeVisible();
});

test("테마를 고치지 않고 모드만 바꾸면 기존 공통 취향(3개)을 그대로 둔다", async ({ page }) => {
  await localOnly(page);
  const seeded = { ...base, interests: ["관광", "미식", "쇼핑"] };
  await page.addInitScript((q) => {
    localStorage.setItem("tripflip:auth", JSON.stringify({ token: "e2e", nick: "e2e" }));
    if (!sessionStorage.getItem("tripflip.flow.query")) sessionStorage.setItem("tripflip.flow.query", JSON.stringify(q));
  }, seeded);
  await page.goto("/?resume=1");
  await page.getByRole("dialog").getByRole("button", { name: "질문 닫기" }).click();
  await pickDestination(page, "도쿄", /^도쿄/);
  await page.getByRole("dialog", { name: "도쿄 일정 만들기" }).getByRole("button", { name: /도쿄 일정 만들기 →/ }).click();
  await expect(page).toHaveURL(/\/r\/jap-tokyo$/);
  expect(await readSessionQuery(page)).toMatchObject({ interests: ["관광", "미식", "쇼핑"], destination: { mode: "direct", regionId: "jap-tokyo" } });
  // 저장 계획·미리보기가 아닌 일반 문맥에서만 '비슷한 다른 곳 보기'를 보여준다
  await page.locator("details", { hasText: "직접 고른 여행지" }).evaluate((el) => { (el as HTMLDetailsElement).open = true; });
  await expect(page.getByRole("link", { name: "비슷한 다른 곳 보기" })).toBeVisible();

  await page.goto("/?resume=1");
  await page.getByRole("dialog").getByRole("button", { name: "질문 닫기" }).click();
  await page.getByRole("button", { name: "추천받기", exact: true }).click();
  await page.getByRole("button", { name: "여행지 추천 받기", exact: true }).click();
  await quickSheet(page).getByRole("button", { name: /맞춤 여행지 순위 바로 보기/ }).click();
  await expect(page).toHaveURL(/\/results$/);
  const q = await readSessionQuery(page);
  expect(q.interests).toEqual(["관광", "미식", "쇼핑"]);
  expect(q.destination).toBeUndefined();
});
