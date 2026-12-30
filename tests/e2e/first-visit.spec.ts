import { expect, test } from "@playwright/test";
import { openQuickSheet, quickSheet } from "./helpers";

for (const vp of [{ name: "모바일", width: 390, height: 844 }, { name: "PC", width: 1280, height: 900 }]) {
  test(`처음 방문(저장값 없음) ${vp.name}: 홈이 먼저, 버튼을 눌러야 3초 퀵 추천 시트가 열린다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.route("https://**/*", (r) => r.abort());
    await page.goto("/");
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.reload();
    // 1) 첫 화면은 홈. 질문 시트는 자동으로 뜨지 않는다.
    await expect(page.getByRole("heading", { name: "어디로 떠나볼까요?" })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    for (const h of ["실제 추천 결과 미리보기", "이렇게 추천해요", "여행지 둘러보기", "테마로 시작하기"]) await expect(page.getByRole("heading", { name: h })).toBeVisible();
    await expect(page.locator(".home-dest-card")).toHaveCount(4);
    await page.getByRole("button", { name: "더 보기" }).click();
    await expect(page.locator(".home-dest-card")).toHaveCount(8);
    await page.getByRole("button", { name: "접기" }).click();
    await expect(page.locator(".home-dest-card")).toHaveCount(4);
    const credits = page.locator(".home-photo-credit");
    await expect(credits.getByRole("link", { name: "프라하" })).toBeHidden();
    await credits.getByText("사진 출처", { exact: true }).click();
    await expect(credits.getByRole("link", { name: "프라하" })).toBeVisible();
    await credits.getByText("사진 출처", { exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(vp.width);
    // 예시 카드: 빌드 때 엔진으로 만든 실제 1위 여행지와 2일차 일정
    const example = page.locator(".home-example-card");
    await expect(example.locator(".home-example-name")).not.toBeEmpty();
    await expect(example.locator(".home-example-day li").first()).toBeVisible();
    await page.getByRole("tab", { name: "커플" }).click();
    await expect(page.getByRole("tab", { name: "커플" })).toHaveAttribute("aria-selected", "true");
    await expect(example).toContainText("커플 2명");
    await expect(page.locator(".home-dest-card img").first()).toHaveAttribute("src", "/hero/jap-tokyo.webp");
    await page.screenshot({ path: testInfo.outputPath("home.png"), fullPage: true });
    const sheet = await openQuickSheet(page);
    // 2) 동행·날짜·메인 테마 3가지를 한 장에서 고른다. 신규 방문자 기본값은 성인 2명.
    for (const t of ["1. 누구랑 가나요?", "2. 언제 떠나요?", "3. 가장 중요한 테마 1개"]) await expect(sheet.getByText(t, { exact: true })).toBeVisible();
    await expect(sheet.getByText("성인 2명", { exact: true })).toBeVisible();
    await expect(sheet.getByText("지난 조건", { exact: true })).toHaveCount(0);
    // 3) 시트는 화면 안에 들어오고 가로로 넘치지 않는다.
    const box = await page.locator(".question-panel").boundingBox();
    expect(box!.height).toBeLessThanOrEqual(vp.height);
    await page.screenshot({ path: testInfo.outputPath("quick-sheet.png") });
    await sheet.getByRole("button", { name: "혼자", exact: true }).click();
    await expect(sheet.getByRole("button", { name: "혼자", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByText("성인 1명", { exact: true })).toBeVisible();
    await sheet.getByRole("button", { name: "메인 휴양", exact: true }).click();
    await expect(sheet.getByRole("button", { name: "메인 휴양", exact: true })).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}

test("지난 검색이 있어도 홈에서 시트는 자동으로 안 뜨고, 이어서 고르기로 열면 '지난 조건'으로 구분", async ({ page }) => {
  await page.route("https://**/*", (r) => r.abort());
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear(); sessionStorage.clear();
    sessionStorage.setItem("tripflip:guest-tab-active", "1");
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({ startDate: "2027-05-10", endDate: "2027-05-14", adults: 4, children: [{ band: "초등", height: null, actualAge: 6 }, { band: "유아", height: null, actualAge: 3 }], elders: false, pet: false, main: "관광", subs: ["휴양"], perDay: 2, price: "상관없음", stay: "표준형", maxFlightHours: 8 }));
  });
  await page.reload();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.goto("/?resume=1");
  const sheet = quickSheet(page);
  await expect(sheet).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(sheet.getByText("지난 조건", { exact: true })).toBeVisible();
  await expect(sheet.getByText("성인 4명 · 자녀 2명", { exact: true })).toBeVisible();
  await expect(sheet.getByText("4박 5일", { exact: true }).first()).toBeVisible();
  await sheet.getByRole("button", { name: "혼자", exact: true }).click();
  await expect(sheet.getByText("지난 조건", { exact: true })).toHaveCount(0);
});

test("결과 화면의 '조건 수정'은 지금 조건을 채운 시트를 연다", async ({ page }) => {
  await page.route("https://**/*", (r) => r.abort());
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.clear(); sessionStorage.clear();
    sessionStorage.setItem("tripflip:guest-tab-active", "1");
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({ startDate: "2027-05-10", endDate: "2027-05-14", adults: 4, children: [{ band: "초등", height: null, actualAge: 6 }, { band: "유아", height: null, actualAge: 3 }], elders: false, pet: false, main: "관광", subs: ["휴양"], perDay: 2, price: "상관없음", stay: "표준형", maxFlightHours: 8 }));
  });
  await page.goto("/results");
  await page.getByRole("link", { name: "조건 수정", exact: true }).click();
  const sheet = quickSheet(page);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("성인 4명 · 자녀 2명", { exact: true })).toBeVisible();
  await expect(sheet.getByText("4박 5일", { exact: true }).first()).toBeVisible();
  await expect(sheet.getByRole("button", { name: "메인 관광", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/\/$/);
});

test("테마 카드를 누르면 그 테마가 고른 상태로 시트가 열리고, 여행지 카드는 상세로 바로 간다", async ({ page }) => {
  await page.route("https://**/*", (r) => r.abort());
  await page.goto("/");
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload();
  await page.getByRole("button", { name: /^휴양/ }).click();
  const sheet = quickSheet(page);
  await expect(sheet.getByRole("button", { name: "메인 휴양", exact: true })).toHaveAttribute("aria-pressed", "true");
  await sheet.getByRole("button", { name: "질문 닫기" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("link", { name: /^다낭/ }).click();
  await expect(page).toHaveURL(/\/r\/DN$/);
});

test("첫 화면 예시 카드의 '이 예시 일정 전체 보기'는 그 조건으로 1위 여행지 일정판을 연다", async ({ page }, testInfo) => {
  await page.route("https://**/*", (r) => r.abort());
  await page.goto("/");
  await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
  await page.reload();
  const card = page.locator(".home-example-card");
  const name = (await card.locator(".home-example-name").textContent())!.trim();
  await card.screenshot({ path: testInfo.outputPath("home-example.png") });
  await card.getByRole("button", { name: "이 예시 일정 전체 보기" }).click();
  await expect(page).toHaveURL(/\/r\/[^/]+$/);
  await expect(page.getByText(name).first()).toBeVisible();
});
