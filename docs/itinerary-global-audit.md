# Worldwide itinerary QA baseline

This audit checks the planner's output, not the operating status or the real-world importance of any place. Baseline: PR #136, default sightseeing/rest themes, two adults and a child aged four, starting 2027-05-10. Across 358 regions, three trip lengths (2, 3, 5 nights) and three paces: **3,222 schedules, zero duplicate automatically scheduled place IDs, zero without an existing editorial landmark**.

For the standard 3-night case, **47 regions had an explicitly full-day editorial candidate but none of those candidates were selected**. This is a review queue, not a list of places to force into production. For example, a nightlife district may be mistagged as a full-day visit; a genuine landmark may share a day with a distinct tour or need a full-day reservation.

| Region | Registered full-day candidates not selected |
| --- | --- |
| 삿포로 (`jap-sapporo`) | 스스키노 |
| 오키나와 (`jap-naha`) | 고우리 대교·고우리섬 |
| 하노이 (`vie-hanoi`) | 하롱베이 |
| 호치민 (`vie-hochiminhcity`) | 메콩 델타(미토) |
| 무이네 (`vie-muine`) | 타꾸산 |
| 베이징 (`chi-beijing`) | 만리장성(바다링·무톈위) |
| 칭다오 (`chi-qingdao`) | 라오산 |
| 싼야(하이난) (`chi-sanya`) | 우지저우섬 |
| 청두 (`chi-chengdu`) | 러산 대불 |
| 하와이(호놀룰루) (`uni-honolulu`) | 쿠알로아 랜치 |
| 로스앤젤레스 (`uni-losangeles`) | 유니버설 스튜디오 할리우드 |
| 라스베이거스 (`uni-lasvegas`) | 그랜드 캐니언 · 앤털로프 캐니언 · 홀스슈 벤드 · 자이언 국립공원 |
| 시애틀 (`uni-seattle`) | 레이니어산 |
| 방콕 (`tha-bangkok`) | 아유타야 유적 |
| 치앙마이 (`tha-chiangmai`) | 코끼리 보호구역 |
| 코사무이 (`tha-kosamui`) | 앙통 해양국립공원 · 꼬따오 스노클링 |
| 끄라비 (`tha-krabi`) | 4섬 투어(포다섬) · 홍섬 · 피피섬 |
| 후아힌 (`tha-huahin`) | 카오 삼 로이 엿 국립공원 |
| 마닐라 (`phi-manila`) | 따가이따이 따알 화산 · 팍상한 폭포 |
| 보홀 (`phi-tagbilaran`) | 발리카삭섬 · 버진 아일랜드 |
| 엘니도(팔라완) (`phi-elnido`) | 시미즈 아일랜드 |
| 가오슝 (`tai-kaohsiung`) | 치진섬 |
| 자카르타 (`ind-jakarta`) | 타만 미니 |
| 바르셀로나 (`spa-barcelona`) | 몬세라트 |
| 마드리드 (`spa-madrid`) | 톨레도 · 세고비아 수도교 |
| 쿠알라룸푸르 (`mal-kualalumpur`) | 겐팅 하이랜드 |
| 시드니 (`aus-sydney`) | 블루 마운틴 · 포트스티븐스 사막 |
| 골드코스트(브리즈번) (`aus-goldcoast`) | 씨월드 골드코스트 · 무비월드 |
| 인스브루크 (`aus-innsbruck`) | 스와로브스키 크리스탈 월드 |
| 뮌헨 (`ger-munich`) | 노이슈반슈타인 성 |
| 프랑크푸르트 (`ger-frankfurt`) | 하이델베르크 성 · 라인강 계곡(뤼데스하임) |
| 홉스골 (`mon-khatgal`) | 홉스골 국립공원 |
| 몬트리올 (`can-montreal`) | 몽트랑블랑 |
| 케이프타운 (`sou-capetown`) | 하우트 베이(물개섬) |
| 요하네스버그 (`sou-johannesburg`) | 필라네스버그 사파리 · 선시티 |
| 산호세 (`cos-sanjos`) | 이라수 화산 국립공원 · 아레날 화산 |
| 난디 (`fij-nadi`) | 데나라우섬 · 마마누카 제도 |
| 파리 (`fra-paris`) | 베르사유 궁전 |
| 니스 (`fra-nice`) | 모나코 몬테카를로 |
| 로마 (`ita-rome`) | 바티칸 박물관·시스티나 성당 |
| 밀라노 (`ita-milan`) | 코모 호수 |
| 시칠리아 (`ita-palermo`) | 에트나 화산 · 시라쿠사(오르티지아섬) |
| 산토리니 (`gre-fira`) | 칼데라 요트 투어 |
| 아부다비 (`uni-abudhabi`) | 페라리 월드 |
| 사마르칸트 (`uzb-samarkand`) | 샤흐리삽스(아크사라이 궁전) |
| 카이로 (`egy-cairo`) | 칸 엘 칼릴리 |
| 마사이마라(나이로비) (`ken-nairobi`) | 나쿠루 호수 국립공원 |

For each region, verify the stop or circuit with an official visitor guide or operator, distinguish overnight areas and individual sights from full-day routes, and add a regression for any must-visit course before automatic placement. Do not treat missing selection as proof of bad itinerary quality by itself.
