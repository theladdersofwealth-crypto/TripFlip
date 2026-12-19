import { test, expect } from "@playwright/test";
import { openQuickSheet, quickRecommend, readSessionQuery } from "./helpers";

for (const width of [390, 1440]) {
  test(`희망 지역 복수 선택·상관없음 해제 및 스크린샷 ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await page.route("https://**/*", (route) => route.abort());
    await page.goto("/");
    const sheet = await openQuickSheet(page);
    // 희망 지역은 '선택' 접이식 영역 안에 있다(UX V2).
    await sheet.getByText(/^희망 지역 · 반려동물 미리 고르기/).click();
    const chips = sheet.getByRole("group", { name: "가고 싶은 지역 선택" });
    await expect(chips.getByRole("button")).toHaveCount(15);
    await expect(chips.getByRole("button", { name: "상관없음", exact: true })).toHaveAttribute("aria-pressed", "true");
    await chips.getByRole("button", { name: "동남아", exact: true }).click();
    await chips.getByRole("button", { name: "동·중부유럽", exact: true }).click();
    await expect(chips.getByRole("button", { name: "상관없음", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(chips.getByRole("button", { name: "동남아", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(chips.getByRole("button", { name: "동·중부유럽", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByText(/· 2곳 선택됨$/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`travel-area-${width}.png`), fullPage: true });
    await chips.getByRole("button", { name: "상관없음", exact: true }).click();
    await expect(chips.getByRole("button", { name: "동남아", exact: true })).toHaveAttribute("aria-pressed", "false");
    await expect(chips.getByRole("button", { name: "동·중부유럽", exact: true })).toHaveAttribute("aria-pressed", "false");
    await chips.getByRole("button", { name: "동남아", exact: true }).click();
    await sheet.getByRole("button", { name: /맞춤 여행지 순위 바로 보기/ }).click();
    await expect(page).toHaveURL(/\/results$/);
    expect((await readSessionQuery(page)).preferredAreas).toEqual(["southeast-asia"]);
  });
}

test("희망 지역 없이 추천하면 지역 조건을 저장하지 않는다", async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort());
  await page.goto("/");
  await quickRecommend(page);
  expect((await readSessionQuery(page)).preferredAreas).toBeUndefined();
});
