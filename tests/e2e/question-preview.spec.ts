import {expect,test} from "@playwright/test";
test("미선택 추천 → 날짜/동행 → 예산·숙소 → 이어서 고르기, 확정 조건 보존",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.route("https://**/*",r=>r.abort());
  await page.goto("/");
  await page.getByRole("button", { name: /^(여행지 추천 받기|조건 이어서 고르기)$/ }).click();
  const next=page.getByRole("button",{name:"다음",exact:true});
  const recommend=page.getByRole("button",{name:"트립플립 추천",exact:true});
  const readCommitted=()=>page.evaluate(()=>localStorage.getItem("tripflip.flow.query"));
  await expect(page.getByRole("button",{name:"이전",exact:true})).toHaveCount(0);
  const initial=await readCommitted();
  await recommend.click();
  await expect(page.getByText("기본 조건으로 추천했어요",{exact:true})).toBeVisible();
  await page.getByText("적용된 기본값 보기",{exact:true}).click();
  await expect(page.getByText(/편도 5시간 이내 희망/)).toBeVisible();
  expect(await readCommitted()).toBe(initial);
  await page.getByRole("link",{name:"조건 이어서 고르기",exact:true}).click();
  await page.getByRole("button",{name:"혼자",exact:true}).click();
  await next.click();
  for(const date of ["2027-05-10","2027-05-15"]){
    const day=page.getByRole("button",{name:date,exact:true});
    for(let i=0;i<24&&!(await day.isVisible());i++)await page.getByRole("button",{name:"다음 달",exact:true}).click();
    await day.click();
  }
  await recommend.click();
  await expect(page.getByText("5박 6일",{exact:true})).toBeVisible();
  await expect(page.getByText("성인 1명",{exact:true})).toBeVisible();
  expect(await readCommitted()).toBe(initial);
  await page.getByRole("link",{name:"조건 이어서 고르기",exact:true}).click();
  await expect(page.getByRole("heading",{name:"언제 떠나요?"})).toBeVisible();
  for(let i=0;i<5;i++)await next.click();
  await page.getByRole("button",{name:"상한 금액",exact:true}).click();
  await page.getByLabel("1인당 여행 예산 만원").fill("300");
  await next.click();
  await page.getByLabel("숙소 선호").selectOption("고급형");
  await recommend.click();
  await expect(page.getByText("1인 300만원 상한",{exact:true})).toBeVisible();
  expect(await readCommitted()).toBe(initial);
  await page.getByRole("link",{name:"조건 이어서 고르기",exact:true}).click();
  await expect(page.getByLabel("숙소 선호")).toHaveValue("고급형");
  await page.getByRole("button",{name:"이전",exact:true}).click();
  await expect(page.getByLabel("1인당 여행 예산 만원")).toHaveValue("300");
  for(let i=0;i<3;i++)await next.click();
  await expect(next).toHaveCount(0);
  await expect(recommend).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await recommend.click();
  await page.getByRole("button",{name:"이 조건으로 확정",exact:true}).click();
  expect(JSON.parse((await readCommitted())??"{}")).toMatchObject({adults:1,startDate:"2027-05-10",endDate:"2027-05-15",stay:"고급형",totalBudgetKrw:3000000,maxFlightHours:5});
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
      localStorage.setItem("tripflip.flow.query", JSON.stringify(own));
      localStorage.setItem("tripflip:auth", JSON.stringify({ token: "synthetic", nick: "QA" }));
    }, { own, q, progress });

    await page.goto("/results?preview=1");
    const first = page.locator(".rank-card").first();
    const name = await first.locator(".rank-hero-name").innerText();
    if (width === 390) await first.locator(".rank-hero-name").click();
    else await first.getByRole("link", { name: /^자세히 보기/ }).click();
    await expect(page).toHaveURL(/\/r\/.*preview=1/);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByRole("tab", { name: "예약", exact: true })).toHaveAttribute("aria-selected", "true");
    const agoda = new URL((await page.locator('a[data-usage-outbound="hotel"]').filter({ hasText: /^아고다에서/ }).getAttribute("href"))!);
    const hotels = new URL(agoda.searchParams.get("url")!);
    expect(hotels.searchParams.get("checkIn")).toBe(q.startDate);
    expect(hotels.searchParams.get("checkOut")).toBe(q.endDate);
    expect(hotels.searchParams.get("adults")).toBe("3");
    const read = () => page.evaluate(() => ({
      query: JSON.parse(localStorage.getItem("tripflip.flow.query")!),
      boards: localStorage.getItem("tripflip.flow.boards"),
    }));
    await page.getByRole("tab", { name: "일정", exact: true }).click();
    await expect(page.locator(".day-card")).toHaveCount(6);
    await expect(page.locator(".board-cell").first()).toBeDisabled();
    expect(await read()).toEqual({ query: own, boards: null });

    await page.getByRole("link", { name: "추천 목록", exact: true }).click();
    await expect(page).toHaveURL(/\/results\?preview=1/);
    await expect(page.getByText("5박 6일", { exact: true })).toBeVisible();
    await first.getByRole("link", { name: /^자세히 보기/ }).click();
    await expect(page).toHaveURL(/\/r\/.*preview=1/);
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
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
