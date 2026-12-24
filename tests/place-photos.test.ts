import assert from "node:assert/strict";
import test from "node:test";
import PLACE_PHOTOS from "../src/data/placePhotos.json";
import { ALL_PLACES } from "../src/services/regionScore";

const photos = PLACE_PHOTOS as unknown as Record<string, [string, string, string, string]>;
const OK_LICENSE = /^(cc0|public domain|pd\b|pd-|cc by(-sa)? ?\d)/i;

test("명소 사진은 위키미디어 공용 썸네일·상업 이용 가능 라이선스·작가가 있고 식당에는 붙지 않는다", () => {
  const byId = new Map(ALL_PLACES.map((p) => [p.id, p]));
  for (const [id, [src, artist, license, page]] of Object.entries(photos)) {
    const p = byId.get(id);
    assert.ok(p, `없는 장소 id: ${id}`);
    assert.ok(!p.dining, `식당에는 사진을 붙이지 않음: ${id}`);
    assert.match(src, /^https:\/\/(upload|thumb)\.wikimedia\.org\/wikipedia\/commons\/[^?]+$/, `썸네일 주소: ${id}`);
    assert.match(license, OK_LICENSE, `라이선스: ${id} ${license}`);
    assert.ok(artist.trim(), `작가: ${id}`);
    if (/^cc by/i.test(license)) assert.notEqual(artist, "미확인", `CC BY 작가 필수: ${id}`);
    assert.match(page, /^https:\/\/commons\.wikimedia\.org\//, `원본 페이지: ${id}`);
  }
});
