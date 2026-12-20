"use client";
import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { installRegion, regions, PLACE_ATTRS } from "@/data/browserPlaces";
import type { PlaceV1 } from "@/data/regionsV1";
import catalogVersion from "../../data/generated/client/version.json";

const { version } = catalogVersion;
const loaded = new Set<string>();
const pending = new Map<string, Promise<void>>();
const ready = (id: string) => loaded.has("all") || loaded.has(id) || regions.has(id);

async function load(id: string) {
  if (!/^[a-zA-Z0-9-]+$/.test(id)) throw new Error("Unknown region");
  const res = await fetch(`/search/places/${id}.json?v=${version}`, { cache: "no-cache" });
  if (!res.ok) throw new Error("Place data unavailable");
  const data = await res.json();
  const groups = data.groups as Record<string, PlaceV1[]>;
  if (data.version !== version || data.id !== id || !groups || !data.attrs ||
      !Object.keys(groups).length || !Object.entries(groups).every(([key, rows]) =>
        Array.isArray(rows) && rows.every(p => p && typeof p.id === "string" &&
          p.region === key && Array.isArray(p.tags) && Array.isArray(p.concepts)))) {
    throw new Error("Invalid place data");
  }
  if (ready(id)) return;
  for (const [key, rows] of Object.entries(groups)) installRegion(key, rows);
  Object.assign(PLACE_ATTRS, data.attrs);
  loaded.add(id);
}

function ensurePlaces(id: string) {
  if (ready(id)) return Promise.resolve();
  const request = pending.get(id) ?? load(id).finally(() => pending.delete(id));
  pending.set(id, request);
  return request;
}

export function usePlaceData(id: string) {
  const [complete, setComplete] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    if (!id) return;
    Promise.all(id.split(",").map(ensurePlaces)).then(() => { if (active) setComplete(id); }, () => {
      if (active) setFailed(id);
    });
    return () => { active = false; };
  }, [id, attempt]);
  if (complete === id) return null;
  if (failed === id) return <div className="container page" role="alert">
    <p>장소 정보를 불러오지 못했어요. 계속되면 페이지를 새로고침해 주세요.</p>
    <button className="btn btn-primary" onClick={() => { setFailed(null); setAttempt(n => n + 1); }}>다시 시도</button>
  </div>;
  return <p role="status" className="container page muted">장소 정보를 불러오는 중…</p>;
}

export function PlaceBoundary({ region, children }: { region?: string; children: ReactNode }) {
  const params = useParams<{ id?: string }>();
  const waiting = usePlaceData(region ?? params.id ?? "");
  return waiting ?? children;
}
