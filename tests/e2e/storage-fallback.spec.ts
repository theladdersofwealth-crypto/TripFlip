import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("예약 화면에서 기기 저장이 실패해도 같은 계획을 JSON으로 보관한다", async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem("tripflip:auth", JSON.stringify({ uid: "0123456789abcdef", token: "e2e", nick: "e2e" }));
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-05-13", endDate: "2027-05-17", adults: 2,
      children: [], elders: false, pet: false, main: "관광", subs: [],
      perDay: 2, price: "상관없음", stay: "표준형",
    }));
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === "tripflip.acct.0123456789abcdef.pending") {
        throw new DOMException("Test storage full", "QuotaExceededError");
      }
      return set.call(this, key, value);
    };
  });
  await page.goto("/book/NT");
  const downloadButton = page.getByRole("button", { name: "계획 파일 내려받기 (JSON)" });
  await expect(downloadButton).toHaveCount(0);
  await page.getByRole("button", { name: "일정과 함께 내 여행에 저장" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("이 브라우저에 저장하지 못했어요");
  const event = page.waitForEvent("download");
  await downloadButton.click();
  const download = await event;
  expect(download.suggestedFilename()).toBe("TripFlip-NT-2027-05-13.json");
  const backup = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(backup).toMatchObject({
    format: "tripflip-plan", version: 2,
    plan: { regionId: "NT", query: { startDate: "2027-05-13", endDate: "2027-05-17", adults: 2 } },
  });
  expect(await page.evaluate(() => localStorage.getItem("tripflip.acct.0123456789abcdef.pending"))).toBeNull();
});
