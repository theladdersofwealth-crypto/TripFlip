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
import json, math, re, sys, unicodedata, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
UA = "TripFlipPhotoMap/1.0 (https://tripflip.co.kr)"
OUT = ROOT / "src/data/placePhotos.json"
OK_LICENSE = re.compile(r"^(cc0|public domain|pd\b|pd-|cc by(-sa)? ?\d)", re.I)
WIDTH = 500
# 근처 항목 이름 비교 때 무시하는 흔한 단어(이것만 겹치면 같은 곳으로 보지 않음)
NEAR_STOP = {"the", "and", "of", "nha", "trang", "beach", "park", "market", "street", "road", "station", "city", "center", "centre", "hotel", "resort", "island", "bay", "vietnam", "japan", "china", "thailand", "national", "night", "old", "new", "town", "area", "river", "lake", "mountain", "mount", "hill", "garden", "square", "district", "province", "bridge", "temple", "museum", "church", "school", "airport", "port", "hall", "tower", "building", "house", "shopping", "mall", "plaza"}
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
    # 이미 찾은 사진은 그대로 두고 빈 곳만 더 찾는다(--all 이면 처음부터)
    prev = {} if "--all" in sys.argv or not OUT.exists() else json.loads(OUT.read_text(encoding="utf8"))
    done = set(prev)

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
        if p["id"] not in done and img and (not coord or close_enough(p, coord[0], coord[1], regions)):
            files[p["id"]] = img
    print(f"wikidata P18: {len(files)}")

    # 2) 아직 사진이 없는 명소: 이름이 같은 위키데이터 항목(SPARQL). 영문(위키백과 제목·영문 이름표) → 한글 이름표.
    #    좌표가 맞아야 채택(먼저 맞은 것). 좌표 없는 항목은 버린다.
    def lit(t, lang):
        return '"' + t.replace("\\", "\\\\").replace('"', '\\"') + '"@' + lang
    def by_label(lang, name_of):
        names_of = {}
        for p in places.values():
            if p["id"] in files or p["id"] in done: continue
            t = name_of(p)
            for n in {t, re.sub(r"\s*\([^)]*\)", "", t).strip()}:
                if n: names_of.setdefault(n, []).append(p)
        keys = sorted(names_of)
        site = "<https://en.wikipedia.org/>" if lang == "en" else "<https://ko.wikipedia.org/>"
        for i, batch in enumerate(chunks(keys, 150)):
            q = "SELECT ?t ?img ?coord WHERE { VALUES ?t { " + " ".join(lit(t, lang) for t in batch) + " } " \
                "{ ?a schema:name ?t; schema:isPartOf " + site + "; schema:about ?i } UNION { ?i rdfs:label ?t } " \
                "?i wdt:P18 ?img; wdt:P625 ?coord }"
            for bnd in sparql(q):
                t = bnd["t"]["value"]
                m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", bnd["coord"]["value"])
                if not m: continue
                lat, lon = float(m[2]), float(m[1])
                img = urllib.parse.unquote(bnd["img"]["value"].rsplit("/", 1)[1])
                for p in names_of.get(t, []):
                    if p["id"] in files or not close_enough(p, lat, lon, regions): continue
                    files[p["id"]] = img
            print(f"{lang} label sparql {i+1}/{math.ceil(len(keys)/150)}", file=sys.stderr)
    by_label("en", lambda p: enwiki_title.get(p["id"]) or p["en"])
    print(f"after en label: {len(files)}")
    by_label("ko", lambda p: p["name"])
    print(f"after ko label: {len(files)}")

    # 2-3) 그래도 없는 곳(좌표 있는 명소): 권역 중심 반경 안 위키데이터 항목 중, 장소 좌표에서 0.7km 안이고
    #      이름 핵심 단어가 모두 들어 있는 가장 가까운 항목(영문·현지어·한글 이름표 모두 비교).
    #      예: "Nha Trang Cathedral" ↔ "Christ the King Cathedral"(80m).
    TYPES = {"beach", "park", "market", "street", "road", "station", "hotel", "resort", "island", "bay", "bridge", "temple", "museum", "church", "cathedral", "pagoda", "school", "airport", "port", "hall", "tower", "mall", "plaza", "lake", "river", "mountain", "hill", "garden", "square", "falls", "waterfall", "cave", "palace", "castle", "shrine", "stadium", "railway", "monument", "statue", "university", "hospital", "center", "centre", "golf", "zoo", "aquarium", "theatre", "theater", "fortress", "fort", "cafe", "restaurant"}
    def kinds(t):  # 장소 종류 단어: 둘 다 있는데 하나도 안 겹치면(해변 ↔ 다리) 다른 곳
        return set(re.split(r"[^a-z]+", t.lower())) & TYPES
    def toks(t):
        t = unicodedata.normalize("NFD", t.lower()).replace("đ", "d")
        t = "".join(c for c in t if not unicodedata.combining(c))
        return {w for w in re.split(r"[^a-z0-9\uac00-\ud7a3\u3040-\u30ff\u4e00-\u9fff]+", t) if len(w) >= 3 or re.match(r"[\uac00-\ud7a3\u4e00-\u9fff]", w or "a")} - NEAR_STOP
    todo = [p for p in places.values() if p["id"] not in files and p["id"] not in done and "lat" in p]
    wtxt = (ROOT / "src/data/worldV1.ts").read_text(encoding="utf8")
    region_names = {}
    for m in re.finditer(r'"id":"([^"]+)","name":"([^"]*)","country":"([^"]*)"[^}]*?"searchName":"([^"]*)"', wtxt):
        region_names[m[1]] = " ".join(m.groups()[1:])
    for k, v in {"OS": "jap-osaka", "NT": "vie-nhatrang", "HK": "hon-hongkong", "DN": "vie-danang", "PQ": "vie-phuquoc"}.items():
        region_names[k] = region_names.get(v, "")
    by_region = {}
    for p in todo: by_region.setdefault(p["region"], []).append(p)
    for i, (rid, ps) in enumerate(sorted(by_region.items())):
        lat0 = sum(p["lat"] for p in ps) / len(ps); lon0 = sum(p["lon"] for p in ps) / len(ps)
        rad = min(60, max(3, max(km(lat0, lon0, p["lat"], p["lon"]) for p in ps) + 2))
        q = ("SELECT ?i ?img ?c (GROUP_CONCAT(DISTINCT ?l; separator='|') AS ?ls) WHERE { "
             "SERVICE wikibase:around { ?i wdt:P625 ?c. bd:serviceParam wikibase:center \"Point(%f %f)\"^^geo:wktLiteral; wikibase:radius \"%d\". } "
             "?i wdt:P18 ?img. ?i rdfs:label ?l. } GROUP BY ?i ?img ?c" % (lon0, lat0, math.ceil(rad)))
        cands = []
        for bnd in sparql(q):
            m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", bnd["c"]["value"])
            if not m: continue
            ls = bnd["ls"]["value"].split("|")
            cands.append((float(m[2]), float(m[1]), urllib.parse.unquote(bnd["img"]["value"].rsplit("/", 1)[1]), set().union(*[toks(l) for l in ls]), set().union(*[kinds(l) for l in ls])))
        # 권역·도시 이름이나 근처에 흔한 단어(항목 4개 이상에 나오는 단어)는 같은 곳의 근거로 안 씀
        #  예: "Banff Gondola" ↔ "Banff Upper Hot Springs", "Vinpearl Golf" ↔ "Vinpearl 리조트"
        df = {}
        for c in cands:
            for w in c[3]: df[w] = df.get(w, 0) + 1
        local = {w for w, n in df.items() if n >= 4} | toks(region_names.get(rid, ""))
        for p in ps:
            me, mko, mk = toks(p["en"]) - local, toks(p["name"]) - local, kinds(p["en"])
            best = None
            for la, lo, img, ts, tk in cands:
                d = km(p["lat"], p["lon"], la, lo)
                if mk and tk and not mk & tk: continue
                # 영문 또는 한글 이름의 핵심 단어가 전부 그 항목 이름에 있어야 함(일부만 겹치면 옆 건물·다른 시설일 수 있음)
                if d <= 0.7 and ((me and me <= ts) or (mko and mko <= ts)) and (best is None or d < best[0]): best = (d, img)
            if best: files[p["id"]] = best[1]
        print(f"nearby {i+1}/{len(by_region)} {rid}", file=sys.stderr)
    print(f"after nearby: {len(files)}")

    if "--enwiki" in sys.argv:
        # 2-3) 그래도 없는 곳: 영문 위키백과 문서의 대표 사진(자유 라이선스만). 동음이의 문서 제외, 문서 좌표 필수.
        #      위키백과 API는 요청 한도가 빡빡해 50개씩 천천히 묻는다.
        todo = [p for p in places.values() if p["id"] not in files and p["id"] not in done]
        title_of = lambda p: enwiki_title.get(p["id"]) or re.sub(r"\s*\([^)]*\)", "", p["en"]).strip()
        titles = sorted({title_of(p) for p in todo if title_of(p)})
        info = {}
        for i, batch in enumerate(chunks(titles)):
            j = get("https://en.wikipedia.org/w/api.php", {"action": "query", "titles": "|".join(batch), "redirects": "1", "prop": "pageimages|pageprops|coordinates", "piprop": "name", "pilicense": "free", "ppprop": "disambiguation", "colimit": "max"})
            qy = j.get("query", {})
            alias = {m["from"]: m["to"] for m in qy.get("normalized", []) + qy.get("redirects", [])}
            pages = {pg["title"]: pg for pg in qy.get("pages", {}).values()}
            for t in batch:
                tt = t
                for _ in range(3): tt = alias.get(tt, tt)
                if tt in pages: info[t] = pages[tt]
            print(f"enwiki {i+1}/{math.ceil(len(titles)/50)}", file=sys.stderr)
        for p in todo:
            pg = info.get(title_of(p))
            if not pg or "missing" in pg or "disambiguation" in pg.get("pageprops", {}) or not pg.get("pageimage"):
                continue
            co = (pg.get("coordinates") or [None])[0]
            if co and close_enough(p, co["lat"], co["lon"], regions):
                files[p["id"]] = pg["pageimage"].replace("_", " ")
        print(f"after enwiki: {len(files)}")

    # 3) 공용 라이선스·작가 확인 + 표준 폭 썸네일 주소
    files = {k: v for k, v in files.items() if not SKIP_FILE.search(v.replace(" ", "_"))}
    names = sorted(set(files.values()))
    # 중간 저장: 끊겨도 다시 돌리면 확인한 파일은 건너뛴다(파일명 → 결과, 실패는 null)
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    cache_path = Path(args[0]) if args else None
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
    out = {**prev, **{pid: meta[f] for pid, f in files.items() if f in meta}}
    out = {k: [v[0].split("?", 1)[0], *v[1:]] for k, v in sorted(out.items())}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"photos: {len(out)} / {len(places)} sights → {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
