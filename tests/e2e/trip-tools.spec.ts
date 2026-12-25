import { expect, test } from "@playwright/test";

test("일정 화면의 여행 도구: 캘린더 파일·준비물 체크·오늘 동선 지도", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.addInitScript(() => {
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-01-10", endDate: "2027-01-13", adults: 2, children: [{ band: "유아", height: null }],
      elders: false, pet: false, main: "관광", subs: [], interests: ["관광"],
      perDay: 2, price: "상관없음", stay: "표준형",
    }));
    localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" }));
  });
  await page.goto("/r/HK");
  const tools = page.getByRole("region", { name: "여행 도구" });
  await expect(tools).toBeVisible();
  const download = page.waitForEvent("download");
  await tools.getByRole("button", { name: "내 캘린더에 넣기" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.ics$/);
  await tools.getByText(/준비물·출발 전 할 일/).click();
  const stroller = tools.getByRole("checkbox", { name: /휴대용 유모차/ });
  await stroller.check();
  await page.reload();
  await page.getByRole("region", { name: "여행 도구" }).getByText(/준비물·출발 전 할 일/).click();
  await expect(page.getByRole("checkbox", { name: /휴대용 유모차/ })).toBeChecked();

  await page.goto("/r/HK/day/3");
  await expect(page.getByRole("link", { name: /구글 지도로 오늘 동선 열기/ })).toHaveAttribute("href", /google\.com\/maps\/dir\/\?api=1/);
  // 종일 테마파크처럼 한 곳만 가는 날은 위치 보기
  await page.goto("/r/HK/day/2");
  await expect(page.getByRole("link", { name: /구글 지도로 오늘 장소 보기/ })).toHaveAttribute("href", /google\.com\/maps\/search\/\?api=1/);
});
