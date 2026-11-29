# 식당 12권역 재검수 (2026-11-29)

원본: 로컬 커밋 `25d2966`의 신규 143행. 앱 기준: `f2d1686` (`main`).
결과: **80행 확인됨 추가**(기존 1,010건 유지 → 총 1,090건), **63행 보류(`확인 중`)**. 별도 검수 원장 [dining-review-2026-11-29.json](../data/dining-review-2026-11-29.json)은 앱과 미식 점수에서 읽지 않는다.

| 권역 (`id`) | 기존 | 재검수 확인됨 (누적) | 보류 (`확인 중`) | 중복 | 주요 보류 사유 |
| --- | ---: | ---: | ---: | ---: | --- |
| 샤먼 (`chi-xiamen`) | 1 | 3 (4) | 11 | 0 | 상무부 첫 화면·법인 사이트 지점 미특정(`黄则和`), 포털 루트(`褚家园`), 미쉐린 동음 타 업장(`饮庐` vs 후리구 `银鹭`), 쓰밍구 복수 지점(`好清香`, `堂宴`), 직접 공식 출처 미확인 6곳 |
| 칭다오 (`chi-qingdao`) | 4 | 0 (4) | 11 | 0 | 기업 루트·기존 맥주박물관(`chi-qingdao-718`) 부지 혼재(`TSINGTAO 1903 덩저우루점`), 개별 공식 지점 출처 미확인 10곳 |
| 시안 (`chi-xian`) | 5 | 0 (5) | 10 | 0 | 구 동대가 매장 폐점·동관정가 본점 불일치(`老孙家`), 상무부 첫 화면·모기업 사이트 내 개별 지점 미기재(`同盛祥`, `德发长`, `西安饭庄`, `春发生`), 공식 지점 출처 미확인 5곳 |
| 싼야 (`chi-sanya`) | 5 | 0 (5) | 10 | 0 | 싼야만 란하이쇼핑광장 지점 폐점·말소(`沿江海南鸡饭店`), 개별 공식 식음 출처 미확인 9곳 |
| 다낭 (`DN`) | 8 | 5 (13) | 3 | 1 | 기존 상호 중복 ID 공존(`Mì Quảng 1A`: `vie-danang-x28`·`wv-0eb5602c7857b15df6`), 다지점 미특정(`Mì Quảng Bà Mua`, `Cộng Cà Phê` 기존 `vie-danang-x24`) |
| 푸꾸옥 (`PQ`) | 8 | 4 (12) | 4 | 1 | 기존 `vie-phuquoc-x16`(망고베이 레스토랑) 중복(`On The Rocks`), 2026-02-28 임대 만료 폐장(`Chợ đêm Phú Quốc`), 상호 전환(`Nhà hàng Gió Biển` → `Sunset Story`), 즈엉동 다지점(`Bún Quậy Kiến Xây`) |
| 코타키나발루 (`mal-kotakinabalu`) | 8 | 0 (8) | 7 | 0 | 힐탑·가야 매장 혼기(`Fatt Kee`), 공식 웹사이트·관광청 현행 운영 근거 부족 6곳 |
| 베네치아 (`ita-venice`) | 0 | 13 (13) | 2 | 0 | 산 마르코 지구 내 복수 매장(`Pasticceria Rosa Salva`), 개별 공식·가이드 출처 부재(`Osteria All'Arco`) |
| 뮌헨 (`ger-munich`) | 0 | 14 (14) | 1 | 0 | 기재 건물(슐라스티카하우스) 폐점 후 Tal 38 이전(`Haxnbauer`) |
| 암스테르담 (`net-amsterdam`) | 0 | 15 (15) | 0 | 0 | 보류 없음 (전수 개별 공식·지점 출처 확인) |
| 아테네 (`gre-athens`) | 0 | 13 (13) | 2 | 0 | 도메인 혼용·매장 이전(`Ο Κώστας`), 모나스티라키 지점 활성 공식 출처 미확인(`Ο Θανάσης`) |
| 밴쿠버 (`can-vancouver`) | 0 | 13 (13) | 2 | 0 | 2026-09-20 부지 재개발 영구 폐장(`Richmond Night Market`), 섬 전체 명소 ID와 공설시장 1대1 덮어쓰기 보류(`Granville Island`) |
| **합계** | **39** | **80** (119) | **63** | **2** | 출처 불충분 46 · 지점 모호 10 · 폐장/이전/전환 5 · 중복 2 |

- 출처 미기재(49곳), 공유 링크(13곳, 이 중 중국 상무부 첫 화면 `zhlzh.mofcom.gov.cn` 7곳), 단일 링크(81곳) 전수를 직접 공식 웹사이트·지점 페이지·개별 미쉐린 가이드·공공 관광 포털 기준으로 재검증했다.
- 단순 뉴스 재전재나 기업 대표 첫 화면만 있는 경우 확정하지 않고 `'확인 중'`으로 분리했다.
- 확인된 출처에서 직접 입증되는 대표 메뉴(`signature`)와 가격대(`priceLevel`)만 남기고 나머지는 비웠다(`[]`, `null`). `cuisine`의 미쉐린 스타·비브 구르망·중화노자호·창업연도 수식어를 제거했으며 평점·후기·사진·주소·전화·영업시간은 저장하지 않았다.
- 기존 검증 식당 1,010건, 기존 `pendingDining.json` 44건, 저장 장소 ID·좌표·Wikivoyage CC BY-SA 4.0 출처, 추천·일정 로직은 그대로 유지했다. 미식을 선택하지 않은 조건에서 전체 358개 권역의 추천 순위·점수·상위 명소는 변경 전과 동일하다.

## 다음 전 세계 권역 작업 순서 (전체 358권역 기준)

1. **2차 (1차 미달 권역 보충 + 기존 10~14건 시범·메인 핵심 권역 31곳 `countCap(15)` 보강)**
   - 이번에 보류 비중이 높았던 `chi-qingdao`(4)·`chi-xiamen`(4)·`chi-xian`(5)·`chi-sanya`(5)·`mal-kotakinabalu`(8)·`PQ`(12)·`DN`(13)·`ita-venice`(13)·`gre-athens`(13)·`can-vancouver`(13)·`ger-munich`(14) 보충 후, `HK`(10)·`nor-garapan`(10)·`OS`(11)·`jap-fukuoka`(11)·`jap-sapporo`(11)·`vie-hanoi`(11)·`vie-hochiminhcity`(11)·`tha-bangkok`(11)·`tha-phuket`(11)·`phi-cebucity`(11)·`ind-ubud`(11)·`gua-tumon`(11)·`fra-paris`(11)·`ita-rome`(11)·`jap-tokyo`(12)·`tai-taipei`(12)·`sin-singapore`(12)·`mal-kualalumpur`(12)·`spa-barcelona`(13)·`tha-pattaya`(14)·`aus-sydney`(14) 순 보강.
2. **3차 (미등록 `메인` 27개 권역 구축)**
   - **3-A (인천 직항 보유 5곳 우선)**: `phi-manila`, `mon-ulaanbaatar`, `lao-vientiane`, `lao-luangprabang`, `uzb-tashkent`.
   - **3-B (유럽·북미·오세아니아·동북아 주요 거점 12곳)**: `ger-berlin`, `swi-zurich`, `swi-interlaken`, `cro-dubrovnik`, `slo-ljubljana`, `fin-helsinki`, `bos-sarajevo`, `can-toronto`, `mex-cancn`, `new-auckland`, `new-queenstown`, `chi-zhangjiajie`.
   - **3-C (현재 검증 식당 0건 지역권 `메인` 10곳)**: `mal-mal`, `sri-colombo`, `kaz-almaty`, `dom-puntacana`, `cos-sanjos`, `sou-capetown`, `mau-portlouis`, `egy-cairo`, `fij-nadi`, `pal-koror`.
3. **4차 (인천 직항 연계 `뎁스` 19곳 + 미개척 남미 10개 권역)**
   - `uni-sanfrancisco`, `jap-kumamoto`, `jap-kanazawa`, `jap-takayama`, `tai-hualiencity`, `phi-angelescity`, `vie-halong`, `vie-sapa`, `vie-ninhbinh`, `vie-muine`, `tha-huahin`, `mal-melaka`, `uzb-samarkand`, `uzb-bukhara` 등 및 `south-america` 권역.
4. **5차 (잔여 전 세계 `뎁스` 248개 권역 순차 확장)**
   - 동북아(27) → 동남아(37) → 유럽(89) → 북미(27) → 오세아니아·중동·아프리카·남아시아·중앙아시아·중미 잔여 `뎁스` 순 진행.
