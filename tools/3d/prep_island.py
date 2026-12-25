# -*- coding: utf-8 -*-
"""เตรียมข้อมูลรูปทรงให้ Blender ปั้นเกาะ 3 มิติ (v5 ระยะ 5)
อ่านขอบเขต 11 อำเภอจาก data/geo.js (ข้อมูลสาธารณะเดิม) แล้วแปลงเป็นพิกัดท้องถิ่น (1 หน่วย = SCALE_KM กม.)
ผลลัพธ์ assets/3d/island_meta.json (Blender และหน้าเว็บใช้ไฟล์เดียวกัน) ใช้กับ tools/3d/build_island.py และหน้าเว็บใช้ค่าแปลงพิกัดเดียวกัน (proj ใน JSON)
แม่น้ำปิง (ถ้ามี tools/3d/ping_osm.json จาก OpenStreetMap) จะถูกตัดให้อยู่ในจังหวัดและแปลงพิกัดเช่นกัน
รัน: python tools/3d/prep_island.py
"""
import io, json, math, os, re
from shapely.geometry import Polygon, LineString, MultiLineString, MultiPoint, Point, mapping
from shapely.ops import unary_union, linemerge, triangulate

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SCALE_KM = 5.0          # 1 หน่วยใน 3 มิติ = 5 กม.
GAP = 0.035             # ร่องระหว่างอำเภอ (หน่วย) ให้แตะแล้วยกขึ้นเห็นขอบชัด

src = io.open(os.path.join(ROOT, 'data', 'geo.js'), encoding='utf-8').read()
geo = json.loads(re.sub(r'^\s*window\.KPP_GEO\s*=\s*', '', src).rstrip().rstrip(';'))
feats = geo['districts']['features']

pts = [p for f in feats for p in f['geometry']['coordinates'][0]]
lon0 = (min(p[0] for p in pts) + max(p[0] for p in pts)) / 2
lat0 = (min(p[1] for p in pts) + max(p[1] for p in pts)) / 2
kx = 111.32 * math.cos(math.radians(lat0)) / SCALE_KM
ky = 110.57 / SCALE_KM


def P(lon, lat):
    return ((lon - lon0) * kx, (lat - lat0) * ky)   # x = ตะวันออก, y = เหนือ


def ring(poly):
    c = list(poly.exterior.coords)[:-1]
    if Polygon(c).exterior.is_ccw is False:
        c.reverse()
    return [[round(x, 4), round(y, 4)] for x, y in c]


districts, polys = [], []
for f in feats:
    pr = f['properties']
    poly = Polygon([P(*p) for p in f['geometry']['coordinates'][0]]).buffer(0)
    polys.append(poly)
    inner = poly.buffer(-GAP, join_style=2).simplify(0.01)
    if inner.geom_type != 'Polygon':
        inner = max(inner.geoms, key=lambda g: g.area)
    c = poly.representative_point()
    districts.append({'code': pr['code'], 'name': pr['name'], 'name_en': pr.get('name_en', ''), 'area_sqkm': pr.get('area_sqkm'),
                      'ring': ring(inner), 'label': [round(c.x, 3), round(c.y, 3)]})

prov = unary_union(polys).buffer(0.02).buffer(-0.02)
if prov.geom_type != 'Polygon':
    prov = max(prov.geoms, key=lambda g: g.area)
# ชั้นหน้าผาใต้เกาะ: ขอบจังหวัดขยาย/หดตามความลึก (ให้ Blender ต่อเป็นผิวหินแล้วใส่ผิวขรุขระ)
cliff = []
for depth, buf in [(0.0, 0.22), (-0.35, 0.18), (-1.3, -0.3), (-2.8, -1.8), (-4.4, -3.9), (-6.0, -6.4), (-7.2, -8.6)]:
    g = prov.buffer(buf, join_style=1).simplify(0.06)
    if g.is_empty:
        break
    if g.geom_type != 'Polygon':
        g = max(g.geoms, key=lambda q: q.area)
    cliff.append({'z': depth, 'ring': ring(g)})

river = None
osm = os.path.join(ROOT, 'tools', '3d', 'ping_osm.json')
if os.path.exists(osm):
    d = json.load(io.open(osm, encoding='utf-8'))
    lines = [LineString([P(n['lon'], n['lat']) for n in e['geometry']]) for e in d['elements'] if e.get('type') == 'way' and len(e.get('geometry', [])) > 1]
    m = linemerge(MultiLineString(lines))
    clip = m.intersection(prov.buffer(0.6))
    parts = [clip] if clip.geom_type == 'LineString' else list(getattr(clip, 'geoms', []))
    parts = [g.simplify(0.02) for g in parts if g.length > 0.5]
    river = {'source': 'OpenStreetMap contributors (ODbL) · waterway=river name=แม่น้ำปิง',
             'lines': [[[round(x, 3), round(y, 3)] for x, y in g.coords] for g in parts]}

# แผนที่ประเทศไทยด้านล่าง (เกาะลอยขึ้นจากตำแหน่งจริงของจังหวัด) · Natural Earth 1:50m (สาธารณสมบัติ)
MAP_KM = 15.0
mk = SCALE_KM / MAP_KM
def PM(lon, lat):
    x, y = P(lon, lat)
    return (x * mk, y * mk)
mapd = None
ne = os.path.join(ROOT, 'tools', '3d', 'ne_thailand.json')
if os.path.exists(ne):
    d = json.load(io.open(ne, encoding='utf-8'))
    countries = []
    for f in d['features']:
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        rings = []
        for poly in polys:
            q = Polygon([PM(*pt) for pt in poly[0]]).simplify(0.05)
            if q.is_valid and q.area > 0.15:
                rings.append(ring(q))
        countries.append({'iso': f['properties']['iso'], 'name': f['properties']['name'], 'rings': rings})
    mapd = {'source': d['source'], 'scale_km': MAP_KM, 'countries': countries,
            'kpp': ring(Polygon([(x * mk, y * mk) for x, y in prov.exterior.coords]).simplify(0.01))}

# ---------- ภูมิประเทศจริง (DEM จาก tools/3d/fetch_dem.py) ----------
H = 0.42                 # ความสูงแท่งอำเภอ (ตรงกับ build_island.py และ island.js)
EXAG = 7.0               # ขยายความสูง 7 เท่าให้เห็นภูเขา (ระบุบนหน้าเว็บ)
terrain, tmesh = None, None
demf = os.path.join(ROOT, 'tools', '3d', 'kpp_dem.json')
if os.path.exists(demf):
    D = json.load(io.open(demf, encoding='utf-8'))
    G, (dl0, db0, _, _), st = D['rows_south_to_north'], D['bbox'], D['step']

    def elev(lon, lat):
        fx, fy = (lon - dl0) / st, (lat - db0) / st
        i, j = max(0, min(D['nx'] - 2, int(fx))), max(0, min(D['ny'] - 2, int(fy)))
        u, v = fx - i, fy - j
        e = (G[j][i] * (1 - u) + G[j][i + 1] * u) * (1 - v) + (G[j + 1][i] * (1 - u) + G[j + 1][i + 1] * u) * v
        return e

    def elev_xy(x, y):
        return elev(x / kx + lon0, y / ky + lat0)
    # ระดับฐาน = ความสูงต่ำสุดในจังหวัด (ตัวอย่างทุกช่อง) ให้ที่ราบอยู่ที่ระดับ H
    bx0, by0, bx1, by1 = prov.bounds
    samp = [elev_xy(bx0 + (bx1 - bx0) * i / 80, by0 + (by1 - by0) * j / 80) for i in range(81) for j in range(81)
            if prov.contains(Point(bx0 + (bx1 - bx0) * i / 80, by0 + (by1 - by0) * j / 80))]
    E0 = max(0.0, min(samp))

    def zt(x, y):
        return H + max(0.0, elev_xy(x, y) - E0) / (SCALE_KM * 1000.0) * EXAG
    # ตารางความสูงให้หน้าเว็บ (วางต้นมัน แม่น้ำ ป้าย) หน่วย = เมตรจริง
    TS = 0.2
    gx0, gy0 = math.floor(bx0 - 0.4), math.floor(by0 - 0.4)
    gnx, gny = int((bx1 + 0.4 - gx0) / TS) + 2, int((by1 + 0.4 - gy0) / TS) + 2
    terrain = {'source': D['source'] + ' · ขยายความสูง %g เท่า' % EXAG, 'exag': EXAG, 'e0': round(E0), 'H': H, 'x0': gx0, 'y0': gy0, 'step': TS,
               'nx': gnx, 'ny': gny, 'elev': [round(min(2100, max(0, elev_xy(gx0 + i * TS, gy0 + j * TS)))) for j in range(gny) for i in range(gnx)]}
    # ผิวบนของแต่ละอำเภอ: จุดขอบถี่ + จุดตารางภายใน → สามเหลี่ยม Delaunay ที่อยู่ในขอบเขต
    tmesh = {}
    for d in districts:
        poly = Polygon(d['ring'])
        bpts = list(LineString(d['ring'] + [d['ring'][0]]).segmentize(0.11).coords)[:-1]
        inner = poly.buffer(-0.06)
        gp = []
        x0_, y0_, x1_, y1_ = poly.bounds
        k = 0
        yy = y0_
        while yy < y1_:
            xx = x0_ + (0.1 if k % 2 else 0)
            while xx < x1_:
                if inner.contains(Point(xx, yy)):
                    gp.append((xx, yy))
                xx += 0.2
            yy += 0.17
            k += 1
        allp = bpts + gp
        tris = []
        idx = {(round(x, 6), round(y, 6)): i for i, (x, y) in enumerate(allp)}
        for t in triangulate(MultiPoint(allp)):
            c = list(t.exterior.coords)[:3]
            if poly.buffer(1e-6).contains(t.centroid) and t.area > 1e-7:
                ii = [idx.get((round(x, 6), round(y, 6))) for x, y in c]
                if None not in ii:
                    tris.append(ii)
        tmesh[d['code']] = {'v': [[round(x, 4), round(y, 4), round(zt(x, y), 4)] for x, y in allp], 't': tris, 'nb': len(bpts)}
    os.makedirs(os.path.join(ROOT, 'tools', '3d', '.build'), exist_ok=True)
    json.dump(tmesh, io.open(os.path.join(ROOT, 'tools', '3d', '.build', 'terrain_mesh.json'), 'w', encoding='utf-8'))

# ---------- จุดสำคัญ: ยอดเขาและน้ำตกในจังหวัด (OpenStreetMap) ----------
landmarks = []
lmf = os.path.join(ROOT, 'tools', '3d', 'kpp_landmarks_osm.json')
if os.path.exists(lmf):
    dpoly = [(d['code'], Polygon(d['ring']).buffer(0.08)) for d in districts]
    for e in json.load(io.open(lmf, encoding='utf-8'))['elements']:
        t = e.get('tags', {})
        kind = 'waterfall' if (t.get('waterway') == 'waterfall' or t.get('natural') == 'waterfall') else 'peak' if t.get('natural') == 'peak' else None
        if not kind:
            continue
        x, y = P(e['lon'], e['lat'])
        code = next((c for c, g in dpoly if g.contains(Point(x, y))), None)
        if not code:
            continue
        th = t.get('name') if re.search('[\u0e00-\u0e7f]', t.get('name', '')) else None
        try:
            ele = int(float(str(t.get('ele', '')).split()[0].replace(',', '')))
        except (ValueError, IndexError):
            ele = None
        # ป้าย: ยอดเขาที่มีชื่อไทย หรือสูง ≥ 1,600 ม. และน้ำตกที่มีชื่อไทย
        if kind == 'peak' and not (th or (ele and ele >= 1600)):
            continue
        if kind == 'waterfall' and not th:
            continue
        name = (th or t.get('name:en') or t.get('name')).replace('ขลองลาน', 'คลองลาน')
        landmarks.append({'kind': kind, 'name': name, 'name_en': t.get('name:en', ''), 'ele': ele, 'code': code,
                          'x': round(x, 3), 'y': round(y, 3), 'osm': 'node/%d' % e['id'], 'main': 'Khlong Lan Waterfall' in t.get('name:en', '')})
    landmarks.sort(key=lambda l: (l['kind'], -(l['ele'] or 0)))

out = {
    'note': 'สร้างจาก data/geo.js ด้วย tools/3d/prep_island.py · พิกัดท้องถิ่น x=ตะวันออก y=เหนือ',
    'proj': {'lon0': lon0, 'lat0': lat0, 'kx': kx, 'ky': ky, 'scale_km': SCALE_KM},
    'districts': districts,
    'province': ring(prov),
    'cliff': cliff,
    'river': river,
    'map': mapd,
    'terrain': terrain,
    'landmarks': {'source': 'OpenStreetMap contributors (ODbL) · natural=peak, waterway=waterfall', 'items': landmarks},
}
io.open(os.path.join(ROOT, 'assets', '3d', 'island_meta.json'), 'w', encoding='utf-8').write(json.dumps(out, ensure_ascii=False))
b = prov.bounds
print('อำเภอ %d · ขนาดเกาะ %.1f × %.1f หน่วย · หน้าผา %d ชั้น · แม่น้ำ %s' % (len(districts), b[2] - b[0], b[3] - b[1], len(cliff),
      ('%d เส้น' % len(river['lines'])) if river else 'ยังไม่มี'))
if terrain:
    print('ภูมิประเทศ: ฐาน %d ม. · ยอดสูงสุด %d ม. · ผิวอำเภอ %d สามเหลี่ยม · จุดสำคัญ %d' % (terrain['e0'], max(terrain['elev']), sum(len(v['t']) for v in tmesh.values()), len(landmarks)))
