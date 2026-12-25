// 정적 내보내기(Cloudflare Pages)용: 미리 만들 주소 목록. 화면은 client.tsx.
import type { Metadata } from "next";
import { Suspense } from "react";
import { ALL_REGIONS } from "@/services/regionScore";
import Client from "./client";
import { RegionGuide } from "./RegionGuide";

export function generateStaticParams() {
  return ALL_REGIONS.map((r) => ({ id: r.id }));
}

/** 검색·공유 미리보기에 권역 이름이 보이도록 권역별 제목을 붙인다. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const r = ALL_REGIONS.find((x) => x.id === id);
  if (!r) return {};
  const title = `${r.name}(${r.country}) 여행 일정 · 명소 · 식당 | TripFlip`;
  const description = `${r.name} 여행을 시기·동행·취향에 맞춰 날짜별 일정과 명소·식당으로 짜 드려요.`;
  return { title, description, alternates: { canonical: `/r/${r.id}` }, openGraph: { type: "website", siteName: "트립플립 TripFlip", locale: "ko_KR", title, description, url: `/r/${r.id}`, images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "트립플립 TripFlip 로고" }] } };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <>
    <Suspense><Client /></Suspense>
    <RegionGuide id={id} />
  </>;
}
