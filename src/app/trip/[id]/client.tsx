"use client";
import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { loadPlans, migrateLegacyTrips } from "@/lib/flow";

/** 첫 MVP 형식 여행 주소(/trip/<id>). 그 여행을 지금 '내 여행'으로 옮긴 뒤 일정판으로, 없으면 내 여행으로 보낸다. */
export default function LegacyTripRedirect() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => {
    // 정적 껍데기(/trip/_)로 들어온 경우 실제 주소에서 id를 읽는다
    const id = params.id === "_" ? decodeURIComponent(window.location.pathname.split("/")[2] ?? "") : params.id;
    migrateLegacyTrips();
    const plan = loadPlans().find((p) => p.id === id);
    router.replace(plan ? `/r/${plan.regionId}?plan=${encodeURIComponent(plan.id)}` : "/my-trips");
  }, [params.id, router]);
  return <div className="page"><p className="muted">내 여행으로 옮기는 중…</p></div>;
}
