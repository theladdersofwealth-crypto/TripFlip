import { expect, test } from "@playwright/test";
import { quickRecommend } from "./helpers";

// 추천 카드 윗배경: 대표 사진이 있으면 사진 + 작은 국기, 없으면 원본 깃발 SVG가 카드 윗부분 안에 잘리지 않고 통째로 들어간다.
for (const width of [320, 390, 1440]) {
  test(`추천 결과 카드 사진·깃발이 카드 안에 제대로 보인다 (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await quickRecommend(page, { dates: ["2027-05-10", "2027-05-15"] });

    const heroes = page.locator(".rank-card .rank-hero");
    await expect.poll(() => heroes.count()).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 3; i++) {
      const hero = heroes.nth(i);
      await hero.scrollIntoViewIfNeeded();
      const photo = hero.locator("img.rank-photo");
      if (await photo.count()) {
        await expect.poll(() => photo.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
        await expect(hero.locator("img.rank-mini-flag")).toHaveAttribute("src", /^\/flags\/[a-z]{2}\.svg$/);
        continue;
      }
      const flag = hero.locator("img.rank-flag");
      await expect(flag).toHaveAttribute("src", /^\/flags\/[a-z]{2}\.svg$/);
      await expect.poll(() => flag.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
      await expect(flag).toHaveCSS("object-fit", "contain");
      await expect(flag).toHaveCSS("object-position", "50% 50%");
      const box = await hero.boundingBox();
      // 그려진 깃발 영역(object-fit: contain)이 카드 윗부분 안에 모두 들어간다
      const drawn = await flag.evaluate((el: HTMLImageElement) => {
        const r = el.getBoundingClientRect();
        const s = Math.min(r.width / el.naturalWidth, r.height / el.naturalHeight);
        const w = el.naturalWidth * s, h = el.naturalHeight * s;
        return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, right: r.left + (r.width + w) / 2, bottom: r.top + (r.height + h) / 2 };
      });
      expect(box).not.toBeNull();
      expect(drawn.left).toBeGreaterThanOrEqual(box!.x - 0.5);
      expect(drawn.top).toBeGreaterThanOrEqual(box!.y - 0.5);
      expect(drawn.right).toBeLessThanOrEqual(box!.x + box!.width + 0.5);
      expect(drawn.bottom).toBeLessThanOrEqual(box!.y + box!.height + 0.5);
      const leftMargin = drawn.left - box!.x;
      const rightMargin = box!.x + box!.width - drawn.right;
      expect(Math.abs(leftMargin - rightMargin)).toBeLessThan(1);
    }
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/flag-cards-${width}.png`, fullPage: false });
  });
}
