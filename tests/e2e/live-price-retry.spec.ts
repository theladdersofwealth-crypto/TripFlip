import { expect, test } from "@playwright/test";

const cacheKey = "tripflip:live-prices:v1";
const fresh = {
  v: 2, updatedAt: "2026-11-29T00:40:00Z", windowDays: 14, days: { flight: 1, hotel: 0 },
  counts: { flightSnapshots: 1, hotelBatches: 0 }, flightMode: "nonstop",
  flights: { NHA: { "2027-05": [350000, 3] } }, hotels: {},
};

for (const scenario of ["버튼", "화면 재진입", "마지막 가격 유지", "출발월 표본 없음"]) {
  test(`수집 가격 재시도: ${scenario}`, async ({ page }) => {
    let requests = 0;
    await page.route("https://**/*", async route => {
      if (new URL(route.request().url()).pathname !== "/summary") return route.abort();
      requests++;
      const headers = { "access-control-allow-origin": "*" };
      if (scenario === "출발월 표본 없음") return route.fulfill({ headers, json: { ...fresh, flights: {} } });
      if (requests === 1) return scenario === "마지막 가격 유지"
        ? route.fulfill({ headers, json: { v: 2, flights: [], hotels: {} } })
        : route.fulfill({ status: 503, headers, body: "temporarily unavailable" });
      return route.fulfill({ headers, json: fresh });
    });
    await page.addInitScript(({ cacheKey, fresh, cached }) => {
      sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({
        q: { startDate: "2027-05-13", endDate: "2027-05-17", adults: 2,
          children: [], elders: false, pet: false, main: "관광", subs: [], perDay: 2,
          price: "상관없음", stay: "가심비", totalBudgetKrw: 10000000, budgetMode: "cap" },
        progress: { slide: 1, answered: ["when", "who", "budget"] },
      }));
      if (cached) localStorage.setItem(cacheKey, JSON.stringify({
        at: Date.now() - 7200000, data: { ...fresh, flights: { NHA: { "2027-05": [310000, 3] } } },
      }));
    }, { cacheKey, fresh, cached: scenario === "마지막 가격 유지" });
    await page.goto("/results?preview=1");
    const retry = page.getByRole("button", { name: "수집 가격 다시 불러오기" });
    const storedFare = () => page.evaluate(key => JSON.parse(localStorage.getItem(key) || "null")?.data?.flights?.NHA?.["2027-05"]?.[0], cacheKey);
    if (scenario === "출발월 표본 없음") {
      await expect.poll(() => page.evaluate(key => !!localStorage.getItem(key), cacheKey)).toBe(true);
      await expect(page.getByRole("region", { name: "예산 확인 필요" })).toBeVisible();
      await expect(retry).toHaveCount(0);
      expect(requests).toBe(1);
      return;
    }
    await expect(retry).toBeVisible();
    if (scenario === "마지막 가격 유지") {
      expect(await storedFare()).toBe(310000);
      await expect(page.locator(".rank-card").filter({ hasText: "나트랑" }).first()).toBeVisible();
    }
    await page.evaluate(() => { Object.assign(window, { summaryTestDocument: true }); });
    if (scenario === "화면 재진입") {
      await page.getByRole("link", { name: "TripFlip 홈" }).click();
      await page.getByRole("button", { name: /^(여행지 추천 받기|조건 이어서 고르기)$/ }).click();
      await page.getByRole("button", { name: "트립플립 추천", exact: true }).click();
      await expect(page).toHaveURL(/\/results\?preview=1$/);
    } else await retry.click();
    expect(await page.evaluate(() => Object.hasOwn(window, "summaryTestDocument"))).toBe(true);
    await expect.poll(storedFare).toBe(350000);
    await expect(retry).toHaveCount(0);
    if (scenario === "버튼") await expect(page.locator(".rank-card").filter({ hasText: "나트랑" }).first()).toBeVisible();
    expect(requests).toBe(2);
  });
}
