"use client";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

/** 화면 아래 잠깐 뜨는 안내(토스트)만 공유한다. 첫 MVP의 여행 저장소는 '내 여행'(lib/flow)으로 옮겼다. */
interface Store {
  toast: string | null;
  showToast: (msg: string) => void;
}

const Ctx = createContext<Store | null>(null);

export function TripStoreProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 3800);
  }, []);
  const value = useMemo<Store>(() => ({ toast, showToast }), [toast, showToast]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTripStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("TripStoreProvider missing");
  return v;
}
