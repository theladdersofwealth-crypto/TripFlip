import { expect, test } from "@playwright/test";
import { quickRecommend } from "./helpers";

// 12/5 로그인 벽 제거(4695de3): 비회원도 전체 추천을 선명하게 보고, 저장을 위한 로그인 안내만 하단에 보인다.
test("비회원도 전체 추천이 선명하게 보이고, 로그인 안내는 저장용으로만 보인다", async ({ page }) => {
  await page.goto("/");
  await quickRecommend(page, { dates: ["2027-05-10", "2027-05-15"] });
  await expect(page.getByRole("dialog", { name: "가입 안내" })).toHaveCount(0);
  await expect(page.locator(".guest-blur")).toHaveCount(0);
  const cards = page.locator(".rank-card");
  await expect.poll(() => cards.count()).toBeGreaterThan(3);
  await expect(cards.locator(".rank-pill").first()).toHaveText(/^🏆 1위 추천/);
  await expect(cards.locator(".rank-pill").nth(3)).toHaveText(/^4위 추천/);
  await expect(page.getByText("○○○○")).toHaveCount(0);
  await expect(cards.first().locator(".rank-brief b")).toContainText(/1인 (예상 경비 (약 [\d,]+만원|미확인)|숙소·식비 약 [\d,]+만원)/);
  const nudge = page.getByText("내 여행으로 저장하고 다른 기기에서도 이어보기", { exact: true });
  await expect(nudge).toBeVisible();
  const firstName = await cards.first().locator(".rank-hero-name").innerText();
  if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/1-비회원.png`, fullPage: true });

  // 로그인 상태가 되면 같은 결과에서 로그인 안내만 사라진다
  await page.evaluate(() => {
    localStorage.setItem("tripflip:auth", JSON.stringify({ uid: "test", nick: "테스트", token: "t" }));
    window.dispatchEvent(new Event("tripflip:auth"));
  });
  await expect(nudge).toHaveCount(0);
  await expect(cards.first().locator(".rank-hero-name")).toHaveText(firstName);
});
