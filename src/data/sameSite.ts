/**
 * 같은 장소를 이름만 달리해 두 번 가지 않게 묶는 목록(2026-12-25 점검).
 * 좌표가 150m 안인 관광지는 planner가 자동으로 같은 곳으로 본다(sameSiteIds).
 * 여기에는 150m를 넘지만 사실상 한 번에 보는 곳만 손으로 적는다.
 * 예: 천안문과 톈안먼 광장(약 310m), 앙코르 톰과 바욘 사원.
 */
export const SAME_SITE_GROUPS: readonly (readonly string[])[] = [
  ["chi-beijing-x16", "chi-beijing-710"], // 천안문 · 톈안먼 광장
  ["jap-hiroshima-22", "jap-hiroshima-x11", "jap-hiroshima-tc1"], // 원폭 돔·평화기념공원 · 원폭의 아이의 동상 · 평화기념자료관
  ["cam-siemreap-1058", "cam-siemreap-x14"], // 앙코르 톰·바욘 · 앙코르 톰
  ["tur-pamukkale-305", "tur-pamukkale-x9"], // 히에라폴리스 · 플루토니온(히에라폴리스 안)
  ["fra-paris-x4", "fra-paris-x7"], // 뤽상부르 공원·궁전 · 뤽상부르 정원
  ["phi-angelescity-188", "phi-angelescity-x10"], // 피나투보 화산 · 1991년 분화(같은 산)
  ["chi-zhangjiajie-726", "chi-zhangjiajie-x15"], // 천문산 · 천문동(천문산 안)
  ["chi-shanghai-700", "chi-shanghai-x17"], // 상하이 타워 · 상하이 세계금융센터(213m, 둘 다 전망대)
  ["nt-vinwonders", "vie-nhatrang-x15", "vie-nhatrang-x16"], // 빈원더스 · 혼쩨섬(빈원더스가 있는 섬) · 빈펄 케이블카(빈원더스 가는 길)
];
