import assert from "node:assert/strict";
import test from "node:test";
import { recommendationCardReasons } from "../src/lib/recommendationCard";
import type { PlaceV1 } from "../src/data/regionsV1";
import { scoreVerifiedDining } from "../src/services/diningScore";

const candidate = (name: string, concepts: PlaceV1["concepts"]) => ({
  place: { name, concepts } as PlaceV1, score: 3, weight: 1,
});

test("카드는 메인·서브 순서로 점수에 쓰인 장소를 한 곳씩 보여준다", () => {
  const top = [candidate("전망대", ["관광", "휴양"]), candidate("해변", ["휴양"])];
  assert.deepEqual(recommendationCardReasons({ top }, "관광", "휴양"), ["관광 · 전망대", "휴양 · 해변"]);
  assert.deepEqual(recommendationCardReasons({ top: top.slice(0, 1) }, "관광", "휴양"), ["관광 · 전망대", "휴양 · 위에 나온 장소와 겹쳐요"]);
  assert.deepEqual(recommendationCardReasons({ top }, "액티비티", null), ["액티비티 · 추천에 반영된 장소 없음"]);
});

test("미식에는 확인 중 후보를 포함하지 않고 미확인임을 따로 표시한다", () => {
  const places = ["confirmed", "confirmed", "pending"].map((status, i) => ({ id: String(i), dining: { mapRecord: { status } } }) as PlaceV1);
  const diningFit = { ...scoreVerifiedDining(places, 4), weight: 1, share: 0 };
  assert.deepEqual(recommendationCardReasons({ top: [], diningFit }, "미식", null), ["미식 · 확인된 식당·카페 등 2곳"]);
  assert.deepEqual(recommendationCardReasons({ top: [] }, "미식", null), ["미식 · 확인된 식당 자료 없음"]);
});
