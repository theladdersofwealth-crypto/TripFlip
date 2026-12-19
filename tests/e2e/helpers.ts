import { expect, type Page } from "@playwright/test";

/** 달력에서 ISO 날짜 버튼이 보일 때까지 다음 달로 넘긴 뒤 누른다. */
export async function pickDates(page: Page, dates: readonly string[]) {
  for (const d of dates) {
    const day = page.getByRole("button", { name: d, exact: true });
    for (let i = 0; i < 24 && !(await day.isVisible()); i++) await page.getByRole("button", { name: "다음 달", exact: true }).click();
    await day.click();
  }
}

/** 홈의 '3초 퀵 추천' 시트(UX V2, 386cef2). 동행·날짜·메인 테마 한 장에서 바로 /results로 간다. */
export const quickSheet = (page: Page) => page.getByRole("dialog", { name: "딱 3가지만 골라주세요" });

export async function openQuickSheet(page: Page) {
  await page.getByRole("button", { name: "여행지 추천 받기", exact: true }).click();
  await expect(quickSheet(page)).toBeVisible();
  return quickSheet(page);
}

export async function submitQuickSheet(page: Page) {
  await quickSheet(page).getByRole("button", { name: /맞춤 여행지 순위 바로 보기/ }).click();
  await expect(page).toHaveURL(/\/results$/);
}

export async function quickRecommend(page: Page, opts: { dates?: readonly [string, string]; main?: string } = {}) {
  const sheet = await openQuickSheet(page);
  if (opts.dates) await pickDates(page, opts.dates);
  if (opts.main) await sheet.getByRole("button", { name: `메인 ${opts.main}`, exact: true }).click();
  await submitQuickSheet(page);
}

/** 추천 카드의 상세 진입 링크·버튼 이름(RankList detailLabel) */
export const DETAIL = /^일정표 · 매력 먼저 보기/;

export const readSessionQuery = (page: Page) =>
  page.evaluate(() => JSON.parse(sessionStorage.getItem("tripflip.flow.query") ?? "null"));
