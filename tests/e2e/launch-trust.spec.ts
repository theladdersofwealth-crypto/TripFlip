import { expect, test } from "@playwright/test";

const guestSeed = {
  startDate: "2027-05-13", endDate: "2027-05-17", adults: 2,
  children: [4, 6].map(actualAge => ({ band: "유아", height: null, actualAge })),
  elders: false, pet: false, main: "관광", subs: [], perDay: 2, price: "상관없음", stay: "표준형",
};

for (const width of [390, 1366]) test(`비회원 예약 미리보기만 공개하고 저장·직접 상세는 보호 (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route("https://**/*", r => r.abort());
  await page.addInitScript(q => {
    sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({ q, progress: { slide: 1, answered: ["when", "who"] } }));
  }, guestSeed);
  await page.goto("/results?preview=1");
  const cards = page.locator(".rank-card:not(.guest-blur .rank-card)");
  await expect(cards).toHaveCount(3);
  const summary = cards.first().locator(".rank-summary");
  await expect(summary).toBeVisible();
  await expect(summary.locator("span")).toHaveCount(2);
  await expect(summary.locator("span").first()).toHaveText(/^5년 평균 -?\d+℃ · 강수 약 \d+mm$/);
  await expect(summary.locator("span").last()).toHaveText(/.+ · .+/);
  await expect(page.locator(".guest-blur .rank-summary")).toHaveCount(0);
  await expect(cards.first().getByRole("list", { name: "테마별 추천 근거" })).toHaveCount(0);
  await expect(cards.first().getByText(/1인 예상 경비/)).toBeVisible();
  await expect(page.locator(".guest-blur .rank-hero-name").first()).toHaveText("○○○○");
  await expect(page.locator(".guest-blur").getByRole("list", { name: "테마별 추천 근거", includeHidden: true })).toHaveCount(0);
  await cards.first().getByRole("button", { name: /자세히 보기/ }).click();
  const details = page.getByRole("region", { name: "비회원 여행지 상세" });
  await expect(details).toBeVisible();
  await expect(details.getByText("현지 교통·입장료·보험 별도")).toBeVisible();
  const agoda = new URL((await details.locator('a[data-usage-outbound="hotel"]').filter({ hasText: /^아고다에서/ }).getAttribute("href"))!);
  const booking = new URL(agoda.searchParams.get("url")!);
  expect(booking.searchParams.get("checkIn")).toBe("2027-05-13");
  expect(booking.searchParams.get("checkOut")).toBe("2027-05-17");
  expect(booking.searchParams.get("adults")).toBe("2");
  expect(booking.searchParams.get("children")).toBe("2");
  expect(booking.searchParams.get("childages")).toBe("4,6");
  expect(booking.searchParams.get("rooms")).toBe("2");
  await expect(details.getByRole("tab")).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem("tripflip.flow.query"))).toBeNull();
  await details.getByRole("button", { name: "로그인하고 일정 저장하기" }).click();
  await expect(page).toHaveURL(/\/account#gate/);
  expect(await page.evaluate(() => sessionStorage.getItem("tripflip:after-login"))).toMatch(/^\/r\/[^/]+\?tab=.*&preview=1$/);
  await page.goto("/r/NT/day/1");
  await expect(page).toHaveURL(/\/account#gate/);
});

test("가격 미확인 예산은 별도 후보로 열고 소계를 보여준다", async ({ page }) => {
  await page.route("https://**/*", r => r.abort());
  await page.addInitScript(q => {
    sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({ q, progress: { slide: 1, answered: ["when", "who", "budget"] } }));
  }, { ...guestSeed, totalBudgetKrw: 10000000, budgetMode: "cap" });
  await page.goto("/results?preview=1");
  const pending = page.getByRole("region", { name: "예산 확인 필요" });
  await expect(pending.getByRole("heading")).toHaveText("예산 확인 필요 · 3곳");
  await expect(pending.getByText(/출발월 직항 기준가/)).toHaveCount(1);
  const cards = pending.getByRole("article");
  await expect(page.getByRole("article")).toHaveCount(3);
  await expect(cards.locator(".rank-hero-name")).toHaveCount(3);
  await expect(cards.locator(".rank-pill")).toHaveText(Array(3).fill("여행지 후보"));
  await expect(cards.locator(".rank-match")).toHaveCount(0);
  await cards.first().getByRole("button", { name: /자세히 보기/ }).click();
  const details = page.getByRole("region", { name: "비회원 여행지 상세" });
  await expect(details.getByText(/1인 숙소·식비 소계.*항공 미포함/)).toBeVisible();
});

test("지역 물가를 숙소 고급 설정에서 바꿔도 숙소 등급과 독립적이다", async ({ page }) => {
  await page.route("https://**/*", r => r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: "여행지 추천 받기" }).click();
  for (let i = 0; i < 7; i++) await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByLabel("숙소 선호").selectOption("고급형");
  await page.getByRole("button", { name: /^고급 설정 · 지역 물가/ }).click();
  await page.getByRole("button", { name: "보통", exact: true }).click();
  await expect(page.getByLabel("숙소 선호")).toHaveValue("고급형");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await expect(page.getByLabel("검색할 객실 수")).toBeVisible();
  await page.getByRole("button", { name: "트립플립 추천" }).click();
  await page.getByRole("button", { name: "이 조건으로 확정", exact: true }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("tripflip.flow.query")!))).toMatchObject({ price: "보통", stay: "고급형" });
});
