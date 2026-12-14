import { expect, test } from "@playwright/test";

test("Nagoya keeps Ghibli Park off Tuesday and shows it on the Wednesday card", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("tripflip:guest-tab-active", "1");
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-05-10", endDate: "2027-05-13", adults: 2, children: [], elders: false,
      pet: false, main: "관광", subs: ["휴양"], perDay: 2, price: "가성비", stay: "표준", maxFlightHours: 8,
    }));
  });
  await page.route("https://**/*", route => route.abort());
  await page.goto("/r/jap-nagoya");
  await page.getByRole("dialog").getByRole("button", { name: "안내 닫기" }).click();
  const days = page.locator(".day-card");
  await expect(days).toHaveCount(4);
  await expect(days.nth(1)).not.toContainText("지브리 파크");
  await expect(days.nth(2)).toContainText("지브리 파크");
});
