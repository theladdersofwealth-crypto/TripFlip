import assert from "node:assert/strict";
import test from "node:test";
import { CHECKED_PLACE_COORDINATES, CHECKED_SUPPLEMENTAL_SIGHTS, applyCheckedPlaceCoordinates } from "../src/data/checkedPlaceCoordinates";
import { WORLD_PLACES } from "../src/data/worldV1";
import { EXTRA_SIGHTS } from "../src/data/extraSights";
import { PLACES_V1 } from "../src/data/regionsV1";
import { ALL_PLACES, PILOT_TWIN_OF } from "../src/services/regionScore";
import { byId, travelMin } from "../src/services/planner";

test("verified coordinate records match the original names and IDs", () => {
  const canonical = new Map([...PLACES_V1, ...WORLD_PLACES, ...EXTRA_SIGHTS, ...CHECKED_SUPPLEMENTAL_SIGHTS].map(p => [p.id, p]));
  for (const [id, [region, name, lat, lon, source, scope, revision]] of Object.entries(CHECKED_PLACE_COORDINATES)) {
    const p = canonical.get(id);
    assert.ok(p, id);
    assert.ok(p.region === region || PILOT_TWIN_OF[region] === p.region, id);
    assert.equal(p.name, name, id);
    assert.ok(Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180 && (lat !== 0 || lon !== 0), id);
    if (!/^Q[1-9]\d*$/.test(source)) {
      const url = new URL(source);
      assert.equal(url.protocol, "https:", id);
      assert.ok([
        "whc.unesco.org", "www.nps.gov", "edits.nationalmap.gov", "www.wikidata.org", "www.openstreetmap.org", "www.geonames.org",
        "geonames.nrcan.gc.ca", "apps.gov.bc.ca", "www.munitorresdelpaine.cl", "www.westjr.co.jp",
        "www.nasjonaleturistveger.no", "www.parks.ca.gov", "www.volcanoteide.com", "en.wikivoyage.org", "commons.wikimedia.org", "docs.overturemaps.org", "southaustralia.com",
      ].includes(url.hostname), id);
      if (url.hostname === "www.openstreetmap.org") assert.match(revision ?? "", /^v[1-9]\d*$/, id);
      if (url.hostname === "docs.overturemaps.org") assert.match(revision ?? "", /^[0-9a-f-]{16,}@\d{4}-\d{2}-\d{2}\.\d+$/, id);
      if (url.hostname === "commons.wikimedia.org") {
        assert.ok(url.pathname.startsWith("/wiki/File:"), id);
        assert.match(revision ?? "", /^[1-9]\d*$/, id);
      }
      if (url.hostname === "en.wikivoyage.org") {
        assert.match(revision ?? "", /^[1-9]\d*$/, id);
        assert.equal(url.searchParams.get("oldid"), revision, id);
      }
    }
    if (scope) assert.ok(["장소", "대표점", "입구"].includes(scope), id);
  }
});

test("new coordinates reach the planner for both world and extra sights", () => {
  for (const id of ["jap-ishigaki-1", "jap-nagoya-tc1"]) {
    const p = ALL_PLACES.find(p => p.id === id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)));
  }
});

test("does not overwrite coordinates or fill mismatching names or regions", () => {
  const p = ALL_PLACES.find(p => p.id === "jap-ishigaki-1");
  assert.ok(p);
  for (const row of [{ ...p, lat: 24.1, lon: 124.1 }, { ...p, lat: undefined, lon: undefined, name: "Other" }, { ...p, lat: undefined, lon: undefined, region: "other" }]) {
    assert.equal(applyCheckedPlaceCoordinates(row), row);
  }
});


test("checked corrections reach the planner without accepting unverified candidates", () => {
  for (const [id, expected] of [
    ["egy-aswan-2", [24.025764, 32.8842]],
    ["uni-sedona-5", [36.879444, -111.513889]],
    ["uni-sedona-1", [36.058889, -112.109167]],
  ] as const) {
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], expected, id);
  }
  const washboard = byId("jap-miyazaki-3");
  assert.ok(washboard);
  assert.deepEqual([washboard.lat, washboard.lon], [31.77, 131.48]);
  assert.equal(CHECKED_PLACE_COORDINATES[washboard.id][5], "대표점");
});

test("supplemental place IDs reach the planner without inventing grades or replacing places", () => {
  const base = new Set([...WORLD_PLACES, ...EXTRA_SIGHTS].map(p => p.id));
  assert.equal(CHECKED_SUPPLEMENTAL_SIGHTS.length, 71);
  for (const sight of CHECKED_SUPPLEMENTAL_SIGHTS) {
    assert.ok(!base.has(sight.id), sight.id);
    assert.equal(ALL_PLACES.filter(p => p.id === sight.id).length, 1, sight.id);
    const registered = byId(sight.id);
    assert.ok(registered, sight.id);
    assert.equal(registered.grade, null, sight.id);
    assert.deepEqual([registered.lat, registered.lon], CHECKED_PLACE_COORDINATES[sight.id].slice(2, 4), sight.id);
  }
});


test("December 8 workbook pins reach the planner without replacing saved place IDs", () => {
  for (const id of [
    "aus-adelaide-3",
    "aus-adelaide-henley-beach",
    "aus-hobart-14",
    "aus-hobart-tc1",
    "can-victoria-10",
    "chi-huangshan-1",
    "chi-torresdelpaine-4",
    "col-cartagena-1",
    "cos-lafortuna-4",
    "cro-split-x7",
    "egy-hurghada-5",
    "fra-annecy-1",
    "fra-bordeaux-1",
    "fra-chamonix-1",
    "gre-meteora-tc1",
    "gua-antigua-7",
    "ice-reykjavik-16",
    "ita-sardinia-orgosolo",
    "jap-aomori-1",
    "jap-beppu-5",
    "jap-hakodate-4",
    "jap-hakodate-tc2",
    "jap-kanazawa-3",
    "jap-kanazawa-7",
    "jap-kyoto-nonomiya-shrine",
    "jap-nagasaki-3",
    "jap-nagasaki-9",
    "jap-naha-tc2",
    "jor-petra-5",
    "lao-vangvieng-516",
    "mex-tulum-1",
    "nam-sossusvlei-3",
    "new-wanaka-4",
    "nor-lofoten-1",
    "oma-muscat-6",
    "oma-muscat-9",
    "por-madeira-tc1",
    "spa-valencia-tc1",
    "sri-sigiriya-1",
    "sri-sigiriya-6",
    "tan-arusha-2",
    "tan-zanzibar-1",
    "tha-krabi-x14",
    "tha-krabi-x15",
    "uni-bath-4",
    "uni-boston-4",
    "uni-inverness-2",
    "uni-kauai-2",
    "uni-kauai-4",
    "uni-maui-11",
    "uni-miami-1",
    "uni-miami-2",
    "uni-miami-3",
    "uni-sedona-10",
    "uzb-khiva-5",
    "vie-halong-tc3",
    "vie-tuyhoa-3",
  ]) {
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.match(CHECKED_PLACE_COORDINATES[id][6] ?? "", /^[1-9]\d*$/, id);
  }
});


test("Hong Kong and Nha Trang blank-pin backfill reaches the planner by existing ID", () => {
  const ids = [
    "HK-tc3",
    "HK-tc4",
    "NT-tc1",
    "NT-tc2",
    "hk-citygate",
    "hk-dragonsback",
    "hk-harbourcity",
    "hk-ladies",
    "hk-lantaupeak",
    "hk-lkf",
    "hk-manmo",
    "hk-midlevels",
    "hk-mplus",
    "hk-ngongping",
    "hk-oceanpark",
    "hk-palace",
    "hk-repulse",
    "hk-stanley",
    "hk-starferry",
    "hk-taio",
    "hk-temple",
    "hk-tst",
    "hk-wongtaisin",
    "hon-hongkong-x34",
    "hon-hongkong-x46",
    "hon-hongkong-x47",
    "hon-hongkong-x48",
    "hon-hongkong-x49",
    "hon-hongkong-x50",
    "hon-hongkong-x51",
    "nt-baho",
    "nt-baidai",
    "nt-beach",
    "nt-cathedral",
    "nt-dalat",
    "nt-dam",
    "nt-doclet",
    "nt-honchong",
    "nt-honmun",
    "nt-iresort",
    "nt-kngolf",
    "nt-nightmarket",
    "nt-poklong",
    "nt-thapba",
    "nt-vingolf",
    "nt-vinwonders",
    "nt-yangbay",
    "vie-nhatrang-x13",
    "vie-nhatrang-x21",
    "vie-nhatrang-x33",
    "vie-nhatrang-x35",
    "vie-nhatrang-x37",
    "vie-nhatrang-x38",
    "vie-nhatrang-x39",
  ];
  for (const id of ids) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(row => row.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  for (const id of ["hk-timhowan", "hk-coloane", "hk-saikung", "vie-nhatrang-x17"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.ok(p.lat == null && p.lon == null, id);
  }
});


test("December 9 sheet pins reach the planner without duplicate place IDs", () => {
  for (const id of ["aus-hobart-5","chi-lijiang-1","jap-aomori-2","jap-aomori-7","jap-kanazawa-2","jap-miyazaki-5","jap-toyama-5","jap-ishigaki-yoneko-yaki","ind-bintan-1","ind-labuanbajo-2","vie-hanoi-tc3","bhu-paro-2","ind-malang-tc1","mor-marrakech-11","uni-abudhabi-x14","cro-rovinj-1","gre-fira-tc2","ice-reykjavik-9","nor-bergen-7","spa-sansebastian-3","uni-edinburgh-x9","chi-torresdelpaine-1","cos-sanjos-x10","per-cusco-13","uni-sedona-4","new-tekapo-4","jap-kanazawa-5","jap-nagasaki-4","tha-chiangmai-tc2","tha-chiangmai-three-kings-monument"]) {
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
  }
  for (const id of ["cro-rovinj-1", "jap-toyama-5", "nor-bergen-7"]) {
    assert.equal(CHECKED_PLACE_COORDINATES[id][5], "입구", id);
  }
  for (const id of ["arg-iguazu-3", "cze-eskkrumlov-x11", "mad-morondava-3"]) {
    assert.equal(CHECKED_PLACE_COORDINATES[id], undefined, id);
  }
});

test("December 10 review pins reach the planner without duplicate IDs or replacing checked coordinates", () => {
  for (const id of ["mon-gobi-2","gre-corfu-kanoni-viewpoint","mor-marrakech-1","mor-marrakech-2","mor-marrakech-3","mor-marrakech-4","mor-marrakech-15","qat-doha-1","qat-doha-3","qat-doha-4","qat-doha-5","qat-doha-7"]) {
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.deepEqual([byId("mon-gobi-4")?.lat, byId("mon-gobi-4")?.lon], [44.577315, 105.719234]);
  assert.deepEqual([byId("phi-elnido-x8")?.lat, byId("phi-elnido-x8")?.lon], [11.09529, 119.340963]);
  assert.deepEqual([byId("qat-doha-1")?.lat, byId("qat-doha-1")?.lon], [25.287384, 51.533206]);
  assert.deepEqual([byId("mor-marrakech-2")?.lat, byId("mor-marrakech-2")?.lon], [31.641389, -8.002778]);
  assert.equal(CHECKED_PLACE_COORDINATES["tur-greme-x18"], undefined);
  assert.equal(CHECKED_PLACE_COORDINATES["gre-corfu-kanoni-viewpoint"][5], "대표점");
});

test("December 11 review reaches the planner without overwriting existing pins", () => {
  for (const id of ["chi-kunming-tc1","ind-bintan-3","lao-vangvieng-x10","kaz-almaty-tc1","spa-valencia-1","spa-valencia-3","spa-valencia-8","cro-split-x8","aus-adelaide-kangaroo-island-wildlife-park","bel-brussels-town-hall","bel-brussels-royal-fine-arts-museums","bel-brussels-magritte-museum","spa-valencia-el-micalet","cro-split-jupiter-temple","cro-split-palace-cellars"]) {
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.deepEqual([byId("cro-split-518")?.lat, byId("cro-split-518")?.lon], [43.50806, 16.43833]);
  assert.equal(CHECKED_PLACE_COORDINATES["chi-zhangjiajie-x18"][6], "v5");
  for (const id of ["aus-adelaide-kangaroo-island-wildlife-park","bel-brussels-town-hall","bel-brussels-royal-fine-arts-museums","bel-brussels-magritte-museum","spa-valencia-el-micalet","cro-split-jupiter-temple","cro-split-palace-cellars"]) assert.equal(byId(id)?.grade, null, id);
});

test("December 12 pins preserve existing locations and distinguish visit points", () => {
  for (const id of ["chi-chongqing-tc2","chi-xiamen-4","phi-angelescity-tc1","uni-honolulu-tc4","uni-boston-5","uni-boston-2","per-cusco-1","per-cusco-2","bra-rio-10","bra-rio-5","uni-honolulu-battleship-missouri-memorial","uni-boston-massachusetts-state-house","uni-boston-trinity-church","per-cusco-tambomachay","bra-rio-forte-de-copacabana"]) {
    const p = byId(id);
    assert.equal(ALL_PLACES.filter(row => row.id === id).length, 1, id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.equal(CHECKED_PLACE_COORDINATES["phi-angelescity-tc1"][5], "입구");
  assert.equal(CHECKED_PLACE_COORDINATES["per-cusco-1"][5], "대표점");
  assert.equal(CHECKED_PLACE_COORDINATES["uni-boston-1"], undefined);
  assert.deepEqual([byId("uni-honolulu-740")?.lat, byId("uni-honolulu-740")?.lon], [21.25972, -157.81175]);
  for (const id of ["uni-honolulu-battleship-missouri-memorial","uni-boston-massachusetts-state-house","uni-boston-trinity-church","per-cusco-tambomachay","bra-rio-forte-de-copacabana"]) assert.equal(byId(id)?.grade, null, id);
});


test("December 13–14 verified points are unique and reach the planner", () => {
  for (const id of ["vie-quynhon-1","vie-quynhon-2","phi-coron-banul-beach","aus-perth-hutt-lagoon","aus-perth-kalbarri-natures-window","aus-perth-kalbarri-skywalk","aus-hobart-3","aus-hobart-9","aus-hobart-1","aus-hobart-devils-kitchen","nor-garapan-pau-pau-beach","aus-uluru-9","aus-uluru-3","jap-kumamoto-1","jap-kumamoto-2","jap-kumamoto-7","jap-kumamoto-6","jap-takayama-5","jap-takayama-tc2","chi-zhangjiajie-728","chi-hangzhou-2","chi-hangzhou-3","chi-hangzhou-6","chi-hangzhou-13"]) {
    const p = byId(id);
    assert.equal(ALL_PLACES.filter(row => row.id === id).length, 1, id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.deepEqual([byId("chi-zhangjiajie-728")?.lat, byId("chi-zhangjiajie-728")?.lon], [29.368031, 110.614667]);
  const newerCavePin = { ...byId("chi-zhangjiajie-728")!, lat: 29.368, lon: 110.615 };
  assert.equal(applyCheckedPlaceCoordinates(newerCavePin), newerCavePin);
  assert.equal(CHECKED_PLACE_COORDINATES["chi-zhangjiajie-728"][5], "입구");
  assert.equal(CHECKED_PLACE_COORDINATES["jap-takayama-tc2"][5], "입구");
  assert.equal(CHECKED_PLACE_COORDINATES["jap-kumamoto-3"], undefined);
  assert.equal(CHECKED_PLACE_COORDINATES["jap-miyakojima-tc1"], undefined);
  assert.deepEqual([byId("aus-perth-283")?.lat, byId("aus-perth-283")?.lon], [-30.60583, 115.1575]);
  for (const id of ["phi-coron-banul-beach","aus-perth-hutt-lagoon","aus-perth-kalbarri-natures-window","aus-perth-kalbarri-skywalk","aus-hobart-devils-kitchen","nor-garapan-pau-pau-beach"]) assert.equal(byId(id)?.grade, null, id);
});


test("December 15 review uses the verified pin and retains canonical IDs", () => {
  for (const id of ["chi-huangshan-tc1","phi-boracay-830","phi-boracay-831","phi-boracay-tc2","tha-krabi-155","vie-halong-x16","vie-halong-tc1","vie-halong-72","mal-melaka-2","mal-melaka-6","mal-melaka-7","vie-quynhon-city-center-square","mal-melaka-tc1"]) {
    const p = byId(id);
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    assert.deepEqual([p?.lat, p?.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
  }
  assert.deepEqual([byId("vie-halong-72")?.lat, byId("vie-halong-72")?.lon], [20.9559334, 107.0501368]);
  assert.equal(CHECKED_PLACE_COORDINATES["vie-halong-tc1"][5], "대표점");
  assert.deepEqual([byId("vie-halong-70")?.lat, byId("vie-halong-70")?.lon], [20.859, 107.08014]);
});


test("December 16 reviewed points retain unique IDs and reach the planner", () => {
  for (const id of ["jor-petra-4","jor-petra-2","jor-petra-theatre","jor-petra-3","jor-petra-8","egy-aswan-4","mor-fes-5","mor-fes-2","mor-fes-6","mor-fes-outa-el-hammam","oma-muscat-1","oma-muscat-4","oma-muscat-mutrah-fort","kaz-almaty-1353"]) {
    const p = byId(id);
    assert.equal(ALL_PLACES.filter(row => row.id === id).length, 1, id);
    assert.deepEqual([p?.lat, p?.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
  }
  const lake = byId("kaz-almaty-1353")!;
  assert.deepEqual([lake.lat, lake.lon], [42.983823, 78.323997]);
  const newerPin = {...lake, lat:42.983, lon:78.324};
  assert.equal(applyCheckedPlaceCoordinates(newerPin), newerPin);
  assert.equal(byId("mor-fes-outa-el-hammam")?.region, "mor-fes");
  assert.deepEqual([byId("phi-elnido-x14")?.lat, byId("phi-elnido-x14")?.lon], [11.156702,119.321176]);
});

test("December 17 review fills Bordeaux blanks and corrects only the exact Santorini legacy pins", () => {
  for (const id of ["fra-bordeaux-2", "fra-bordeaux-4", "gre-fira-546", "gre-fira-547"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
  }
  for (const [id, oldLat, oldLon] of [["gre-fira-546", 36.37411, 25.48203], ["gre-fira-547", 36.3581, 25.3967]] as const) {
    const base = WORLD_PLACES.find(place => place.id === id);
    assert.ok(base, id);
    assert.deepEqual([base.lat, base.lon], [oldLat, oldLon], id);
    const newer = { ...base, lat: oldLat + 0.001 };
    assert.equal(applyCheckedPlaceCoordinates(newer), newer, id);
  }
  assert.deepEqual([byId("nor-bergen-1")?.lat, byId("nor-bergen-1")?.lon], [60.3975, 5.323333]);
  assert.deepEqual([byId("swi-geneva-506")?.lat, byId("swi-geneva-506")?.lon], [46.45, 6.55]);
  assert.ok((byId("swi-geneva-mont-blanc-pier")?.lon ?? 0) < 6.15);
});

test("December 18 reviewed pins preserve identity and only replace the exact legacy Lake Louise village pin", () => {
  for (const id of ["can-banff-342","can-victoria-1","can-victoria-4","uni-yellowstone-4","uni-yellowstone-5","arg-buenosaires-11","arg-buenosaires-2","arg-buenosaires-3","arg-buenosaires-national-congress","cub-havana-3","cub-havana-cathedral","cub-havana-plaza-de-armas","cub-havana-plaza-vieja"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
  }
  const base = WORLD_PLACES.find(place => place.id === "can-banff-342");
  assert.ok(base);
  assert.deepEqual([base.lat, base.lon], [51.42528, -116.18056]);
  const newer = {...base, lat: 51.412, lon: -116.228};
  assert.equal(applyCheckedPlaceCoordinates(newer), newer);
  assert.ok(byId("cub-havana-5"));
  assert.ok(byId("can-victoria-tc1"));
});


test("December 19 Oceania review preserves identities and uses the official Hooker Valley access point", () => {
  for (const id of ["new-tekapo-7","new-wanaka-1","new-wanaka-2","new-wanaka-3","new-wanaka-5","aus-adelaide-6","fre-borabora-3","new-wanaka-hook","aus-adelaide-victoria-square","aus-adelaide-8"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
  }
  assert.deepEqual(CHECKED_PLACE_COORDINATES["new-tekapo-7"].slice(4), ["https://www.openstreetmap.org/way/1018710655", "입구", "v6"]);
  assert.deepEqual([byId("new-tekapo-2")?.lat, byId("new-tekapo-2")?.lon], [-44.005, 170.4775]);
  assert.equal(byId("fre-borabora-tc1")?.lat, undefined);
  assert.equal(byId("new-tekapo-11")?.lat, undefined);
});

test("December 20 East Asia audit exposes only verified unique pins to the planner", () => {
  for (const id of ["jap-hakone-4", "jap-hakone-onshi-park", "jap-hakone-odawara-castle", "jap-toyama-3", "jap-toyama-tc3", "jap-toyama-daikanbo-station", "jap-toyama-7", "jap-toyama-8", "tai-kenting-3", "tai-kenting-fongchueisha", "tai-kenting-1", "tai-kenting-8", "chi-lijiang-3", "chi-lijiang-6", "chi-lijiang-5", "chi-lijiang-7", "chi-suzhou-tc1", "chi-suzhou-7", "chi-suzhou-2"]) {
    const place = byId(id);
    assert.ok(place, id);
    assert.equal(ALL_PLACES.filter(p => p.id === id).length, 1, id);
    assert.deepEqual([place.lat, place.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(place)), id);
  }
  assert.deepEqual([byId("jap-hakone-1")?.lat, byId("jap-hakone-1")?.lon], [35.241917, 139.020667]);
  assert.deepEqual([byId("chi-suzhou-1")?.lat, byId("chi-suzhou-1")?.lon], [31.326111, 120.623889]);
  assert.equal(byId("chi-lijiang-2")?.lat, undefined);
  assert.notEqual(CHECKED_PLACE_COORDINATES["jap-hakone-4"][5], "입구");
  assert.equal(CHECKED_PLACE_COORDINATES["tai-kenting-8"][4], "Q49521379");
  assert.equal(CHECKED_PLACE_COORDINATES["jap-toyama-7"][4], "https://www.openstreetmap.org/way/338862862");
  assert.equal(byId("jap-toyama-daikanbo-station")?.grade, null);
});

test("December 21 Southeast Asia review preserves IDs and coordinate scopes", () => {
  for (const id of ["tha-kanchanaburi-1","tha-kanchanaburi-5","tha-kanchanaburi-war-cemetery","tha-kanchanaburi-4","tha-kosamui-tc1","lao-vangvieng-515","lao-vangvieng-x5","lao-vangvieng-x4","lao-vangvieng-blue-lagoon-3","vie-ninhbinh-1","vie-ninhbinh-2","vie-ninhbinh-4","vie-ninhbinh-8","vie-ninhbinh-tc3","ind-malang-2","ind-malang-5","phi-angelescity-x19"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  const base = WORLD_PLACES.find(p => p.id === "lao-vangvieng-515");
  assert.ok(base);
  assert.deepEqual([base.lat, base.lon], [18.92667, 102.44944]);
  const updated = { ...base, lon: 102.39575 };
  assert.equal(applyCheckedPlaceCoordinates(updated), updated);
  assert.equal(CHECKED_PLACE_COORDINATES["tha-kanchanaburi-1"][4], "https://www.openstreetmap.org/node/2509420743");
  assert.equal(CHECKED_PLACE_COORDINATES["ind-malang-2"][4], "https://www.openstreetmap.org/node/269588612");
  assert.equal(CHECKED_PLACE_COORDINATES["vie-ninhbinh-1"][4], "https://www.openstreetmap.org/way/474685617");
  assert.equal(CHECKED_PLACE_COORDINATES["lao-vangvieng-x5"][5], "입구");
  assert.equal(byId("vie-ninhbinh-7")?.lat, undefined);
  assert.deepEqual([byId("lao-vangvieng-517")?.lat, byId("lao-vangvieng-517")?.lon], [18.645, 102.30167]);
});

test("December 22 review preserves canonical IDs and precise feature scopes", () => {
  for (const id of ["ken-nairobi-3","ken-nairobi-8","ken-nairobi-national-museum","ken-nairobi-kicc","ken-nairobi-safari-park-hotel","nep-pokhara-1","nep-pokhara-2","nep-pokhara-5","nep-pokhara-3","sri-kandy-tc3","arm-yerevan-tc3","arm-yerevan-tsitsernakaberd","arm-yerevan-9","sou-johannesburg-tc1","sou-johannesburg-tc4"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.deepEqual(CHECKED_PLACE_COORDINATES["nep-pokhara-2"].slice(2, 4), [28.2436947, 83.9574975]);
  assert.equal(CHECKED_PLACE_COORDINATES["nep-pokhara-5"][4], "https://www.openstreetmap.org/node/713296203");
  assert.equal(CHECKED_PLACE_COORDINATES["nep-pokhara-1"][5], "대표점");
  assert.equal(CHECKED_PLACE_COORDINATES["sri-kandy-x19"], undefined);
  assert.equal(CHECKED_PLACE_COORDINATES["sou-johannesburg-x19"], undefined);
});

test("December 23 Europe review keeps deduplicated visits and distinguishes the Blue Grotto viewpoint", () => {
  for (const id of ["spa-mallorca-1","spa-mallorca-2","spa-mallorca-3","spa-mallorca-tc3","spa-mallorca-soller-town","pol-gdansk-tc1","pol-gdansk-tc3","pol-gdansk-shipyard-memorial","mal-valletta-tc4","mal-valletta-5"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.deepEqual([byId("ita-rome-1193")?.lat, byId("ita-rome-1193")?.lon], [41.89028, 12.49222]);
  assert.deepEqual([byId("mal-valletta-2")?.lat, byId("mal-valletta-2")?.lon], [35.894983, 14.512019]);
  assert.equal(CHECKED_PLACE_COORDINATES["cro-dubrovnik-1283"], undefined);
  assert.equal(CHECKED_PLACE_COORDINATES["mal-valletta-5"][4], "https://www.openstreetmap.org/node/295084956");
  assert.match(byId("mal-valletta-5")?.note ?? "", /전망대/);
  assert.equal(byId("spa-mallorca-soller-town")?.grade, null);
});

test("December 24 North America review preserves canonical IDs and visitor-side pin scopes", () => {
  for (const id of ["uni-chicago-3","uni-chicago-12","uni-chicago-starbucks-reserve-roastery","can-jasper-2","can-jasper-columbia-icefield-skywalk","can-whistler-tc1"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.equal(CHECKED_PLACE_COORDINATES["can-jasper-2"][4], "https://www.openstreetmap.org/node/4336196151");
  assert.equal(CHECKED_PLACE_COORDINATES["can-whistler-tc1"][4], "https://www.openstreetmap.org/relation/2312611");
  assert.match(byId("can-jasper-2")?.note ?? "", /배로 이동/);
  assert.match(byId("can-jasper-columbia-icefield-skywalk")?.note ?? "", /셔틀/);
  assert.equal(byId("uni-chicago-starbucks-reserve-roastery")?.grade, null);
  assert.deepEqual([byId("uni-losangeles-x7")?.lat, byId("uni-losangeles-x7")?.lon], [34.071775,-118.36084]);
  assert.deepEqual([byId("can-whistler-1")?.lat, byId("can-whistler-1")?.lon], [50.0694,-122.946]);
});

test("December 25 Oceania review applies only verified unique pins and exact legacy corrections", () => {
  for (const id of ["aus-sydney-mrs-macquaries-point","aus-melbourne-st-pauls-cathedral","aus-melbourne-fitzroy-gardens","aus-melbourne-985","aus-cairns-281","aus-cairns-kuranda-scenic-railway","new-auckland-tc1","new-queenstown-x13"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  for (const id of ["aus-melbourne-985","aus-cairns-281","new-queenstown-x13"]) {
    const base = WORLD_PLACES.find(p => p.id === id);
    assert.ok(base, id);
    assert.notDeepEqual([base.lat, base.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    const other = {...base, lat: base.lat! + 0.01};
    assert.equal(applyCheckedPlaceCoordinates(other), other, id);
  }
  assert.equal(CHECKED_PLACE_COORDINATES["new-queenstown-x13"][5], "대표점");
  assert.equal(CHECKED_PLACE_COORDINATES["aus-cairns-kuranda-scenic-railway"][5], "대표점");
  assert.equal(byId("aus-cairns-kuranda-scenic-railway")?.grade, null);
  assert.deepEqual([byId("aus-sydney-970")?.lat, byId("aus-sydney-970")?.lon], [-33.85706,151.2149]);
});

test("December 26 Northeast Asia review fills only independently verified pins and adds Daguan Park once", () => {
  for (const id of ["chi-kunming-daguan-park","chi-chongqing-tc3","mon-gobi-tc1","jap-ishigaki-4","jap-ishigaki-6","jap-miyakojima-12","jap-miyakojima-7"]) {
    const p = byId(id);
    assert.ok(p, id);
    assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1, id);
    assert.deepEqual([p.lat, p.lon], CHECKED_PLACE_COORDINATES[id].slice(2, 4), id);
    assert.ok(Number.isFinite(travelMin(p)), id);
  }
  assert.equal(byId("chi-kunming-daguan-park")?.grade, null);
  assert.equal(CHECKED_PLACE_COORDINATES["jap-ishigaki-6"][4], "https://www.openstreetmap.org/node/4331964093");
  assert.equal(CHECKED_PLACE_COORDINATES["mon-gobi-tc1"][5], "대표점");
  assert.equal(CHECKED_PLACE_COORDINATES["jap-miyakojima-7"][5], "대표점");
  assert.equal(byId("mon-gobi-5")?.lat, undefined);
  assert.deepEqual([byId("chi-chongqing-3")?.lat, byId("chi-chongqing-3")?.lon], [29.5833399,106.4466489]);
});


test("December 28 Softfoot Farm keeps official tourism representative point", () => {
  const p = byId("aus-adelaide-softfoot-farm");
  assert.ok(p);
  assert.equal(p.region, "aus-adelaide");
  assert.deepEqual([p.lat, p.lon], [-35.4828905, 138.5627329]);
  assert.equal(CHECKED_PLACE_COORDINATES[p.id][5], "대표점");
});

test("December 31 Oceania pins use the named visitor attraction instead of mismatched legacy points", () => {
  for (const [id, lat, lon] of [
    ["aus-goldcoast-267", -27.9972571, 153.4315176],
    ["gua-tumon-961", 13.5148850, 144.8044003],
    ["gua-tumon-tc3", 13.2717724, 144.7481469],
    ["new-christchurch-384", -43.5338898, 172.6279534],
    ["aus-goldcoast-story-bridge", -27.4637061, 153.0357452],
    ["aus-goldcoast-brisbane-city-hall", -27.4689738, 153.0234885],
  ] as const) {
    const p = byId(id);
    assert.ok(p, id);
    assert.deepEqual([p.lat, p.lon], [lat, lon], id);
    assert.equal(CHECKED_PLACE_COORDINATES[id][5], "대표점");
    const newerPin = { ...p, lat: lat + 0.0001, lon };
    assert.equal(applyCheckedPlaceCoordinates(newerPin), newerPin, id);
  }
});


test("January 2 Mactan Shrine is a distinct verified memorial park, not island hopping", () => {
  const id = "phi-cebucity-mactan-shrine";
  const p = byId(id);
  assert.ok(p);
  assert.equal(p.region, "phi-cebucity");
  assert.equal(p.grade, null);
  assert.equal(ALL_PLACES.filter(place => place.id === id).length, 1);
  assert.deepEqual([p.lat, p.lon], [10.31096, 124.01527]);
  assert.deepEqual(CHECKED_PLACE_COORDINATES[id].slice(4), ["Q46509377", "대표점", "2571122483"]);
  assert.ok(Number.isFinite(travelMin(p)));
  assert.deepEqual([byId("phi-cebucity-822")?.lat, byId("phi-cebucity-822")?.lon], [10.3, 123.96667]);
});
