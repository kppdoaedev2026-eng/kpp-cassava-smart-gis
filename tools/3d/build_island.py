# -*- coding: utf-8 -*-
"""ปั้นเกาะกำแพงเพชร 3 มิติ และต้นมันสำปะหลัง ด้วย Blender แล้วส่งออก GLB (v5 ระยะ 5)
รัน: blender -b --factory-startup -P tools/3d/build_island.py
อ่าน assets/3d/island_meta.json (จาก prep_island.py) → assets/3d/island.glb, assets/3d/cassava.glb
- อำเภอ = แท่งแยกชิ้น ชื่อ D_<รหัส> จุดหมุนอยู่ที่จุดป้ายชื่อ เว็บยกขึ้นได้ทีละอำเภอ (รูปทรงตามขอบเขตจริง)
- ฐานเกาะ = หน้าผาหินใต้ขอบจังหวัด ผิวขรุขระจาก noise (ตกแต่ง ไม่แทนข้อมูล)
- เกาะหินลอยฟ้าเล็กรอบเกาะ (บางก้อนมียอดเขา วัสดุ Mountain) และเถาวัลย์ห้อยใต้เกาะ = ตกแต่ง เว็บเปลี่ยนสียอดเขาตามผลผลิตต่อไร่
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
def build_districts(m_land, m_side):
    for d in IN['districts']:
        cx, cy = d['label']
        bm = bmesh.new()
        ring = d['ring']
        bot = [bm.verts.new((x - cx, y - cy, 0.0)) for x, y in ring]
        top = [bm.verts.new((x - cx, y - cy, H)) for x, y in ring]
        n = len(ring)
        ft = bm.faces.new(top)
        fb = bm.faces.new(list(reversed(bot)))
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((bot[i], bot[j], top[j], top[i]))
            f.material_index = 1
        ft.material_index = 0
        fb.material_index = 1
        bm.normal_update()
        top_edges = [e for e in bm.edges if all(v.co.z > H - 1e-6 for v in e.verts)]
        bmesh.ops.bevel(bm, geom=top_edges, offset=0.05, segments=3, profile=0.6, affect='EDGES')
        bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4], quad_method='BEAUTY', ngon_method='EAR_CLIP')
        ob = obj_from_bm('D_' + d['code'], bm, None, smooth_angle=40)
        ob.data.materials.append(m_land)
        ob.data.materials.append(m_side)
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


def build_islets(m_grass, m_rock, m_mtn):
    """เกาะหินลอยฟ้าเล็ก ๆ รอบเกาะหลัก บางก้อนมียอดเขา (สียอดเขาเปลี่ยนตามผลผลิตต่อไร่บนหน้าเว็บ)"""
    spots = [(150, 17.5, 2.6, 2.4, True), (118, 21.5, 5.2, 1.9, True), (185, 19.0, 0.8, 3.0, True), (212, 23.0, 3.8, 1.6, True),
             (70, 20.0, 1.6, 1.4, False), (35, 17.0, 4.6, 1.0, False), (250, 18.5, -1.2, 1.2, False), (330, 19.5, 2.2, 1.6, True),
             (290, 22.5, 6.0, 1.1, False), (5, 23.0, -0.6, 2.0, True)]
    for k, (ang, R, z0, size, peak) in enumerate(spots):
        a = math.radians(ang)
        cx, cy = math.cos(a) * R, math.sin(a) * R
        N = 26
        rings = []
        lean = Vector((random.uniform(-0.25, 0.25), random.uniform(-0.25, 0.25)))
        for li, (zl, sc) in enumerate([(0.0, 1.0), (-0.25 * size, 0.97), (-0.6 * size, 0.85), (-1.0 * size, 0.66), (-1.45 * size, 0.5), (-1.9 * size, 0.33), (-2.4 * size, 0.16)]):
            pts = []
            off = lean * (li * size * 0.35)
            for i in range(N):
                t = 2 * math.pi * i / N
                n1 = noise.noise(Vector((math.cos(t) * 1.6 + k * 5, math.sin(t) * 1.6, zl * 1.1)))
                n2 = noise.noise(Vector((math.cos(t) * 4.5 + k, math.sin(t) * 4.5, zl * 3.0)))
                r = size * sc * (1 + (0.35 * n1 + 0.15 * n2) * (1 if li else 0.4))
                pts.append((math.cos(t) * r + off.x, math.sin(t) * r + off.y))
            rings.append((zl + (0.12 * size * noise.noise(Vector((k, li, 0.3))) if li else 0), pts))
        bm = bmesh.new()
        top = rock_rings(bm, rings, k)
        bmesh.ops.triangulate(bm, faces=[top], ngon_method='EAR_CLIP')
        if peak:
            # ยอดเขา: กรวยขรุขระบนเกาะ
            NP, NR, ph = 20, 6, size * (1.1 + 0.5 * random.random())
            grid = []
            for ir in range(NR + 1):
                rr = size * 0.82 * (1 - ir / NR)
                row = []
                for i in range(NP):
                    t = 2 * math.pi * i / NP
                    jag = 1 + 0.25 * noise.noise(Vector((math.cos(t) * 2 + k * 3, math.sin(t) * 2, ir * 0.5)))
                    h = ph * (ir / NR) ** 0.85 * jag
                    row.append(bm.verts.new((math.cos(t) * rr * jag, math.sin(t) * rr * jag, 0.02 + h)))
                grid.append(row)
            for ir in range(NR):
                for i in range(NP):
                    j = (i + 1) % NP
                    f = bm.faces.new((grid[ir][i], grid[ir][j], grid[ir + 1][j], grid[ir + 1][i])); f.material_index = 2
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ob = obj_from_bm('Islet_%d' % k, bm, None, smooth_angle=50)
        for m in (m_grass, m_rock, m_mtn):
            ob.data.materials.append(m)
        ob.location = (cx, cy, z0)


def build_vines(m_vine):
    """เถาวัลย์ห้อยจากขอบหน้าผาใต้เกาะ (ตกแต่ง)"""
    ring = resample(IN['cliff'][1]['ring'], 260)
    z = IN['cliff'][1]['z']
    bm = bmesh.new()
    for k in range(0, 260, 3):
        if random.random() < 0.35:
            continue
        p = ring[k]
        out = p.normalized() if p.length else Vector((1, 0))
        L = 0.8 + random.random() * 2.6
        seg = 7
        for rot in (0, 1):                       # สองแผ่นไขว้ให้ดูมีปริมาตร
            side = Vector((-out.y, out.x, 0)) if rot == 0 else Vector((out.x, out.y, 0))
            rows = []
            for s_ in range(seg + 1):
                t = s_ / seg
                w = 0.05 * (1 - t) + 0.012
                c = Vector((p.x, p.y, z - 0.05)) + Vector((out.x, out.y, 0)) * (0.12 * math.sin(t * 2.2)) - Vector((0, 0, L * t))
                rows.append((bm.verts.new(c - side * w), bm.verts.new(c + side * w)))
            for s_ in range(seg):
                a, b = rows[s_], rows[s_ + 1]
                bm.faces.new((a[0], a[1], b[1], b[0]))
    obj_from_bm('Vines', bm, m_vine, smooth_angle=80)


def export(path, names):
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.data.objects:
        o.select_set(o.name in names or any(o.name.startswith(n) for n in names if n.endswith('_')))
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                              export_texcoords=True, export_normals=True, export_materials='EXPORT', export_extras=True)
    print('wrote', path, os.path.getsize(path), 'bytes')


reset()
m_land = mat('Land', srgb('#9cc46a'), 0.9)
m_side = mat('LandSide', srgb('#b98f5e'), 0.95)
m_grass = mat('Grass', srgb('#6f9e45'), 0.95)
m_rock = mat('Rock', srgb('#7b6753'), 1.0)
m_mtn = mat('Mountain', srgb('#6c8f74'), 1.0)
m_vine = mat('Vine', srgb('#3e6b2f'), 0.9, double=True)
build_districts(m_land, m_side)
build_base(m_grass, m_rock)
build_islets(m_grass, m_rock, m_mtn)
build_vines(m_vine)
export(os.path.join(OUT, 'island.glb'), ['D_', 'IslandBase', 'Islet_', 'Vines'])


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
