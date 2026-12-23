import type { MetadataRoute } from "next";
import { ALL_REGIONS } from "@/services/regions";

// 정적 내보내기용 sitemap.xml(11/25). 로그인·저장·관리 화면은 빼고 누구나 보는 공개 페이지만 넣는다.
// 권역 상세(/r/[id])도 공개 페이지라 함께 넣는다(12/23).
export const dynamic = "force-static";
const BASE = "https://www.tripflip.co.kr";
const PUBLIC_PATHS = ["/", "/guide", "/data-status", "/legal/terms", "/legal/privacy"];

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: MetadataRoute.Sitemap = PUBLIC_PATHS.map((p) => ({ url: `${BASE}${p}`, changeFrequency: p === "/" ? "weekly" : "monthly", priority: p === "/" ? 1 : 0.3 }));
  const regions: MetadataRoute.Sitemap = ALL_REGIONS.map((r) => ({ url: `${BASE}/r/${r.id}`, changeFrequency: "monthly", priority: 0.6 }));
  return [...pages, ...regions];
}
