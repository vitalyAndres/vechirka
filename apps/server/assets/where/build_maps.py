"""Збирає мапи для «Де це?» з Natural Earth (суспільне надбання).

  pip install shapely
  python3 build_maps.py <тека з geojson>

Потрібні файли з github.com/nvkelso/natural-earth-vector/geojson:
  ne_50m_admin_0_countries, ne_50m_lakes, ne_10m_admin_1_states_provinces, ne_10m_rivers_lake_centerlines
Natural Earth малює Крим окремо від України — тут його повернуто на місце.
"""
import json, os, sys
from shapely.geometry import shape, Point, box, Polygon, MultiPolygon, LineString, MultiLineString
from shapely.ops import unary_union

SRC, OUT = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
load = lambda n: json.load(open(os.path.join(SRC, n + ".geojson")))["features"]
CRIMEA = Point(34.1, 45.2)
CONT = {"Europe": "Європа", "Asia": "Азія", "Africa": "Африка", "North America": "Північна Америка", "South America": "Південна Америка",
        "Oceania": "Океанія", "Antarctica": "Антарктида", "Seven seas (open ocean)": "Острів посеред океану"}

def polys(g):
    return [g] if isinstance(g, Polygon) else [p for p in getattr(g, "geoms", []) if isinstance(p, Polygon)]

def enc(coords, q):
    out, px, py = [], 0, 0
    for x, y in coords:
        x, y = round(x * q), round(y * q)
        if out and x == px and y == py: continue
        out += [x - px, y - py] if out else [x, y]
        px, py = x, y
    return out

def rings(g, q, tol, least=0.0):
    out = []
    ps = sorted(polys(g), key=lambda p: -p.area)
    for i, p in enumerate(ps):
        if i and p.area < least: continue
        s = p.simplify(tol)
        for r in [s.exterior, *s.interiors]:
            e = enc(r.coords, q)
            if len(e) >= 8: out.append(e)
    return out

# ---------- Світ ----------
W = {}
for f in load("ne_50m_admin_0_countries"):
    p = f["properties"]
    W[p["ADM0_A3"]] = [p["ISO_A2_EH"] if p["ISO_A2_EH"] != "-99" else p["ADM0_A3"], p["NAME_UK"], CONT.get(p["CONTINENT"], ""), shape(f["geometry"]).buffer(0)]
rus, ukr = W["RUS"], W["UKR"]
crimea = [p for p in polys(rus[3]) if p.buffer(0.3).contains(CRIMEA) and p.area < 10]
assert len(crimea) == 1 or ukr[3].contains(CRIMEA), "де Крим?"
if crimea:
    rus[3] = MultiPolygon([p for p in polys(rus[3]) if p is not crimea[0] and not p.equals(crimea[0])])
    ukr[3] = unary_union([ukr[3].buffer(0.02), crimea[0].buffer(0.02)]).buffer(-0.02)
assert ukr[3].contains(CRIMEA) and not rus[3].contains(CRIMEA)
lakes = [shape(f["geometry"]) for f in load("ne_50m_lakes") if f["properties"]["scalerank"] <= 2]
world = {"q": 100, "areas": [{"id": i, "n": n, "c": c, "r": rings(g, 100, 0.02, 0.004)} for i, n, c, g in W.values()],
         "lakes": [r for g in lakes for r in rings(g, 100, 0.03)], "rivers": []}

# ---------- Україна з областями ----------
B = box(19, 43, 43, 54.5)
regions, around = {}, {}
for f in load("ne_10m_admin_1_states_provinces"):
    p, g = f["properties"], shape(f["geometry"]).buffer(0)
    if not g.intersects(B): continue
    name = p["name"]
    if p["adm0_a3"] == "UKR" or name in ("Crimea", "Sevastopol"):
        uk = p["name_uk"]
        if name == "Kiev City": uk = "Київська область"
        if name == "Kiev": uk = "Київська область"
        if name in ("Crimea", "Sevastopol"): uk = "Автономна Республіка Крим"
        regions.setdefault(uk, []).append(g)
    else:
        around.setdefault(p["adm0_a3"], []).append(g)
assert len(regions) == 25, sorted(regions)
u = {"q": 500, "areas": [], "lakes": [], "rivers": []}
for n, gs in regions.items():
    u["areas"].append({"id": n, "n": n, "c": "", "r": rings(unary_union([g.buffer(0.004) for g in gs]).buffer(-0.004), 500, 0.006, 0.001)})
for a3, gs in around.items():
    g = unary_union([x.buffer(0.004) for x in gs]).buffer(-0.004).intersection(B)
    u["areas"].append({"id": a3, "n": W[a3][1] if a3 in W else a3, "c": "сусід", "r": rings(g, 500, 0.012, 0.004)})
RIVERS = {"Dnieper": 1, "Dnipro": 1, "Dniester": 0, "Southern Bug": 0, "Desna": 0, "Pripyat": 0, "Donets": 0, "Danube": 1, "Tisza": 0, "Siret": 0, "Prut": 0, "Seym": 0, "Don": 1, "Vistula": 1}
land = unary_union([g for gs in [*regions.values(), *around.values()] for g in gs]).buffer(0.01)
for f in load("ne_10m_rivers_lake_centerlines"):
    p = f["properties"]
    big = RIVERS.get(p.get("name_en") or p.get("name") or "")
    if big is None or not f["geometry"]: continue
    g = shape(f["geometry"]).intersection(B)
    for l in ([g] if isinstance(g, LineString) else getattr(g, "geoms", [])):
        if isinstance(l, LineString) and l.length > 0.05: u["rivers"].append([big, enc(l.simplify(0.01).coords, 500)])

for name, d in (("world", world), ("ukraine", u)):
    fn = os.path.join(OUT, name + ".json")
    json.dump(d, open(fn, "w"), ensure_ascii=False, separators=(",", ":"))
    print(name, len(d["areas"]), "областей,", sum(len(r) // 2 for a in d["areas"] for r in a["r"]), "точок,", len(d["rivers"]), "річок,", os.path.getsize(fn) // 1024, "КБ")
