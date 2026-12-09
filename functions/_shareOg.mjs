// Cloudflare Pages Functions 및 Node 테스트에서 공용으로 사용하는 공유 링크 동적 OG 메타 생성기.
// 개인정보(이름·정확한 나이·키·보행·예산)는 읽지도 출력하지도 않는다.

const CRAWLER_RE = /kakaotalk-scrap|facebookexternalhit|facebot|twitterbot|slackbot|discordbot|line-poker|naverbot|yeti|telegrambot|whatsapp|linkedinbot/i;

const AREA_LABELS = {
  "east-asia": "동아시아",
  "southeast-asia": "동남아",
  "south-asia": "남아시아",
  "central-asia": "중앙아시아",
  "middle-east": "중동",
  "western-europe": "서유럽",
  "southern-europe": "남유럽",
  "central-eastern-europe": "중·동부유럽",
  "northern-europe": "북유럽",
  "north-america": "북미",
  "central-america": "중미",
  "south-america": "남미",
  "oceania": "오세아니아",
  "africa": "아프리카",
};

const VALID_CONCEPTS = new Set(["관광", "휴양", "액티비티", "미식", "쇼핑"]);

export function isSocialCrawler(userAgent) {
  return typeof userAgent === "string" && CRAWLER_RE.test(userAgent);
}

function decodeBase64Url(s) {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function parseYmd(s) {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const ms = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

function shortDate(s) {
  return `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
}

export function buildShareOgMeta(inputUrl) {
  const url = typeof inputUrl === "string" ? new URL(inputUrl) : inputUrl;
  const s = url.searchParams.get("s");
  if (!s || s.length > 4000) return null;

  let raw;
  try {
    raw = JSON.parse(decodeBase64Url(s));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;

  const startMs = parseYmd(raw.startDate);
  const endMs = parseYmd(raw.endDate);
  const days = startMs != null && endMs != null && endMs >= startMs
    ? Math.round((endMs - startMs) / 86400000) + 1
    : null;
  const spanLabel = days && days >= 2 ? `${days - 1}박 ${days}일` : null;

  const adults = typeof raw.adults === "number" && Number.isFinite(raw.adults)
    ? Math.min(20, Math.max(1, Math.floor(raw.adults)))
    : 2;
  const childrenCount = Array.isArray(raw.children) ? Math.min(20, raw.children.length) : 0;
  const whoParts = [`성인 ${adults}명`];
  if (childrenCount > 0) whoParts.push(`자녀 ${childrenCount}명`);
  const whoLabel = whoParts.join("·");

  const interests = [];
  if (Array.isArray(raw.interests)) {
    for (const c of raw.interests) if (VALID_CONCEPTS.has(c) && !interests.includes(c)) interests.push(c);
  }
  if (!interests.length && VALID_CONCEPTS.has(raw.main)) interests.push(raw.main);
  const themeLabel = interests.slice(0, 2).join("·");

  const areaNames = Array.isArray(raw.preferredAreas)
    ? raw.preferredAreas.map((id) => AREA_LABELS[id]).filter(Boolean).slice(0, 2)
    : [];

  const titleParts = [spanLabel, whoLabel, themeLabel ? `${themeLabel} 여행지 추천` : "맞춤 여행지 추천"].filter(Boolean);
  const title = `${titleParts.join(" · ")} | 트립플립`;

  const dateSpan = startMs != null && endMs != null ? `${shortDate(raw.startDate)}~${shortDate(raw.endDate)}` : null;
  const areaText = areaNames.length ? `${areaNames.join("·")} ` : "";
  const description = dateSpan
    ? `${dateSpan} 일정, ${areaText}${whoLabel} 조건으로 트립플립이 추천한 여행지 순위와 예상 경비를 확인해 보세요.`
    : `${areaText}${whoLabel} 조건으로 트립플립이 추천한 여행지 순위와 예상 경비를 확인해 보세요.`;

  const regionParam = url.searchParams.get("r");
  const image = regionParam && /^[A-Za-z0-9-]{2,40}$/.test(regionParam)
    ? `${url.origin}/hero/${regionParam}.webp`
    : `${url.origin}/og-image.png`;

  return {
    title,
    description,
    url: url.toString(),
    image,
  };
}
