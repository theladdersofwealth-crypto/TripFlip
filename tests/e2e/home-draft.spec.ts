import { expect, test } from "@playwright/test";
import { DETAIL, quickRecommend, readSessionQuery } from "./helpers";

// UX V2(386cef2) 이후 홈은 매번 새 퀵 시트로 시작하고, 확정한 조건·일정판은 탭 세션에 남는다.
test("로고로 홈·안내를 다녀와도 확정한 조건과 고정한 일정 칸이 남는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tripflip:auth", JSON.stringify({ token: "e2e", nick: "e2e" })));
  await page.route("**/*", async (route) => {
    if (new URL(route.request().url()).hostname === "127.0.0.1") await route.continue();
    else await route.abort();
  });
  await page.goto("/");
  await quickRecommend(page, { dates: ["2027-05-07", "2027-05-21"], main: "휴양" });
  const filters = page.getByRole("region", { name: "실시간 조건 필터" });
  await filters.getByText("필터", { exact: true }).click();
  await expect(page.locator(".travel-heading").getByText("14박 15일 · 성인 2명 · 메인 휴양", { exact: true })).toBeVisible();
  await filters.getByRole("group", { name: "숙소 수준 필터" }).getByRole("button", { name: "고급형", exact: true }).click();
  await filters.getByText(/^세부 필터 더보기/).click();
  await filters.getByRole("button", { name: "여유 · 오전만", exact: true }).click();
  await expect.poll(async () => (await readSessionQuery(page))?.perDay).toBe(1);
  const original = await readSessionQuery(page);
  expect(original).toMatchObject({ startDate: "2027-05-07", endDate: "2027-05-21", stay: "고급형", perDay: 1, main: "휴양" });

  const logo = page.getByRole("link", { name: "TripFlip 홈", exact: true });
  await logo.click();
  await expect(page.getByRole("heading", { name: "어디로 떠나볼까요?" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("navigation", { name: "주요 메뉴" }).getByRole("link", { name: "안내", exact: true }).click();
  await expect(page).toHaveURL(/\/guide/);
  await logo.click();
  expect(await readSessionQuery(page)).toEqual(original);
  await page.goto("/results");
  await expect(page.locator(".travel-heading").getByText("14박 15일 · 성인 2명 · 메인 휴양", { exact: true })).toBeVisible();

  // 일정 칸을 고정한 뒤 홈을 다녀와 같은 권역을 다시 열어도 고정한 칸이 보인다.
  const firstResult = page.getByRole("link", { name: DETAIL }).first();
  const region = await firstResult.getAttribute("href");
  expect(region).toMatch(/^\/r\//);
  await firstResult.click();
  await expect(page.getByRole("tab", { name: "일정", exact: true })).toHaveAttribute("aria-selected", "true");
  const morning = page.locator(".day-card").nth(1).getByRole("button", { name: /^오전/ });
  await morning.click();
  await page.getByRole("dialog", { name: "2일차 오전 바꾸기" }).getByRole("button", { name: "숙소 휴식", exact: true }).click();
  await expect(morning).toContainText("숙소 휴식");
  await logo.click();
  await expect(page.getByRole("heading", { name: "어디로 떠나볼까요?" })).toBeVisible();
  await page.goto("/results");
  await page.locator(`a[href="${region}"]`).first().click();
  await expect(page.getByRole("tab", { name: "일정", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(morning).toContainText("숙소 휴식");
  expect(await readSessionQuery(page)).toEqual(original);
});
