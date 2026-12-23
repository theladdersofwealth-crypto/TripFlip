// 정적 내보내기(Cloudflare Pages)용: 미리 만들 주소 목록. 화면은 client.tsx.
import { Suspense } from "react";
import { ALL_REGIONS } from "@/services/regionScore";
import Client from "./client";

// 배포용 빌드는 껍데기 1개(/r/_/day/_)만 만든다. 권역×30일을 다 만들면 Cloudflare Pages 파일 한도(2만 개)에 걸린다.
// public/_redirects가 /r/<권역>/day/<n> 을 이 껍데기로 보내고, 화면은 실제 주소에서 권역·일차를 읽는다.
// 개발 서버(next dev)는 미리 만든 주소만 열 수 있어 전체 목록을 준다.
export function generateStaticParams() {
  if (process.env.NODE_ENV === "development") return ALL_REGIONS.flatMap((r) => Array.from({ length: 30 }, (_, i) => ({ id: r.id, n: String(i + 1) })));
  return [{ id: "_", n: "_" }];
}

export default function Page() {
  return <Suspense><Client /></Suspense>;
}
