import type { PlaceV1 } from "./regionsV1";

/**
 * 추천에서 빼는 장소(2026-12-23 점검).
 * - closed: 근거(공식 발표·보도)로 영구 폐쇄가 확인된 곳
 * - temporary: 공사·사고로 지금 문을 닫은 곳. reopen 날짜가 확인된 곳은 그날부터 다시 후보가 된다.
 *   reopen이 없으면 재개관 날짜 미확인이라 손으로 지울 때까지 뺀다.
 * - area: 찾아가는 명소가 아니라 권역 자체를 덮는 지역·행정구역·산맥·제도 이름.
 *   신사이바시·긴자처럼 실제로 걸어 다니며 구경하는 거리·동네, 당일치기 마을·섬은 넣지 않는다.
 * - duplicate: 같은 곳이 다른 ID로 두 번 들어간 경우. 좌표가 있는 쪽을 남긴다.
 * - notSight: 내부 관람이 안 되는 건물, 숙소, 하루 축제처럼 일정에 넣을 명소가 아닌 곳(2026-12-23 내용 점검).
 * 폐쇄 여부를 확인하지 못한 곳은 넣지 않는다(미확인은 후보에 남김).
 */
export type PlaceExclusion =
  | { kind: "closed"; basis: string; source: string }
  | { kind: "temporary"; basis: string; source: string; reopen?: string }
  | { kind: "area"; basis: string }
  | { kind: "duplicate"; basis: string }
  | { kind: "notSight"; basis: string };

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
  // 같은 곳 중복(남기는 쪽 ID를 basis에 적음)
  "hon-hongkong-877": { kind: "duplicate", basis: "만모 사원: 만모사원(hk-manmo)와 같은 곳" },
  "vie-phuquoc-665": { kind: "duplicate", basis: "혼텀 케이블카(선월드): 혼텀 케이블카·선월드(pq-hontom)와 같은 곳" },
  "vie-phuquoc-x34": { kind: "duplicate", basis: "호꾸옥 사원: 호국사(쭈어 호꾸옥)(PQ-tc1)와 같은 곳" },
  "jap-hiroshima-x19": { kind: "duplicate", basis: "마쓰다 박물관: 마쓰다 뮤지엄(jap-hiroshima-tc4)와 같은 곳" },
  "vie-halong-x14": { kind: "duplicate", basis: "란하 베이: 란하 베이(vie-halong-68)와 같은 곳" },
  "chi-guilin-x8": { kind: "duplicate", basis: "계수탑: 일월쌍탑(chi-guilin-tc3)와 같은 곳" },
  "chi-kunming-x13": { kind: "duplicate", basis: "월드 호티-에포 가든: 1999 세계 원예 박람회장(chi-kunming-x21)와 같은 곳" },
  "uni-sanfrancisco-x12": { kind: "duplicate", basis: "익스플로라토리움: 엑스플로라토리움(uni-sanfrancisco-tc1)와 같은 곳" },
  "tha-chiangrai-x19": { kind: "duplicate", basis: "치앙라이 황금시계탑: 치앙라이 시계탑(tha-chiangrai-tc2)와 같은 곳" },
  "tha-chiangrai-x20": { kind: "duplicate", basis: "추이퐁 차 농장: 추이퐁 차밭(tha-chiangrai-tc4)와 같은 곳" },
  "ind-mataram-x9": { kind: "duplicate", basis: "셍기기 비치: 셍기기 비치(ind-mataram-214)와 같은 곳" },
  "ind-mataram-x21": { kind: "duplicate", basis: "수카라라 전통마을: 수카라라 전통 직조 마을(ind-mataram-tc3)와 같은 곳" },
  "ind-jakarta-x19": { kind: "duplicate", basis: "글로독 차이나타운: 글로독 차이나타운(ind-jakarta-tc3)와 같은 곳" },
  "ind-batam-x20": { kind: "duplicate", basis: "농사 비치: 농사 해변(ind-batam-tc3)와 같은 곳" },
  "aus-goldcoast-x21": { kind: "duplicate", basis: "리옫: 드림월드(aus-goldcoast-tc3)와 같은 곳" },
  "tur-greme-x21": { kind: "duplicate", basis: "데브렌트 밸리: 데브렌트(상상) 계곡(tur-greme-tc2)와 같은 곳" },
  "tur-antalya-x22": { kind: "duplicate", basis: "안탈리아 수족관: 안탈리아 아쿠아리움(tur-antalya-tc3)와 같은 곳" },
  "slo-bled-x12": { kind: "duplicate", basis: "페리치니크 폭포: 페리치니크 폭포(slo-bled-x9)와 같은 곳" },
  "fra-strasbourg-x13": { kind: "duplicate", basis: "케이세르베르그: 카이저스베르크(fra-strasbourg-tc2)와 같은 곳" },
  "ita-palermo-x14": { kind: "duplicate", basis: "빌라 로마나 델 카살레: 피아차 아르메리나(카살레 빌라)(ita-palermo-tc3)와 같은 곳" },
  "uni-edinburgh-x11": { kind: "duplicate", basis: "그레이프라이어스 키르크야드: 그레이프라이어스 커크야드(uni-edinburgh-tc2)와 같은 곳" },
  "swi-geneva-x12": { kind: "duplicate", basis: "브베(찰리 채플린 월드): 브베 찰리 채플린 월드(swi-geneva-tc3)와 같은 곳" },
  "lao-vangvieng-x22": { kind: "duplicate", basis: "탐짱 동굴: 탐짱 동굴(lao-vangvieng-516)와 같은 곳" },
  "uni-honolulu-x11": { kind: "duplicate", basis: "할로나 블로홀: 할로나 블로우홀(uni-honolulu-tc2)와 같은 곳" },
  "sin-singapore-x22": { kind: "duplicate", basis: "아키케 박물관: 아트사이언스 뮤지엄(sin-singapore-tc3)와 같은 곳" },
  "mac-macau-903": { kind: "duplicate", basis: "몬테 요새: 몬테 요새(mac-macau-x16)와 같은 곳" },
  "mal-kotakinabalu-943": { kind: "duplicate", basis: "툰구 압둘 라만 해양공원: 사피섬·마누칸섬(mal-kotakinabalu-tc1)와 같은 곳" },
  "can-vancouver-x10": { kind: "duplicate", basis: "키칠라노 비치: 키칠라노 비치(can-vancouver-x12)와 같은 곳" },
  "can-vancouver-x11": { kind: "duplicate", basis: "밴두슨 식물원: 반두센 식물원(can-vancouver-tc3)와 같은 곳" },
  "slo-ljubljana-x11": { kind: "duplicate", basis: "네보티치니크 전망대: 네보티치니크 전망대(slo-ljubljana-tc3)와 같은 곳" },
  "fin-helsinki-x12": { kind: "duplicate", basis: "캄피 예배당: 캄피 침묵의 예배당(fin-helsinki-tc3)와 같은 곳" },
  "sri-colombo-x21": { kind: "duplicate", basis: "콜롬보 국립박물관: 콜롬보 국립박물관(sri-colombo-x13)와 같은 곳" },
  "cos-sanjos-x14": { kind: "duplicate", basis: "도카 에스테이트 커피 농장: 도카 커피 농장(cos-sanjos-tc1)와 같은 곳" },
  "fij-nadi-x20": { kind: "duplicate", basis: "쿠라 에코 파크: 쿨라 와일드 어드벤처 파크(fij-nadi-tc2)와 같은 곳" },
  "fij-nadi-x19": { kind: "duplicate", basis: "시카토카 모래언덕 국립공원: 시가토카 모래언덕 국립공원(fij-nadi-tc1)와 같은 곳" },
  "pal-koror-x19": { kind: "duplicate", basis: "에피슨 박물관: 엣피슨 박물관(pal-koror-tc1)와 같은 곳" },
  "swi-interlaken-x11": { kind: "duplicate", basis: "쉬니게 플라테: 시니게 플라테(swi-interlaken-tc3)와 같은 곳" },
  "swi-zurich-x12": { kind: "duplicate", basis: "피파 박물관: FIFA 박물관(swi-zurich-tc2)와 같은 곳" },
  "net-amsterdam-x9": { kind: "duplicate", basis: "폴렌담: 볼렌담 어촌마을(net-amsterdam-tc1)와 같은 곳" },
  "spa-sansebastian-2": { kind: "duplicate", basis: "파르테 비에하(핀초스 거리): 산세바스티안 구시가지(파르테 비에하)(spa-sansebastian-tc1)와 같은 곳" },
  "gre-zakynthos-3": { kind: "duplicate", basis: "마라티아 동굴: 케리 동굴(gre-zakynthos-tc3)와 같은 곳" },
  "ser-belgrade-4": { kind: "duplicate", basis: "스카다를리야: 스카다리야 거리(ser-belgrade-tc2)와 같은 곳" },
  "ind-bintan-2": { kind: "duplicate", basis: "라군 오아시스 해변: 라고이 베이(ind-bintan-tc2)와 같은 곳" },
  "phi-dumaguete-7": { kind: "duplicate", basis: "만진 해변(말라탑): 만주오드 샌드바(phi-dumaguete-tc1)와 같은 곳" },
  "spa-menorca-7": { kind: "duplicate", basis: "칼라 몬주: 칼라 미트하나(spa-menorca-tc2)와 같은 곳" },
  "chi-harbin-x19": { kind: "duplicate", basis: "박물관 에비데케 전쟁 리멧 비 자파네세 아미 우닏 731: 731부대 유적지(chi-harbin-tc2)와 같은 곳" },
  "chi-harbin-x21": { kind: "duplicate", basis: "타이양섬: 태양도 공원(chi-harbin-106)와 같은 곳" },
  "tha-chiangmai-x11": { kind: "duplicate", basis: "도이수텝 산: 도이수텝(tha-chiangmai-803)와 같은 곳" },
  "tha-phuket-x15": { kind: "duplicate", basis: "푸켓 자이언트 붓다: 빅 붓다(tha-phuket-796)와 같은 곳" },
  "tha-bangkok-x16": { kind: "duplicate", basis: "에메랄드 불상: 왕궁·왓프라깨우(tha-bangkok-781)와 같은 곳" },
  "mac-macau-x17": { kind: "duplicate", basis: "세나두 광장: 마카오 역사지구(세나도 광장)(mac-macau-897)와 같은 곳" },
  "vie-danang-x17": { kind: "duplicate", basis: "골든 브릿지: 바나힐·골든브릿지(dn-bana)와 같은 곳" },
  "jap-sapporo-x20": { kind: "duplicate", basis: "마운트 테네: 삿포로 데이네(jap-sapporo-629)와 같은 곳" },
  // 바다·강·세계유산 묶음 이름(찾아가는 명소가 따로 있음)
  "vie-nhatrang-x12": { kind: "area", basis: "나트랑만: 바다 이름(섬 투어는 혼문섬 등으로 따로 있음)" },
  "vie-danang-x39": { kind: "area", basis: "다낭만: 바다 이름" },
  "vie-danang-x14": { kind: "area", basis: "한강(다낭): 강 이름, 명소는 용다리로 따로 있음" },
  "vie-danang-x19": { kind: "area", basis: "투본강: 강 이름, 명소는 호이안 올드타운으로 따로 있음" },
  "vie-hoian-x15": { kind: "area", basis: "투본강: 강 이름, 명소는 바구니배·올드타운으로 따로 있음" },
  "jap-fukuoka-x19": { kind: "area", basis: "하카타만: 바다 이름" },
  "jap-kagoshima-x9": { kind: "area", basis: "가고시마만: 바다 이름" },
  "vie-hochiminhcity-x12": { kind: "area", basis: "사이공강: 강 이름" },
  "jap-nagoya-x15": { kind: "area", basis: "나가라강: 강 이름" },
  "uni-seattle-x5": { kind: "area", basis: "워싱턴호: 넓은 호수 이름" },
  "mal-georgetown-x16": { kind: "area", basis: "페낭 해협: 바다 이름" },
  "chi-qingdao-x12": { kind: "area", basis: "칭다오만: 바다 이름" },
  "chi-qingdao-x21": { kind: "area", basis: "다구허: 강 이름" },
  "chi-shanghai-x16": { kind: "area", basis: "황푸강: 강 이름, 명소는 와이탄으로 따로 있음" },
  "sin-singapore-x16": { kind: "area", basis: "싱가포르강: 강 이름" },
  "sin-singapore-x15": { kind: "area", basis: "마리나베이: 만 이름, 명소는 마리나 베이 샌즈로 따로 있음" },
  "ind-batam-x6": { kind: "area", basis: "싱가포르강: 다른 나라(싱가포르) 강 이름" },
  "ind-batam-x4": { kind: "area", basis: "마리나베이: 다른 나라(싱가포르) 만 이름" },
  "aus-sydney-x18": { kind: "area", basis: "포트잭슨만: 시드니 항만 전체 이름" },
  "tur-istanbul-x14": { kind: "area", basis: "보스포루스 해협: 바다 이름, 명소는 보스포루스 크루즈로 따로 있음" },
  "tur-istanbul-x15": { kind: "area", basis: "비잔티움: 이스탄불의 옛 도시 이름" },
  "jap-kyoto-x17": { kind: "area", basis: "고도 교토의 문화재: 세계유산 묶음 이름, 사찰은 따로 있음" },
  "jap-naha-x15": { kind: "area", basis: "류큐 왕국 구스쿠 유산군: 세계유산 묶음 이름, 슈리성은 따로 있음" },
  "tha-bangkok-x17": { kind: "area", basis: "짜오프라야강: 강 이름" },
  "tha-bangkok-x13": { kind: "area", basis: "라타나코신섬: 구시가 지역 이름, 왕궁·왓포는 따로 있음" },
  "phi-cebucity-x14": { kind: "area", basis: "라푸라푸시: 도시 이름" },
  "phi-manila-x11": { kind: "area", basis: "필리핀의 바로크 양식 교회들: 세계유산 묶음 이름" },
  // 명소가 아닌 곳(건물 내부 관람 불가·숙소·하루 축제 등)
  "jap-tokyo-x22": { kind: "notSight", basis: "야스쿠니 신사: 전범 합사 신사라 한국 이용자 대상 자동 추천에서 뺌" },
  "jap-tokyo-x18": { kind: "notSight", basis: "모드 학원 코쿤 타워: 학교 건물, 관광객 내부 관람 불가" },
  "jap-nagoya-x13": { kind: "notSight", basis: "모드 학원 스파이럴 타워: 학교 건물, 관광객 내부 관람 불가" },
  "jap-tokyo-x21": { kind: "notSight", basis: "일본 국립국회도서관: 등록 이용자용 연구 도서관, 관광 명소 아님(2026-12-26 일정 점검)" },
  "chi-harbin-x13": { kind: "notSight", basis: "헤이룽장성 도서관: 지역 공공도서관, 관광 명소 아님(2026-12-26 일정 점검)" },
  "jap-nagoya-x12": { kind: "notSight", basis: "호넨 마쓰리: 매년 3월 15일 하루 열리는 축제라 상시 명소 아님" },
  "hon-hongkong-x25": { kind: "notSight", basis: "중국은행 타워: 사무용 빌딩, 전망대 없음" },
  "chi-sanya-x15": { kind: "notSight", basis: "만다린 오리엔탈 싼야: 호텔(숙소)이라 명소 아님" },
  "chi-sanya-x19": { kind: "notSight", basis: "싼야 서킷: 경주 때만 쓰는 시가지 도로" },
  "phi-cebucity-x21": { kind: "notSight", basis: "세부 시티 필리핀 성전: 신자 외 출입 불가 종교 시설" },
};

/** today는 YYYY-MM-DD. 재개관 날짜가 지난 임시 휴관은 다시 후보로 둔다. */
export function isExcludedPlace(p: Pick<PlaceV1, "id">, today = new Date().toISOString().slice(0, 10)): boolean {
  const ex = PLACE_EXCLUSIONS[p.id];
  if (!ex) return false;
  return !(ex.kind === "temporary" && ex.reopen && today >= ex.reopen);
}
