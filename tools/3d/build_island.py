# -*- coding: utf-8 -*-
"""ปั้นเกาะกำแพงเพชร 3 มิติ และต้นมันสำปะหลัง ด้วย Blender แล้วส่งออก GLB (v5 ระยะ 5)
รัน: blender -b --factory-startup -P tools/3d/build_island.py
อ่าน assets/3d/island_meta.json (จาก prep_island.py) → assets/3d/island.glb, assets/3d/cassava.glb
- อำเภอ = แท่งแยกชิ้น ชื่อ D_<รหัส> จุดหมุนอยู่ที่จุดป้ายชื่อ เว็บยกขึ้นได้ทีละอำเภอ (รูปทรงตามขอบเขตจริง ผิวบนสูงต่ำตามความสูงจริง DEM ขยาย 7 เท่า สูงกว่า ~330 ม. ใช้วัสดุ Mountain = ป่าเขา)
- ต้องรัน fetch_dem.py และ prep_island.py ก่อน (ได้ tools/3d/.build/terrain_mesh.json)
- ฐานเกาะ = หน้าผาหินใต้ขอบจังหวัด ผิวขรุขระจาก noise (ตกแต่ง ไม่แทนข้อมูล)
- เสาหินลอยฟ้ารอบเกาะ (ยอดมีเนินเขา ต้นไม้) หินย้อยและรากใต้เกาะ เถาวัลย์มีใบ = ตกแต่ง ไม่แทนข้อมูล
- ต้นมัน = ลำต้นข้อ ก้านใบสีแดง ใบรูปฝ่ามือ 5 แฉก ทำเป็นโมเดลเดียวให้เว็บวางซ้ำ (instancing)
"""
import bpy, bmesh, json, math, os, random
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IN = json.load(open(os.path.join(ROOT, 'assets', '3d', 'island_meta.json'), encoding='utf-8'))
OUT = os.path.join(ROOT, 'assets', '3d')
os.makedirs(OUT, exist_ok=True)
random.seed(62)
H = 0.42            # ความสูงแท่งอำเภอ


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def mat(name, rgb, rough=0.85, metal=0.0, double=False):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    m.use_backface_culling = not double
    return m


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def obj_from_bm(name, bm, material=None, smooth_angle=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if material:
        me.materials.append(material)
    if smooth_angle is not None:
        for p in me.polygons:
            p.use_smooth = True
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        try:
            bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth_angle))
        except Exception:
            pass
        ob.select_set(False)
    return ob


def resample(ring, n):
    pts = [Vector((x, y)) for x, y in ring]
    pts.append(pts[0])
    seg = [(pts[i + 1] - pts[i]).length for i in range(len(pts) - 1)]
    tot = sum(seg)
    out, acc, i = [], 0.0, 0
    for k in range(n):
        d = tot * k / n
        while acc + seg[i] < d:
            acc += seg[i]
            i += 1
        t = (d - acc) / seg[i] if seg[i] else 0
        out.append(pts[i].lerp(pts[i + 1], t))
    # เริ่มที่จุดตะวันออกสุด ให้ทุกชั้นเรียงตรงกัน
    s = max(range(n), key=lambda j: out[j].x - abs(out[j].y) * 0.2)
    return out[s:] + out[:s]


# ---------------- เกาะ ----------------
def tube(bm, p0, p1, r0, r1, sides=6):
    ax = (p1 - p0).normalized()
    ref = Vector((0, 0, 1)) if abs(ax.z) < 0.95 else Vector((1, 0, 0))
    u = ax.cross(ref).normalized()
    v = ax.cross(u).normalized()
    ra = [bm.verts.new(p0 + (u * math.cos(2 * math.pi * i / sides) + v * math.sin(2 * math.pi * i / sides)) * r0) for i in range(sides)]
    rb = [bm.verts.new(p1 + (u * math.cos(2 * math.pi * i / sides) + v * math.sin(2 * math.pi * i / sides)) * r1) for i in range(sides)]
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((ra[i], ra[j], rb[j], rb[i]))


TM_PATH = os.path.join(ROOT, 'tools', '3d', '.build', 'terrain_mesh.json')
TM = json.load(open(TM_PATH, encoding='utf-8')) if os.path.exists(TM_PATH) else None
Z_FOREST = H + (330 - 41) / 5000 * 7      # สูงกว่า ~330 ม. = ป่าเขา (วัสดุ Mountain) ต่ำกว่า = พื้นที่เกษตร (Land)


def build_districts(m_land, m_side, m_mtn):
    """แท่งอำเภอ ผิวบนตามความสูงจริง (DEM ขยาย 7 เท่า) จุดหมุนที่จุดป้ายชื่อ ระดับ 0"""
    for d in IN['districts']:
        cx, cy = d['label']
        T = TM[d['code']]
        bm = bmesh.new()
        tv = [bm.verts.new((x - cx, y - cy, z)) for x, y, z in T['v']]
        nb = T['nb']
        bv = [bm.verts.new((tv[k].co.x, tv[k].co.y, 0.0)) for k in range(nb)]
        for a, b, c in T['t']:
            try:
                f = bm.faces.new((tv[a], tv[b], tv[c]))
            except ValueError:
                continue
            if f.normal.z < 0:
                f.normal_flip()
            zc = (tv[a].co.z + tv[b].co.z + tv[c].co.z) / 3
            jitter = 0.06 * noise.noise(Vector((tv[a].co.x * 2.1 + cx, tv[a].co.y * 2.1 + cy, 0.5)))
            f.material_index = 2 if zc + jitter > Z_FOREST else 0
        ring_ccw = sum((tv[(k + 1) % nb].co.x - tv[k].co.x) * (tv[(k + 1) % nb].co.y + tv[k].co.y) for k in range(nb)) < 0
        for k in range(nb):
            k2 = (k + 1) % nb
            quad = (bv[k], bv[k2], tv[k2], tv[k]) if ring_ccw else (bv[k2], bv[k], tv[k], tv[k2])
            try:
                f = bm.faces.new(quad); f.material_index = 1
            except ValueError:
                pass
        try:
            fb = bm.faces.new(list(reversed(bv)) if ring_ccw else bv); fb.material_index = 1
            bmesh.ops.triangulate(bm, faces=[fb], ngon_method='EAR_CLIP')
        except ValueError:
            pass
        ob = obj_from_bm('D_' + d['code'], bm, None, smooth_angle=75)
        for m in (m_land, m_side, m_mtn):
            ob.data.materials.append(m)
        ob.location = (cx, cy, 0.0)
        ob['code'] = d['code']
        ob['name_th'] = d['name']


def build_base(m_grass, m_rock):
    N = 220
    layers = IN['cliff']
    rings = [(L['z'], resample(L['ring'], N)) for L in layers]
    # แทรกชั้นกลางให้ผิวหินละเอียด
    dense = []
    for a, b in zip(rings, rings[1:]):
        for k in range(4):
            t = k / 4
            dense.append((a[0] + (b[0] - a[0]) * t, [p.lerp(q, t) for p, q in zip(a[1], b[1])]))
    dense.append(rings[-1])
    bm = bmesh.new()
    vrings = []
    for li, (z, pts) in enumerate(dense):
        row = []
        for p in pts:
            if li <= 1:
                q, zz = p, z
            else:
                nv = noise.noise(Vector((p.x * 0.45, p.y * 0.45, z * 0.8)))
                nr = noise.noise(Vector((p.x * 1.6 + 7, p.y * 1.6, z * 2.2)))
                c = Vector((0, 0))
                out = (p - c).normalized() if p.length > 1e-6 else Vector((1, 0))
                q = p + out * (nv * 0.35 + nr * 0.12)
                zz = z + nr * 0.12
            row.append(bm.verts.new((q.x, q.y, zz - 0.02)))
        vrings.append(row)
    top = bm.faces.new(vrings[0])
    top.material_index = 0
    for li in range(len(vrings) - 1):
        a, b = vrings[li], vrings[li + 1]
        for i in range(N):
            j = (i + 1) % N
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f.material_index = 0 if li == 0 else 1
    tip = bm.verts.new((0.4, -0.3, dense[-1][0] - 1.6))
    last = vrings[-1]
    for i in range(N):
        f = bm.faces.new((last[(i + 1) % N], last[i], tip))
        f.material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()
    # ผิวหน้าผาต้องหันออกนอกเกาะ ถ้าส่วนใหญ่หันเข้าให้กลับทั้งหมด
    side = [f for f in bm.faces if f is not top]
    inward = sum(1 for f in side if f.normal.xy.dot(f.calc_center_median().xy) < 0)
    if inward > len(side) / 2:
        bmesh.ops.reverse_faces(bm, faces=list(bm.faces))
        bm.normal_update()
    if top.normal.z < 0:
        bmesh.ops.reverse_faces(bm, faces=[top])
    bmesh.ops.triangulate(bm, faces=[top], ngon_method='EAR_CLIP')
    ob = obj_from_bm('IslandBase', bm, None, smooth_angle=55)
    ob.data.materials.append(m_grass)
    ob.data.materials.append(m_rock)


def rock_rings(bm, rings, seed, mat_top=0, mat_side=1):
    """ต่อชั้นวงรอบ (z, [(x,y)...]) เป็นก้อนหินกลับหัว ปลายแหลมด้านล่าง"""
    vr = [[bm.verts.new((x, y, z)) for x, y in pts] for z, pts in rings]
    top = bm.faces.new(vr[0]); top.material_index = mat_top
    n = len(vr[0])
    for a, b in zip(vr, vr[1:]):
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i])); f.material_index = mat_side
    cz = rings[-1][0]
    tip = bm.verts.new((rings[-1][1][0][0] * 0.1, rings[-1][1][0][1] * 0.1, cz - abs(cz) * 0.45 - 0.4))
    for i in range(n):
        f = bm.faces.new((vr[-1][(i + 1) % n], vr[-1][i], tip)); f.material_index = mat_side
    return top


def jag_ring(n, r, k, z, amp=0.3, off=(0, 0)):
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        n1 = noise.noise(Vector((math.cos(t) * 1.7 + k * 3.1, math.sin(t) * 1.7, z * 0.9)))
        n2 = noise.noise(Vector((math.cos(t) * 5.0 + k, math.sin(t) * 5.0, z * 2.7)))
        rr = r * (1 + amp * n1 + amp * 0.45 * n2)
        pts.append((math.cos(t) * rr + off[0], math.sin(t) * rr + off[1]))
    return pts


def tree(bm, base, h, mi_trunk, mi_crown, k):
    """ต้นไม้เล็กแบบภาพจีน: ลำต้นเอียง + พุ่มหลายก้อน"""
    lean = Vector((math.sin(k * 2.3) * 0.25, math.cos(k * 1.7) * 0.25, 1)).normalized()
    top = base + lean * h * 0.55
    n0 = len(bm.faces)
    tube(bm, base, top, h * 0.06, h * 0.035, sides=5)
    for f in list(bm.faces)[n0:]:
        f.material_index = mi_trunk
    for c in range(3):
        cc = top + Vector((math.cos(c * 2.1 + k) * h * 0.18, math.sin(c * 2.1 + k) * h * 0.18, h * (0.08 + 0.1 * c)))
        r = h * (0.34 - 0.06 * c)
        res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r)
        for v in res['verts']:
            v.co = Vector((v.co.x, v.co.y, v.co.z * 0.62)) + cc + Vector((0, 0, 0)) * 0
            v.co += Vector((noise.noise(v.co * 3) * r * 0.25, noise.noise(v.co * 3 + Vector((5, 0, 0))) * r * 0.25, 0))
        for f in {f for v in res['verts'] for f in v.link_faces}:
            f.material_index = mi_crown


def pillar(name, cx, cy, z0, r, height, k, mats):
    """เสาหินปูนลอยฟ้า (แบบเกาะเทพเซียน/Avatar): ทรงสูงชะลูด ข้างเป็นชั้นหิน ยอดมีหญ้าและต้นไม้ ใต้เป็นรากหินแหลม"""
    bm = bmesh.new()
    N = 28
    lean = Vector((random.uniform(-0.12, 0.12), random.uniform(-0.12, 0.12)))
    levels = []
    NL = 16
    for li in range(NL + 1):
        f = li / NL
        z = -height * f if li else 0.0
        if f < 0.04:
            sc = 1.0 + 0.04 * f / 0.04
        elif f < 0.55:
            sc = 1.02 - 0.18 * (f - 0.04) / 0.51 + 0.05 * noise.noise(Vector((k * 1.3, f * 6, 0.7)))
        else:
            sc = 0.84 * (1 - ((f - 0.55) / 0.45) ** 1.4) + 0.06
        off = (lean.x * -z + 0.12 * r * noise.noise(Vector((k, f * 4, 1.5))), lean.y * -z + 0.12 * r * noise.noise(Vector((k, f * 4, 3.5))))
        pts = []
        for i in range(N):
            t = 2 * math.pi * i / N
            n1 = noise.noise(Vector((math.cos(t) * 1.4 + k * 3.1, math.sin(t) * 1.4, f * 1.2)))
            n2 = noise.noise(Vector((math.cos(t) * 6.0 + k, math.sin(t) * 6.0, f * 0.35)))   # สันแนวตั้ง
            rr = r * sc * (1 + (0.2 * n1 + 0.22 * n2) * (0.45 if li == 0 else 1))
            pts.append((math.cos(t) * rr + off[0], math.sin(t) * rr + off[1]))
        levels.append((z, pts))
    vr = [[bm.verts.new((x, y, z)) for x, y in pts] for z, pts in levels]
    top = bm.faces.new(vr[0]); top.material_index = 0
    for li in range(len(vr) - 1):
        for i in range(N):
            j = (i + 1) % N
            f = bm.faces.new((vr[li][i], vr[li][j], vr[li + 1][j], vr[li + 1][i]))
            f.material_index = 0 if li == 0 else 1
    tip = bm.verts.new((lean.x * height * 1.05, lean.y * height * 1.05, -height * 1.04))
    for i in range(N):
        bm.faces.new((vr[-1][(i + 1) % N], vr[-1][i], tip)).material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=[top], ngon_method='EAR_CLIP')
    # ยอด: เนินเขาเล็ก (วัสดุ Mountain เปลี่ยนสีตามผลผลิตต่อไร่) + ต้นไม้
    if k % 3 != 2:
        NP, NR, ph = 18, 5, r * random.uniform(0.6, 1.3)
        grid = []
        for ir in range(NR + 1):
            rr = r * 0.7 * (1 - ir / NR) + 0.02
            row = []
            for i in range(NP):
                t = 2 * math.pi * i / NP
                jag = 1 + 0.25 * noise.noise(Vector((math.cos(t) * 2 + k * 3, math.sin(t) * 2, ir * 0.6)))
                row.append(bm.verts.new((math.cos(t) * rr * jag + r * 0.15, math.sin(t) * rr * jag, 0.01 + ph * (ir / NR) ** 0.9 * jag)))
            grid.append(row)
        for ir in range(NR):
            for i in range(NP):
                j = (i + 1) % NP
                bm.faces.new((grid[ir][i], grid[ir][j], grid[ir + 1][j], grid[ir + 1][i])).material_index = 2
    for t_ in range(2 + k % 3):
        a = random.uniform(0, 6.28); rr = r * random.uniform(0.3, 0.75)
        tree(bm, Vector((math.cos(a) * rr - r * 0.2, math.sin(a) * rr, 0.0)), r * random.uniform(0.55, 0.9), 3, 4, k * 5 + t_)
    ob = obj_from_bm(name, bm, None, smooth_angle=40)
    for m in mats:
        ob.data.materials.append(m)
    ob.location = (cx, cy, z0)
    return ob


def build_islets(m_grass, m_rock, m_mtn, m_trunk, m_crown):
    """เสาหินลอยฟ้ารอบเกาะ (ตกแต่ง) — ใกล้ด้านตะวันตกสูงกว่า ให้ต่อเนื่องกับเทือกเขาจริงฝั่งคลองลาน/ปางศิลาทอง"""
    spots = [(165, 18.5, 3.5, 1.4, 9.0), (140, 21.5, 6.5, 1.0, 7.0), (192, 20.5, 1.5, 1.7, 10.5), (215, 23.0, 5.0, 0.9, 6.5),
             (120, 25.5, 2.0, 0.75, 5.0), (240, 19.5, 0.0, 1.1, 8.0), (60, 21.0, 3.0, 0.85, 5.5), (30, 18.5, 5.5, 0.65, 4.2),
             (320, 20.0, 2.2, 1.2, 7.5), (285, 23.5, 7.0, 0.75, 4.6), (350, 24.5, -1.0, 1.3, 8.5), (95, 27.0, 8.0, 0.55, 3.6),
             (260, 27.5, 3.8, 0.65, 4.0)]
    for k, (ang, R, z0, r, h) in enumerate(spots):
        a = math.radians(ang)
        pillar('Islet_%d' % k, math.cos(a) * R, math.sin(a) * R, z0, r, h, k, (m_grass, m_rock, m_mtn, m_trunk, m_crown))


def build_underside(m_rock, m_root):
    """ใต้เกาะ: หินย้อยห้อยหลายก้อนไม่เท่ากัน + รากไม้ห้อย (ตกแต่ง)"""
    prov = IN['province']
    xs, ys = [p[0] for p in prov], [p[1] for p in prov]

    def inside(x, y, ring):
        c = False
        for i in range(len(ring)):
            x1, y1 = ring[i - 1]; x2, y2 = ring[i]
            if (y2 > y) != (y1 > y) and x < (x1 - x2) * (y - y2) / (y1 - y2) + x2:
                c = not c
        return c
    bm = bmesh.new()
    deep = IN['cliff'][2]['ring']     # ชั้นลึก ~1.3 ใต้ผิว
    n_ok, tries = 0, 0
    while n_ok < 26 and tries < 600:
        tries += 1
        x, y = random.uniform(min(xs), max(xs)), random.uniform(min(ys), max(ys))
        if not inside(x, y, deep):
            continue
        n_ok += 1
        L = random.uniform(1.5, 5.5) * (1.4 if n_ok < 6 else 1)
        r = random.uniform(0.5, 1.4)
        rings = []
        for li, f in enumerate((0.0, 0.2, 0.45, 0.7, 0.88)):
            rings.append((-1.0 - f * L, jag_ring(12, r * (1 - f * 0.92), n_ok * 3 + li, f * 4, 0.3, (x + f * 0.3, y))))
        vr = [[bm.verts.new((px, py, z)) for px, py in pts] for z, pts in rings]
        for a_, b_ in zip(vr, vr[1:]):
            for i in range(12):
                j = (i + 1) % 12
                bm.faces.new((a_[i], a_[j], b_[j], b_[i])).material_index = 0
        tip = bm.verts.new((x + 0.35, y, -1.0 - L * 1.05))
        for i in range(12):
            bm.faces.new((vr[-1][(i + 1) % 12], vr[-1][i], tip)).material_index = 0
    # รากไม้ห้อยจากขอบหน้าผาชั้นบน
    ring = resample(IN['cliff'][1]['ring'], 180)
    for k in range(0, 180, 2):
        if random.random() < 0.45:
            continue
        p = ring[k]
        out = p.normalized() if p.length else Vector((1, 0))
        base = Vector((p.x - out.x * 0.15, p.y - out.y * 0.15, -0.3))
        L = random.uniform(1.0, 3.2)
        pts = [base]
        for s_ in range(1, 6):
            t = s_ / 5
            pts.append(base + Vector((out.x, out.y, 0)) * (0.25 * math.sin(t * 2.5)) + Vector((noise.noise(Vector((k, s_, 0.3))) * 0.2, noise.noise(Vector((k, s_, 5.3))) * 0.2, -L * t)))
        for s_ in range(5):
            n0 = len(bm.faces)
            tube(bm, pts[s_], pts[s_ + 1], 0.06 * (1 - s_ / 5) + 0.012, 0.06 * (1 - (s_ + 1) / 5) + 0.008, sides=4)
            for f in list(bm.faces)[n0:]:
                f.material_index = 1
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm('Underside', bm, None, smooth_angle=45)
    ob.data.materials.append(m_rock)
    ob.data.materials.append(m_root)


def build_vines(m_vine, m_leafv):
    """เถาวัลย์มีใบ ห้อยจากขอบหน้าผาใต้เกาะ (ตกแต่ง)"""
    ring = resample(IN['cliff'][1]['ring'], 300)
    z = IN['cliff'][1]['z']
    bm = bmesh.new()
    for k in range(0, 300, 3):
        if random.random() < 0.35:
            continue
        p = ring[k]
        out = p.normalized() if p.length else Vector((1, 0))
        L = 0.8 + random.random() * 3.2
        seg = 7
        pts = [Vector((p.x, p.y, z - 0.05)) + Vector((out.x, out.y, 0)) * (0.15 * math.sin(s_ / seg * 2.2)) - Vector((0, 0, L * s_ / seg)) for s_ in range(seg + 1)]
        for s_ in range(seg):
            n0 = len(bm.faces)
            tube(bm, pts[s_], pts[s_ + 1], 0.022, 0.018, sides=3)
            for f in list(bm.faces)[n0:]:
                f.material_index = 0
        for s_ in range(1, seg + 1):
            for side in (-1, 1):
                if random.random() < 0.35:
                    continue
                c = pts[s_]
                a = random.uniform(0, 6.28)
                dv = Vector((math.cos(a), math.sin(a), -0.35)).normalized()
                w = Vector((-dv.y, dv.x, 0)).normalized() * 0.06
                q = [c, c + dv * 0.09 + w, c + dv * 0.2, c + dv * 0.09 - w]
                f = bm.faces.new([bm.verts.new(v) for v in q]); f.material_index = 1
    obj_from_bm('Vines', bm, None, smooth_angle=80)
    o = bpy.data.objects['Vines']
    o.data.materials.append(m_vine)
    o.data.materials.append(m_leafv)


DRACO = True


def export(path, names):
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        o.select_set(o.name in names or any(o.name.startswith(n) for n in names if n.endswith('_')))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=False, export_normals=True, export_materials='EXPORT', export_extras=True,
                              export_draco_mesh_compression_enable=DRACO, export_draco_mesh_compression_level=7,
                              export_draco_position_quantization=14, export_draco_normal_quantization=8)
    print('wrote', path, os.path.getsize(path), 'bytes')


reset()
m_land = mat('Land', srgb('#9cc46a'), 0.9)
m_side = mat('LandSide', srgb('#b98f5e'), 0.95)
m_grass = mat('Grass', srgb('#6f9e45'), 0.95)
m_rock = mat('Rock', srgb('#7b6753'), 1.0)
m_mtn = mat('Mountain', srgb('#6c8f74'), 1.0)
m_vine = mat('Vine', srgb('#4a5a2a'), 0.9, double=True)
m_leafv = mat('VineLeaf', srgb('#4f8f3a'), 0.8, double=True)
m_root = mat('Root', srgb('#5b4632'), 0.95)
m_trunk = mat('Trunk', srgb('#5a4330'), 0.9)
m_crown = mat('Crown', srgb('#3f7f4a'), 0.85)
build_districts(m_land, m_side, m_mtn)
build_base(m_grass, m_rock)
build_underside(m_rock, m_root)
build_islets(m_grass, m_rock, m_mtn, m_trunk, m_crown)
build_vines(m_vine, m_leafv)
export(os.path.join(OUT, 'island.glb'), ['D_', 'IslandBase', 'Underside', 'Islet_', 'Vines'])


# ---------------- ต้นมันสำปะหลัง ----------------
def lobe(bm, base, direc, up, length, width, droop, steps=5):
    """แฉกใบรูปหอกกลับ: เส้นกลางใบ + ขอบซ้าย/ขวา โค้งลงปลายใบ"""
    side = direc.cross(up).normalized()
    rows = []
    for k in range(steps + 1):
        t = k / steps
        w = width * (max(0.0, math.sin(math.pi * min(1, t * 1.05))) ** 0.75) * (1 - 0.25 * t)
        c = base + direc * (length * t) - up * (droop * t * t)
        lift = up * (w * 0.18)                      # ใบพับเล็กน้อยตามเส้นกลางใบ
        rows.append((bm.verts.new(c - side * w), bm.verts.new(c + lift), bm.verts.new(c + side * w)))
    for k in range(steps):
        a, b = rows[k], rows[k + 1]
        bm.faces.new((a[0], a[1], b[1], b[0]))
        bm.faces.new((a[1], a[2], b[2], b[1]))


def tube(bm, p0, p1, r0, r1, sides=6):
    ax = (p1 - p0).normalized()
    ref = Vector((0, 0, 1)) if abs(ax.z) < 0.95 else Vector((1, 0, 0))
    u = ax.cross(ref).normalized()
    v = ax.cross(u).normalized()
    ra = [bm.verts.new(p0 + (u * math.cos(2 * math.pi * i / sides) + v * math.sin(2 * math.pi * i / sides)) * r0) for i in range(sides)]
    rb = [bm.verts.new(p1 + (u * math.cos(2 * math.pi * i / sides) + v * math.sin(2 * math.pi * i / sides)) * r1) for i in range(sides)]
    for i in range(sides):
        j = (i + 1) % sides
        bm.faces.new((ra[i], ra[j], rb[j], rb[i]))


def build_cassava(m_leaf, m_stem, m_pet):
    bm_s, bm_p, bm_l = bmesh.new(), bmesh.new(), bmesh.new()
    # ลำต้น 4 ข้อ โค้งเล็กน้อย สูง ~1.0
    nodes = [Vector((0.02 * math.sin(i * 1.3), 0.015 * math.cos(i * 1.1), 0.25 * i)) for i in range(5)]
    for i in range(4):
        tube(bm_s, nodes[i], nodes[i + 1], 0.032 - i * 0.004, 0.028 - i * 0.004)
        tube(bm_s, nodes[i + 1] - Vector((0, 0, 0.012)), nodes[i + 1] + Vector((0, 0, 0.012)), 0.034 - i * 0.004, 0.034 - i * 0.004)  # ข้อ
    golden = math.radians(137.5)
    leaves = 7
    for k in range(leaves):
        h = 0.55 + 0.45 * k / (leaves - 1)
        az = k * golden
        out = Vector((math.cos(az), math.sin(az), 0))
        base = Vector((0, 0, h))
        tilt = math.radians(55 - 25 * k / (leaves - 1))        # ใบบนตั้งชันกว่า
        pdir = (out * math.cos(tilt) + Vector((0, 0, 1)) * math.sin(tilt)).normalized()
        plen = 0.34 - 0.08 * k / leaves
        tip = base + pdir * plen
        tube(bm_p, base, tip, 0.008, 0.006, sides=4)            # ก้านใบสีแดง
        # ใบรูปฝ่ามือ 5 แฉก แผ่ออกรอบปลายก้าน หันขึ้นและเอียงออก
        up = (Vector((0, 0, 1)) * 0.85 + out * 0.35).normalized()
        fwd = (out - up * out.dot(up)).normalized()
        sidev = fwd.cross(up).normalized()
        for j, (ang, L) in enumerate([(-70, 0.24), (-35, 0.30), (0, 0.34), (35, 0.30), (70, 0.24)]):
            a = math.radians(ang)
            dirj = (fwd * math.cos(a) + sidev * math.sin(a)).normalized()
            lobe(bm_l, tip + Vector((0, 0, 0.004)), dirj, up, L * (0.9 + 0.2 * random.random()), 0.055, 0.07 + 0.03 * random.random())
    s = obj_from_bm('CassavaStem', bm_s, m_stem, smooth_angle=60)
    p = obj_from_bm('CassavaPetiole', bm_p, m_pet, smooth_angle=60)
    l = obj_from_bm('CassavaLeaf', bm_l, m_leaf, smooth_angle=50)
    # รวมเป็นวัตถุเดียว 3 วัสดุ เว็บโหลดแล้วทำ InstancedMesh ต่อวัสดุ
    bpy.ops.object.select_all(action='DESELECT')
    for o in (s, p, l):
        o.select_set(True)
    bpy.context.view_layer.objects.active = l
    bpy.ops.object.join()
    bpy.context.active_object.name = 'Cassava'


reset()
build_cassava(mat('CassavaLeaf', srgb('#3f8d34'), 0.7, double=True), mat('CassavaStem', srgb('#8b7355'), 0.9), mat('CassavaPetiole', srgb('#b2412e'), 0.8))
export(os.path.join(OUT, 'cassava.glb'), ['Cassava'])
tris = sum(len(p.vertices) - 2 for p in bpy.data.objects['Cassava'].data.polygons)
print('cassava triangles', tris)
