// 첫 화면 예시 카드 자료를 만든다(빌드·개발 서버 시작 전 실행, npm run search:index).
//   public/search/home-examples.json  실제 추천·일정 엔진 결과(손으로 쓴 값 없음)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildHomeExamples } from "@/lib/homeExamples";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const today = new Date().toISOString().slice(0, 10);
const file = buildHomeExamples(today);
const out = join(root, "public/search/home-examples.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(file));
console.log(`home examples: ${file.examples.length}개 → public/search/home-examples.json`);
