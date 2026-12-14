// Editorial precedence for reviewed destinations; other regions use researched COURSE_CORE order.
// Incompatible, closed and unplaceable entries are skipped, never forced into travel slots.
export const LANDMARK_ORDER: Readonly<Record<string, readonly string[]>> = {
  "jap-tokyo": ["jap-tokyo-592", "jap-tokyo-594", "jap-tokyo-597", "jap-tokyo-595", "jap-tokyo-596", "jap-tokyo-598"],
  HK: ["hk-disney", "hk-peak", "hk-starferry", "hk-tst"],
  // Northeast-coast private car day route: https://www.klook.com/en-US/activity/9909-popular-sightseeing-charter-tour-taipei/
  "tai-taipei": ["tai-taipei-844", "tai-taipei-yehliu-shifen-jinguashi-jiufen", "tai-taipei-846", "tai-taipei-850", "tai-taipei-854"],
  "chi-shanghai": ["chi-shanghai-704", "chi-shanghai-697", "chi-shanghai-699", "chi-shanghai-698"],
};

// Verified signature trips; prepend without discarding each region's existing editorial candidates.
export const SIGNATURE_FIRST: Readonly<Record<string, readonly string[]>> = {
  "jap-nagoya": ["jap-nagoya-3", "jap-nagoya-7", "jap-nagoya-1"],
  "vie-hanoi": ["vie-hanoi-685", "vie-hanoi-675", "vie-hanoi-676"],
  "chi-beijing": ["chi-beijing-708", "chi-beijing-709", "chi-beijing-712"],
  "uni-losangeles": ["uni-losangeles-762"],
  "phi-tagbilaran": ["phi-tagbilaran-176"],
  "phi-elnido": ["phi-elnido-tour-a"],
  "phi-coron": ["phi-coron-lagoons-tour"],
  "aus-goldcoast": ["aus-goldcoast-269", "aus-goldcoast-268"],
  "mon-khatgal": ["mon-khatgal-340"],
  "fij-nadi": ["fij-nadi-1165"],
  "can-banff": ["can-banff-lake-connector", "can-banff-342"],
};

// Retain saved IDs and optional selection; don't fill a short base-city stay with remote side trips.
export const MANUAL_EXCURSIONS = new Set([
  "ita-palermo-469", "ita-palermo-470", "ita-palermo-x8", "ita-palermo-x9", "ita-palermo-x12",
  "ita-palermo-x13", "ita-palermo-tc1", "ita-palermo-tc2",
  "ken-nairobi-tc2", "phi-elnido-184", "phi-elnido-185",
]);

// Boat-only constituent stops stay discoverable, but must not become independent automatic visits.
export const ROUTE_ONLY_STOPS = new Set([
  "phi-elnido-181", "phi-elnido-182", "phi-elnido-x17", "phi-elnido-x15", "phi-elnido-x7",
  "phi-elnido-x8", "phi-elnido-x10", "phi-elnido-x11", "phi-elnido-x12", "phi-elnido-x13",
  "phi-elnido-x14", "phi-elnido-x16", "phi-elnido-x18", "phi-elnido-x19", "phi-coron-1", "phi-coron-2", "phi-coron-3",
]);

export const VISIT_NOTES: Readonly<Record<string, string>> = {
  "jap-nagoya-3": "사전 예매 필수 · 화요일 정기 휴원(공휴일 등 예외), 공식 달력 확인",
  "vie-hanoi-685": "하노이 왕복 이동 포함 · 탑승 시간과 출항 확인",
  "chi-beijing-708": "팔달령 또는 모전욕 한 구간만 선택",
  "phi-tagbilaran-176": "출항·어린이 승선 조건 확인 · 버진 아일랜드는 별도 확인",
  "phi-elnido-tour-a": "출항·라군 예약·어린이 승선 조건 확인",
  "phi-coron-lagoons-tour": "세 명소가 포함된 상품인지 확인 · 출항·계단·어린이 승선 조건 확인",
  "can-banff-lake-connector": "개통일·셔틀 사전 예약 확인 · 모레인 호수 일반 차량 진입 불가",
  "fij-nadi-1165": "출항 항구와 왕복 운항을 확인하고 섬 한 곳만 선택",
  "mon-khatgal-340": "하트갈·홉스골 호숫가 숙박 기준 · 울란바토르 당일 왕복 아님",
};
