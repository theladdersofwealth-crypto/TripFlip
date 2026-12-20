import { test, expect } from "@playwright/test";

test("내 여행에서 충돌 수정본과 원본을 구분하고 계정 저장 시각을 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const uid = "aaaaaaaaaaaaaaaa";
  const original = {
    id: "first", regionId: "jap-tokyo", regionName: "도쿄",
    query: { startDate: "2027-04-01", endDate: "2027-04-04", adults: 2, children: [],
      main: "관광", subs: [], perDay: 2, price: "상관없음", stay: "표준형" },
    display: 75, booked: { flight: false, hotel: false },
    createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-02T00:00:00.000Z", syncRevision: 2,
  };
  const savedAt = "2026-12-20T07:45:00.000Z";
  const plans = [original, { ...original, id: "legacy", updatedAt: "" }];
  await page.route("https://**/*", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/me") return route.fulfill({ json: { ok: true, uid, nick: "QA" } });
    if (path !== "/plans") return route.abort();
    const { put } = route.request().postDataJSON();
    if (put.length) {
      expect(put[0].copyOf).toBe(original.id);
      plans.push({ ...put[0], updatedAt: savedAt, syncRevision: 1 });
    }
    return route.fulfill({ json: { ok: true, uid, plans, saved: put.map((p: { id: string }) => p.id) } });
  });
  await page.addInitScript(({ uid, original }) => {
    if (localStorage.getItem("tripflip:auth")) return;
    localStorage.setItem("tripflip:auth", JSON.stringify({ uid, token: "qa", nick: "QA" }));
    localStorage.setItem(`tripflip.acct.${uid}.pending`, JSON.stringify({
      puts: { first: { plan: { ...original, syncRevision: 1 }, state: "failed", conflict: true } }, dels: {},
    }));
  }, { uid, original });
  await page.goto("/my-trips");
  await expect(page.getByText("이 기기의 수정본", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "수정본을 새 여행으로 저장" }).click();
  const copy = page.getByRole("link", { name: /도쿄 수정본/ });
  await expect(copy.locator("time")).toHaveAttribute("datetime", savedAt);
  await page.reload();
  await expect(copy).toContainText("마지막 수정");
  await expect(page.getByRole("link", { name: /도쿄 원본/ }).locator("time")).toHaveAttribute("datetime", original.updatedAt);
  await expect(page.locator('a[href$="plan=legacy"]')).toContainText("최초 저장");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
