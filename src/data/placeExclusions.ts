import type { PlaceV1 } from "./regionsV1";

/**
 * 추천에서 빼는 장소(2026-12-23 점검).
 * - closed: 근거(공식 발표·보도)로 영구 폐쇄가 확인된 곳
 * - temporary: 공사·사고로 지금 문을 닫은 곳. reopen 날짜가 확인된 곳은 그날부터 다시 후보가 된다.
 *   reopen이 없으면 재개관 날짜 미확인이라 손으로 지울 때까지 뺀다.
 * - area: 찾아가는 명소가 아니라 권역 자체를 덮는 지역·행정구역·산맥·제도 이름.
 *   신사이바시·긴자처럼 실제로 걸어 다니며 구경하는 거리·동네, 당일치기 마을·섬은 넣지 않는다.
 * 폐쇄 여부를 확인하지 못한 곳은 넣지 않는다(미확인은 후보에 남김).
 */
export type PlaceExclusion =
  | { kind: "closed"; basis: string; source: string }
  | { kind: "temporary"; basis: string; source: string; reopen?: string }
  | { kind: "area"; basis: string };

export const PLACE_EXCLUSIONS: Readonly<Record<string, PlaceExclusion>> = {
  // 폐쇄
  "uni-honolulu-x8": { kind: "closed", basis: "하이쿠 계단: 출입 금지 시설, 호놀룰루시가 2024년 4월 철거 착수", source: "https://www8.honolulu.gov/mayor/blog/2024/04/10/city-announces-commencement-of-project-to-remove-the-haiku-stairs/" },
  "tha-phuket-x20": { kind: "closed", basis: "푸켓 동물원: 2022년 영구 폐쇄", source: "https://www.thephuketnews.com/last-tigers-rescued-as-phuket-zoo-closes-for-good-84610.php" },
  "jap-osaka-x19": { kind: "closed", basis: "2025 오사카 엑스포: 2025년 10월 13일 폐막", source: "https://www.expo2025.or.jp/en/" },
  // 임시 휴관
  "fra-paris-1191": { kind: "temporary", basis: "퐁피두 센터: 2025년 9월부터 리노베이션 휴관, 2030년 재개관 예정(날짜 미확인)", source: "https://www.centrepompidou.fr/en/temporary-closure-for-works" },
  "ger-berlin-x11": { kind: "temporary", basis: "페르가몬 박물관: 보수 공사 휴관, 2027년 6월 4일 재개관 발표", source: "https://www.smb.museum/en/whats-new/detail/the-pergamonmuseum-returns-opening-on-june-4th-2027/", reopen: "2027-06-04" },
  "por-lisbon-x10": { kind: "temporary", basis: "글로리아 푸니쿨라: 2025년 9월 사고 후 운행 중단, 2029년 재가동 목표(날짜 미확인)", source: "https://eco.sapo.pt/2026/08/31/carris-vai-lancar-concurso-publico-internacional-para-reconstrucao-do-ascensor-da-gloria-em-2027/" },
  // 지역 이름(권역 자체·행정구역·넓은 산맥·제도)
  "hon-hongkong-x22": { kind: "area", basis: "구룡반도: 홍콩 시가지 절반을 덮는 지역 이름" },
  "hon-hongkong-x26": { kind: "area", basis: "주룽 반도: 구룡반도와 같은 지역 이름" },
  "chi-xian-x13": { kind: "area", basis: "장안: 시안의 옛 이름(도시 전체)" },
  "chi-xian-x14": { kind: "area", basis: "실크로드 창안-톈산 회랑: 3개국에 걸친 세계유산 묶음" },
  "sri-kandy-x22": { kind: "area", basis: "스리랑카섬: 나라 전체" },
  "mau-portlouis-x21": { kind: "area", basis: "마스카렌 제도: 모리셔스를 포함한 제도 전체" },
  "jap-naha-x11": { kind: "area", basis: "난세이 제도: 오키나와 전체를 포함한 제도" },
  "jap-naha-x16": { kind: "area", basis: "슈리: 동네 이름, 명소는 슈리성으로 따로 있음" },
  "phi-cebucity-x13": { kind: "area", basis: "비사야 제도: 필리핀 중부 전체" },
  "ind-ubud-x21": { kind: "area", basis: "기안야르: 우붓을 포함한 군(행정구역)" },
  "ind-yogyakarta-x15": { kind: "area", basis: "마겔랑: 군(행정구역), 명소는 보로부두르로 따로 있음" },
  "jap-kagoshima-x11": { kind: "area", basis: "사쓰마반도: 가고시마시가 있는 반도 전체" },
  "new-christchurch-x9": { kind: "area", basis: "뱅크스 반도: 반도 전체, 명소는 아카로아로 따로 있음" },
  "aus-goldcoast-x22": { kind: "area", basis: "시닉 림: 광역 지역 이름" },
  "tha-phuket-x16": { kind: "area", basis: "므앙푸껫군: 푸껫 시내를 포함한 군(행정구역)" },
  "tha-chiangmai-x13": { kind: "area", basis: "므앙치앙마이군: 치앙마이 시내를 포함한 군(행정구역)" },
  "tha-chiangmai-x18": { kind: "area", basis: "매림군: 군(행정구역)" },
  "tha-chiangmai-x19": { kind: "area", basis: "매왕군: 군(행정구역)" },
  "tha-krabi-x8": { kind: "area", basis: "카오파놈군: 군(행정구역)" },
  "tha-krabi-x18": { kind: "area", basis: "므앙끄라비군: 끄라비 시내를 포함한 군(행정구역)" },
  "tha-huahin-x18": { kind: "area", basis: "쁘란부리군: 군(행정구역)" },
  "tha-chiangrai-x14": { kind: "area", basis: "므앙치앙라이군: 치앙라이 시내를 포함한 군(행정구역)" },
  "jap-matsuyama-x12": { kind: "area", basis: "보요 제도: 제도 전체, 섬은 고고섬으로 따로 있음" },
  "vie-sapa-x9": { kind: "area", basis: "호앙리엔 산맥: 산맥 전체, 명소는 판시판으로 따로 있음" },
  "jap-kagoshima-x14": { kind: "area", basis: "다카쿠마 산맥: 산맥 전체" },
  "jap-takamatsu-x11": { kind: "area", basis: "사누키 산맥: 산맥 전체" },
  "phi-boracay-x10": { kind: "area", basis: "타나그타칸 산맥: 산맥 전체" },
  "phi-boracay-x11": { kind: "area", basis: "두 용 산맥: 산맥 전체" },
  "phi-elnido-x9": { kind: "area", basis: "에스터 산맥: 산맥 전체" },
  "phi-angelescity-x14": { kind: "area", basis: "카부시란 산맥: 산맥 전체" },
  "mon-khatgal-x21": { kind: "area", basis: "우랑 고비 경계 지역: 경계 지역 이름" },
};

/** today는 YYYY-MM-DD. 재개관 날짜가 지난 임시 휴관은 다시 후보로 둔다. */
export function isExcludedPlace(p: Pick<PlaceV1, "id">, today = new Date().toISOString().slice(0, 10)): boolean {
  const ex = PLACE_EXCLUSIONS[p.id];
  if (!ex) return false;
  return !(ex.kind === "temporary" && ex.reopen && today >= ex.reopen);
}
