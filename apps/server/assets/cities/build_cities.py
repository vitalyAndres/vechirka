"""
База для гри «Міста»: cities.json.

Джерела:
  - Natural Earth 10m populated places (суспільне надбання): українські назви NAME_UK, координати, населення
  - GeoNames через пакунок geonamescache (CC BY 4.0): малі міста України, інші написання, «відомість» (скільки мов знають місто)

Запуск: python3 -I build_cities.py <ne_10m_populated_places.geojson> <тека geonamescache/data> <тека assets/where>
"""
import json, math, os, re, sys

NE, GN, WHERE = sys.argv[1:4]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "cities.json")
UK = re.compile(r"^[А-ЩЬЮЯҐЄІЇ][А-ЩЬЮЯҐЄІЇа-щьюяґєії'’ʼ\- ]+$")
FOREIGN = re.compile(r"[ыэёъўјљњћђџЫЭЁЪЎЈЉЊЋЂЏ]")
APO = str.maketrans({"’": "'", "ʼ": "'", "`": "'"})

# ---------- Латинка за постановою КМУ 2010: так GeoNames пише українські назви ----------
START = {"є": "ye", "ї": "yi", "й": "y", "ю": "yu", "я": "ya"}
REST = dict(zip("абвгґдеєжзиіїйклмнопрстуфхцчшщьюя", "a b v h g d e ie zh z y i i i k l m n o p r s t u f kh ts ch sh shch _ iu ia".split()))
def roman(s):
    out = []
    for w in re.split(r"([ \-])", s.lower().replace("зг", "z~h")):
        for i, ch in enumerate(w):
            out.append(START[ch] if i == 0 and ch in START else REST.get(ch, "" if ch in "'’ʼ" else ch).replace("_", ""))
    return "".join(out).replace("~", "g")
plain = lambda s: re.sub(r"[’'ʼ`]", "", s.lower())
def close(a, b):
    if a == b: return 0
    p = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        c = [i]
        for j, y in enumerate(b, 1): c.append(min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (x != y)))
        p = c
    return p[-1]

# Міста України за областями: ua_towns.txt
TOWNS = {}
for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ua_towns.txt")):
    if line.startswith("#") or ":" not in line: continue
    obl, names = line.split(":", 1)
    for n in names.split(","): TOWNS.setdefault(n.strip(), obl)
OLD = {  # стара назва → чинна: гра підкаже, а не зарахує
    "Дніпропетровськ": "Дніпро", "Кіровоград": "Кропивницький", "Іллічівськ": "Чорноморськ", "Артемівськ": "Бахмут", "Комсомольськ": "Горішні Плавні",
    "Дніпродзержинськ": "Кам'янське", "Новоград-Волинський": "Звягель", "Южне": "Південне", "Червоноград": "Шептицький", "Новомосковськ": "Самар",
    "Южноукраїнськ": "Південноукраїнськ", "Володимир-Волинський": "Володимир", "Красноармійськ": "Покровськ", "Димитров": "Мирноград", "Красний Лиман": "Лиман",
    "Дзержинськ": "Торецьк", "Костянтинівськ": "Костянтинівка", "Котовськ": "Подільськ", "Цюрупинськ": "Олешки", "Орджонікідзе": "Покров", "Щорс": "Сновськ",
    "Кузнецовськ": "Вараш", "Дружба": "Хутір-Михайлівський", "Переяслав-Хмельницький": "Переяслав", "Першотравенськ": "Шахтарське", "Ватутіне": "Багачеве",
    "Красноград": "Берестин", "Первомайський": "Златопіль", "Сєвєродонецьк": "Сіверськодонецьк", "Свердловськ": "Довжанськ", "Красний Луч": "Хрустальний",
    "Краснодон": "Сорокине", "Стаханов": "Кадіївка", "Торез": "Чистякове", "Ульяновка": "Благовіщенське", "Артемове": "Залізне", "Перещепинка": "Перещепине",
    "Жданов": "Маріуполь", "Ворошиловград": "Луганськ", "Станіслав": "Івано-Франківськ", "Проскурів": "Хмельницький", "Катеринослав": "Дніпро", "Єлисаветград": "Кропивницький", "Юзівка": "Донецьк",
    "Ленінград": "Санкт-Петербург", "Константинополь": "Стамбул", "Бомбей": "Мумбаї", "Калькутта": "Колката", "Сайгон": "Хошимін", "Кенігсберг": "Калінінград", "Бреслау": "Вроцлав", "Данциг": "Гданськ", "Нур-Султан": "Астана",
}
FIX = {  # назва в GeoNames чи Natural Earth → як треба
    "Кривой Рог": "Кривий Ріг",
}

gn = {n: list(json.load(open(f"{GN}/cities{n}.json")).values()) for n in (5000, 1000, 15000)}
fame = lambda c: len(c["alternatenames"])

# ---------- Україна ----------
CODES = {"01": "Черкащина", "02": "Чернігівщина", "03": "Чернівецька область", "04": "Дніпропетровщина", "05": "Донеччина", "06": "Прикарпаття", "07": "Харківщина", "08": "Херсонщина", "09": "Хмельниччина",
         "10": "Кіровоградщина", "11": "Крим", "12": "Київ", "13": "Київщина", "14": "Луганщина", "15": "Львівщина", "16": "Миколаївщина", "17": "Одещина", "18": "Полтавщина", "19": "Рівненщина", "20": "Крим",
         "21": "Сумщина", "22": "Тернопільщина", "23": "Вінниччина", "24": "Волинь", "25": "Закарпаття", "26": "Запорізька область", "27": "Житомирщина"}
SIDE = {}
for side, names in {"Захід": "Волинь Закарпаття Прикарпаття Львівщина Рівненщина Тернопільщина Хмельниччина Чернівецька_область", "Центр": "Вінниччина Кіровоградщина Полтавщина Черкащина Дніпропетровщина",
                    "Північ": "Житомирщина Київщина Київ Сумщина Чернігівщина", "Схід": "Донеччина Луганщина Харківщина", "Південь": "Запорізька_область Крим Миколаївщина Одещина Херсонщина"}.items():
    for n in names.split(): SIDE[n.replace("_", " ")] = side

def ua_name(c):
    want = plain(c["name"])
    cands = {a.translate(APO) for a in c["alternatenames"] if UK.match(a) and not FOREIGN.search(a)}
    for a in cands:
        if TOWNS.get(a) and close(plain(roman(a)), want) <= 2: return (0, 0, a)
    # Однаково записані латинкою: беремо ту, що більше схожа на українську
    mark = lambda a: 3 * len(re.findall("[сцз]ьк", a)) + len(re.findall("[іїєґ']", a)) + (2 if a.endswith("ць") else 0) - (3 if re.search("ьс|ш[яюь]", a) else 0)
    good = sorted((close(plain(roman(a)), want), -mark(a), a) for a in cands)
    if not good: return (99, 0, None)
    d, m, a = good[0]
    a = re.sub(r"([сц])к(ий|а|е)?$", lambda x: x[1] + "ьк" + (x[2] or ""), a)
    return (d, m, a)

def km(a, b, c, d): return 111.2 * math.hypot(a - c, (b - d) * math.cos(math.radians(a)))
ukr = {}
for n in (5000, 1000):
    for c in gn[n]:
        if c["countrycode"] == "UA" and c["geonameid"] not in ukr: ukr[c["geonameid"]] = (c, n, *ua_name(c))
big = [c for c, *_ in ukr.values() if c["population"] > 180000 and TOWNS.get(ua_name(c)[2])]
ua, odd = [], []
found = set()
for c, n, d, _, name in ukr.values():
    if name in TOWNS and d <= 2 and (CODES.get(c["admin1code"]) == TOWNS[name] or name in ("Миколаїв", "Городок", "Південне")):
        ua.append([name, c]); found.add(name); continue
    # Райони великих міст GeoNames лічить окремо: викидаємо все, що лежить у самому місті
    inside = any(km(c["latitude"], c["longitude"], b["latitude"], b["longitude"]) < 13 for b in big)
    if n == 5000 and not inside and d <= 1 and not re.search(r"\d|масив|район|Слобідка|слобідка|Дачі", name): ua.append([name, c])
    elif n == 5000 and not inside: odd.append((c["name"], c["population"], name, d))
print("Україна:", len(ua), "міст:", len(found), "з", len(TOWNS), "| бракує:", sorted(set(TOWNS) - found))
print("не впізнано:", odd)

# ---------- Світ ----------
cc_fix = {"KAB": "KZ", "CYN": "CY", "SOL": "SO", "KOS": "XK"}
iso = {}
for a in json.load(open(f"{WHERE}/world.json"))["areas"]: iso.setdefault(a["id"], (a["n"], a["c"]))
grid = {}
for c in gn[15000] + [x for x in gn[5000] if x["population"] < 15000]:
    grid.setdefault((round(c["latitude"]), round(c["longitude"])), []).append(c)
def near(lat, lon, names, r=0.35):
    best = None
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for c in grid.get((round(lat) + i, round(lon) + j), []):
                d = math.hypot(c["latitude"] - lat, (c["longitude"] - lon) * math.cos(math.radians(lat)))
                if d > r: continue
                k = (0 if names & {plain(c["name"]), *map(plain, c["alternatenames"])} else 1, d - c["population"] / 1e8)
                if best is None or k < best[0]: best = (k, c)
    return best

world, bad = [], []
used = set()
for f in json.load(open(NE))["features"]:
    p = f["properties"]
    lon, lat = f["geometry"]["coordinates"][:2]
    name = re.sub(r"\s*\(.*?\)|,.*$", "", (p["NAME_UK"] or "").translate(APO)).strip()
    hit = near(lat, lon, {plain(p["NAME"]), plain(p.get("NAME_EN") or ""), plain(name)})
    g = hit[1] if hit and hit[0][0] == 0 else None
    cc = g["countrycode"] if g else p["ISO_A2"] if p["ISO_A2"] not in ("-99", None) else cc_fix.get(p["ADM0_A3"], "")
    if cc == "UA" or p["ADM0_A3"] == "UKR":
        continue
    if not UK.match(name) or FOREIGN.search(name) or cc not in iso:
        bad.append((p["NAME"], p["NAME_UK"], cc)); continue
    if cc == "AQ" or p["POP_MAX"] < 1 or re.search(r"район|етрап|округ|База |Округ |Парк |Мис |Острів |Земля |Озеро |Гміна |Шар$|стіна|пагорб|Леніна|Оаза|аеропорт|станція", name):
        bad.append((p["NAME"], name, "не місто")); continue
    if g: used.add(g["geonameid"])
    world.append([name, lat, lon, cc, max(p["POP_MAX"], g["population"] if g else 0), fame(g) if g else 0, 1 if p["ADM0CAP"] == 1 else 0])
print("Natural Earth:", len(world), "| відкинуто:", len(bad), bad[:40])

# Чого немає в Natural Earth, а GeoNames знає українською: лише з певними ознаками саме української
extra = 0
for c in gn[15000]:
    if c["geonameid"] in used or c["countrycode"] in ("UA", "BY", "RU") or c["countrycode"] not in iso: continue
    cands = [a.translate(APO) for a in c["alternatenames"] if UK.match(a) and not FOREIGN.search(a) and re.search("[іїєґ]", a)]
    cands = [a for a in cands if not re.search(r"(ск|цк)$", a)]
    if not cands: continue
    extra += 1
    world.append([sorted(cands, key=len)[0], c["latitude"], c["longitude"], c["countrycode"], c["population"], fame(c), 0])
print("ще з GeoNames:", extra)

# Чого GeoNames не має або зве інакше
EXTRA = [("Прип'ять", 51.4, 30.06, 0, "Київщина"), ("Володимир", 50.85, 24.32, 38000, "Волинь"), ("Кадіївка", 48.57, 38.64, 73000, "Луганщина"), ("Кальміуське", 47.67, 38.07, 11000, "Донеччина"),
         ("Красноперекопськ", 45.96, 33.8, 29000, "Крим"), ("П'ятихатки", 48.41, 33.7, 18000, "Дніпропетровщина"), ("Угнів", 50.37, 23.74, 1000, "Львівщина"), ("Чистякове", 48.04, 38.6, 53000, "Донеччина")]

WORLD_EXTRA = [("Астана", 51.17, 71.43, "KZ", 1300000, 60, 1), ("Тель-Авів", 32.08, 34.78, "IL", 470000, 90, 0), ("Делі", 28.65, 77.23, "IN", 16000000, 82, 0), ("Гібралтар", 36.14, -5.35, "GB", 33000, 40, 0)]

# Відомі місця: known.txt задає рівень, а чого нема в базі — додає з GeoNames
HERE = os.path.dirname(os.path.abspath(__file__))
LEVEL, lost, AUTO = {}, [], {}
have = {w[0] for w in world}
for line in open(os.path.join(HERE, "known.txt")):
    if line.startswith("#") or ":" not in line: continue
    lv, names = line.strip().split(":", 1)
    for x in names.split(","):
        name, _, src = x.strip().partition("=")
        LEVEL.setdefault(name, int(lv)); LEVEL.setdefault(name.replace("г", "ґ"), int(lv))
        if name in have or not src: continue
        lat_name, cc = src.rsplit(" ", 1)
        hit = [c for n in (15000, 5000, 1000) for c in gn[n] if c["countrycode"] == cc and (c["name"] == lat_name or lat_name in c["alternatenames"])]
        if not hit: lost.append(x); continue
        c = max(hit, key=lambda c: c["population"])
        twin = min((w for w in world if w[3] == cc), key=lambda w: km(w[1], w[2], c["latitude"], c["longitude"]))
        if km(twin[1], twin[2], c["latitude"], c["longitude"]) < 6 and close(plain(name), plain(twin[0])) <= 4:
            # Те саме місто під іншим написанням: беремо звичніше, старе лишаємо як варіант
            AUTO[twin[0]] = name; twin[0] = name
        else: world.append([name, c["latitude"], c["longitude"], cc, c["population"], fame(c), 0])
        have.add(name)
print("відомі, яких не знайшлося:", lost)

# ---------- Разом ----------
rows = {}
def put(row):
    row[0] = re.sub(r"(?<=[^а])ск$", "ськ", row[0]).replace("Беловодськ", "Біловодськ")
    k = row[0].lower()
    old = rows.get(k)
    # Однойменні: лишаємо найвідоміше (Лондон — той самий)
    score = lambda r: r[5] * 20000 + r[4] + (3e6 if r[6] else 0) + (1.5e6 if r[3] == "UA" else 0)
    if old is None or score(row) > score(old): rows[k] = row
for name, lat, lon, cc, pop, fm, cap in world: put([name, round(lat, 2), round(lon, 2), cc, pop, fm, cap, ""])
for name, c in ua: put([name, round(c["latitude"], 2), round(c["longitude"], 2), "UA", c["population"], fame(c), 1 if name == "Київ" else 0, CODES[c["admin1code"]]])
for w in WORLD_EXTRA: put([*w, ""])
for name, lat, lon, pop, obl in EXTRA: put([name, lat, lon, "UA", pop, 20, 0, obl])

SHORT = {"CN": "Китай", "TW": "Тайвань", "US": "США", "KP": "Північна Корея", "ZA": "ПАР", "AE": "ОАЕ", "CD": "ДР Конго", "CG": "Конго", "CF": "ЦАР", "DO": "Домінікана", "PW": "Палау", "PF": "Французька Полінезія",
         "GQ": "Екваторіальна Гвінея", "FM": "Мікронезія", "BA": "Боснія і Герцеговина", "PG": "Папуа Нова Гвінея", "SH": "Острів Святої Єлени", "VI": "Віргінські Острови", "SC": "Сейшели", "KM": "Комори", "BS": "Багами", "AU": "Австралія"}

KNOWN = {"Лас-Вегас", "Єрусалим", "Анталія", "Батумі", "Новий Орлеан", "Маямі", "Веллінгтон", "Голлівуд", "Канни", "Женева", "Ібіца"}
DROP = {"Алерт", "Норд", "Східний Єрусалим", "Тель-Авів-Яфо", "Нур-Султан", "Ель-Ашир-мін-Рамадан", "Старе місто", "Верстатобуд", "Трудівський", "Володимир-Волинський", "Пятихатки"}

# Рідкісність 1..4: наскільки місто відоме тут і у світі
def rare(r):
    name, lat, lon, cc, pop, fm, cap, obl = r
    if cc != "UA" and name in LEVEL: return LEVEL[name]
    if cap and iso[cc][1] == "Європа": return 1
    if cc == "UA":
        lv = 1 if pop >= 200000 else 2 if pop >= 45000 else 3 if name in TOWNS else 4
        return max(1, lv - 1) if fm >= 45 and lv > 2 else lv
    if fm >= 62 and pop >= 1e6 or cap and fm >= 45 or pop >= 5e6 and fm >= 50 or (iso[cc][1] == "Європа" or name in KNOWN) and fm >= 52 and pop >= 200000: return 1
    if fm >= 42 or cap and fm >= 25 or pop >= 2e6: return 2
    return 3 if fm >= 22 or pop >= 6e5 else 4
cities = []
for r in sorted((r for r in rows.values() if r[0] not in DROP), key=lambda r: r[0]): cities.append([r[0], r[1], r[2], r[3], rare(r), r[6], r[7]])
names = {r[0] for r in cities}
ALIAS = {a: b for a, b in AUTO.items() if a not in names and b in names}
for line in open(os.path.join(HERE, "alias.txt")):
    if line.startswith("#") or " = " not in line: continue
    left, to = line.strip().split(" = ")
    for a in left.split("|"):
        if to in names and a not in names: ALIAS[a] = to
        elif to not in names: print("alias без міста:", line.strip())
print("перейменовано:", AUTO)
print("рівень без міста:", [n for n in LEVEL if n not in names and "ґ" not in n and n.replace("г", "ґ") not in names])
out = {"alias": ALIAS, "cities": cities, "old": OLD, "countries": {cc: [SHORT.get(cc, iso[cc][0]), iso[cc][1]] for cc in sorted({r[3] for r in cities})}, "sides": SIDE}
json.dump(out, open(OUT, "w"), ensure_ascii=False, separators=(",", ":"))
print("усього:", len(cities), "байт:", os.path.getsize(OUT))
import collections
for lv in (1, 2, 3, 4): print(lv, sum(r[4] == lv for r in cities), [r[0] for r in cities if r[4] == lv and r[3] != "UA"][::max(1, sum(r[4] == lv for r in cities) // 60)][:60], "| UA:", [r[0] for r in cities if r[4] == lv and r[3] == "UA"][:40])
print("старі назви без нової:", [(k, v) for k, v in OLD.items() if v not in rows and v.lower() not in rows])
