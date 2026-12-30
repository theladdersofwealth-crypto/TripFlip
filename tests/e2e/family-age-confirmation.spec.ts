import { expect, test } from "@playwright/test";

test("연령대만 있는 자녀는 확인한 화면에서만 가족 시간표를 적용한다", async ({ page }) => {
  await page.route("https://**/*", route => route.abort());
  await page.addInitScript(() => {
    sessionStorage.setItem("tripflip:guest-tab-active", "1");
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-01-10", endDate: "2027-01-14", adults: 2,
      children: [{ band: "유아", height: null }], elders: false, pet: false,
      main: "관광", subs: [], perDay: 2, price: "상관없음", stay: "표준형",
    }));
  });
  await page.goto("/r/NT/day/2");
  await page.getByText("시간표 설정", { exact: true }).click();
  const confirm = page.getByRole("checkbox", { name: /만 5세 미만 자녀/ });
  await expect(confirm).not.toBeChecked();
  // 가족 시간표 = 아이 식사 시각(기본 저녁 18:00). 낮잠은 시각을 넣었을 때만(12/26).
  await expect(page.locator(".tt")).not.toContainText("18:00저녁");
  await confirm.check();
  await expect(page.locator(".tt")).toContainText("18:00저녁");
  expect(await page.evaluate(() => JSON.parse(sessionStorage.getItem("tripflip.flow.query")!).children[0].actualAge)).toBeUndefined();
  await page.reload();
  await page.getByText("시간표 설정", { exact: true }).click();
  await expect(confirm).not.toBeChecked();
});
