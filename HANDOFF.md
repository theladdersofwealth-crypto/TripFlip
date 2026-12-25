# TripFlip 인수인계

다른 개발자나 AI가 이 저장소를 기준으로 이어서 편집할 수 있도록 정리한 문서입니다.

## 서비스 목표

목적지를 정하지 못한 사용자가 여행 시기·박수·다양한 동행·서로 다른 취향·전체 예산을 선택하면 권역을 추천합니다. 권역 선택 후 관광·식사 일정을 바꾸고, 항공·숙소 검색을 거쳐 계획을 저장합니다.

무료 운영이 원칙입니다. 사용자 조회마다 유료 AI API를 호출하거나 새로운 유료 서비스를 연결하지 않습니다. 현재는 Next.js/React/TypeScript의 계산 코드와 정적 데이터로 실행됩니다.

## 저장소와 실행

- 저장소: https://github.com/theladdersofwealth-crypto/TripFlip
- 운영 주소: https://tripflip.co.kr (Cloudflare Pages 정적 배포 + Cloudflare Workers `auth`·`collector`·`stats`)
- 기본 브랜치: `main`. 앱은 정적 내보내기(`output: "export"`, 결과 `out/`)라 Cloudflare Pages 무료 플랜(상업적 이용 가능)에 그대로 올라갑니다.
  - Cloudflare Pages 설정: 빌드 명령 `npm run build`, 출력 폴더 `out`, 환경변수 `NODE_VERSION=22`. `data` 브랜치는 배포 제외.
  - `/r/<권역>/day/<n>`(하루 시간표)와 `/trip/<id>`는 `public/_redirects`로 껍데기 페이지 하나(`/r/_/day/_`, `/trip/_`)가 처리하고, 화면이 실제 주소에서 값을 읽습니다. 권역×30일 페이지를 미리 만들면 Pages 파일 한도(2만 개)에 걸리기 때문입니다. 개발 서버에서는 전체 주소를 만듭니다.
  - `/trip/<id>`는 첫 MVP 형식 여행(`tripflip:v1`)을 지금 계획 형식으로 옮긴 뒤(`migrateLegacyTrips`) 일정판이나 내 여행으로 보냅니다. 옛 추천 엔진은 삭제했습니다.
- 개발은 별도 브랜치와 PR에서 진행합니다. main에 병합하면 Cloudflare Pages가 자동 배포하니, 실제 배포 여부는 Pages 배포 기록과 운영 화면으로 확인합니다.
- Node 24 이상, Python 3.10 이상을 사용합니다. API 키 없이 실행할 수 있습니다.

```bash
npm ci
npm run dev
```

## 어디를 고치면 되는가

| 작업 | 주요 파일 |
|---|---|
| 첫 조건 입력 | `src/app/page.tsx`, `src/components/DateEditor.tsx`, `src/components/CompanionChooser.tsx` |
| 구성원별 상세 설정 | `src/components/PartyEditor.tsx`, `src/lib/travelParty.ts` |
| 권역 점수·경비 | `src/services/regionScore.ts` |
| 결과 카드 | `src/app/results/page.tsx` |
| 일정판·장소/식당 선택 | `src/app/r/[id]/page.tsx`, `src/services/planner.ts` |
| 하루 시간표 | `src/app/r/[id]/day/[n]/page.tsx`, `src/services/itineraryV1.ts` |
| 항공·숙소 링크 | `src/app/book/[id]/page.tsx`, `src/services/booking.ts` |
| 계획 저장·복원·내보내기 | `src/lib/flow.ts`, `src/lib/boards.ts`(일정판 불러오기), `src/lib/planDownload.ts`, `src/app/my-trips/page.tsx` |
| 권역 목록·비행시간(가벼운 화면용) | `src/services/regions.ts` — 첫 화면 등은 `regionScore` 대신 이것을 씁니다 |
| 공통 스타일 | `src/app/globals.css` |

## 현재 자료와 한계

- 시범 5권역과 세계 권역을 합쳐 총 358권역·약 5,870개 관광 장소 및 최근 5년(2021~2025) 기후 자료를 포함합니다. 전체 자료의 권리·정체성·최신성 검수는 순차 진행 중입니다.
- Wikidata에서 시범 5권역·10장소의 이름·좌표를 출처 확인했습니다. 품질 등급이나 현장 접근성까지 확인한 것은 아닙니다.
- Wikivoyage 식당 105곳·카페 12곳(총 117곳)과 67권역의 지도 존재·영업 확인 식당·카페 1,010곳(검수 대기 44곳 별도)을 연결했습니다.
- 자동 동선 배치는 좌표가 확인된 후보만 사용하며, 좌표가 없는 후보는 위치 확인이 필요하다고 표시합니다. 예외(2026-12-25 결정): 대표 명소(S·A·패키지 필수)는 좌표가 없어도 자동 배치하고 이동시간을 "좌표 미확인 · 참고"로 표시합니다.
- 비행시간은 거리 기준 어림이라 화면에 "직항"이라고 쓰지 않습니다. 도착 공항이 권역에서 100km 이상 떨어진 76곳은 `src/data/regionGateways.ts`(OurAirports 좌표)로 "○○ 공항 도착 · 직선 약 N km 이동"을 함께 보여 주고, 비행시간도 그 공항까지로 잽니다(2026-12-25).
- 좌표가 150m 안인 반나절 관광지는 같은 곳으로 보고 일정에 한 번만 넣습니다(`sameSiteIds`). 150m를 넘는 같은 장소(천안문·톈안먼 광장 등)는 `src/data/sameSite.ts`에 손으로 적습니다. 추천 카드의 대표 명소는 상위 10곳만 실제 일정판과 맞춥니다(`src/lib/cardLandmark.ts`).
- 여행지 페이지(`/r/<id>`)는 검색 로봇용으로 명소·월별 기후·3박 4일 예시 일정을 HTML에 미리 넣습니다(`RegionGuide.tsx`, 빌드 때 계산). 서버 컴포넌트라 `livePrices`(use client)를 부르는 경비 계산은 넣지 않았습니다.
- 비회원 기록: 같은 기기에서는 마지막 사용 뒤 7일 동안 검색 조건·일정판을 남깁니다(`GUEST_KEEP_KEY`, `resumeGuestState`). 로그아웃·탈퇴·7일 경과 시 지웁니다. 가입 안내 팝업은 저장을 누를 때만 뜹니다.
- 제휴 링크는 누르는 순간 Sub-ID(`tf_화면_버튼_권역`)를 붙입니다(CJ `sid`, Travelpayouts `sub_id`, `src/lib/affiliateSubId.ts`).
- 통계 Worker `/e`는 운영 주소(와 localhost) Origin만 받고, IP당 시간 600번·기기당 하루 300번까지 셉니다. 배포는 `workers/stats`에서 `npx wrangler deploy`가 필요합니다.
- 추천 순위 10위 안에는 같은 나라를 3곳까지만 두고, 넘친 곳은 점수순을 지키며 10위 뒤로 보냅니다(2026-12-25 결정).
- 식당 원문은 `data/imports/sources/wikivoyage`, 앱 데이터는 `public/dining/catalog.json`, `src/data/verifiedDining.json`, `src/data/dining.ts`에 있습니다. Wikivoyage 자료는 CC BY-SA 4.0의 출처 표시·변경 표시·동일 조건 공유를 유지해야 합니다.
- 가이드·지도 등록은 현재 실시간 영업·전체 메뉴·가격·아기의자·키즈메뉴 보장을 뜻하지 않습니다. 별점·가족 등급·편의시설을 임의로 채우면 안 됩니다.
- 실시간 날짜별 확정 항공·숙박 요금, 숙소 청결 세부평점·정원, 실제 도로 이동시간은 연결되지 않았습니다. 외부 예약 링크는 제휴 링크(CJ·Travelpayouts·이심모아)와 일반 검색 링크를 함께 사용합니다.
- 비회원 계획은 해당 기기·브라우저에 저장하며, 소셜 로그인(구글·카카오·네이버, `workers/auth`) 회원은 `workers/stats`를 통해 계정에 동기화됩니다.

## 데이터 갱신

```bash
npm run catalog:extract
npm run catalog:build
npm run dining:build
```

`data/generated/`의 원본 보관·SQLite·검수 작업 파일은 Git에서 제외됩니다. 승인한 공개 자료만 `public/catalog/`로 내보냅니다. 식당 갱신은 원문 해시와 리비전을 검사하고 `data/generated/dining.sqlite` 및 정적 JSON을 생성합니다. 새 원문을 받으면 조회 시각·라이선스·레코드 내용을 다시 확인해야 합니다.

## 반드시 유지할 동작

1. 가족 조합별 DB를 만들지 않고 구성원 조건을 조합해 계산합니다. 성인 자녀는 실제 나이가 18세 이상이면 성인 인원에 반영합니다.
2. 관계·성별·나이만으로 취향이나 보행 능력을 단정하지 않습니다. 구성원 8유형 판정 0점(불가)은 후보에서 빼고(2026-12-23 결정), 판정이 없는 장소는 빼지 않습니다. 방문장소 점수는 `planner.evaluate`(가치 50·테마 30·날씨 10·이동 10 × 동행 계수) 하나입니다.
3. 숙박비는 박수, 식비는 여행일수로 계산합니다. 객실 수 미정 시 비용 가정은 실제 투숙 정원 보장이 아닙니다.
4. 기존 저장 계획과 고정 칸을 보존합니다. 새 데이터의 좌표를 모른다고 도시 중심으로 대신 채우지 않습니다.
5. 첫 화면과 선택창의 기본 조작을 간단하게 유지하고, 세부 설정·점수 설명·출처는 펼쳐볼 수 있게 합니다.

## 검증

```bash
npm run typecheck
npm test
npm run test:catalog
npx playwright install chromium
npm run test:e2e
npm run build
```

2026-12-23 기준 TypeScript 테스트 283개, E2E 52개가 통과합니다(Python 테스트는 `npm run test:catalog`). E2E는 자체 개발 서버를 실행합니다. `/tmp/tripflip-browsers`를 쓰는 환경에서는 `PLAYWRIGHT_BROWSERS_PATH=/tmp/tripflip-browsers npm run test:e2e`로 실행합니다.

## 다음 편집 우선순위

실제 식당 메뉴·동행 편의시설과 숙소 청결·객실 정책의 근거를 보강하고, 부족한 권역으로 확장합니다. 항공편 시간·숙소 위치 확정 후의 동선 재계산도 남아 있습니다. 무료 호스팅에도 용량·상용 이용 조건이 있으므로 유료 전환을 임의로 활성화하지 않습니다.

추가 근거: `docs/implementation-v3.md`, `docs/data-contract.md`, `docs/pilot-sources.md`, `docs/dining-and-selection.md`, `docs/verification.md`.

### 직항 항공 경비
- 기본 항공 경비와 항공편 모달은 인천발 왕복에서 출국·귀국 양쪽 경유 수가 모두 0인 행만 사용합니다. 빈 경유 수는 직항으로 취급하지 않습니다.
- 수집 Worker의 새 일별 직항 합계는 `agg/flight-direct/`에 저장합니다. 앱은 `flightMode: "nonstop"`이 없는 요약에서 항공을 읽지 않지만 숙소는 계속 사용합니다.
- 오프라인용 `src/data/directFlightReference.json`은 공개 수집본(`/flight-latest`)을 `node scripts/build-direct-flight-reference.mjs <snapshot.json>`으로 다시 걸러 생성합니다. 출발월 표본이 없으면 다른 달의 직항만 참고로 표시하고, 직항 표본 자체가 없으면 가격 미확인입니다. 외부 검색 링크는 그대로입니다.
