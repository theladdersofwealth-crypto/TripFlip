import { expect, test, type Page } from "@playwright/test";
import { DETAIL, quickRecommend, readSessionQuery } from "./helpers";

const guestSeed = {
  startDate: "2027-05-13", endDate: "2027-05-17", adults: 2,
  children: [4, 6].map(actualAge => ({ band: "유아", height: null, actualAge })),
  elders: false, pet: false, main: "관광", subs: [], perDay: 2, price: "상관없음", stay: "표준형",
};

// 추천 미리보기(확정 전 조건)는 탭 세션에만 있고, 새 게스트 탭 초기화와 섞이지 않게 탭 표시를 함께 둔다.
const seedPreview = (page: Page, q: object, answered: string[]) => page.addInitScript(({ q, answered }) => {
  sessionStorage.setItem("tripflip:guest-tab-active", "1");
  sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({ q, progress: { slide: 1, answered } }));
}, { q, answered });

for (const width of [390, 1366]) test(`비회원 추천 미리보기: 전체 카드 공개, 상세 예약 링크에 조건 전달, 확정 전 검색 보존 (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 });
  await page.route("https://**/*", r => r.abort());
  // 객실 미지정 시 성인 두 명 기준 1실부터 계산한다. 여기서는 지정한 2실 전달을 검증한다.
  await seedPreview(page, { ...guestSeed, roomCount: 2 }, ["when", "who", "rooms"]);
  await page.goto("/results?preview=1");
  await expect(page.getByText("지금까지 고른 조건의 추천 미리보기", { exact: true })).toBeVisible();
  const cards = page.locator(".rank-card");
  await expect.poll(() => cards.count()).toBeGreaterThan(3);
  await expect(page.locator(".guest-blur")).toHaveCount(0);
  const summary = cards.first().locator(".rank-summary");
  await expect(summary).toBeVisible();
  await expect(summary.locator("span")).toHaveCount(2);
  await expect(summary.locator("span").first()).toHaveText(/^5년 평균 -?\d+℃ · 강수 약 \d+mm$/);
  await expect(summary.locator("span").last()).toHaveText(/.+ · .+/);
  await expect(cards.first().getByRole("list", { name: "테마별 추천 근거" })).toHaveCount(0);
  await expect(cards.first().getByText(/1인 (예상 경비|숙소·식비)/)).toBeVisible();
  const name = await cards.first().locator(".rank-hero-name").innerText();
  await cards.first().getByRole("link", { name: DETAIL }).click();
  await expect(page).toHaveURL(/\/r\/[^/?]+\?preview=1$/);
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "예약", exact: true }).click();
  const agoda = new URL((await page.locator('a[data-usage-outbound="hotel"]').filter({ hasText: /^아고다에서/ }).getAttribute("href"))!);
  const booking = new URL(agoda.searchParams.get("url")!);
  expect(booking.searchParams.get("checkIn")).toBe("2027-05-13");
  expect(booking.searchParams.get("checkOut")).toBe("2027-05-17");
  expect(booking.searchParams.get("adults")).toBe("2");
  expect(booking.searchParams.get("children")).toBe("2");
  expect(booking.searchParams.get("childages")).toBe("4,6");
  expect(booking.searchParams.get("rooms")).toBe("2");
  // 미리보기에서는 검색 조건을 확정하지 않는다(폰 저장소·탭 세션 모두).
  expect(await page.evaluate(() => localStorage.getItem("tripflip.flow.query"))).toBeNull();
  expect(await readSessionQuery(page)).toBeNull();
  await page.getByRole("button", { name: /^이 조건으로 확정하고 저장 단계로/ }).click();
  await expect(page).toHaveURL(/\/book\/[^/?]+$/);
  expect(await readSessionQuery(page)).toMatchObject({ startDate: "2027-05-13", endDate: "2027-05-17", adults: 2 });
});

test("가격 미확인 예산은 별도 후보로 열고 소계를 보여준다", async ({ page }) => {
  await page.route("https://**/*", r => r.abort());
  await seedPreview(page, { ...guestSeed, totalBudgetKrw: 10000000, budgetMode: "cap" }, ["when", "who", "budget"]);
  await page.goto("/results?preview=1");
  const pending = page.getByRole("region", { name: "예산 확인 필요" });
  const heading = pending.getByRole("heading", { level: 2 });
  await expect(heading).toHaveText(/^예산 확인 필요 · \d+곳$/);
  const count = Number((await heading.innerText()).match(/(\d+)곳/)![1]);
  expect(count).toBeGreaterThan(0);
  await expect(pending.getByText(/출발월 직항 기준가/)).toHaveCount(1);
  const cards = pending.getByRole("article");
  await expect(cards).toHaveCount(count);
  await expect(cards.locator(".rank-pill")).toHaveText(Array(count).fill("여행지 후보"));
  await expect(cards.locator(".rank-match")).toHaveCount(0);
  await cards.first().getByRole("link", { name: DETAIL }).click();
  await expect(page).toHaveURL(/\/r\/[^/?]+\?preview=1$/);
  await page.getByRole("tab", { name: "예약", exact: true }).click();
  await page.getByRole("button", { name: /^이 조건으로 확정하고 저장 단계로/ }).click();
  await expect(page.getByText(/1인 숙소·식비 소계.*항공 미포함/)).toBeVisible();
});

test("추천 결과의 숙소 수준 필터는 지역 물가 선택과 독립적이다", async ({ page }) => {
  await page.route("https://**/*", r => r.abort());
  await page.goto("/");
  await quickRecommend(page);
  await page.getByRole("region", { name: "실시간 조건 필터" }).getByText("필터", { exact: true }).click();
  const stay = page.getByRole("group", { name: "숙소 수준 필터" });
  await stay.getByRole("button", { name: "고급형", exact: true }).click();
  await expect(stay.getByRole("button", { name: "고급형", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await readSessionQuery(page))?.stay).toBe("고급형");
  expect(await readSessionQuery(page)).toMatchObject({ price: "상관없음", stay: "고급형" });
});
