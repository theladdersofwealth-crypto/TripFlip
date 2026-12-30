import {expect,test} from "@playwright/test";
import { DETAIL, openQuickSheet, pickDates, readSessionQuery, submitQuickSheet } from "./helpers";

test("퀵 시트 동행·날짜·테마 → 추천 결과에 반영되고, 결과 필터로 예산을 바꾸면 조건에 저장된다",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("https://**/*",r=>r.abort());
  await page.goto("/");
  const sheet=await openQuickSheet(page);
  await sheet.getByRole("button",{name:"혼자",exact:true}).click();
  await pickDates(page,["2027-05-10","2027-05-15"]);
  await expect(sheet.getByText("5박 6일",{exact:true}).first()).toBeVisible();
  await sheet.getByRole("button",{name:"메인 미식",exact:true}).click();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await submitQuickSheet(page);
  const filters=page.getByRole("region",{name:"실시간 조건 필터"});
  await expect(page.locator(".travel-heading").getByText("5박 6일 · 성인 1명 · 메인 미식",{exact:true})).toBeVisible();
  await expect(filters.getByRole("group",{name:"1인 예산 상한"})).toBeHidden();
  await filters.getByText("필터",{exact:true}).click();
  expect(await readSessionQuery(page)).toMatchObject({adults:1,startDate:"2027-05-10",endDate:"2027-05-15",main:"미식"});
  await filters.getByRole("group",{name:"1인 예산 상한"}).getByRole("button",{name:"~120만원",exact:true}).click();
  await expect(filters.getByText(/1인 120만원 이하/)).toBeVisible();
  await expect.poll(async()=>(await readSessionQuery(page))?.totalBudgetKrw).toBe(1200000);
  expect(await readSessionQuery(page)).toMatchObject({budgetMode:"cap"});
});

for (const width of [390, 1280]) {
  test(`조건 확정 전에 추천 여행지를 열어도 기존 검색과 일정은 그대로 (${width}px)`, async ({ page, baseURL }) => {
    await page.setViewportSize({ width, height: 844 });
    const origin = new URL(baseURL!).origin;
    await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const own = {
      startDate: "2027-05-10", endDate: "2027-05-12", adults: 2, children: [], elders: false,
      pet: false, main: "관광", subs: ["휴양"], perDay: 2, price: "상관없음", stay: "표준형", maxFlightHours: 8,
    };
    const q = { ...own, startDate: "2027-06-01", endDate: "2027-06-06", adults: 3, main: "미식", subs: ["휴양"] };
    const progress = { slide: 1, answered: ["when", "who", "vibe"] };
    await page.addInitScript(({ own, q, progress }) => {
      if (sessionStorage.getItem("qa-seeded")) return;
      sessionStorage.setItem("qa-seeded", "1");
      sessionStorage.setItem("tripflip.flow.question-preview", JSON.stringify({ q, progress }));
      sessionStorage.setItem("tripflip.flow.query", JSON.stringify(own));
      localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" }));
    }, { own, q, progress });

    await page.goto("/results?preview=1");
    const first = page.locator(".rank-card").first();
    const name = await first.locator(".rank-hero-name").innerText();
    if (width === 390) await first.locator(".rank-hero-name").click();
    else await first.getByRole("link", { name: DETAIL }).click();
    await expect(page).toHaveURL(/\/r\/.*preview=1/);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "일정", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".day-card")).toHaveCount(6);
    await expect(page.locator(".board-cell").first()).toBeDisabled();
    await page.getByRole("tab", { name: "예약", exact: true }).click();
    const agoda = new URL((await page.locator('a[data-usage-outbound="hotel"]').filter({ hasText: /^아고다에서/ }).getAttribute("href"))!);
    const hotels = new URL(agoda.searchParams.get("url")!);
    expect(hotels.searchParams.get("checkIn")).toBe(q.startDate);
    expect(hotels.searchParams.get("checkOut")).toBe(q.endDate);
    expect(hotels.searchParams.get("adults")).toBe("3");
    const read = () => page.evaluate(() => ({
      query: JSON.parse(sessionStorage.getItem("tripflip.flow.query")!),
      boards: sessionStorage.getItem("tripflip.flow.boards"),
    }));
    expect(await read()).toEqual({ query: own, boards: null });

    await page.getByRole("link", { name: "추천 목록", exact: true }).click();
    await expect(page).toHaveURL(/\/results\?preview=1/);
    await expect(page.getByText("지금까지 고른 조건의 추천 미리보기", { exact: true })).toBeVisible();
    await first.getByRole("link", { name: DETAIL }).click();
    await expect(page).toHaveURL(/\/r\/.*preview=1/);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "예약", exact: true }).click();
    await page.getByRole("button", { name: "이 조건으로 확정", exact: true }).click();
    await expect(page).toHaveURL(/\/r\/[^?]+\?tab=([^&]+)$/);
    expect((await read()).query).toMatchObject(q);
    await expect(page.getByRole("link", { name: "예약 상태 체크하고 내 여행에 저장" })).toBeVisible();
  });
}

test("다른 탭에 초안이 없으면 기존 일정으로 대체하지 않는다", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" })));
  await page.goto("/r/OS?preview=1");
  await expect(page.getByText(/추천 미리보기를 찾을 수 없어요/)).toBeVisible();
  await expect(page.getByRole("tab", { name: "예약", exact: true })).toHaveCount(0);
});
