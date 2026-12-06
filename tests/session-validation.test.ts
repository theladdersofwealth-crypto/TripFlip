import test from "node:test";
import assert from "node:assert/strict";
import { AUTH_KEY, loadAuth, refreshAuth } from "../src/lib/account";

test("세션 확인 중 일시 오류는 로그인을 유지하고 실제 401만 로그아웃한다", async (t) => {
  const storage = new Map([[AUTH_KEY, JSON.stringify({ token: "sample", nick: "test" })]]);
  for (const [key, value] of Object.entries({
    window: new EventTarget(),
    localStorage: { getItem: (k: string) => storage.get(k), removeItem: (k: string) => storage.delete(k) },
  })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : Reflect.deleteProperty(globalThis, key));
  }
  const request = t.mock.method(globalThis, "fetch");
  for (const status of [429, 503, 401]) {
    request.mock.mockImplementation(async () => Response.json({ ok: false, error: "오류" }, { status }));
    await refreshAuth();
    assert.equal(loadAuth()?.token, status === 401 ? undefined : "sample");
  }
});
