// Cloudflare Pages Function: /results?s=... 공유 링크를 카카오톡·SNS 크롤러가 열 때 동적 OG 메타태그를 주입한다.
// 일반 브라우저 요청은 정적 HTML을 그대로 반환(context.next())해 지연 없이 동작한다.
import { buildShareOgMeta, isSocialCrawler } from "./_shareOg.mjs";

export async function onRequestGet(context) {
  const { request } = context;
  const url = new URL(request.url);
  if (!url.searchParams.has("s") || !isSocialCrawler(request.headers.get("user-agent") || "")) {
    return context.next();
  }

  const meta = buildShareOgMeta(url);
  const response = await context.next();
  if (!meta || !response.ok) return response;

  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/html")) return response;

  return new HTMLRewriter()
    .on("title", {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute("content", meta.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute("content", meta.url);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute("content", meta.image);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute("content", meta.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute("content", meta.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute("content", meta.image);
      },
    })
    .transform(response);
}
