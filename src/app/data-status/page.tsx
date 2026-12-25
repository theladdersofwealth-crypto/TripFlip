import Link from "next/link";
import manifest from "../../../public/catalog/manifest.json";
import { APPROVED_RECORDS } from "@/data/approvedCatalog";
import { DINING_CATALOG } from "@/data/dining";

export default function DataStatusPage() {
  const regions = APPROVED_RECORDS.filter((r) => r.kind === "region");
  const places = APPROVED_RECORDS.filter((r) => r.kind === "place");
  return <main className="container page" style={{ maxWidth: 680 }}>
    <Link href="/" className="back-btn">← 여행 조건으로</Link>
    <h1 style={{ fontSize: 24, fontWeight: 900 }}>데이터 출처와 확인 상태</h1>
    <p className="small muted">추천에 사용하는 기존 자료에는 AI 판정값과 재확인이 필요한 정보가 포함돼 있어요. 아래는 별도로 출처와 이용 조건을 검토한 공개 자료예요.</p>
    <div className="card-soft stack" style={{ marginTop: 16 }}>
      <b>출처 검토 자료 · 권역 {regions.length}곳, 장소 {places.length}곳</b>
      <p className="small muted">이름·좌표를 확인한 사실과 취향·등급 판정은 구분해요. 이름이 확인됐어도 영업 여부·입장 제한·가격까지 확인됐다는 뜻은 아니에요.</p>
      <p className="xs muted">데이터 버전 {manifest.dataVersion}</p>
    </div>
    <section className="card stack" style={{ marginTop: 16 }}>
      <h2 style={{ fontSize: 18 }}>명소 좌표</h2>
      <p className="small muted">공원·마을·해안의 대표점은 실제 입구가 아닐 수 있어요. 해상 명소의 핀은 보트 승선장을 뜻하지 않아요.</p>
      <p className="xs">일부 좌표: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors (ODbL)</a> · <a href="https://www.geonames.org/">GeoNames</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>) · 캐나다 천연자원부 지명 데이터 (<a href="https://open.canada.ca/en/open-government-licence-canada">Open Government Licence – Canada</a>) · 브리티시컬럼비아주 지명 데이터 (<a href="https://www2.gov.bc.ca/gov/content/data/open-data/open-government-licence-bc">Open Government Licence – British Columbia</a>). 나트랑 일부 명소: <a href="https://en.wikivoyage.org/w/index.php?title=Nha_Trang&amp;oldid=5445840">Wikivoyage 기여자</a> (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, 좌표만 발췌).</p>
      <details className="xs"><summary>추가 명소 좌표 출처</summary><p>Wikivoyage 기여자 (<a href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>, 좌표만 발췌): <a href="https://en.wikivoyage.org/w/index.php?title=Nichinan&amp;oldid=5239127">선멧세 니치난</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Ishigaki&amp;oldid=5430263">요네코야키 공예센터</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Bintan_Resorts&amp;oldid=5395174">트레저 베이 크리스털 라군</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Bromo-Tengger-Semeru_National_Park&amp;oldid=5434197">사바나 초원·텔레토비 언덕</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Abu_Dhabi&amp;oldid=5450747">아부다비 코니쉬 해변</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Lake_Tekapo&amp;oldid=5433309">테카포 스프링스</a> · <a href="https://en.wikivoyage.org/w/index.php?title=Kanazawa&amp;oldid=5436241">오미초 시장</a>.</p></details>
    </section>
    <section className="card stack" style={{ marginTop: 16 }}>
      <h2 style={{ fontSize: 18 }}>식당·카페 {DINING_CATALOG.places.length}곳 · 공개 가이드 등록 자료</h2>
      <p className="small muted">상호와 기재된 주소·좌표를 원문에서 확인했어요. 영업 여부·가격·가족 편의시설은 미확인이며, 음식 종류는 설명에 따른 분류예요.</p>
      <div className="row-wrap">{[{ id: "NT", name: "나트랑" }, { id: "DN", name: "다낭" }, { id: "PQ", name: "푸꾸옥" }, { id: "HK", name: "홍콩" }, { id: "OS", name: "오사카" }].map((r) => <span className="chip" key={r.id}>{r.name} {DINING_CATALOG.places.filter((p) => p.region === r.id).length}곳</span>)}</div>
      <p className="xs muted">좌표가 있는 후보만 자동 동선 추천에 사용해요. 주소만 있는 후보는 위치 확인이 필요하다고 표시합니다.</p>
      <p className="xs">Wikimedia Commons 촬영 좌표만 발췌: <a href="102.322583">홍고린 엘스 (Bernard Gagnon)</a> · <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a> / <a href="19.916883">카노니 (Jean-François Gornet)</a> · <a href="https://creativecommons.org/licenses/by-sa/2.0/">CC BY-SA 2.0</a>.</p>
<<<<<<< HEAD
      <p className="xs">가이드 식당(2,975곳, 2026-12-24·25): <a href="https://en.wikivoyage.org/" target="_blank" rel="noopener noreferrer">Wikivoyage</a> 도시·구역 문서의 식당 항목(영어판, 12/25 인기 권역 보강분은 일본어·독일어·프랑스어·이탈리아어·중국어·폴란드어·스페인어판 포함)(이름·가격대 구역만 사용, 식당마다 문서 판 링크) · Wikivoyage contributors · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. 영업 여부와 위치는 아래 Overture Maps 장소 자료에서 같은 이름을 대조해 확인했습니다. 가이드 식당이 모자란 인기 권역의 일부 식사 칸은 Overture Maps에 영업 중으로 등록된 근처 식당(589곳, 2026-12-25)으로 채웠고, 화면에 "지도 등록 식당"으로 표시합니다(맛·평판 근거 없음).</p>
=======
      <p className="xs">가이드 식당(2,975곳, 2026-12-24·25): <a href="https://en.wikivoyage.org/" target="_blank" rel="noopener noreferrer">Wikivoyage</a> 도시·구역 문서의 식당 항목(영어판, 12/25 인기 권역 보강분은 일본어·독일어·프랑스어·이탈리아어·중국어·폴란드어·스페인어판 포함)(이름·가격대 구역만 사용, 식당마다 문서 판 링크) · Wikivoyage contributors · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>. 영업 여부와 위치는 아래 Overture Maps 장소 자료에서 같은 이름을 대조해 확인했습니다.</p>
>>>>>>> af6e95da925e6e3d462a3820d079c4bcef1848a1
      <p className="xs">식당·명소 좌표(명소 321곳은 2026-12-24 추가)·식당 영업 확인: <a href="https://docs.overturemaps.org/attribution" target="_blank" rel="noopener noreferrer">Overture Maps Foundation</a> 장소 자료(2026-12-16 배포) · Data from Meta, Microsoft, BrightQuery, Uberall (<a href="https://cdla.dev/permissive-2-0/" target="_blank" rel="noopener noreferrer">CDLA Permissive 2.0</a>) · Foursquare (<a href="https://www.apache.org/licenses/LICENSE-2.0" target="_blank" rel="noopener noreferrer">Apache 2.0</a>, Copyright 2024 Foursquare Labs, Inc. All rights reserved.) · AllThePlaces (<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener noreferrer">CC0 1.0</a>)</p>
      <p className="xs"><a href="/dining/catalog.json" target="_blank" rel="noopener noreferrer">식당 자료와 출처 내려받기</a> · Wikivoyage contributors · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a></p>
    </section>
    <div className="stack" style={{ marginTop: 16 }}>{regions.map((region) => <section className="card stack" key={region.id}>
      <h2 style={{ fontSize: 18 }}>{String(region.fields.name?.value ?? region.id)} · {String(region.fields.en?.value ?? "")}</h2>
      {places.filter((p) => p.regionId === region.id).map((place) => <div key={place.id} className="card-soft">
        <b className="small">{String(place.fields.name?.value ?? place.id)}</b>
        <p className="xs muted">{String(place.fields.en?.value ?? "")} · 좌표 {String(place.fields.lat?.value ?? "미확인")}, {String(place.fields.lon?.value ?? "미확인")}</p>
        {place.sources.filter((s) => s.url?.startsWith("https://")).map((source) => <p key={source.id} className="xs"><a href={source.url} target="_blank" rel="noopener noreferrer">원문 확인</a> · {source.license} · {source.checkedAt}</p>)}
        <p className="xs muted">영업·체류시간·접근성·추천 등급은 이 자료에서 확인하지 않았어요.</p>
      </div>)}
    </section>)}</div>
    <p className="xs muted" style={{ marginTop: 16 }}>기존 자료는 이용 조건·정체성·최신성을 순차적으로 검토하고 있어요. 확인하지 못한 내용을 확정 정보로 표시하지 않습니다.</p>
  </main>;
}
