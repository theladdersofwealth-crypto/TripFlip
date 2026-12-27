"use client";
// 목적지 직접 선택 자동완성(WAI-ARIA combobox + listbox). 키보드: ↑↓ 이동, Enter 선택, Esc 닫기.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  DESTINATION_INDEX_URL, DESTINATION_PLACES_URL, nearbyRegionsForPlace, searchDestinations,
  type DestinationEntry, type DestinationIndex, type DestinationPlaceRow,
} from "@/lib/destinationSearch";

type Option =
  | { kind: "city"; key: string; entry: DestinationEntry }
  | { kind: "country"; key: string; country: string; count: number };

let indexCache: Promise<DestinationEntry[]> | null = null;
let placesCache: Promise<DestinationPlaceRow[]> | null = null;
const loadIndex = () => (indexCache ??= fetch(DESTINATION_INDEX_URL).then((r) => {
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<DestinationIndex>;
}).then((j) => j.entries).catch((e) => { indexCache = null; throw e; }));
const loadPlaces = () => (placesCache ??= fetch(DESTINATION_PLACES_URL).then((r) => {
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<{ rows: DestinationPlaceRow[] }>;
}).then((j) => j.rows).catch(() => { placesCache = null; return []; }));

const POPULAR_IDS = ["jap-tokyo", "NT", "DN", "OS", "tai-taipei", "fra-paris"];

export function DestinationSearch({ selectedId, onSelect }: { selectedId?: string | null; onSelect: (entry: DestinationEntry) => void }) {
  const [index, setIndex] = useState<DestinationEntry[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [country, setCountry] = useState<string | null>(null);
  const [places, setPlaces] = useState<DestinationPlaceRow[] | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const uid = useId();
  const listId = `${uid}-list`;

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const ensureIndex = () => {
    if (index) return;
    setLoadError(false);
    loadIndex().then(setIndex).catch(() => setLoadError(true));
  };
  useEffect(() => {
    if (!selectedId) return;
    loadIndex().then((entries) => {
      setIndex(entries);
      const e = entries.find((x) => x.id === selectedId);
      if (e) setText(e.label);
    }).catch(() => setLoadError(true));
  }, [selectedId]);

  const result = useMemo(() => (index && text.trim() ? searchDestinations(index, text) : { cities: [], countries: [] }), [index, text]);
  const countryCities = useMemo(() => (index && country ? index.filter((e) => e.country === country).sort((a, b) => a.name.localeCompare(b.name, "ko")) : []), [index, country]);
  const options: Option[] = country
    ? countryCities.map((entry) => ({ kind: "city", key: `c-${entry.id}`, entry }))
    : [
      ...result.cities.map((entry): Option => ({ kind: "city", key: `c-${entry.id}`, entry })),
      ...result.countries.map((c): Option => ({ kind: "country", key: `n-${c.country}`, country: c.country, count: c.cities.length })),
    ];
  const noMatch = !!index && !country && text.trim().length > 0 && options.length === 0;
  useEffect(() => {
    if (!noMatch || places) return;
    loadPlaces().then(setPlaces);
  }, [noMatch, places]);
  const nearby = noMatch && index && places ? nearbyRegionsForPlace(places, index, text) : [];
  const allOptions: Option[] = noMatch ? nearby.map((n) => ({ kind: "city", key: `p-${n.region.id}`, entry: n.region })) : options;
  const activeIdx = Math.min(active, Math.max(0, allOptions.length - 1));
  const optionId = (i: number) => `${uid}-opt-${i}`;

  const choose = (o: Option) => {
    if (o.kind === "country") { setCountry(o.country); setActive(0); input.current?.focus(); return; }
    setText(o.entry.label);
    setOpen(false);
    setCountry(null);
    onSelect(o.entry);
  };
  useEffect(() => {
    if (open) document.getElementById(optionId(activeIdx))?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIdx]);
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // 한글 조합 확정용 Enter·방향키는 목록 선택으로 처리하지 않는다.
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, allOptions.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { if (open && allOptions[activeIdx]) { e.preventDefault(); choose(allOptions[activeIdx]); } }
    else if (e.key === "Escape") { if (country) setCountry(null); else setOpen(false); }
    else if (e.key === "Backspace" && country && !text) setCountry(null);
  };
  const popular = useMemo(() => (index ? POPULAR_IDS.map((id) => index.find((e) => e.id === id)).filter((e): e is DestinationEntry => !!e) : []), [index]);
  const showPopular = open && !country && !text.trim() && popular.length > 0;
  const expanded = open && (allOptions.length > 0 || noMatch || !!country || showPopular);
  const status = !index ? (loadError ? "여행지 목록을 불러오지 못했어요." : "") : country
    ? `${country}의 여행지 ${countryCities.length}곳`
    : noMatch ? `'${text}'은(는) 아직 준비 중인 여행지예요.${nearby.length ? ` 이 이름의 장소가 등록된 권역 ${nearby.length}곳을 안내해요.` : ""}`
      : text.trim() ? `검색 결과 도시 ${result.cities.length}곳, 국가 ${result.countries.length}곳` : "";

  return <div className="dest-search" ref={wrapRef}>
    <label htmlFor={`${uid}-input`} className="small bold">여행지 검색</label>
    <div className="dest-search-box">
      <input
        id={`${uid}-input`}
        ref={input}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded && allOptions[activeIdx] ? optionId(activeIdx) : undefined}
        aria-describedby={`${uid}-hint`}
        autoComplete="off"
        placeholder="도시·나라·영문·공항 코드 (예: 도쿄, ㄷㅋ, Tokyo, HND)"
        value={text}
        onFocus={() => { ensureIndex(); setOpen(true); }}
        onChange={(e) => { ensureIndex(); setText(e.target.value); setCountry(null); setOpen(true); setActive(0); }}
        onKeyDown={onKey}
      />
      {text && (
        <button
          type="button"
          className="dest-search-clear"
          aria-label="검색어 지우기"
          onClick={() => { setText(""); setCountry(null); setOpen(true); input.current?.focus(); }}
        >×</button>
      )}
    </div>
    <p id={`${uid}-hint`} className="xs muted">나라를 고르면 지원하는 도시 목록이 펼쳐져요. 목록에 없는 곳은 다른 도시로 바꾸지 않아요.</p>
    {loadError && <p className="xs form-error" role="alert">여행지 목록을 불러오지 못했어요. <button type="button" className="btn btn-sm" onClick={ensureIndex}>다시 불러오기</button></p>}
    <span className="sr-only" role="status" aria-live="polite">{status}</span>
    {expanded && <div className="dest-search-pop">
      {showPopular && <div className="dest-search-popular">
        <div className="between"><span className="xs bold muted">🔥 많이 찾는 여행지</span><button type="button" className="text-button xs" onClick={() => setOpen(false)}>닫기</button></div>
        <div className="dest-popular-chips">
          {popular.map((entry) => (
            <button key={entry.id} type="button" className="dest-popular-chip" onClick={() => choose({ kind: "city", key: `pop-${entry.id}`, entry })}>
              <b>{entry.label}</b><span>{entry.country}</span>
            </button>
          ))}
        </div>
      </div>}
      {country && <div className="between dest-search-head"><b className="small">{country} · 지원 도시 {countryCities.length}곳</b><button type="button" className="btn btn-sm" onMouseDown={(e) => e.preventDefault()} onClick={() => setCountry(null)}>검색으로</button></div>}
      {noMatch && <div className="dest-search-head small" role="note">
        <b>‘{text}’은(는) 아직 준비 중인 여행지예요.</b>
        <p className="xs muted">{nearby.length ? "이 이름의 장소가 등록된 권역이에요. 고르면 그 권역으로 일정을 만들어요." : "도시 이름이나 나라 이름으로 다시 찾아보세요."}</p>
      </div>}
      {!showPopular && <ul id={listId} role="listbox" aria-label="여행지 검색 결과" className="dest-search-list">
        {allOptions.map((o, i) => {
          const near = noMatch && o.kind === "city" ? nearby.find((n) => n.region.id === o.entry.id) : undefined;
          return <li key={o.key} id={optionId(i)} role="option" aria-selected={i === activeIdx}
            className={`dest-search-opt ${i === activeIdx ? "active" : ""}`}
            onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => choose(o)}>
            {o.kind === "country"
              ? <><b>{o.country}</b><span className="xs muted"> 나라 · 지원 도시 {o.count}곳 보기</span></>
              : <><b>{o.entry.label}</b><span className="xs muted"> {o.entry.country}{o.entry.nameEn ? ` · ${o.entry.nameEn}` : ""}{o.entry.airport ? ` · ${o.entry.airport}` : ""}{near ? ` · ‘${near.place}’ 등록 권역` : ""}</span></>}
          </li>;
        })}
      </ul>}
    </div>}
  </div>;
}
