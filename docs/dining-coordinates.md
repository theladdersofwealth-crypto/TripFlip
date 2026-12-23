# 검증 식당 좌표 (2026-12-23)

- 자료: Overture Maps 장소(places) 2026-12-16.0 배포, 권역 중심 ±0.45° 안에서 음식·시장 분류만 받음(공개 S3, 무료).
- 라이선스: 출처별 CDLA Permissive 2.0(Meta·Microsoft·BrightQuery·Uberall), Apache 2.0(Foursquare), CC0(AllThePlaces). 출처 표기는 /data-status.
- 넣는 기준: verifiedDining의 현지·영문·한글 이름이 Overture 이름과 정확히 같거나, 지점명(…店·館)을 뗀 이름이 같거나, 한쪽이 다른 쪽의 앞부분이고 길이 비율 0.7 이상. 영업 중 아닌 곳 제외. 같은 이름 후보가 500m 넘게 흩어져 있으면(여러 지점·동명) 넣지 않고 미확인.
- 결과: 좌표 없던 1,058곳 중 562곳. 일반 이름으로만 맞은 2곳은 손으로 뺌.
- 파일: src/data/diningCoordinates.json = id → [위도, 경도, Overture ID, "출처 · 라이선스"]. 기존 좌표는 덮지 않음.
