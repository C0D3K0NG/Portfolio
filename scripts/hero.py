# Step 2 of `npm run hero`, run inside Blender: adds the brooch,
# buckle, charms and pouches, bakes fine detail into textures, and writes public/hero.bin + public/hero-detail.webp.
import bpy, bmesh, math, struct, sys, os, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WORK = os.path.join(ROOT, '.sculpt')
T0 = time.time()
log = lambda *a: print(f'[hero {time.time()-T0:5.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def load(name):
    verts, faces = [], []
    for line in open(os.path.join(WORK, name + '.obj')):
        p = line.split()
        if p[0] == 'v': verts.append(tuple(map(float, p[1:])))
        else: faces.append([int(i) - 1 for i in p[1:]])
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob
def only(ob):
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
def bake_down(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), depsgraph=dg)
    ob.modifiers.clear()
    ob.data = me
def add(ob, kind, **kw):
    m = ob.modifiers.new(kind, kind)
    for k, v in kw.items(): setattr(m, k, v)
    return m

SCULPTED = ('suit', 'hood', 'lining', 'mantle', 'boots', 'gloves', 'face', 'eyes', 'straps', 'plates', 'gold', 'logo_gold', 'logo_black', 'logo_blue', 'logo_red')
parts = {n: load(n) for n in SCULPTED}
log('loaded')

# --- Hard-surface parts -------------------------------------------------------
def build(name, make, bevel=.0015):
    bm = bmesh.new()
    make(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    if bevel: add(ob, 'BEVEL', width=bevel, segments=1, limit_method='ANGLE', angle_limit=math.radians(25))
    bake_down(ob)
    parts[name] = ob
def frame(center, z, x):
    z = Vector(z).normalized(); x = Vector(x); x = (x - z * x.dot(z)).normalized(); y = z.cross(x)
    m = Matrix((x, y, z)).transposed().to_4x4(); m.translation = center
    return m
def loft(bm, rows, close=False):
    n = len(rows[0])
    for a, b in zip(rows, rows[1:] + (rows[:1] if close else [])):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
def torus(bm, m, R, r, seg=24, sides=5, sx=1):
    loft(bm, [[bm.verts.new(m @ Vector(((R + r * math.cos(b)) * math.cos(a) * sx, (R + r * math.cos(b)) * math.sin(a), r * math.sin(b)))) for b in (j * 2 * math.pi / sides for j in range(sides))] for a in (i * 2 * math.pi / seg for i in range(seg))], True)
def star(bm, m, tall, wide, waist, depth):
    # Faceted four-point star, raised to a ridge
    top = bm.verts.new(m @ Vector((0, 0, depth))); back = bm.verts.new(m @ Vector((0, 0, -depth * .4)))
    ring = []
    for i in range(8):
        a = i * math.pi / 4; r = waist if i % 2 else (tall if i % 4 == 2 else wide)
        ring.append(bm.verts.new(m @ Vector((r * math.cos(a), r * math.sin(a), 0))))
    for i in range(8):
        bm.faces.new((ring[i], ring[(i + 1) % 8], top)); bm.faces.new((ring[(i + 1) % 8], ring[i], back))
def box(bm, m, size): bmesh.ops.create_cube(bm, size=1, matrix=m @ Matrix.Diagonal((*size, 1)))
def tree(*names):
    v, f = [], []
    for n in names:
        me = parts[n].data; k = len(v)
        v += [x.co.copy() for x in me.vertices]; f += [[i + k for i in p.vertices] for p in me.polygons]
    return BVHTree.FromPolygons(v, f)
cloth, hips = tree('mantle'), tree('suit', 'straps')
def surface(t, x, y, d, lift=0):
    d = Vector(d).normalized(); hit, n, *_ = t.ray_cast(Vector((x, y, 0)) + d * .6, -d)
    if hit is None: raise SystemExit(f'nothing to attach to at {x}, {y}')
    return hit + d * lift, d
bp, bn = surface(cloth, -.088, 1.43, (-.3, .1, 1), .01)
BROOCH = frame(bp, bn, (1, 0, 0)) @ Matrix.Scale(1.2, 4)
CHARMS = [(-.098, .955), (-.05, .95), (.07, .955)]
spots = []
for x, y in CHARMS:
    p, n = surface(hips, x, y, (x * 3, 0, 1), .012)
    spots.append(frame(p, n, (1, 0, 0)))
log('charms at', [tuple(round(v, 3) for v in m.translation) for m in spots])
def trinkets(bm):
    star(bm, BROOCH, .056, .043, .0165, .013)
    torus(bm, BROOCH, .0265, .0034, 28)
    for i in range(4):   # claws round the stone
        a = math.pi / 4 + i * math.pi / 2
        box(bm, BROOCH @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((.021, 0, .006)), (.013, .005, .009))
    # Buckle
    c, n = surface(hips, 0, 1.0, (0, 0, 1), .006); b = frame(c, n, (1, 0, 0))
    for x in (-.03, .03): box(bm, b @ Matrix.Translation((x, 0, 0)), (.0085, .056, .011))
    for y in (-.024, .024): box(bm, b @ Matrix.Translation((0, y, 0)), (.06, .0085, .011))
    box(bm, b @ Matrix.Translation((.004, 0, .004)), (.05, .0055, .008))
    for i, m in enumerate(spots):
        up = m @ Matrix.Translation((0, .026, 0)); torus(bm, up, .0125, .0022, 18)
        star(bm, m @ Matrix.Translation((0, -.012, 0)), .028, .02, .0075, .006)
        torus(bm, m @ Matrix.Translation((0, -.012, 0)), .0135, .0017, 16)
    for x, y in ((-.146, .985), (.135, .985)):   # belt studs
        c, n = surface(hips, x, y + .015, (x * 5, 0, .5), .001); box(bm, frame(c, n, (0, 1, 0)), (.03, .012, .007))
    for sx in (-1, 1):   # clasps on the mantle hem, front and back
        for x, y, d in ((.17, 1.352, (.75, 0, 1)), (.16, 1.345, (.7, 0, -1))):
            c, n = surface(cloth, x * sx if d[2] < 0 else x * sx, y + .012, (d[0] * sx, d[1], d[2]), .004)
            if d[2] > 0 and sx < 0: continue
            star(bm, frame(c, n, (1, 0, 0)), .03, .036, .013, .009)
build('trinkets', trinkets, .0007)
def gem(bm):
    star(bm, BROOCH @ Matrix.Translation((0, 0, .0085)), .0225, .0175, .0128, .0115)
    m = spots[1] @ Matrix.Translation((0, -.012, .004)); star(bm, m, .009, .009, .0064, .005)
build('gem', gem, 0)
def pouches(bm):
    def pouch(x, y, d, size, tilt=0):
        c, n = surface(hips, x, y, d, size[2] * .42); m = frame(c, n, Vector((0, 1, 0)).cross(Vector(n))) @ Matrix.Rotation(tilt, 4, 'Z')
        box(bm, m, size)
        w, h, t = size
        box(bm, m @ Matrix.Translation((0, h * .27, .003)), (w + .006, h * .5, t + .003))
        box(bm, m @ Matrix.Translation((0, h * .02, t * .5 + .004)), (.013, .02, .006))
    pouch(-.13, .945, (-1, 0, .25), (.066, .082, .036))
    pouch(-.15, .76, (-1, 0, .1), (.062, .15, .04), .05)
    pouch(.13, .95, (1, 0, -.35), (.056, .06, .03))
build('pouches', pouches, .0035)
log('gear built')

LOOK = '--look' in sys.argv   # quick render of the sculpt, no bake or export
# --- High detail source, then a light version for the web ----------------------
ORDER = ['suit', 'hood', 'mantle', 'boots', 'gloves', 'face', 'eyes', 'gold', 'gem', 'straps', 'plates', 'lining', 'trinkets', 'pouches', 'logo_gold', 'logo_black', 'logo_blue', 'logo_red']
TRIS = dict(suit=11500, hood=2800, mantle=5200, boots=3400, gloves=5200, face=1500, eyes=700, gold=12500, straps=6000, plates=3000, lining=1200, logo_gold=4200, logo_black=1300, logo_blue=900, logo_red=600)
COLOR = [(.012,.012,.014), (.014,.014,.016), (.014,.014,.016), (.012,.012,.013), (.012,.012,.013), (.011,.011,.012), (.85,.86,.88), (.72,.42,.13), (.03,.09,.6),
         (.075,.035,.017), (.02,.02,.023), (.3,.012,.02), (.72,.42,.13), (.03,.022,.018), (.72,.42,.13), (.02,.02,.022), (.01,.03,.5), (.55,.008,.012)]
METAL = (7, 12, 14, 16, 17)
high, low = [], []
for n in ORDER:
    ob = parts[n]
    faceted = n in ('trinkets', 'gem')
    ob.data.polygons.foreach_set('use_smooth', [not faceted] * len(ob.data.polygons))
    if n == 'pouches': ob.data.set_sharp_from_angle(angle=math.radians(38))
    if LOOK: continue
    lo = ob.copy(); lo.data = ob.data.copy(); lo.name = n + '_low'
    scene.collection.objects.link(lo)
    if n in TRIS:
        tris = sum(len(p.vertices) - 2 for p in lo.data.polygons)
        add(lo, 'DECIMATE', ratio=min(1, TRIS[n] / tris)); bake_down(lo)
        lo.data.polygons.foreach_set('use_smooth', [True] * len(lo.data.polygons))
    reg = lo.data.attributes.new('region', 'INT', 'FACE')
    reg.data.foreach_set('value', [ORDER.index(n)] * len(lo.data.polygons))
    high.append(ob); low.append(lo)
def material(i, normal=None):
    m = bpy.data.materials.new(f'p{i}'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*COLOR[i], 1); b.inputs['Roughness'].default_value = .3 if i in METAL or i in (6, 8) else .62; b.inputs['Metallic'].default_value = 1 if i in METAL else 0
    if i == 6: b.inputs['Emission Color'].default_value = (.8, .85, 1, 1); b.inputs['Emission Strength'].default_value = .35
    if normal:
        im = nt.nodes.new('ShaderNodeTexImage'); im.image = normal; nm = nt.nodes.new('ShaderNodeNormalMap'); nm.space = 'OBJECT'
        nt.links.new(im.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    return m
def portraits(x=0):
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.05, .055, .065, 1)
    def light(p, e, c, s=1.2):
        L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.color = c; L.size = s
        o = bpy.data.objects.new('l', L); scene.collection.objects.link(o); o.location = Vector(p) + Vector((x, 0, 0))
        o.rotation_euler = (Vector((0, 1, 0)) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
    light((-2.4, 3, 3), 330, (1, .96, .92)); light((2.6, 2.6, -2.6), 420, (1, .9, .8)); light((-2.6, 2.2, -2.6), 330, (.8, .88, 1)); light((2.4, 1.2, 3), 120, (.9, .95, 1), 2)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); scene.collection.objects.link(cam); scene.camera = cam
    scene.cycles.samples = 24; scene.cycles.use_denoising = True; scene.view_settings.view_transform = 'AgX'; scene.view_settings.exposure = .9
    def shot(p, look, lens, name, size):
        scene.render.resolution_x, scene.render.resolution_y = size
        p, look = Vector(p) + Vector((x, 0, 0)), Vector(look) + Vector((x, 0, 0))
        cam.location = p; cam.data.lens = lens; cam.data.sensor_fit = 'VERTICAL'
        f = (look - p).normalized(); r = f.cross(Vector((0, 1, 0))).normalized(); u = r.cross(f)
        cam.rotation_euler = Matrix((r, u, -f)).transposed().to_euler()
        scene.render.filepath = os.path.join(WORK, name); bpy.ops.render.render(write_still=True)
    shot((-.5, 1.15, 5), (0, .93, 0), 58, 'front.png', (760, 1000))
    shot((.5, 1.15, -5), (0, .93, 0), 58, 'back.png', (760, 1000))
    shot((-.12, 1.63, 1.5), (0, 1.58, 0), 62, 'face.png', (900, 760))
    log('previews rendered')
def use_gpu():
    scene.render.engine = 'CYCLES'
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences
        for kind in ('OPTIX', 'CUDA'):
            try: pr.compute_device_type = kind; pr.refresh_devices(); break
            except Exception: continue
        for d in pr.devices: d.use = d.type != 'CPU'
        scene.cycles.device = 'GPU'
    except Exception as e: log('GPU unavailable, using CPU', e)
use_gpu()
if LOOK:
    for i, n in enumerate(ORDER): parts[n].data.materials.clear(); parts[n].data.materials.append(material(i))
    portraits(); sys.exit(0)
def join(obs, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.join()
    obs[0].name = name
    return obs[0]
hi, lo = join(high, 'HIGH'), join(low, 'LOW')
add(lo, 'TRIANGULATE'); bake_down(lo)
log('high', len(hi.data.polygons), 'faces, low', len(lo.data.polygons), 'tris')
only(lo)
lo.data.uv_layers.new(name='uv')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.003, area_weight=.2)
bpy.ops.object.mode_set(mode='OBJECT')
log('unwrapped')

scene.cycles.samples = 24
SIZE = 2048
mat = bpy.data.materials.new('bake'); mat.use_nodes = True
lo.data.materials.clear(); lo.data.materials.append(mat)
hm = bpy.data.materials.new('hi'); hm.use_nodes = True
hi.data.materials.clear(); hi.data.materials.append(hm)
node = mat.node_tree.nodes.new('ShaderNodeTexImage')
mat.node_tree.nodes.active = node
def bake(kind, **kw):
    img = bpy.data.images.new(kind, SIZE, SIZE, alpha=False, float_buffer=True); img.colorspace_settings.name = 'Non-Color'
    node.image = img
    for o in bpy.context.selected_objects: o.select_set(False)
    hi.select_set(True); lo.select_set(True); bpy.context.view_layer.objects.active = lo
    bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.0022, max_ray_distance=.006, margin=6, use_clear=True, **kw)
    a = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(a)
    return a.reshape(SIZE, SIZE, 4)
nrm = bake('NORMAL', normal_space='OBJECT', normal_r='POS_X', normal_g='POS_Y', normal_b='POS_Z')
log('normals baked')
ao = bake('AO')
log('occlusion baked')
# RGB = object-space normal, and occlusion travels in a second, smaller image
def save(arr, name, size, q):
    img = bpy.data.images.new(name, SIZE, SIZE, alpha=False); img.colorspace_settings.name = 'Non-Color'
    o = np.ones((SIZE, SIZE, 4), np.float32); o[..., :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(o.ravel()); img.scale(size, size)
    img.file_format = 'WEBP'; img.filepath_raw = os.path.join(ROOT, 'public', name)
    img.save(quality=q)
    log(name, os.path.getsize(img.filepath_raw) // 1024, 'KB')
save(nrm[..., :3], 'hero-normal.webp', 2048, 88)
save(np.repeat(ao[..., :1], 3, 2), 'hero-ao.webp', 1024, 80)

# --- Write the compact mesh -----------------------------------------------------
me = lo.data
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers['uv'].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
cn = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', cn); cn = cn.reshape(-1, 3)
rf = np.empty(len(me.polygons), np.int32); me.attributes['region'].data.foreach_get('value', rf)
rl = np.repeat(rf, 3)
keyed = np.column_stack([vi, np.round(uv * 8192).astype(np.int32), np.round(cn * 24).astype(np.int32), rl])
_, first, inv = np.unique(keyed, axis=0, return_index=True, return_inverse=True)
inv = inv.ravel(); n = len(first)
index = np.uint16 if n <= 65535 else np.uint32
P = np.zeros((n, 4), np.int16); P[:, :3] = np.round(co[vi[first]] / 2 * 32767)
U = np.round(np.clip(uv[first], 0, 1) * 65535).astype(np.uint16)
N = np.zeros((n, 4), np.int8); N[:, :3] = np.round(cn[first] * 127); N[:, 3] = rl[first]
with open(os.path.join(ROOT, 'public', 'hero.bin'), 'wb') as f:
    f.write(struct.pack('<II', n, len(inv))); f.write(P.tobytes()); f.write(U.tobytes()); f.write(N.tobytes()); f.write(inv.astype(index).tobytes())
log('hero.bin', n, 'verts', len(inv) // 3, 'tris', os.path.getsize(f.name) // 1024, 'KB')

if '--preview' in sys.argv:   # judge the finished low-poly model with its baked detail
    lo.data.materials.clear()
    for i in range(len(ORDER)): lo.data.materials.append(material(i, bpy.data.images['NORMAL']))
    lo.data.polygons.foreach_set('material_index', rf)
    bpy.data.objects.remove(hi)
    portraits()
