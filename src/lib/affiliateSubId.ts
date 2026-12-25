// 제휴 링크에 "어느 화면·버튼·여행지에서 눌렀는지" 표시(Sub-ID)를 붙인다(12/25).
// - CJ(아고다·부킹닷컴): 클릭 주소에 sid=. CJ 보고서의 SID 열에 나온다(최대 64자, 영문·숫자·-·_만 씀).
// - Travelpayouts(tp.media/r, 클룩·KKday·Aviasales·Welcome Pickups): sub_id=. 통계 화면에 잡히는지는 형님 계정에서 확인 필요.
// 링크를 누르는 순간 바꾸므로 각 버튼 코드는 건드리지 않는다. 개인 정보는 넣지 않는다.
const CJ_HOST = /(^|\.)(anrdoezrs\.net|dpbolvw\.net|jdoqocy\.com|tkqlhce\.com|kqzyfj\.com)$/i;
const TP_HOST = /(^|\.)tp\.media$/i;

const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "");

/** 화면 주소 → 화면 이름 */
export function screenOf(pathname: string): string {
  if (/^\/r\/[^/]+\/day\//.test(pathname)) return "day";
  if (pathname.startsWith("/r/")) return "region";
  if (pathname.startsWith("/book/")) return "book";
  if (pathname.startsWith("/results")) return "results";
  if (pathname.startsWith("/my-trips")) return "mytrips";
  if (pathname === "/" || pathname === "") return "home";
  return clean(pathname.split("/")[1] ?? "") || "etc";
}

/** 주소에서 여행지 ID(/r/<id>, /book/<id>) */
export function regionOf(pathname: string): string | null {
  const m = pathname.match(/^\/(?:r|book)\/([^/?#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

/** 예: "tf_book_hotel_vie-danang" */
export function subIdFor(pathname: string, kind?: string | null): string {
  const parts = ["tf", screenOf(pathname), clean(kind || "link") || "link", clean(regionOf(pathname) ?? "")].filter(Boolean);
  return parts.join("_").slice(0, 64);
}

/** 제휴 주소면 Sub-ID를 붙인 주소, 아니면 그대로 */
export function withSubId(href: string, sid: string): string {
  let u: URL;
  try { u = new URL(href); } catch { return href; }
  if (CJ_HOST.test(u.hostname) && /^\/click-/.test(u.pathname)) u.searchParams.set("sid", sid);
  else if (TP_HOST.test(u.hostname) && u.pathname === "/r") u.searchParams.set("sub_id", sid);
  else return href;
  return u.toString();
}
