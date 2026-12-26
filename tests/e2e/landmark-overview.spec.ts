import { expect, test } from "@playwright/test";

test("도쿄 일정 첫 화면은 일정에 없는 대표 명소까지 보여준다", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-05-10", endDate: "2027-05-13", adults: 2, children: [], elders: false,
      pet: false, main: "관광", subs: ["휴양"], perDay: 2, price: "상관없음", stay: "표준형", maxFlightHours: 8,
    }));
  });
  await page.route("https://**/*", (route) => route.abort());
  await page.goto("/r/jap-tokyo");
  // 12/25: 가입 안내는 일정 화면에 들어오자마자 띄우지 않는다(저장을 누를 때만).
  await expect(page.getByRole("region", { name: "대표 명소", exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const header = page.getByRole("region", { name: "대표 명소", exact: true });
  // 12/23 결정: 아이·10대 없이 액티비티를 안 고른 어른 일행에는 종일 놀이공원을 자동 배치하지 않는다(미포함 목록에 보임).
  await expect(header.getByRole("list", { name: "일정에 포함", exact: true }).getByText("도쿄 타워")).toBeVisible();
  const remaining = header.getByRole("list", { name: "이번 일정에 미포함" });
  await expect(remaining.getByText("도쿄 디즈니랜드")).toBeVisible();
  await expect(remaining.getByText("도쿄 디즈니씨")).toBeVisible();
  // 12/26: 하루를 시간으로 채우면서 스카이트리는 일정에 들어갈 수 있다. 대표 명소 목록에는 늘 보인다.
  await expect(header.getByText("도쿄 스카이트리")).toBeVisible();
  await expect(header.getByText("시부야 스크램블 교차로")).toBeVisible();
  await header.getByRole("button", { name: "전체 관광지 보기" }).click();
  await expect(page.getByRole("region", { name: "대표 명소", exact: true })).toHaveCount(0);
  await expect(page.getByText("도쿄 디즈니랜드", { exact: true }).first()).toBeVisible();
});

test("타이베이 대표 명소에 타이베이 101과 단수이가 모두 표시된다", async ({ page }) => {
  await page.route("https://**/*", (route) => route.abort());
  await page.goto("/r/tai-taipei");
  const header = page.getByRole("region", { name: "대표 명소", exact: true });
  await expect(header.getByRole("list", { name: "일정에 포함", exact: true }).getByText("타이베이 101")).toBeVisible();
  await expect(header.getByRole("list", { name: "이번 일정에 미포함", exact: true }).getByText("단수이")).toBeVisible();
  const dayCards = page.locator(".day-card");
  await expect(dayCards.filter({ hasText: "예스진지 택시투어: 예류 → 스펀 → 진과스 → 지우펀" })).toHaveCount(1);
  // 시장이 관광·식사로 반복되지 않는다(최대 1번).
  expect(await dayCards.getByText("스린 야시장", { exact: true }).count()).toBeLessThanOrEqual(1);
});
