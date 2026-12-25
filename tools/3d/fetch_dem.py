# -*- coding: utf-8 -*-
"""ดึงความสูงภูมิประเทศจริงของ จ.กำแพงเพชร สำหรับเกาะ 3 มิติ (v5 ระยะ 5)
แหล่ง: Terrain Tiles (AWS Open Data, รูปแบบ Terrarium) รวมจาก SRTM/ETOPO1 และแหล่งอื่น — ใส่เครดิตบนหน้าเว็บ
ผลลัพธ์ tools/3d/kpp_dem.json: ตารางความสูง (เมตร) ช่องละ STEP องศา ครอบกรอบจังหวัด
รัน: python tools/3d/fetch_dem.py   (ต้องต่ออินเทอร์เน็ต ดาวน์โหลดราว 16 ภาพ แคชไว้ใน tools/3d/.dem_cache ซึ่งไม่ขึ้น git)
"""
import io, json, math, os, struct, urllib.request, zlib

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, 'tools', '3d', '.dem_cache')
Z = 10
BBOX = (99.0, 15.85, 100.15, 16.95)      # lon0, lat0, lon1, lat1 (กว้างกว่าจังหวัดเล็กน้อย)
STEP = 0.005                             # ≈ 550 ม.
URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'


def png_rgb(data):
    """ถอด PNG 8 บิต RGB/RGBA (ไม่ใช้ไลบรารีนอก)"""
    assert data[:8] == b'\x89PNG\r\n\x1a\n'
    i, idat, w = 8, b'', 0
    while i < len(data):
        n, typ = struct.unpack('>I4s', data[i:i + 8])
        body = data[i + 8:i + 8 + n]
        if typ == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', body[:10])
            assert bd == 8 and ct in (2, 6), (bd, ct)
            ch = 3 if ct == 2 else 4
        elif typ == b'IDAT':
            idat += body
        i += 12 + n
    raw, stride, out, prev = zlib.decompress(idat), w * ch, [], bytearray(w * ch)
    for r in range(h):
        f, line = raw[r * (stride + 1)], bytearray(raw[r * (stride + 1) + 1:(r + 1) * (stride + 1)])
        for k in range(stride):
            a = line[k - ch] if k >= ch else 0
            b = prev[k]
            c = prev[k - ch] if k >= ch else 0
            if f == 1: line[k] = (line[k] + a) & 255
            elif f == 2: line[k] = (line[k] + b) & 255
            elif f == 3: line[k] = (line[k] + (a + b) // 2) & 255
            elif f == 4:
                p = a + b - c; pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                line[k] = (line[k] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out.append([(line[k * ch], line[k * ch + 1], line[k * ch + 2]) for k in range(w)])
        prev = line
    return out


def tile_xy(lon, lat):
    n = 2 ** Z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


tiles = {}
def tile(x, y):
    if (x, y) not in tiles:
        os.makedirs(CACHE, exist_ok=True)
        p = os.path.join(CACHE, '%d_%d_%d.png' % (Z, x, y))
        if not os.path.exists(p):
            req = urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': 'kpp-gis-build/1.0'})
            open(p, 'wb').write(urllib.request.urlopen(req, timeout=60).read())
        tiles[(x, y)] = png_rgb(open(p, 'rb').read())
    return tiles[(x, y)]


def elev(lon, lat):
    fx, fy = tile_xy(lon, lat)
    x, y = int(fx), int(fy)
    px, py = min(255, int((fx - x) * 256)), min(255, int((fy - y) * 256))
    r, g, b = tile(x, y)[py][px]
    return r * 256 + g + b / 256 - 32768


lon0, lat0, lon1, lat1 = BBOX
nx, ny = int(round((lon1 - lon0) / STEP)) + 1, int(round((lat1 - lat0) / STEP)) + 1
grid = [[round(elev(lon0 + i * STEP, lat0 + j * STEP)) for i in range(nx)] for j in range(ny)]   # แถว j = ใต้→เหนือ
flat = [v for r in grid for v in r]
json.dump({'source': 'Terrain Tiles (AWS Open Data, Terrarium; SRTM/ETOPO1 และอื่น ๆ) z%d' % Z, 'bbox': BBOX, 'step': STEP,
           'nx': nx, 'ny': ny, 'min': min(flat), 'max': max(flat), 'rows_south_to_north': grid},
          io.open(os.path.join(ROOT, 'tools', '3d', 'kpp_dem.json'), 'w', encoding='utf-8'), separators=(',', ':'))
print('DEM %d×%d ช่อง ความสูง %d–%d ม.' % (nx, ny, min(flat), max(flat)))
