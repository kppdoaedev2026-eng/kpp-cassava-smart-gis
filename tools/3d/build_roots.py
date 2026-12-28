# -*- coding: utf-8 -*-
"""ปั้นหัวมันสำปะหลังด้วย Blender สำหรับหน้า "เพราะอะไร" (v5 ระยะ 5)
รัน: blender -b --factory-startup -P tools/3d/build_roots.py  → assets/3d/cassava_root.glb
- หัวมัน 1 หัว: ทรงกระสวยยาว โค้งเล็กน้อย ผิวเปลือกน้ำตาลมีวงข้อ ปลายแหลม โคนมีคอหัว (ส่วนติดลำต้น)
- หน้าเว็บวางซ้ำเป็นกอง (instancing) จำนวนหัว = ตันที่เปลี่ยนจริง ÷ ตันต่อหัว (แสดงบนหน้า)
"""
import bpy, bmesh, math, os, random
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'assets', '3d', 'cassava_root.glb')
random.seed(7)


def srgb(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mat(name, hexc, rough):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(hexc), 1)
    b.inputs['Roughness'].default_value = rough
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
bm = bmesh.new()
SIDES, SEG, L, R = 12, 16, 1.0, 0.14
rings = []
for s in range(SEG + 1):
    t = s / SEG
    # ทรงกระสวย: อ้วนช่วงหนึ่งในสามแรก เรียวไปปลาย คอหัวคอดเล็กน้อย
    tp = 0.06 + 0.94 * t
    prof = math.sin(math.pi * tp ** 0.72) ** 0.7               # อ้วนช่วงหนึ่งในสาม เรียวยาวไปปลาย
    prof = max(prof, 0.42 * (1 - t / 0.1)) if t < 0.1 else prof
    ring_ridge = 1 + 0.025 * math.sin(t * 52)                  # วงข้อบนเปลือก
    bend = Vector((0, 0.09 * math.sin(t * math.pi), -0.05 * t * t))
    c = Vector((t * L, 0, 0)) + bend
    row = []
    for i in range(SIDES):
        a = 2 * math.pi * i / SIDES
        n = 1 + 0.08 * noise.noise(Vector((t * 6, math.cos(a) * 1.5, math.sin(a) * 1.5)))
        r = max(0.004, R * prof * ring_ridge * n)
        row.append(bm.verts.new(c + Vector((0, math.cos(a) * r, math.sin(a) * r * 0.92))))
    rings.append(row)
for s in range(SEG):
    for i in range(SIDES):
        j = (i + 1) % SIDES
        bm.faces.new((rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i])).material_index = 0
tip = bm.verts.new((L + 0.03, 0.0, -0.055))
for i in range(SIDES):
    bm.faces.new((rings[-1][i], rings[-1][(i + 1) % SIDES], tip)).material_index = 0
# คอหัว: ท่อนไม้สั้นสีเทาน้ำตาล ปลายตัดเห็นเนื้อขาว
neck = [bm.verts.new(Vector((-0.09, math.cos(2 * math.pi * i / 8) * 0.045, math.sin(2 * math.pi * i / 8) * 0.045))) for i in range(8)]
base = [bm.verts.new(Vector((0.01, math.cos(2 * math.pi * i / 8) * 0.06, math.sin(2 * math.pi * i / 8) * 0.06))) for i in range(8)]
for i in range(8):
    j = (i + 1) % 8
    bm.faces.new((neck[j], neck[i], base[i], base[j])).material_index = 1
cap = bm.faces.new(list(reversed(neck)))
cap.material_index = 2
first = bm.faces.new(list(reversed(rings[0])))
first.material_index = 2
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
# จุดหมุนกลางหัว
bmesh.ops.translate(bm, verts=bm.verts, vec=Vector((-0.45, 0, 0)))
me = bpy.data.meshes.new('CassavaRoot')
bm.to_mesh(me)
bm.free()
ob = bpy.data.objects.new('CassavaRoot', me)
bpy.context.collection.objects.link(ob)
for m in (mat('RootBark', '#8a5a34', 0.95), mat('RootNeck', '#6b5a48', 0.9), mat('RootFlesh', '#f1e6c8', 0.7)):
    me.materials.append(m)
for p in me.polygons:
    p.use_smooth = True
bpy.context.view_layer.objects.active = ob
ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True,
                          export_texcoords=False, export_normals=True, export_materials='EXPORT')
print('wrote', OUT, os.path.getsize(OUT), 'bytes ·', sum(len(p.vertices) - 2 for p in me.polygons), 'triangles')
