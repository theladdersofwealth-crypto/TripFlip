#!/usr/bin/env python3
"""명소 사진 지도 만들기(1회성 수집, 형님 PC나 이 환경에서 실행).

입력: public/search/places/all.json (npm run search:index 로 생성), src/data/worldV1.ts 권역 좌표
출력: src/data/placePhotos.json  {장소id: [썸네일URL, 작가, 라이선스, 원본페이지]}

규칙(기존 commonsPhoto.ts 와 같음):
- 식당은 제외(엉뚱한 사진 위험).
- 사진 출처는 위키데이터 대표 이미지(P18): 앱에 qid 가 있으면 그 항목, 없으면 영문 위키백과 제목·영문 이름이 같은 항목.
- 좌표가 장소(30km)·권역(200km)과 맞아야 채택. 이름으로 찾은 항목은 좌표가 없으면 버림.
- CC0·퍼블릭 도메인·CC BY·CC BY-SA 만. 초상권·상표 제한 표시 사진 제외. CC BY 계열은 작가 없으면 제외.
- 사진 파일은 저장하지 않고 위키미디어 썸네일 주소(표준 폭 500px)을 그대로 쓴다 → Pages 파일 수 영향 없음.
"""
import json, math, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UA = "TripFlipPhotoMap/1.0 (https://tripflip.co.kr)"
OUT = ROOT / "src/data/placePhotos.json"
OK_LICENSE = re.compile(r"^(cc0|public domain|pd\b|pd-|cc by(-sa)? ?\d)", re.I)
WIDTH = 500
# 지도·위성사진·로고·문장(紋章)·몽타주는 명소 사진으로 쓰지 않는다(파일 이름으로 거름)
SKIP_FILE = re.compile(r"(\bmaps?\b|_maps?\b|\bmap_|karte|\bcarte\b|\bmapa\b|locator|location|\blogo|coat.of.arms|wappen|emblem|diagram|sentinel-2|landsat|from.space|\bISS\d|nasa|satellite|aerial.map|montage|soiusa|worldwind|flags.of)", re.I)


def get(url, params):
    params = {**params, "format": "json"}
    q = url + "?" + urllib.parse.urlencode(params)
    for i in range(30):
        try:
            req = urllib.request.Request(q, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=60) as r:
                j = json.load(r)
            time.sleep(2)  # 한 번에 한 요청, 2초 간격(위키미디어 요청 한도 지키기)
            return j
        except urllib.error.HTTPError as e:  # 429면 서버가 알려 준 시간만큼 기다린다
            wait = int(e.headers.get("Retry-After") or 30) + 2
            print(f"  retry {i+1} after {wait}s: {e}", file=sys.stderr)
            time.sleep(wait)
        except Exception as e:
            print(f"  retry {i+1} after 20s: {e}", file=sys.stderr)
            time.sleep(20)
    raise RuntimeError("request failed: " + q[:200])


def sparql(q):
    body = urllib.parse.urlencode({"query": q}).encode()
    for k in range(10):
        try:
            req = urllib.request.Request("https://query.wikidata.org/sparql", data=body, headers={"User-Agent": UA, "Accept": "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded"})
            with urllib.request.urlopen(req, timeout=120) as r:
                res = json.load(r)["results"]["bindings"]
            time.sleep(2)
            return res
        except Exception as e:
            print(f"  sparql retry {k+1}: {e}", file=sys.stderr)
            time.sleep(30)
    raise RuntimeError("sparql failed")


def km(a, b, c, d):
    p = math.pi / 180
    h = math.sin((c - a) * p / 2) ** 2 + math.cos(a * p) * math.cos(c * p) * math.sin((d - b) * p / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def strip(html):
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", html or "")).strip()


def chunks(xs, n=50):
    for i in range(0, len(xs), n):
        yield xs[i:i + n]


def region_coords():
    txt = (ROOT / "src/data/worldV1.ts").read_text(encoding="utf8")
    out = {m[0]: (float(m[1]), float(m[2])) for m in re.findall(r'"id":"([^"]+)","name":"[^"]*","country":"[^"]*","tier":"[^"]*","lat":([-\d.]+),"lon":([-\d.]+)', txt)}
    try:  # 시범 권역(NT·HK 등) 중심 좌표
        for k, v in json.loads((ROOT / "scripts/region-centers.json").read_text(encoding="utf8")).items():
            if isinstance(v, dict) and "lat" in v: out.setdefault(k, (v["lat"], v["lon"]))
            elif isinstance(v, list) and len(v) == 2: out.setdefault(k, (v[0], v[1]))
    except Exception:
        pass
    for k, v in {"OS": "jap-osaka", "NT": "vie-nhatrang", "HK": "hon-hongkong", "DN": "vie-danang", "PQ": "vie-phuquoc"}.items():  # placeRules.PILOT_TWIN_OF
        if v in out: out.setdefault(k, out[v])
    return out


def close_enough(p, lat, lon, regions):
    if "lat" in p and "lon" in p:
        return km(p["lat"], p["lon"], lat, lon) <= 30
    rc = regions.get(p["region"])
    return bool(rc) and km(rc[0], rc[1], lat, lon) <= 200


def main():
    data = json.loads((ROOT / "public/search/places/all.json").read_text(encoding="utf8"))
    regions = region_coords()
    places = {}
    for rows in data["groups"].values():
        for p in rows:
            if not p.get("dining") and p.get("en") and re.search(r"[a-z]", p["en"], re.I):
                places.setdefault(p["id"], p)
    print(f"sights: {len(places)}, region coords: {len(regions)}")
    files = {}  # place id -> commons file name

    # 1) 위키데이터 P18
    with_q = [p for p in places.values() if p.get("qid")]
    qids = sorted({p["qid"] for p in with_q})
    # 위키데이터 API는 이 환경에서 요청 한도에 자주 걸려 SPARQL(쿼리 서비스)로 한 번에 받는다
    rows = {}
    for i, batch in enumerate(chunks(qids, 400)):
        q = "SELECT ?i ?img ?coord ?t WHERE { VALUES ?i { " + " ".join("wd:" + x for x in batch) + " } " \
            "OPTIONAL { ?i wdt:P18 ?img } OPTIONAL { ?i wdt:P625 ?coord } " \
            "OPTIONAL { ?a schema:about ?i; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t } }"
        res = sparql(q)
        for b in res:
            qid = b["i"]["value"].rsplit("/", 1)[1]
            r0 = rows.setdefault(qid, {})
            if "img" in b and "img" not in r0: r0["img"] = urllib.parse.unquote(b["img"]["value"].rsplit("/", 1)[1])
            if "coord" in b and "coord" not in r0:
                m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", b["coord"]["value"])
                if m: r0["coord"] = (float(m[2]), float(m[1]))
            if "t" in b: r0["t"] = b["t"]["value"]
        print(f"wikidata {i+1}/{math.ceil(len(qids)/400)}", file=sys.stderr)
    enwiki_title = {}
    for p in with_q:
        r0 = rows.get(p["qid"], {})
        if r0.get("t"): enwiki_title[p["id"]] = r0["t"]
        img, coord = r0.get("img"), r0.get("coord")
        if img and (not coord or close_enough(p, coord[0], coord[1], regions)):
            files[p["id"]] = img
    print(f"wikidata P18: {len(files)}")

    # 2) 위키데이터 qid 가 없는 명소: 영문 위키백과 문서 제목·영문 이름표가 같은 항목(SPARQL).
    #    같은 이름이 여러 개면 좌표가 맞는 것 중 가장 가까운 것. 좌표 없는 항목은 버린다.
    rest = [p for p in places.values() if p["id"] not in files]
    def lit(t):
        return '"' + t.replace("\\", "\\\\").replace('"', '\\"') + '"@en'
    names_of = {}
    for p in rest:
        t = enwiki_title.get(p["id"]) or p["en"]
        for n in {t, re.sub(r"\s*\([^)]*\)", "", t).strip()}:
            if n: names_of.setdefault(n, []).append(p)
    keys = sorted(names_of)
    for i, batch in enumerate(chunks(keys, 150)):
        q = "SELECT ?t ?img ?coord WHERE { VALUES ?t { " + " ".join(lit(t) for t in batch) + " } " \
            "{ ?a schema:name ?t; schema:isPartOf <https://en.wikipedia.org/>; schema:about ?i } UNION { ?i rdfs:label ?t } " \
            "?i wdt:P18 ?img; wdt:P625 ?coord }"
        res = sparql(q)
        for bnd in res:
            t = bnd["t"]["value"]
            m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", bnd["coord"]["value"])
            if not m: continue
            lat, lon = float(m[2]), float(m[1])
            img = urllib.parse.unquote(bnd["img"]["value"].rsplit("/", 1)[1])
            for p in names_of.get(t, []):
                if p["id"] in files or not close_enough(p, lat, lon, regions): continue
                files[p["id"]] = img
        print(f"title sparql {i+1}/{math.ceil(len(keys)/150)}", file=sys.stderr)
    print(f"after title match: {len(files)}")

    # 3) 공용 라이선스·작가 확인 + 표준 폭 썸네일 주소
    files = {k: v for k, v in files.items() if not SKIP_FILE.search(v.replace(" ", "_"))}
    names = sorted(set(files.values()))
    # 중간 저장: 끊겨도 다시 돌리면 확인한 파일은 건너뛴다(파일명 → 결과, 실패는 null)
    cache_path = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    seen = json.loads(cache_path.read_text(encoding="utf8")) if cache_path and cache_path.exists() else {}
    meta = {k: v for k, v in seen.items() if v}
    todo = [n for n in names if n not in seen]
    for i, batch in enumerate(chunks(todo)):
        j = get("https://commons.wikimedia.org/w/api.php", {"action": "query", "titles": "|".join("File:" + n for n in batch), "prop": "imageinfo", "iiprop": "url|mime|extmetadata", "iiurlwidth": str(WIDTH), "iiextmetadatafilter": "LicenseShortName|Artist|Restrictions"})
        qy = j.get("query", {})
        alias = {m["from"]: m["to"] for m in qy.get("normalized", []) + qy.get("redirects", [])}
        pages = {pg["title"]: pg for pg in qy.get("pages", {}).values()}
        for n in batch:
            t = alias.get("File:" + n, "File:" + n)
            pg = pages.get(t)
            ii = (pg or {}).get("imageinfo", [None])[0]
            if not ii or not ii.get("thumburl") or not re.match(r"^image/(jpeg|png|webp)$", ii.get("mime", "")):
                continue
            m = ii.get("extmetadata") or {}
            if not isinstance(m, dict):
                continue
            lic = strip(m.get("LicenseShortName", {}).get("value"))
            if not OK_LICENSE.match(lic) or strip(m.get("Restrictions", {}).get("value")):
                continue
            artist = strip(m.get("Artist", {}).get("value"))[:60]
            if not artist and lic.lower().startswith("cc by"):
                continue
            meta[n] = [ii["thumburl"].split("?", 1)[0], artist or "미확인", lic, ii.get("descriptionurl", "")]
        for n in batch: seen[n] = meta.get(n)
        if cache_path: cache_path.write_text(json.dumps(seen, ensure_ascii=False), encoding="utf8")
        print(f"commons {i+1}/{math.ceil(len(todo)/50)}", file=sys.stderr)
    out = {pid: meta[f] for pid, f in sorted(files.items()) if f in meta}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"photos: {len(out)} / {len(places)} sights → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
