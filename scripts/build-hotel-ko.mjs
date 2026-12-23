// 숙소 한글 표기표(src/data/hotelKo.ts)를 만든다. 원본: data/hotel-ko/hotel-ko.tsv (영문<TAB>한글, 한 줄에 한 곳)
// 숙소 키는 앱이 src/data/hotelNames.ts(수집 목록)에서 이름으로 찾는다(hotelKeyOf). 새 숙소는 tsv에 줄을 더하고 다시 실행.
// 실행: node scripts/build-hotel-ko.mjs
import { readFile, writeFile } from "node:fs/promises";
const rows = (await readFile(new URL("../data/hotel-ko/hotel-ko.tsv", import.meta.url), "utf8")).split("\n").filter(Boolean).map((l) => l.split("\t"));
const d = {};
for (const [en, ko] of rows) if (en && ko) d[en] ??= ko;
const names = Object.keys(d).sort();
await writeFile(new URL("../src/data/hotelKo.ts", import.meta.url),
  `// 생성 파일: scripts/build-hotel-ko.mjs 로 만든다(원본 data/hotel-ko/hotel-ko.tsv). 손으로 고치지 말 것. ${names.length}곳.\n` +
  `// 한글 표기는 영문 이름을 읽는 대로 옮긴 것(공식 한글명과 다를 수 있음). 숙소 키는 hotelNames.ts의 hotelKeyOf(영문 이름)로 찾는다.\n` +
  `// 목록에 없는 숙소는 영문 이름 그대로 보여 준다.\nexport const HOTEL_KO: Record<string, string> = {\n${names.map((n) => `  ${JSON.stringify(n)}: ${JSON.stringify(d[n])},`).join("\n")}\n};\n`);
console.log(names.length);
