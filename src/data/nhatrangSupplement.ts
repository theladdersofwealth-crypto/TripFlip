// 나트랑: 형님이 직접 조사한 방문지 62곳(/mnt/project-files/tripflip-data/nhatrang-handoff/visit_places_full.csv) 중 앱에 없던 곳(2026-12-26).
// 등급·시간대·아이 적합은 형님 자료(family_grade_current·time_slot·child_fit_1_5) 그대로, 체류 분은 형님 자료에 없어 유형별 기본값.
// 좌표: Overture Maps places 2026-12-16.0 이름 대조(출처 docs.overturemaps.org/attribution). 대조가 안 된 곳은 좌표 미확인으로 둔다.
import type { PlaceV1 } from "@/data/regionsV1";
import type { Slot } from "@/data/placeAttrs";

const SRC = "형님 나트랑 직접 조사 자료(2026-11)";
const row = (id: string, name: string, en: string, concepts: PlaceV1["concepts"], tags: string[], grade: PlaceV1["grade"], at: [number, number] | null, note: string): PlaceV1 => ({
  id, region: "NT", name, en, concepts, tags, travel: "거점에서 직선거리 기준", penalty: 0, grade,
  note: `${note} · ${SRC}`, ...(at ? { lat: at[0], lon: at[1] } : {}),
});

export const NHATRANG_SUPPLEMENT: PlaceV1[] = [
  row("nt-monkey-orchid", "원숭이섬·오키드섬(호아란) 투어", "Monkey Island & Hoa Lan Island", ["관광", "액티비티"], ["체험", "해변·섬"], "C", [12.3605, 109.2123], "롱푸 선착장 출발 · 점심시간·배편 재확인"),
  row("nt-vinpearl-harbour", "빈펄 하버", "Vinpearl Harbour Nha Trang", ["관광", "쇼핑"], ["핫플", "야경·야시장"], "A", [12.2143, 109.2397], "저녁 코스로 활용"),
  row("nt-aquafield", "아쿠아필드 나트랑", "Aquafield Nha Trang", ["휴양"], ["마사지·스파"], "A", [12.2411, 109.1881], "실내 찜질·스파, 비 오는 날 대안"),
  row("nt-lottemart", "롯데마트 나트랑 본점(에코키즈 팜)", "LOTTE Mart Nha Trang", ["쇼핑"], ["쇼핑몰·아웃렛"], "A", [12.2517, 109.1769], "대형마트·실내 키즈 체험"),
  row("nt-galina", "갈리나 머드배스", "Galina Mud Bath & Spa", ["휴양"], ["마사지·스파", "온천"], "A", [12.2376, 109.1953], "시내 머드배스"),
  row("nt-anamarina", "아나 마리나", "Ana Marina Nha Trang", ["관광"], ["명소", "사진촬영"], "A", [12.2952, 109.2219], "마리나 산책·카페"),
  row("nt-champa", "참파 아일랜드", "Champa Island Nha Trang", ["관광", "휴양"], ["핫플", "사진촬영"], "A", [12.264, 109.1919], "강변 복합 공간, 식사와 묶기 쉬움"),
  row("nt-dotheatre", "도 시어터(라이프 퍼핏 공연)", "Do Theatre Nha Trang", ["관광"], ["체험", "역사·문화"], "C", [12.3006, 109.2374], "공연 일정 재확인"),
  row("nt-truongson", "쯔엉선 공예마을", "Truong Son Craft Village", ["관광", "액티비티"], ["체험", "역사·문화"], "A", [12.2143, 109.2008], "아이 체험 운영 재확인"),
  row("nt-tringuyen", "혼미에우 쩌이응우옌 수족관·어촌", "Tri Nguyen Aquarium, Hon Mieu", ["관광"], ["체험", "해변·섬"], "B", [12.1951, 109.2257], "배로 이동"),
  row("nt-galinalake", "갈리나 레이크뷰(껜하 호수)", "Galina Lake View", ["관광", "휴양"], ["자연경관", "사진촬영"], "B", [12.1881, 109.1566], "운영시간 재확인"),
  row("nt-kongforest", "콩 포레스트 어드벤처", "Kong Forest Nha Trang", ["액티비티"], ["체험", "자연경관"], "C", [12.206, 109.0628], "어린아이 적합도 낮음"),
  row("nt-skylight", "스카이라이트 루프톱", "Skylight Nha Trang", ["휴양"], ["야경·야시장", "핫플"], "C", [12.2434, 109.1961], "루프톱 바"),
  row("nt-sheepfarm", "수오이띠엔 양떼목장", "Suoi Tien Sheep Farm", ["관광"], ["체험", "자연경관"], "B", null, "실제 운영 재확인"),
];

/** [시간대, 체류 분(유형별 기본값), 아이 적합(형님 자료 child_fit 5·4=상, 3=중, 1·2=하)] */
export const NHATRANG_SUPPLEMENT_ATTRS: Record<string, [Slot, number, "상" | "중" | "하"]> = {
  "nt-monkey-orchid": ["종일", 360, "상"],
  "nt-vinpearl-harbour": ["저녁", 120, "상"],
  "nt-aquafield": ["오후", 150, "중"],
  "nt-lottemart": ["아무때나", 90, "상"],
  "nt-galina": ["오후", 120, "중"],
  "nt-anamarina": ["아무때나", 60, "중"],
  "nt-champa": ["오후", 90, "중"],
  "nt-dotheatre": ["저녁", 90, "상"],
  "nt-truongson": ["오전", 90, "상"],
  "nt-tringuyen": ["오전", 150, "중"],
  "nt-galinalake": ["오전", 120, "중"],
  "nt-kongforest": ["종일", 300, "하"],
  "nt-skylight": ["저녁", 90, "하"],
  "nt-sheepfarm": ["오전", 120, "상"],
};
