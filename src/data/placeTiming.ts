// 장소별 "가야 하는 시간대" 보정(2026-12-26 전 권역 점검).
// PLACE_ATTRS의 시간대는 GPT·제미나이 추정값이라, 밤에 봐야 하는 곳이 "아무때나"로, 낮에만 여는 경기장·박물관이 "저녁"으로 들어간 경우가 있었다.
// 기준과 목록은 docs/place-timing.md. 여기 값이 PLACE_ATTRS의 시간대보다 우선한다(체류·아이 적합 값은 그대로).
import { PLACE_ATTRS, type Slot } from "@/data/placeAttrs";

/** 밤(저녁 식사 뒤)에만 의미가 있는 곳: 야경 페리·나이트 쇼·오로라·별 관측·반딧불·일몰 명소 */
export const NIGHT_ONLY_IDS: ReadonlySet<string> = new Set([
  "hk-starferry", // 홍콩 스타페리: 빅토리아 하버 야경
  "jor-petra-7", // 페트라 바이 나이트
  "uni-bigisland-3", // 만타 레이 야간 스노클링
  "nor-tromso-1", "nor-lofoten-10", "can-yellowknife-1", // 오로라
  "mon-gobi-7", "chi-atacama-6", "nam-sossusvlei-6", "new-tekapo-3", // 별 관측
  "aus-uluru-3", // 필드 오브 라이트(조명 설치 작품)
  "pue-sanjuan-5", // 생물발광 만(야간 카약)
  "mal-kotakinabalu-946", // 클리아스 반딧불 투어
  "ind-kochi-8", "chi-jiuzhaigou-10", // 저녁 공연
  "ire-dublin-3", // 템플 바(펍 거리)
  "gre-fira-542", "gre-meteora-7", "gre-zakynthos-8", "uni-sandiego-15", // 일몰 명소
  "phi-boracay-x14", "vie-halong-x15", // 선셋 세일링·크루즈
]);

/** 일출·이른 아침에만 의미가 있는 곳: 열기구·일출 전망대·탁발·아침시장·수상시장 */
export const DAWN_ONLY_IDS: ReadonlySet<string> = new Set([
  "tur-greme-289", "tan-arusha-9", "lao-vangvieng-tc1", "mor-marrakech-tc4", "egy-luxor-tc1", "ken-nairobi-tc3", // 열기구
  "aus-uluru-4", "egy-sharm-6", "ind-malang-2", "vie-muine-x10", // 일출
  "lao-luangprabang-x13", // 탁발
  "jap-takayama-3", "jap-hakodate-4", // 아침시장
  "tha-bangkok-790", "tha-kanchanaburi-9", // 담넌사두악 수상시장(오전 장)
]);

/** 낮에 가는 곳인데 "저녁"으로 들어가 있던 곳(경기장 투어·박물관·와이너리·폭포 등) */
const DAYTIME_FIX: Record<string, Slot> = {
  "uni-liverpool-482": "오전", "uni-liverpool-487": "오전", // 안필드·올드 트래퍼드 투어
  "aus-perth-x19": "오후", "aus-sydney-x22": "오후", "aus-melbourne-x17": "오후", "aus-melbourne-x22": "오후",
  "sou-johannesburg-x22": "오후", "jap-fukuoka-x13": "오후", "jap-sapporo-x18": "오후", "jap-naha-x20": "오후", "jap-hiroshima-x10": "오후",
  "chi-shanghai-705": "오전", // 대한민국 임시정부 청사(낮 운영)
  "chi-qingdao-718": "오후", // 칭다오 맥주 박물관
  "aus-perth-288": "오후", "sou-capetown-1132": "오후", "sou-capetown-x16": "오후", // 와이너리 시음
  "mex-mexicocity-x8": "오전", // 루이스 바라간 하우스(예약 투어)
  "aus-cairns-x8": "오전", // 바론 폭포
  "jap-osaka-x36": "오전", // 야마자키 증류소 견학
  "spa-seville-tc1": "오후", // 플라멩코 박물관
  "uni-abudhabi-x18": "오후", // 헤리티지 빌리지
};

/** 장소의 시간대: 보정값 → PLACE_ATTRS 추정값 순서 */
export function placeSlot(id: string): Slot | undefined {
  if (NIGHT_ONLY_IDS.has(id)) return "저녁";
  if (DAWN_ONLY_IDS.has(id)) return "오전";
  return DAYTIME_FIX[id] ?? PLACE_ATTRS[id]?.[0];
}

export const isDawnOnly = (id: string) => DAWN_ONLY_IDS.has(id);
