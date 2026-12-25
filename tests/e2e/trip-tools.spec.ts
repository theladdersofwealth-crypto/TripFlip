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

test("더 싼 출발일 안내·비 오면 바꾸기·N빵 정산", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const now = new Date().toISOString();
  const summary = {
    v: 2, updatedAt: now, windowDays: 14, days: { flight: 1, hotel: 1 }, counts: { flightSnapshots: 1, hotelBatches: 1 }, flightMode: "nonstop",
    flights: { NHA: { "2027-05": [350000, 30] } }, hotels: {},
    flightDates: { NHA: { "2027-05-10/2027-05-14": [250000, 6] } },
  };
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.pathname === "/summary") return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: summary });
    return route.abort();
  });
  await page.addInitScript(() => {
    sessionStorage.setItem("tripflip.flow.query", JSON.stringify({
      startDate: "2027-05-13", endDate: "2027-05-17", adults: 2, children: [],
      elders: false, pet: false, main: "관광", subs: [], interests: ["관광"],
      perDay: 2, price: "상관없음", stay: "표준형",
    }));
    localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" }));
  });
  await page.goto("/r/NT");
  const cheaper = page.getByLabel("더 싼 출발일");
  await expect(cheaper).toContainText("5/10");
  await expect(cheaper).toContainText("약 25만원");

  await page.getByRole("button", { name: "2일차 비 오면 실내 위주로" }).click();
  await expect(page.getByRole("button", { name: "2일차 맑은 날 일정으로" })).toBeVisible();

  const tools = page.getByRole("region", { name: "여행 도구" });
  await tools.getByText(/여행 가계부/).click();
  await tools.getByLabel("지출 항목").fill("저녁");
  await tools.getByLabel("지출 금액").fill("80000");
  await tools.getByRole("button", { name: "추가", exact: true }).click();
  await expect(tools.getByText("동행1 → 나")).toBeVisible();
  await expect(tools.getByText("40,000원", { exact: true })).toBeVisible();
});
