import { expect, test } from "@playwright/test";

test("홍콩 야경 후보는 실제 일정판의 오픈된 오전·오후 칸에 나타나지 않는다", async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem("tripflip:auth", JSON.stringify({ token: "e2e", nick: "e2e" }));
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2026-12-16", endDate: "2026-12-25", adults: 2, children: [],
      elders: false, pet: false, main: "관광", subs: [], perDay: 3, price: "상관없음", stay: "표준형",
    }));
  });
  await page.goto("/r/HK");
  await expect(page.locator("#day-6")).toBeVisible();
  await expect(page.locator(".day-card .slot-sight").getByText("국제상업센터", { exact: true })).toHaveCount(0);
  const day = page.locator("#day-6");
  await day.locator(".slot-sight").first().click();
  const picker = page.getByRole("dialog", { name: "6일차 오전 바꾸기" });
  await picker.getByRole("textbox", { name: "후보 이름 또는 태그 검색" }).fill("국제상업센터");
  await expect(picker.getByText("조건에 맞는 후보가 없어요")).toBeVisible();
});

test("작은 모바일에서도 홈 설명과 바로가기 세 개를 한 줄에 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.route("https://**/*", (route) => route.abort());
  await page.goto("/");
  const how = page.getByRole("region", { name: "이렇게 추천해요" });
  await expect(how.locator(".home-how-icon")).toHaveCount(3);
  const rects = await how.locator(".home-how-icon").evaluateAll((items) => items.map((el) => el.getBoundingClientRect().top));
  expect(new Set(rects).size).toBe(1);
  const links = page.getByRole("navigation", { name: "바로가기" });
  await expect(links.getByRole("link")).toHaveText(["여행지 둘러보기", "내 여행", "이용 안내"]);
  const linkTops = await links.getByRole("link").evaluateAll(items => items.map(el => el.getBoundingClientRect().top));
  expect(new Set(linkTops).size).toBe(1);
  await expect(links).not.toContainText("계정 전용");
  await expect(page.getByRole("navigation", { name: "주요 메뉴" }).getByRole("link", { name: "안내", exact: true })).toBeVisible();
});

test("추천 카드에는 여행 날짜 환산 기후와 랜드마크가 각각 한 줄로 나온다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("https://**/*", (route) => route.abort());
  await page.addInitScript(() => {
    const q = {
      startDate: "2027-05-29", endDate: "2027-06-05", adults: 2, children: [],
      elders: false, pet: false, main: "관광", subs: [], perDay: 2, price: "상관없음", stay: "표준형",
    };
    sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({ q, progress: { slide: 1, answered: ["when", "who"] } }));
  });
  await page.goto("/results?preview=1");
  const card = page.locator(".rank-card:not(.guest-blur .rank-card)").first();
  const lines = card.locator(".rank-summary > span");
  await expect(lines).toHaveCount(2);
  await expect(lines.first()).toHaveText(/^5년 평균 -?\d+℃ · 강수 약 \d+mm$/);
  await expect(card.locator(".reason-list")).toHaveCount(0);
  const heights = await lines.evaluateAll(nodes => nodes.map(el => [el.clientHeight, Number.parseFloat(getComputedStyle(el).lineHeight)]));
  expect(heights.every(([height, line]) => height <= Math.ceil(line))).toBe(true);
});
