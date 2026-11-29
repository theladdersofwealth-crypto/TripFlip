# 유럽 직항 항공 가격 누락 점검

2026-11-29 운영 수집기 /summary(갱신: 12:00 UTC)와 /flight-latest 확인. KRK, BER, BUD, PRG 수집 요약 없음. FRA는 2027년 1월 직항 왕복 1인 1,177,000원(수집 표본 4회)만 확인. 11월에 수집기는 4월까지만 조회했으며 이 값은 다른 달이나 특정 날짜의 예약가가 아니다.

| 여행지 | 항공 처리 |
| --- | --- |
| 프라하 | ICN ↔ PRG 개별 월 조회 추가. [프라하 공항의 서울 직항 안내](https://www.prg.aero/en/seoul). |
| 부다페스트 | ICN ↔ BUD 개별 월 조회 추가. [부다페스트 공항의 서울 직항 안내](https://www.bud.hu/en/mediacenter/airport-news/asiana-airlines-launches-budapest-seoul-flight.html). |
| 하이델베르크 | 앱의 관문 공항 ICN ↔ FRA 개별 월 조회 추가. [공항~하이델베르크 열차](https://www.bahn.de/reisen/view/verbindung/flughafen-frankfurt/heidelberg.shtml)는 별도이며 새 항공가에 포함하지 않는다. |
| 베를린·크라쿠프 | 인천발 양방향 직항 왕복 확인 가격이 없다. 경유나 다른 공항 가격을 해당 도시 직항가로 넣지 않는다. |

기존 시범 5곳 및 전체 검색은 유지한다. 인천발 3개 노선을 기존 6시간 스케줄에 1개씩 돌려 노선별 18시간 간격, 이번 달 포함 8개월을 개별 조회한다. 회차당 외부 가격 조회 36→44건. [Travelpayouts 문서](https://support.travelpayouts.com/hc/en-us/articles/203956163-Aviasales-Data-API)의 최근 검색 캐시이므로 개별 조회도 결과를 보장하지 않는다. 출발월 일치·왕복·양방향 0회 경유 검증을 통과하는 값만 기존 집계에 반영한다. 이 작업은 실시간 예약가 API 추가나 가격 하드코딩을 하지 않는다. 수집 Worker 배포 후 해당 노선별 실제 응답과 /summary를 별도 확인해야 한다.
