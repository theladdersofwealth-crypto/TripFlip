import assert from "node:assert/strict";
import { existsSync, statSync } from "node:fs";
import test from "node:test";
import { ALL_REGIONS } from "../src/services/regionScore";
import { HERO_PHOTOS } from "../src/data/heroPhotos";

const HERO_DIR = new URL("../public/hero/", import.meta.url);

test("홈 히어로와 358개 전 권역에 실제 배경 사진과 출처가 연결된다", () => {
  assert.equal(ALL_REGIONS.length, 358);
  const keys = ["home-hero", ...ALL_REGIONS.map((r) => r.id)];
  for (const id of keys) {
    const entry = HERO_PHOTOS[id];
    assert.ok(entry, `HERO_PHOTOS 누락: ${id}`);
    assert.equal(entry.src, `/hero/${id}.webp`);
    assert.ok(entry.credit.trim().length > 0, `작가 누락: ${id}`);
    assert.ok(entry.license.trim().length > 0, `라이선스 누락: ${id}`);
    assert.match(entry.link, /^https:\/\/commons\.wikimedia\.org\//, `출처 링크 형식 오류: ${id}`);
    const fileUrl = new URL(`${id}.webp`, HERO_DIR);
    assert.ok(existsSync(fileUrl), `WebP 파일 없음: ${id}.webp`);
    assert.ok(statSync(fileUrl).size > 1000, `WebP 파일 크기 이상: ${id}.webp`);
  }
});
