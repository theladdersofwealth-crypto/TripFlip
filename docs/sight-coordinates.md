# 명소 좌표 검수

2026-12-06 KST. 신규 좌표 배치는 기존 장소 101곳과, 같은 이름이나 다른 표기의 기존 레코드가 없음을 확인한 장소 7곳으로 구성한다. 기존 장소 ID나 이미 저장된 좌표를 덮어쓰지 않는다. 신규 장소의 등급·가격·영업 정보는 채우지 않는다. 대표점은 실제 출입구나 도로 이동시간을 보장하지 않는다.

- Wikidata를 사용한 경우 QID 또는 항목 URL을 보존한다. Wikidata 구조화 데이터는 CC0다.
- OpenStreetMap은 기존 선정 명소에 해당하는 위치만 개별 조회했다. 점 객체는 원 좌표, 면·선 객체는 원 지오메트리의 범위 중심을 대표점으로 사용한다. 이름·설명·사진·전체 기하 데이터를 가져오지 않는다. OpenStreetMap contributors, ODbL 1.0. 레코드에 객체 URL과 조회 시 확인한 버전을 기록했다.
- GeoNames 좌표는 각 지명 항목 원본에서 확인했다. GeoNames, CC BY 4.0.
- 캐나다 연방·브리티시컬럼비아주 지명 자료의 출처 링크는 각 레코드에, Open Government Licence와 크레딧은 앱 데이터 안내에 표시한다.
- 운영사·공공기관 페이지로 확인한 대표 좌표는 해당 원본 URL을 남긴다. 페이지의 문구나 지도 이미지는 복제하지 않는다.
- Google 지도 데이터는 이 배치에 복사하지 않았다. 일반 화면에는 장소별 출처 문구를 추가하지 않고, 필요한 데이터 출처 표기는 앱의 ‘데이터 출처와 확인 상태’에 모은다.

## 2026-12-08 검수 통합본

- 확정 탭 245행을 대조했다. 기존 앱 좌표 115행은 유지하고, 기존 명소 54곳의 빈 좌표와 신규 명소 3곳을 반영했다. 근거를 확인하지 못했거나 장소와 핀이 다른 73행은 보류했다. 원본의 별도 미확인 47행과 고정 핀 제외 12행도 추가하지 않았다.
- [Wikidata 구조화 데이터(CC0)](https://www.wikidata.org/wiki/Wikidata:Licensing)의 지구 좌표(P625)와 항목명·핀 범위를 확인했다. 항목 ID와 확인한 리비전을 레코드에 남겼다. 지도 이미지·설명문·여행사 원문·상품번호는 적재하지 않았다.
- 부르스 광장·물의 거울은 물의 거울, 마운트 필드 국립공원(러셀 폭포)은 러셀 폭포, 오키나와 월드(교쿠센도)는 동굴을 기준으로 삼았다. 등대의 경우 곶 대표점이며 출입구를 의미하지 않는다. 라겐 아일랜드 리조트와 엔타룰라 비치클럽은 섬 좌표만으로 각 시설 위치를 확정하지 않았다.

## 2026-12-08 나트랑·홍콩 빈 좌표 보강

- 같은 ID·이름의 빈 좌표에만 적용했다. 홍콩 28건, 나트랑 26건. 기존 좌표와 호텔·식당 정보는 유지했다. 추천 점수나 일정 로직은 수정하지 않았으며, 새 핀은 기존 일정과 동선 계산에서 사용할 수 있다.
- Wikidata CC0 P625와 확인한 문서 리비전, OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0) 객체·확인 버전을 기록했다. OSM 면·관계 좌표는 Nominatim 객체 대표점이며 입구를 의미하지 않는다.
- 나트랑 일부는 [Wikivoyage 기여자, Nha Trang, 리비전 5445840](https://en.wikivoyage.org/w/index.php?title=Nha_Trang&oldid=5445840)의 위치 표시 좌표만 발췌했다. 이 발췌분은 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)이며 설명문·사진·상업 정보는 포함하지 않았다.
- 스타페리는 **침사추이 탑승 선착장**, 미드레벨·소호는 **미드레벨 에스컬레이터**, 난리안 가든·치린 수도원은 **난리안 가든**, 옹핑은 **옹핑 빌리지**를 기준으로 한다. 오션파크 테마파크 대표점은 정문이나 메리어트 호텔 위치와 다르다. 메리어트는 기존 숙소 목록에 있으며 그 목록에는 지도 좌표 필드가 없다.
- 반영 보류: 사이쿵 지질공원은 개별 방문 지점 미지정, 팀호완은 지점 미확인, 콜로안은 별도 마카오 위치다. 남끄엉 사막, 라이트하우스 비치클럽, 안탐 마사지, 센 스파, 빈컴 플라자 레탄똔은 재사용 가능한 좌표와 정확한 장소를 함께 확인한 근거가 아직 부족하다.

## 2026-12-09 일일 검수표 대조

- 시트 검수 283행: 기존 좌표 유지 163행(동일 명소의 표기 차이 3건 포함), 좌표 미확인 43행, 새 좌표 반영 30행(기존 ID 28곳과 신규 2곳), 추가 검수 보류 47행. 기존 좌표는 덮어쓰지 않았다. 앱에서 새로 추가한 명소는 이시가키 요네코야키 공예센터와 치앙마이 삼왕 동상이다.
- Wikidata는 구조화 좌표(CC0)와 리비전만 사용했다. UNESCO 지도에서 리장 고성은 다옌 구시가 811-001, 아이트 벤 하두는 유산 444의 공표 대표 좌표만 사용했다. 지도 이미지·설명은 복사하지 않았다.
- 공식 [구로베 협곡 철도](https://www.kurotetu.co.jp/en/timetable/)와 [Bane NOR](https://www.banenor.no/en/traffic-and-travel/railway-stations/-f-/flam/)으로 각각 우나즈키·플롬 탑승역을 확인했고, [로빈 관광청](https://www.rovinj-tourism.com/en/dostoprimecatelinosti-i-meroprirtir/kultura-i-iskusstvo/1396)에서 발비 아치의 구시가 진입 위치를 확인했다. 몬테 이겔도는 마을 대신 산 위 놀이공원을 대표점으로 삼았다. 도와다호·레이니스파라 해변·앤털로프 캐니언 등은 진입로가 아닌 지형 대표점이다.
- Wikivoyage 기여자([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))의 고정 리비전에서 좌표만 발췌: [선멧세 니치난](https://en.wikivoyage.org/w/index.php?title=Nichinan&oldid=5239127), [요네코야키 공예센터](https://en.wikivoyage.org/w/index.php?title=Ishigaki&oldid=5430263), [트레저 베이 크리스털 라군](https://en.wikivoyage.org/w/index.php?title=Bintan_Resorts&oldid=5395174), [사바나 초원·텔레토비 언덕](https://en.wikivoyage.org/w/index.php?title=Bromo-Tengger-Semeru_National_Park&oldid=5434197), [아부다비 코니쉬 해변](https://en.wikivoyage.org/w/index.php?title=Abu_Dhabi&oldid=5450747), [테카포 스프링스](https://en.wikivoyage.org/w/index.php?title=Lake_Tekapo&oldid=5433309), [오미초 시장](https://en.wikivoyage.org/w/index.php?title=Kanazawa&oldid=5436241). 앱의 데이터 출처에도 표시한다.
- 이과수 브라질 쪽 전망로와 스보르노스티 광장은 국립공원·기념비 좌표만으로 채우지 않았다. 키린디 숲은 모론다바 시내 좌표와 구분했다. 출처가 사진 반경이나 다른 시설뿐인 행은 보류했다.

## 2026-12-10 일일 검수표 대조

- 30건 대조: 기존 명소 7곳의 빈 좌표를 보강(고비 1, 마라케시 2, 도하 4)하고 코르푸 카노니 전망대 1곳을 신규 등록했다. 시트의 신규 후보 20건은 앱에 이미 등록된 장소였다. 그중 수크 와키프는 시장이 아닌 동명 지하철역(Q108463896)을 가리키던 핀을 시장(Q4117959) 대표점으로 정정했다. 젤베는 좌표가 있는 같은 유적이 별도 이름으로 이미 등록되어 중복 핀을 추가하지 않았다.
- 차강 소브라가와 스네이크 아일랜드는 기존 검증 핀을 유지했다. 시트에서 미확인인 6건은 새로 반영하거나 기존 핀을 삭제하지 않았다.
- 마라케시·도하: Wikidata P625(CC0)와 조회 리비전 사용. 도하 코니시는 산책로 대표점이며 입구가 아니다.
- Wikimedia Commons 파일에서 촬영 좌표만 사용: [홍고린 엘스](102.322583) Bernard Gagnon ([CC0](https://creativecommons.org/publicdomain/zero/1.0/)), [카노니](19.916883) Jean-François Gornet ([CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)). 둘 다 출입구가 아닌 조망 구역 대표점이다. 사진은 복사하지 않았다.

## 2026-12-11 일일 검수표 대조

- 30건 대조: 기존 명소 8곳의 빈 좌표를 채우고 신규 명소 7곳을 추가했다. 이미 좌표가 있는 11건은 유지하고, 맨자리테 섬·탄르엉 사원·노꾸에강·루나 캐니언 4건은 정확한 장소나 핀 범위를 확정하지 못해 보류했다.
- Wikidata P625(CC0) 지구 좌표와 항목 리비전, OpenStreetMap 객체 좌표와 버전(© OpenStreetMap contributors, ODbL 1.0)을 원본에서 확인했다. 구향동굴은 OSM 명소 영역의 범위 중심을 사용했다. 알부페라 호수는 같은 이름의 자연공원 내부 대표점으로 사용하며 공원 입구가 아니다. 블랙 캐니언은 협곡 전체가 아닌 전망 지점이다.
- 캥거루 아일랜드 야생동물 공원은 [운영사 안내](https://kangarooislandwildlifepark.com/contact)의 현 사우스 코스트 로드 시설과 OSM 객체를 대조했다. 스플리트의 기존 궁전 대표점은 유지하되 실제 별도 관람 장소인 지하궁전과 주피터 신전만 추가했다.

## 2026-12-12 일일 검수표 대조

- 30건 대조: 기존 명소 10곳의 빈 좌표와 신규 5곳을 반영했다. 기존 핀 7건은 유지하고, 미확인 7건과 프리덤 트레일 1건은 보류했다.
- [Wikidata P625(CC0)](https://www.wikidata.org/wiki/Wikidata:Licensing) 지구 좌표와 항목 리비전, OpenStreetMap 객체와 버전(© OpenStreetMap contributors, ODbL 1.0)을 확인했다. 하호리·탐보마차이·코파카바나 요새는 OSM 영역 범위 중심, 쩡춰안은 관광 거리 일대 구역 대표점이다. 마추픽추는 유적 대표점이며 입장 위치가 아니다.
- [푸닝 온천 운영사](https://www.puninghotspring.net/services4.php) 안내에 따라 일반 방문객이 접근하는 스테이션 1 출발점을 적용했다. 실제 온천탕은 스테이션 3에 있다. [미주리호 기념관 운영사](https://www.ussmissouri.org/visit) 안내를 기준으로 포드섬의 별도 방문 시설임을 확인했다. [NPS 안내](https://www.nps.gov/places/freedom-trail-start.htm)와 다른 시트의 프리덤 트레일 중간점은 앱 핀으로 쓰지 않았다.


## 2026-12-13·14 일일 검수표 반영

- 두 날짜 60건 대조: 빈 핀 17건, 신규 6건, 잘못된 기존 핀 1건 수정. 기존 29건 유지, 7건 보류. 시트 원문·상품정보·사진은 가져오지 않았다.
- [Wikidata P625(CC0)](https://www.wikidata.org/wiki/Wikidata:Licensing) 지구 좌표와 [OpenStreetMap](https://www.openstreetmap.org/copyright) 객체·버전을 확인했다(© OpenStreetMap contributors, ODbL 1.0). 면과 해변·온천 마을은 대표점이며 출입구를 뜻하지 않는다. [칼바리 관광 안내](https://www.westernaustralia.com/en/places-to-visit/ningaloo-reef-and-the-coral-coast/kalbarri)에서 자연의 창, 스카이워크, 헛 라군을 서로 다른 장소로 확인했다. [태즈매니아 공원청](https://parks.tas.gov.au/explore-our-parks/tasman-national-park)은 데빌스 키친을 타스만 아치와 구분한다.
- [황룡동굴 운영 안내](https://www.hunanhld.cn/guide?ut_language=en-US)와 [OSM 동굴 입구](https://www.openstreetmap.org/node/2694283944)를 대조했다. 약 27km 떨어진 구 좌표만 바꾸고 ID는 유지한다. 새 핀은 동굴 입구이며 매표소가 아니다. [히다 대종유동](https://www.syonyudo.com/en/) 역시 동굴 입구 핀으로 기록했다.
- 코론 코랄 가든, 포카라 티베트 난민촌, 캔디 댄스 문화센터, 아작시오 나폴레옹 광장은 대상 시설이 하나로 특정되지 않아 보류. 세븐틴엔드는 방문점 미확정, 나카다케와 원가계는 각각 정상과 커뮤니티를 가리켜 분화구와 관광구역 핀으로 쓰지 않았다. 카둑넌 동굴은 시트의 미확인 상태와 관계없이 앱에서 검증된 입구를 유지했다.


## 2026-12-14 진과스 예스진지 코스

- 진과스 황금박물관은 [신베이시 공식 관광 안내](https://newtaipei.travel/en/attractions/detail/111626)의 루이팡구 진광로 8번지 시설이다. [Wikidata Q11081514](https://www.wikidata.org/wiki/Q11081514)의 지구 P625(CC0) 대표점을 사용했다. 출입구·개별 전시관 위치를 뜻하지 않는다. [박물관 운영 안내](https://www.gep.ntpc.gov.tw/xmdoc/cont?xsmsid=0G246368552167800609)는 방문 전 확인한다.

## 2026-12-15 일일 검수표 대조

- 30건 대조: 빈 좌표 11건, 신규 1건(퀴논 광장), 명백한 위치 오류 1건(쳉훈텡 사원), 기존 위치 유지 14건, 보류 3건. 발굴 후보 대부분은 기존 이름과 달라도 동일 장소였다.
- 퀸 케이블카는 수면 위 노선 중간 좌표를 쓰지 않고 [꽝닌 관광청 안내](https://travel.quangninh.gov.vn/en/article/unique-queen-cable-car-experience-in-ha-long-533)에 따라 바이짜이 오션역을 핀으로 썼다. [루온 동굴](https://halongbay.com.vn/en/places/31-luon-cave)은 석호 대표점이며 출입구가 아니다. [판단 지자체](https://pandan-antique.gov.ph/malumpati-cold-spring/)의 말룸파티는 보라카이 섬 안이 아닌 파나이섬 당일치기 명소다.
- 쳉훈텡 사원의 기존 핀은 매핑된 사원 건물에서 약 500m 떨어져 있어 실제 사원 영역의 점으로 바로잡았다. 티톱섬 후보의 근거는 섬이 아니라 기념상 객체라 기존 섬 핀을 보존했다.
- 무어 리버 하구 전망대는 단일 관람점을 특정하지 못했다. 로복강 크루즈 후보의 객체는 안내 지점이어서 승선 위치로 단정하지 않았다. 프라낭 동굴 후보는 Phra Nang Yai Cave 입구이며 기존 동굴 해변 또는 해변 사당과 동일한지 확정하지 못했다.
- OpenStreetMap 객체의 태그·위경도/경계·버전을 직접 대조했다(© OpenStreetMap contributors, ODbL 1.0).


## 2026-12-16 (KST) review

Reviewed 30 sheet entries (rows 23, 59, 81, 99, 207 and 418–442). Verified Wikidata entity labels and Earth P625 statements, and OSM tags and geometries through their public APIs. Source IDs and revisions are recorded in the coordinate records. Map attribution: [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright); [Wikidata structured data, CC0](https://www.wikidata.org/wiki/Wikidata:Copyright).

- Filled 10 blank pins: Al-Siq, Al Khazneh, Ad Deir, Little Petra, Gharb Soheil, the Fez Blue Gate, Chouara Tannery, Al-Qarawiyyin, Sultan Qaboos Grand Mosque and Al Alam Palace. The Al-Siq pin marks a mapped trail segment, not an entrance. Palace pin marks the physical palace, not public entrance or admission; [OSM records no access to the palace site](https://www.openstreetmap.org/way/66647557). Fez Blue Gate uses the mapped monument position, not routing access.
- Added 3 map entries: Petra Theatre, Mutrah Fort, and Outa El Hammam in Chefchaouen. Chefchaouen is already part of the app's combined Fez/Chefchaouen region; the label distinguishes it from Fez city.
- Corrected the exact legacy Kolsai Lakes coordinate (42.96446, 77.58225), roughly 60 km west of [Lower Kolsai Lake](https://www.openstreetmap.org/way/117881869). Retained the existing ID; the new point represents the first lake, not a trailhead or parking area.
- Kept 11 existing pins (Philae, Abu Simbel, High Dam, Kom Ombo, Royal Opera House Muscat, Bimmah, Charyn, Shymbulak, Kaindy, Zenkov, and Small Lagoon). Small Lagoon already has the same independently established mapped water geometry.
- Held 5: Fez Royal Palace (complex point does not verify the public-facing golden gates), Softfoot Farm (unconfirmed point), Lake Ashi pirate cruise (three boarding ports, not a single pin), Batam mangrove forest (multiple candidates), and Aurora Village (office is not the viewing site).


## 2026-12-17 (KST) review

Reviewed 30 sheet entries (rows 84, 87, 117, 118, 121 and 443–467). Rechecked the full set against the live catalogue fields from latest main and the mapped feature types. Coordinate provenance is stored with each pin. [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright); [Wikidata structured data, CC0](https://www.wikidata.org/wiki/Wikidata:Copyright).

- Filled two Bordeaux blanks without changing IDs. The cathedral sheet node is an information board, so the replacement uses the cathedral's own Wikidata P625. Saint-Émilion uses the village node, which is the administrative centre member of the mapped commune, not a commune centroid or winery entrance.
- Corrected two exact legacy pins in Santorini. Kamari's old coordinates are the village's Wikidata point and fall outside the mapped beach; the new point lies within the beach polygon. The old Akrotiri point is for the modern village, roughly 0.9 km from the [protected archaeological site](https://cyclades.culture.gov.gr/location/archaiologikos-choros-akrotiriou-thiras/); the new pin marks the excavated site's roof footprint, not its entrance.
- Added Fløyen viewpoint (not the Bergen funicular station), Voss Gondol lower station (not in Bergen city), the [CGN Genève-Mont-Blanc pier](https://www.cgn.ch/fr/debarcadere-geneve-mont-blanc) (not the lake centre), and Bordeaux's Grand Théâtre, Place des Quinconces and [Musée des Beaux-Arts](https://www.musba-bordeaux.fr/en/practical-info/hours-map-admission) south wing. No verified admission, hours or prices are inferred.
- Kept 13 existing pins: all five Reykjavík candidates, Bryggen, Vøringsfossen, Oia, Imerovigli, Pyrgos, Jet d'Eau, St Pierre Cathedral and the Reformation Wall. The Þingvellir visitor centre is not substituted for the park; Reykjavík entries did not need new aliases or duplicate pins.
- Held seven: Briksdalsbreen (sheet geometry is ice, not a visitor access point; the official visitor route is from Olden); Uni-Dufour (specific university building, not a confirmed visitor landmark); Danau Biru, Komodo Manta Point, Mini Bali Batam, Batam Zoo Paradise and Coron Coral Garden (insufficient identity or fixed visit position).

### 2026-12-18 review (30 rows)

- Filled eight existing blank pins and added four named supplemental places in Buenos Aires and Havana. Verified WGS84 identity against the named OSM objects (including geometry), Wikidata statements and relevant public visitor maps.
- Lake Louise: the exact historic village pin is replaced with a representative point in the mapped lake, not the shore, parking lot or entrance. Other valid pins are preserved.
- Ten existing pins retained. Held seven: five unresolved rechecks (17END, Cudugnon Cave, Tibetan settlement, Kandyan dance venue and Napoleon square), the Fisherman's Wharf ferry-only pin, and Midway Geyser Basin pending differentiation from the existing Grand Prismatic itinerary visit. Havana Cathedral is distinct from its square. The Empress already exists as both a hotel sight and an afternoon tea item.

### 2026-12-19 review (30 rows)

- Filled seven existing blank pins without changing IDs. The [Hooker Valley Track starts at White Horse Hill car park](https://www.doc.govt.nz/hooker-valley-track/), not at the midpoint of a mapped path. Roys Peak and Otemanu pins mark summits, not trailheads, public entry, or advice to climb. The Cleland pin uses the mapped wildlife park at [365 Mount Lofty Summit Road](https://www.clelandwildlifepark.sa.gov.au/plan-your-visit/Getting-here), not the general reserve marker.
- Added Hook Wānaka as the [49 Monteith Road fishing venue](https://hookwanaka.nz/contact/) site representative point, and Victoria Square as the [Adelaide city square](https://southaustralia.com/products/adelaide/attraction/victoria-square-tarntanyangga). Replaced the old Cube source point with the verified [named venue at 58 Osborn Road](https://www.openstreetmap.org/node/9969395917), about 325 metres away. Existing ID retained.
- Retained nine published pins: Lake Tekapo, Church of the Good Shepherd, Lake Pūkaki, Hahndorf, Seal Bay Conservation Park, Milky Way, Jellyfish Lake, German Channel, and Long Beach. A different valid representative point is not a correction.
- Held eleven: five still-unresolved sheet rechecks (Softfoot Farm, Moore River Estuary Lookout, Lake Ashi pirate cruise, Batam mangroves, Aurora Village), Tasman Glacier (ice footprint, not an arrival/access point), KB Bridge (carriageway midpoint, not a visitor stop), and four separate-island visits (Papeete Market, Taha’a Coral Garden, Cook’s Bay and Huahine). Papeete Market already has a Bora Bora region catalogue ID, but assigning an ordinary map visit without separating Tahiti and island-transfer logistics is out of scope here.
- Provenance is stored with the coordinate records. Map data: [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright).

### 2026-12-19 푸꾸옥

[Wikivoyage contributors, Phu Quoc, revision 5448433](https://en.wikivoyage.org/w/index.php?title=Phu_Quoc&oldid=5448433) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Sunworld Cable Car, Sao Beach, Phu Quoc Prison History Museum 지도 표식의 경도·위도 순서를 바꿔 대표점으로 수록했다. 입구와 운영 여부는 미확인이다.

### 2026-12-20 East Asia review (30 rows)

- Filled 15 existing blank pins and preserved their IDs and names, including the Hakone Open-Air Museum, Kurobe Dam, Mikurigaike, both Toyama parks, Eluanbi Lighthouse, the Kenting aquarium and Maobitou, four Lijiang sights and three Suzhou sights. Various transliterations, including Blue Moon Valley, Shuhe and Hanshan Temple, were reconciled rather than re-added.
- Added four distinct places: [Onshi Hakone Park](https://www.hakonenavi.jp/international/en/spot/479), [Odawara Castle](https://www.hakonenavi.jp/international/en/spot/223) (keep building), [Daikanbō Station observation deck](https://alpen-route.com/en/how-to-enjoy/sightseeing/from-toyama/) (station building representative pin, not a roof entrance), and [Fongchueisha](https://www.ktnp.gov.tw/en/News_Content.aspx?n=E7540492EC7ADFCE&s=69D09BF8F62EECB9) (coast representative point, not beach access).
- The museum's mapped node is not tagged as a gate; used as a venue point, not an entrance. [Toyama Castle Park](https://visit-toyama-japan.com/en/places-to-go/11008) uses a point inside the park polygon instead of creating a second castle visit. [Maobitou](https://eng.taiwan.net.tw/m1.aspx?id=A12-00319&sNo=0002016) uses the verified park representative point from Wikidata, not the submitted parking polygon.
- Retained four valid existing pins: Ōwakudani (existing valley point, not the submitted aerialway stop), Hakone Shrine, Humble Administrator's Garden and Lion Grove Garden. No legacy pin overwritten.
- Held seven: Sail Rock (offshore rock coordinate, not a land visit point), Jade Dragon Snow Mountain (summit, not an accessible visitor waypoint), and five unresolved rechecks: Bintan Blue Lake (Busung and Bukit Panglong share the name), Komodo Manta Point (no verified fixed visitor point), Mini Bali and Batam Zoo Paradise (venue not pinpointed), and Coron Coral Garden (ambiguous reef identity).
- [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright) and [Wikidata, CC0](https://www.wikidata.org/wiki/Wikidata:Licensing). Sources and retrieved revisions are recorded with each pin. Coordinates mark venues or representative points, not driving directions or current accessibility.

### 2026-12-21 Southeast Asia review (30 rows)

- Filled 14 existing blank pins and added two distinct places (Kanchanaburi Allied War Cemetery and Blue Lagoon 3); replaced one proven wrong location, Blue Lagoon 1 (legacy Wikidata city point 18.92667, 102.44944, about 5.7 km east). Retained original IDs and preserve any subsequent nonmatching legacy coordinate. The nearby Tham Phu Kham Cave remains distinct.
- Erawan Falls uses the [named waterfall](https://www.openstreetmap.org/node/2509420743), not the large national park centroid. Penanjakan uses [Sunrise Point 1](https://www.openstreetmap.org/node/269588612), not the summit; [Indonesia Travel](https://www.indonesia.travel/id/en/destination/java/east-java/bromo-tengger-semeru-national-park---mount-bromo) describes the sunrise viewpoint. Tumpak Sewu is the waterfall, not a trailhead.
- For Ninh Binh, use the [Trang An boat tour start building](https://www.openstreetmap.org/way/474685617) representative point, not a protected-area centroid; Tam Coc is the boat attraction. Van Long is the wetland reserve representative point, **not** the boat wharf. [Official Vietnam Tourism boat routes](https://vietnam.travel/things-to-do/guide-boat-tours-ninh-binh/). Keep one reviewed Thung Nham pin under the existing curated course ID, do not create another sight. Ko Nang Yuan is an offshore island representative point (requires separate boat transfer); Clark Museum marks the museum venue and not the theater entrance.
- Retained seven existing pins (River Kwai Bridge, Big Buddha, Na Muang Waterfall, Fisherman's Village, Chaweng Beach, Mount Bromo, Mount Pinatubo). The new point alone does not prove an old point wrong.
- Held six: generic Nam Song River geometry is not a verified sunset viewpoint or kayak boarding point, so its existing far-downstream pin is not replaced with a river midpoint; five unresolved rechecks (17END, Cudugnon Cave, Tibetan refugee settlement, Kandyan dance venue, Napoleon square). No new duplicate or guessed coordinates.
- Source [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright); exact objects, versions and coordinate scopes are recorded with the pins. Representative points are not directions, access or current opening status.

### 2026-12-22 Africa and South Asia review (30 rows)

- Filled ten existing blank pins, preserving original IDs. Added four distinct visits: [Nairobi National Museum](https://nmk.go.ke/nairobi-national-museum/), [Kenyatta International Convention Centre](https://nairobi.go.ke/explore-nairobi), [Safari Park Hotel's Safari Cats venue complex](https://www.safaripark-hotel.com/entertainment/safaricats), and [Tsitsernakaberd](https://visitarmenia.travel/en/museums). Hotel and convention centre pins are site representatives, not restaurant or rooftop entry points.
- Corrected the former generic Sarangkot coordinate (about 0.9 km away) with the mapped [named viewpoint](https://www.openstreetmap.org/node/520698757), matching the [Nepal Tourism Board's visitor description](https://ntb.gov.np/en/sarangkot). Devi's Falls uses the mapped waterfall itself, not the submitted River Way midpoint; Phewa Lake is a waterbody representative, not a pier.
- Kandy Municipal Market and Union Buildings reuse their curated course IDs, without adding another visit or pinning pre-existing aliases. Union Buildings and Voortrekker Monument are in [Pretoria/Tshwane](https://visit.gauteng.net/visit/pretoria-gn), outside Johannesburg proper but already covered by the region's excursion catalogue. The [ARARAT Museum](https://araratbrandy.com/en/museum/) is on the mapped Yerevan Brandy Company site; pin is a site representative, not a tour entrance.
- Retained ten valid pins: International Mountain Museum, Temple of the Tooth, Royal Botanic Gardens Peradeniya, Kandy Lake, Pinnawala Elephant Orphanage, Republic Square, Yerevan Cascade, Nelson Mandela Square, Apartheid Museum and Hector Pieterson Museum (the nearby memorial is part of the same visitor stop).
- Five rechecks held: Softfoot Farm lacks a reusable exact visitor pin; Moore River Estuary evidence does not specify the lookout platform; Lake Ashi pirate cruise has multiple embarkation points; Batam mangroves have multiple candidate sites; Yellowknife Aurora Village's downtown office is not its night viewing camp.
- [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). Exact feature references, revisions and pin scope are recorded with the coordinate data. A pin does not imply access or opening hours.

### 2026-12-23 Europe review (30 rows)

- Reviewed sheet rows 84, 87, 117, 118, 121 and 593–617. Filled eight existing blank pins (Palma Cathedral, Bellver Castle, Drach Cave, Port de Sóller, Gdańsk Crane, Oliwa Cathedral, Grandmaster's Palace, Blue Grotto). Added two distinct visits, [Sóller town](https://www.illesbalears.travel/en/mallorca/municipalities/soller) and the [1970 shipyard workers' memorial](https://visitgdansk.com/en/link/4625/miejsca-zwiazane-z-solidarnoscia.qbpage). No inferred quality grade or admission.
- The Sóller town node is the administrative centre member of the municipal relation, not a municipal centroid, port or railway station. The Blue Grotto pin uses the named [coastal viewpoint](https://www.openstreetmap.org/node/295084956), not the offshore cave or boat embarkation point; the accompanying note distinguishes the visit. Drach Cave is the mapped attraction, not a confirmed entrance. Building and square geometry points are representative points.
- Kept 14 existing records or equivalent visit coverage: Dubrovnik walls, Sponza Palace, Lovrijenac, Lokrum, Colosseum, Trevi Fountain, Pantheon, Spanish Steps (adjacent Piazza di Spagna, no duplicate itinerary stop), Piazza Navona, Neptune Fountain, Malbork Castle, St John's Co-Cathedral, Upper Barrakka Gardens (submitted OSM object is the fountain), and Mdina (gate visit covered by the old-town stop). No valid existing pin overwritten.
- Held six: the Srđ summit node is not a confirmed cable car entrance or named viewing platform; five previously unresolved rechecks (Bintan Blue Lake, Komodo Manta Point, Mini Bali Batam, Batam Zoo Paradise, Coron Coral Garden) remain unverified. Checked the submitted OSM features and the two Wikidata P625 Earth coordinates; source identifiers and observed revisions are recorded for the applied pins. [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright); [Wikidata, CC0](https://www.wikidata.org/wiki/Wikidata:Licensing).

## 2026-12-23 오사카 빈 좌표 보강

- 오사카 권역 관광·쇼핑 장소 중 좌표가 비어 있던 24곳을 같은 ID·이름에만 채웠다. 기존 좌표는 덮어쓰지 않았다. 식당 21곳은 이번 범위에서 제외했다.
- OpenStreetMap 객체(© OpenStreetMap contributors, ODbL 1.0)의 이름·종류·버전을 공개 API로 하나씩 대조했다. 점 객체는 원 좌표, 면·관계는 Nominatim 대표점 또는 범위 중심이다. 입구를 뜻하지 않는다.
- 기준점: 신세카이·츠텐카쿠는 츠텐카쿠, 교토 아라시야마는 도게츠교, 아리마 온천은 온천 거리 중심의 공중탕 긴노유, 후시미이나리는 본전, 산넨자카·니넨자카는 산넨자카, 팀랩 보태니컬 가든은 전시가 열리는 나가이 식물원 대표점이다. 가이유칸은 매표소·버스정류장이 아닌 수족관 건물(관계) 범위 중심이다.
- Wikidata는 이번 조회 시 요청 한도에 걸려 사용하지 않았다.

## 2026-12-23 아시아 우선 빈 좌표 자동 대조

- 식당을 뺀 빈 좌표 3,297곳 중 일본·베트남·태국·대만·필리핀·홍콩·마카오·중국·싱가포르·말레이시아 일부 약 730곳을 OpenStreetMap Nominatim으로 조회했다(초당 1건 이하, 권역 중심 ±1.6도 안으로 제한). 서버가 요청 한도 초과(HTTP 629)를 반복해 그 지점에서 멈췄다. 나머지는 미확인으로 남는다.
- 채택 기준: 영문명의 고유 단어가 OSM 이름(여러 언어 포함)에 모두 있고, OSM 이름에 영문명에 없는 고유 단어가 없을 것. 버스정류장·역·매표소·주차장·식당·호텔·안내판·강(선형)·행정구역(시·도) 객체는 제외. 같은 점수의 후보가 3km 넘게 떨어져 있으면 미확인. 권역 중심에서 170km 넘으면 제외.
- 채택된 줄은 한글명·영문명·OSM 이름을 직접 대조했다. 한글명과 영문명이 서로 다른 장소를 가리키는 곳(안방 사원/탄또안 다리, 응헤 해변/냣 해변, 꽌바 쌍둥이 산, 불로그 도스 섬, 카디압산 동굴 풀)과 이전 검수에서 보류한 콜로안·옥룡설산·투롱은 넣지 않았다.
- 레코드에 OSM 객체 URL과 API로 확인한 버전을 남겼다. 점 객체는 원 좌표, 면·관계는 Nominatim 대표점이며 입구가 아니다(© OpenStreetMap contributors, ODbL 1.0).

## 2026-12-23 통째 자료로 남은 빈 좌표 대조

- 한 곳씩 조회하는 서버 대신, 통째로 받거나 권역당 한 번만 묻는 무료 자료로 이어서 대조했다.
- [GeoNames](https://www.geonames.org/) 나라별 덤프 96개(CC BY 4.0, 앱 데이터 출처에 표기). 명소·지형·수계·공원류만 쓰고 행정구역·도시·역·도로·학교·하천(선형)은 뺐다. 526곳 반영, 레코드에 GeoNames 항목 URL을 남겼다.
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) 지구 좌표 P625(CC0). 권역 중심 반경 120km 질의를 권역당 한 번만 보냈다. 이름에 역·도로·학교·구역 같은 단어가 덧붙은 항목은 뺐다. 755곳 반영, 레코드에 QID를 남겼다.
- 대조 기준은 앞의 자동 대조와 같다. 채택 줄은 한글명·영문명·자료 이름을 직접 확인했다. 강·운하·장거리 트레일·도로·열차 노선·군도·산맥·큰 호수·지역 전체처럼 한 점으로 찍기 어려운 곳, 이름이 비슷한 다른 시설(예: 리버풀 박물관/월드 뮤지엄, 갈레의 옛 네덜란드 병원), 한글명이 다른 체험을 가리키는 곳은 넣지 않았다. 이전 검수에서 보류한 곳(프리덤 트레일, 트롤퉁가, 태즈먼 빙하, 스보르노스티 광장, 키린디 숲 등)도 그대로 둔다.
- 남은 빈 좌표(식당 제외) 1,739곳은 미확인이다.


### 2026-12-24 North America review (30 rows)

- Reconciled the latest main catalogue, including the independently added source pins already available there. Filled four existing blanks: the Willis Tower Skydeck and 360 Chicago building points, Maligne Lake & Spirit Island (north-shore cruise facility), and Lost Lake (named beach representative). The [Skydeck operator](https://theskydeck.com/plan-a-visit/) and [360 Chicago operator](https://360chicago.com/contact-us) confirm the buildings. The [Maligne Lake cruise operator](https://www.banffjaspercollection.com/attractions/maligne-lake-cruise/) and mapped named cruise facility establish a visitor-side point rather than a waterbody centroid or the island itself. [Whistler municipality](https://www.whistler.ca/parks-recreation-culture/parks/lost-lake-park/) identifies the beach as a visitor area; its mapped beach polygon was used instead of the lake centre, not as a vehicle entrance.
- Added two distinct, ungraded places: [Chicago Starbucks Reserve Roastery](https://www.starbucksreserve.com/locations/chicago-roastery) at 646 Michigan Avenue and [Columbia Icefield Skywalk](https://prod.banffjaspercollection.com/attractions/columbia-icefield/faqs/) as the mapped viewing attraction. The latter is accessed via a shuttle from the Discovery Centre, not direct parking or a glacier visit. No opening times, admission, quality grades, or road access are inferred.
- Retained 17 existing pins: all five Los Angeles candidates, Navy Pier, Buckingham Fountain, all five San Diego candidates, Athabasca Falls, Maligne Canyon, Peak 2 Peak Gondola, Sea to Sky Gondola, and Joffre Lakes. The Farmers Market was already available in the final catalogue, so no duplicate or replacement.
- Held seven: Athabasca Glacier (ice geometry, not a visitor arrival point; broad Columbia Icefield entry already exists), Stawamus Chief (submitted OSM way is a gravel track, not a confirmed peak or named trailhead; [BC Parks](https://bcparks.ca/stawamus-chief-park/) distinguishes multiple access routes), and five unresolved rechecks (17END, Cudugnon Cave, Tibetan refugee settlement, Kandyan dance venue and Napoleon Square). The existing independently verified Cudugnon Cave pin is not removed.
- Verified OSM feature identities, tagged addresses, geometry and source versions; map data © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). No changes to existing verified coordinates.

## 2026-12-24 Overture·위키데이터로 남은 빈 좌표 대조

- 앱 전체 일정 시뮬(358권역×4동행)에서 4박5일 가운데 날이 통째로 비는 경우가 151건이었고, 원인은 좌표가 없어 자동 배치에서 빠지는 명소(식당 제외 1,715곳)였다.
- [Overture Maps](https://docs.overturemaps.org/attribution) 장소 자료 2026-12-16.0(공개 S3, 무료)에서 권역 중심 ±1.4° 안 이름을 대조해 321곳을 넣었다. 기준: 영문명(괄호·쉼표 뒤 지명 뗀 형태 포함)이 Overture 이름과 정확히 같을 것, 같은 이름 후보가 3km 넘게 흩어지면 제외, 신뢰도 0.6 미만·영업 종료 제외, 여행사·전문 서비스·행사업체·부동산 등 업체 분류 제외, 같은 이름의 위키데이터 항목이 권역 500km 안에 있는데 5km 넘게 떨어지면(동명 다른 장소) 제외. 레코드는 출처 URL과 `GERS ID@배포판`을 남겼다. 범위 중심 대표점이며 입구가 아니다. 출처 표기: Meta·Microsoft 등 CDLA Permissive 2.0, Foursquare Apache 2.0, AllThePlaces CC0.
- [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) P625(CC0)로 164곳을 더 넣었다. 영문 위키백과 문서명 또는 영문 이름표가 같은 항목 중 권역 중심 150km 안이고 후보가 3km 안에 모일 때만. 도시·마을·강·호수·길·국립공원·군도·열차 노선처럼 한 점으로 찍기 어려운 분류는 뺐다. 레코드에 QID를 남겼다.
- 한 줄씩 한글명·영문명·자료 이름을 확인했다. 한글명과 영문명이 다른 곳(타옹 블루 라군/Taktak Falls, 쿠쿠사이 데크/Cunca Wulang 등), 이전 검수 보류(프리덤 트레일·트롤퉁가·스보르노스티 광장·키린디 숲·옥룡설산·불로그 도스 섬), 피오르·큰 호수·강 유람은 넣지 않았다.
- 이어서 대표 명소(S·A·패키지 필수) 중 빈 좌표 507곳을 위키데이터 한글·영문 이름표로 다시 찾아 13곳(백두산 천지 북파·서파, 다합 블루홀, 프리즌 아일랜드 등)을 더 넣었다. Overture 한글 이름(names.common ko)은 해당 장소가 없었다.
- 결과: 식당 제외 빈 좌표 1,715 → 약 1,217곳. 남은 곳은 미확인.

## 2026-12-25 Oceania daily coordinate review

- Read-only sheet review: 30 rows (23, 28, 59, 81, 207 and 643–667). The final catalogue, including independently added pins on main, was compared before editing. Verified OSM feature names, tags, geometry and versions, and Bondi Beach Wikidata P625. All OSM sources are © [OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). Building and polygon points are not verified entrances.
- Added four distinct ungraded sights: [Mrs Macquaries Point](https://news.cityofsydney.nsw.gov.au/articles/free-things-to-do-in-sydney), [St Paul's Cathedral](https://cathedral.org.au/explore/visitor-information/), [Fitzroy Gardens](https://whatson.melbourne.vic.gov.au/things-to-do/fitzroy-gardens), and [Kuranda Scenic Railway](https://www.ksr.com.au/the-rail-experience/our-railway-stations/cairns) at its Cairns departure station. No new prices, hours or grade claims. Filled the blank Michael Joseph Savage Memorial Park pin ([Auckland Council](https://ourauckland.aucklandcouncil.govt.nz/news/2022/06/five-stellar-spots-to-see-the-stars-this-matariki/)).
- Corrected only the exact three superseded legacy coordinate tuples: Phillip Island generic island pin to the [Penguin Parade visitor centre](https://www.penguins.org.au/visit/getting-there/); Cairns Esplanade generic promenade point to the [actual Lagoon pool](https://www.cairns.qld.gov.au/experience-cairns/parks-beaches-community-venues/swimming%2C-beaches-and-fishing/public-swimming-pools); Walter Peak mountain point to the [farm's Colonel's Homestead](https://www.realnz.com/en/destinations/walter-peak-high-country-farm/) as a visitor-site representative, not a farm entrance, and reached by boat. Original IDs and grades preserved.
- Retained 15 existing places: Opera House, Harbour Bridge, Bondi, Flinders Street station, Twelve Apostles, Skyrail, Barron Falls, Kuranda village, Sky Tower, Mission Bay, Auckland Harbour Bridge, Skyline Gondola, Queenstown Gardens, Arrowtown, and Kawarau Bridge. Did not duplicate them. Held Echo Point (existing broad Blue Mountains excursion; itinerary-specific substitution needs a separate review), Cornwall Park (overlaps One Tree Hill outing), and the five unchanged unresolved rechecks (Softfoot Farm, Moore River Estuary Lookout, Lake Ashi multi-pier cruise, Batam mangrove, Aurora Village observation camp).

## 2026-12-26 Northeast Asia daily coordinate review

- Read-only 30-row batch (84, 87, 117, 118, 121 and 668–692), final catalogue at 978644b. Seven changes: six existing blanks and one new ungraded park. No grade, hours or price changes. All OSM objects were independently queried for exact names, feature types, coordinates and versions; OSM contributors, [ODbL](https://www.openstreetmap.org/copyright). Area representative points are not entrances or verified road access.
- Added [Daguan Park](https://chinakunming.travel/en/destinations/item/33172/daguan-park), not a separate duplicate pavilion. Filled existing IDs for [Shibati](https://english.cq.gov.cn/specials/Eat/NightMarkets/202608/t20260813_15929823.html), [Baga Gazriin Chuluu](https://montsame.mn/en/article/mpost-406280) (protected rock landscape, representative only; use local guide for access), [Tamatorizaki viewpoint](https://ishigaki-navi.okinawa/sightseeing/39b/), [Ishigaki Cave](https://www.ishigaki-cave.com/) (verified OSM node 4331964093 with matching official address rather than unverified Wikidata coordinate), [Yukishio Salt Museum](https://mice.okinawastory.jp/en/en-service/service-all/s-174/?lang=ko), and [Tooriike Ponds](https://visitokinawajapan.com/destinations/miyako-islands/shimoji-island/) (one pond representative, not a swimming or entry point).
- Retained 13 existing places: Stone Forest, Yuantong Temple, Green Lake, Hongyadong, Liziba (station, not entrance guarantee), Jiefangbei, Three Natural Bridges, Yolyn Am, Kabira Bay, Yaima Village, Higashi-Hennazaki, Ikema Bridge, Irabu Bridge. No duplicate added and no existing pin changed on a different feature scope alone.
- Held five fresh rows: Western Hills Dragon Gate source is a quarter, not grotto; Ciqikou source is its metro station, not old town; Gobi Gurvansaikhan is an enormous national park and the generic node is not visitor access; Ongi Monastery comprises two ruins and the proposed pin could not be independently confirmed; Banna viewpoint overlaps existing Banna Park visit. Also held five unchanged unresolved rechecks (Bintan Blue Lake, Komodo Manta Point, Mini Bali, Batam Zoo Paradise, Coron Coral Garden). No Sheet edits.


## 2026-12-28 일일 검수표 대조

- 기존 미확인 소프트풋 팜 1곳 신규 추가. [남호주 공식 관광 안내](https://southaustralia.com/products/fleurieu-peninsula/tour/softfoot-alpaca-farm)의 공개 GeoCoordinates와 [지역 관광 안내](https://fleurieupeninsula.com.au/products/fleurieu-peninsula/tour/softfoot-alpaca-farm)의 좌표 및 [빅터 하버 관광 안내](https://visitvictorharbor.com/venue/softfoot-alpaca-farm/)의 594 Sawpit Road 주소를 대조했다. 시설 대표점이며 입구는 아니다.
- 23곳 기존 좌표 유지, 6곳 보류(기자 대피라미드는 기존 피라미드 단지와 중첩, 테이블 마운틴은 하부 관광 안내 지점과 정상 대표점이 다름, 그 외 미확인 4곳은 단일 방문지 좌표 미확정).


## 2026-12-31 일일 검수표 대조

- 30건 검수 (793–817번 및 기존 미확인 5건). 골드코스트/브리즈번은 기존 `aus-goldcoast`, 괌은 `gua-tumon` 권역으로 대응하며 새 권역을 만들지 않았다.
- 기존 ID 3곳 교정: [서퍼스 파라다이스](https://www.goldcoast.qld.gov.au/Things-to-do/Gold-Coast-beaches/Beach-locations/Surfers-Paradise)는 해변 대신 내륙 주거지 중심점이었던 것을 해변 대표점으로, [투몬 비치](https://www.visitguam.com/listing/tumon-beach/5619/)는 만의 수면 좌표 대신 해변 대표점으로, [에이번강 펀팅](https://www.christchurchattractions.nz/punting/)은 하류 강 좌표 대신 연중 운행하는 Antigua Boat Sheds(2 Cambridge Terrace) 대표점으로 교정. 계절별 다른 승선장도 있어 입구로 단정하지 않는다.
- 기존 좌표 누락 1곳: [이나라한 자연풀장](https://www.visitguam.com/listing/inal%C3%A5han-pools/5610/)은 Route 4의 자연풀장 안내 지점(OSM 정보 표지, 인근 캠프장 이름과 대조)을 시설 대표점으로만 등록. 물속 좌표/입수 위치나 안전을 보장하지 않는다.
- 신규 2곳: [스토리 브리지](https://heritage.brisbane.qld.gov.au/heritage-places/2054) 및 [브리즈번 시청](https://www.brisbane.qld.gov.au/libraries-venues-and-facilities/venue-and-places/brisbane-city-hall-and-king-george-square). 시청의 원 검수표는 시계탑이므로 건물 자체 OSM way 10836280 v35로 확인했다. 미평가 등급 유지.
- 기존 18곳 유지. 레드우드 숲은 기존 광역 숲 좌표와 새 숲 대표점이 다르나, [공식 안내](https://redwoods.co.nz/info/how-to-get-there/)에 여러 접근로가 있어 방문자 센터가 아닌 숲 중심점으로 교체하지 않았다(보류). 기존 미확인 4곳(Moore River Estuary Lookout, Ashi cruise, Batam mangrove forest, Aurora Village) 보류. 12/28 소프트풋 팜은 기존 PR #192로 처리하여 중복 추가하지 않았다. 검수표는 수정하지 않음.


### 2027-01-02 Southeast Asia review (30 rows)

- Added the distinct [Mactan Shrine (Liberty Shrine)](https://philhistoricsites.nhcp.gov.ph/registry_database/site-of-the-battle-of-mactan-liberty-shrine/) in the existing Cebu region, using Wikidata Q46509377 Earth P625 (CC0, revision 2571122483), corroborated by the park mapping [OSM way 538178017 v6](https://www.openstreetmap.org/way/538178017). The point represents the memorial park, not an entrance or an individual statue; separate from the existing island-hopping activity.
- Retained 24 existing pins, including Cudugnon Cave's verified entrance. Resolved sheet region aliases (Nha Trang → NT, Cebu → phi-cebucity, Bali → ind-ubud). Existing valid representative pins are not replaced by different feature points.
- Held five: Istana Negara's submitted point is the restricted palace grounds, not a verified public photo/visitor stop ([Tourism Malaysia](https://ebrochures.malaysia.travel/en/kuala-lumpur/04-12-doing-the-sights/)); 17END, Tibetan refugee camp, Kandyan dance centre and Napoleon Square lack a unique verified visitor location. No photo GPS or sheet modifications.
