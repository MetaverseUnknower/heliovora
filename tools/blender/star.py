# The possessed star and its parts, as still meshes (the scene moves and scales them).
#   star.glb        the gold star underneath, radius 1
#   star_shell.glb  the demon's crust over it, radius 1.03: dark plum, violet veins that glow, fissures showing gold
#   core_rim.glb    the rift's jagged lips, facing Blender -Y (scene +z), about 1 m across
#   core_eye.glb    the glowing eye inside the rift, a disc facing Blender -Y
#   tendril.glb     a 1 m tapered plasma tendril along Blender +Z (scene up)
#   flare.glb       a teardrop of plasma along Blender +Z
# Run: npm run models -- star.py   (PREVIEW=1 also renders docs/previews/star_*.png)
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
import numpy as np
from mathutils import Vector as V
from waitlib import clear, export, fbm, hexs, image, mat, smoothstep, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene


def link(name, bm, m):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    for x in (m if isinstance(m, list) else [m]):
        me.materials.append(x)
    return o


def uv_sphere(r, seg=64, rings=32):
    bm = bmesh.new()
    bm.loops.layers.uv.new('UVMap')
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r, calc_uvs=True)
    return bm


def ridged(n):
    return 1 - np.abs(2 * n - 1)


# ---- textures: equirect 1024×512
H, W = 512, 1024
n1 = fbm(H, W, 6, 5, 11, aspect=2)
n2 = fbm(H, W, 4, 4, 23, aspect=2)
gold = np.stack([0 * n1 + 1.0, 0.62 + 0.25 * n1, 0.18 + 0.2 * n2], 2)
gold_img = image('star_gold', np.clip(gold, 0, 1))
veins = smoothstep(0.86, 0.97, ridged(fbm(H, W, 5, 4, 31, aspect=2)))
fiss = smoothstep(0.93, 0.985, ridged(fbm(H, W, 3, 3, 47, aspect=2)))
crust = np.stack([0.05 + 0.04 * n2, 0.012 + 0.01 * n1, 0.07 + 0.04 * n2], 2)
vein_col = np.array(hexs('#b04cff'))
shell_rgb = crust * (1 - veins[..., None]) + vein_col * veins[..., None]
shell_img = image('star_shell', np.clip(shell_rgb, 0, 1), alpha=1 - fiss)

# ---- the star and its crust
o_star = link('star', uv_sphere(1.0), mat('StarGold', srgb('#ffb43a'), gold_img, rough=.6, emit=3.0, emit_img=True))
m_shell = mat('Crust', (1, 1, 1), shell_img, rough=.5, emit=2.2, emit_img=True, clip=True)
o_shell = link('star_shell', uv_sphere(1.03), m_shell)

# the crust's other stages, same sphere: asleep (sealed, black, unlit), and its cracks widening as it weakens
def shell_variant(name, fiss_lo, fiss_hi, glow, vein_on=True):
    f = smoothstep(fiss_lo, fiss_hi, ridged(fbm(H, W, 3, 3, 47, aspect=2))) if fiss_lo < 1 else np.zeros((H, W), np.float32)
    rgb = crust * (1 - veins[..., None]) + (vein_col if vein_on else crust * .6) * veins[..., None]
    img = image(name, np.clip(rgb, 0, 1), alpha=1 - f)
    o = link(name, uv_sphere(1.03), mat(name, (1, 1, 1), img, rough=.5, emit=glow, emit_img=glow > 0, clip=True))
    return o
o_dormant = shell_variant('star_shell_dormant', 1, 1, 0, vein_on=False)
o_p2 = shell_variant('star_shell_p2', 0.86, 0.95, 2.2)
o_p3 = shell_variant('star_shell_p3', 0.74, 0.88, 2.2)
for o in (o_dormant, o_p2, o_p3):
    o.hide_render = True

# ---- the rift: jagged lips around an eye, facing -Y
bm = bmesh.new()
N = 28
rng = np.random.RandomState(5)
outer, inner = [], []
for i in range(N):
    a = 2 * math.pi * i / N
    sx, sz = 0.62, 0.36  # an almond, wider than tall
    jag = 1 + (0.18 if i % 2 else -0.05) * rng.rand()
    outer.append(bm.verts.new((math.cos(a) * sx * 1.25 * jag, 0.05, math.sin(a) * sz * 1.4 * jag)))
    inner.append(bm.verts.new((math.cos(a) * sx, -0.08, math.sin(a) * sz)))
for i in range(N):
    j = (i + 1) % N
    bm.faces.new((outer[i], outer[j], inner[j], inner[i]))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
for f in bm.faces:
    if f.normal.y > 0:
        f.normal_flip()
o_rim = link('core_rim', bm, mat('Lips', srgb('#2a0a33'), rough=.45, emit=1.2, emit_color=srgb('#7a1fb0')))

bm = bmesh.new()
c = bm.verts.new((0, -0.02, 0))
ring = [bm.verts.new((math.cos(2 * math.pi * i / N) * 0.6, 0, math.sin(2 * math.pi * i / N) * 0.34)) for i in range(N)]
pupil = [bm.verts.new((math.cos(2 * math.pi * i / N) * 0.1, -0.03, math.sin(2 * math.pi * i / N) * 0.3)) for i in range(N)]
for i in range(N):
    j = (i + 1) % N
    bm.faces.new((ring[i], ring[j], pupil[j], pupil[i]))
    bm.faces.new((pupil[i], pupil[j], c))
for f in bm.faces:
    if f.normal.y > 0:
        f.normal_flip()
iris = mat('Iris', srgb('#e070ff'), rough=.3, emit=5.0, emit_color=srgb('#e27bff'))
slit = mat('Slit', srgb('#12001a'), rough=.3, emit=0.4, emit_color=srgb('#3a0050'))
o_eye = link('core_eye', bm, [iris, slit])
for k, f in enumerate(o_eye.data.polygons):
    f.material_index = k % 2  # ring quads iris, pupil fan slit

# ---- the tendril: 1 m along +Z, tapering, with bulges
bm = bmesh.new()
SEG, SIDES = 14, 10
rows = []
for s in range(SEG + 1):
    t = s / SEG
    r = (0.5 * (1 - t) + 0.08) * (1 + 0.18 * math.sin(t * 22))
    rows.append([bm.verts.new((math.cos(2 * math.pi * k / SIDES) * r, math.sin(2 * math.pi * k / SIDES) * r, t)) for k in range(SIDES)])
for s in range(SEG):
    for k in range(SIDES):
        j = (k + 1) % SIDES
        bm.faces.new((rows[s][k], rows[s][j], rows[s + 1][j], rows[s + 1][k]))
tip = bm.verts.new((0, 0, 1.06))
for k in range(SIDES):
    bm.faces.new((rows[SEG][k], rows[SEG][(k + 1) % SIDES], tip))
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
o_tendril = link('tendril', bm, mat('Plasma', srgb('#c040ff'), rough=.3, emit=5.0, emit_color=srgb('#d070ff')))

# ---- the flare: a teardrop along +Z
bm = bmesh.new()
rows = []
for s in range(13):
    t = s / 12
    r = math.sin(math.pi * min(1, t * 1.6) / 1) * (1 - t) ** 0.7 * 0.5 if t > 0 else 0.0
    rows.append([bm.verts.new((math.cos(2 * math.pi * k / 10) * r, math.sin(2 * math.pi * k / 10) * r, t)) for k in range(10)])
for s in range(12):
    for k in range(10):
        j = (k + 1) % 10
        bm.faces.new((rows[s][k], rows[s][j], rows[s + 1][j], rows[s + 1][k]))
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
o_flare = link('flare', bm, mat('FlareHot', srgb('#ff9a5a'), rough=.3, emit=7.0, emit_color=srgb('#ff7ad0')))

# ---- the dark: deep space around the arena. The desktop explorer can't swap its skybox (it reads only fixedTime), so
# a dome with its faces turned inward hides it: black, with faint stars and a dim violet band of the galaxy, too faint
# to light anything. A black floor disc covers the stock ground, with a hole where the carrier's deck already is.
# Both are unit-sized; the scene scales them to (255, ceiling, 255) about the scene's centre on the ground.
SH, SW = 1024, 2048
rng = np.random.default_rng(5)
sky = np.zeros((SH, SW, 3), np.float32)
band_n = np.array([0.35, 0.25, 0.9]); band_n /= np.linalg.norm(band_n)   # the galaxy's plane, tilted across the sky
rows = (np.arange(SH) + 0.5) / SH * np.pi - np.pi / 2                  # latitude of each row
cols = (np.arange(SW) + 0.5) / SW * 2 * np.pi                          # longitude of each column
lat, lon = np.meshgrid(rows, cols, indexing='ij')
dirs = np.stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)], -1)
band = np.exp(-((dirs @ band_n) / 0.22) ** 2)
neb = fbm(SH, SW, 8, 5, 71, aspect=2)
sky += (band * smoothstep(0.35, 0.8, neb))[..., None] * np.array(hexs('#3a1f66')) * 0.22
for i in range(9000):
    d = rng.normal(size=3); d /= np.linalg.norm(d)
    if i % 3 == 0:  # a third crowd toward the band
        d = d - band_n * (d @ band_n) * 0.85; d /= np.linalg.norm(d)
    la, lo = math.asin(d[2]), math.atan2(d[1], d[0]) % (2 * math.pi)
    y, x = int((la + math.pi / 2) / math.pi * SH) % SH, int(lo / (2 * math.pi) * SW) % SW
    b = min(1.0, rng.exponential(0.12)) ** 1.3
    col = np.array([(1.0, 1.0, 1.0), (0.75, 0.85, 1.0), (1.0, 0.85, 0.6)][rng.integers(3)])
    wx = max(1, min(6, int(round(1 / max(0.17, math.cos(la))))))  # widen toward the poles, where equirect squeezes
    big = b > 0.55
    for dy in (-1, 0, 1) if big else (0,):
        for dx in range(-wx, wx + 1) if big else range(-(wx // 2), wx // 2 + 1):
            f = 1.0 if (dy == 0 and abs(dx) <= wx // 2) else 0.3
            yy, xx = y + dy, (x + dx) % SW
            if 0 <= yy < SH:
                sky[yy, xx] = np.maximum(sky[yy, xx], col * b * f)
sky_img = image('space', np.clip(sky, 0, 1))
bm = uv_sphere(1.0, 64, 32)
bmesh.ops.reverse_faces(bm, faces=bm.faces)
o_dome = link('dome', bm, mat('Space', (0.0, 0.0, 0.0), sky_img, rough=1.0, emit=1.0, emit_img=True))
o_dome.hide_render = True

# the floor: a disc of quads, corners outside the rim pulled onto it, cells under the deck left out (the deck covers
# them, and the floor would fight it). Hangar footprint in scene metres -> unit coords; scene z = -Blender y.
fb = bmesh.new()
fb.loops.layers.uv.new('UVMap')
N, R, LIFT = 64, 1.0, 0.0002  # LIFT × the ceiling scale (about 200) puts it ~4 cm above the stock ground
hx0, hx1 = (216 - 256) / 255, (296 - 256) / 255
hy0, hy1 = -(52 - 256) / 255, -(2 - 256) / 255
vcache = {}
def fv(i, j):
    if (i, j) not in vcache:
        x, y = -R + 2 * R * i / N, -R + 2 * R * j / N
        r = math.hypot(x, y)
        if r > R:
            x, y = x / r * R, y / r * R
        vcache[(i, j)] = fb.verts.new((x, y, LIFT))
    return vcache[(i, j)]
for i in range(N):
    for j in range(N):
        cx, cy = -R + 2 * R * (i + .5) / N, -R + 2 * R * (j + .5) / N
        corners = [(-R + 2 * R * a / N, -R + 2 * R * b / N) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
        if all(math.hypot(x, y) > R for x, y in corners):
            continue
        if hx0 < cx < hx1 and hy0 < cy < hy1:
            continue
        try:
            fb.faces.new([fv(i, j), fv(i + 1, j), fv(i + 1, j + 1), fv(i, j + 1)])
        except ValueError:
            pass
o_floor = link('dome_floor', fb, mat('Ground', srgb('#07070b'), rough=1.0))
o_floor.hide_render = True

# ---- checks
for o, (lo, hi) in ((o_star, (0.99, 1.01)), (o_shell, (1.02, 1.04))):
    rs = [v.co.length for v in o.data.vertices]
    print('CHECK', o.name, 'radius', round(min(rs), 3), round(max(rs), 3))
    assert lo <= min(rs) and max(rs) <= hi
zs = [v.co.z for v in o_tendril.data.vertices]
print('CHECK tendril z', round(min(zs), 2), round(max(zs), 2))
assert min(zs) >= 0 and 1.0 <= max(zs) <= 1.1
print('CHECK fissure share', round(float(fiss.mean()), 3))

# ---- preview
if PREVIEW:
    os.makedirs(DOCS, exist_ok=True)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 800, 600
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.002, 0.002, 0.006, 1)
    o_rim.location = o_eye.location = (0, -1.02, 0.15)
    o_rim.scale = o_eye.scale = (0.55, 0.55, 0.55)
    o_tendril.location, o_tendril.scale = (0.55, -0.6, 0.6), (0.18, 0.18, 1.6)
    o_tendril.rotation_euler = (0.9, 0, -0.7)
    o_flare.location, o_flare.scale = (-1.3, -1.2, 0.4), (0.18, 0.18, 0.45)
    o_flare.rotation_euler = (1.2, 0, 0.8)
    cd = bpy.data.cameras.new('c')
    cd.lens = 40
    cam = bpy.data.objects.new('c', cd)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for tag, loc in (('front', (0.6, -4.2, 0.6)), ('side', (3.6, -2.4, 1.4))):
        cam.location = loc
        cam.rotation_euler = (V((0, 0, 0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(DOCS, f'star_{tag}.png')
        bpy.ops.render.render(write_still=True)
    o_shell.hide_render = o_rim.hide_render = o_eye.hide_render = True
    scene.render.filepath = os.path.join(DOCS, 'star_reborn.png')
    bpy.ops.render.render(write_still=True)
    for o in scene.objects:
        o.location, o.scale, o.rotation_euler = (0, 0, 0), (1, 1, 1), (0, 0, 0)
        o.hide_render = False

for o in (o_star, o_shell, o_rim, o_eye, o_tendril, o_flare, o_dormant, o_p2, o_p3):
    export(f'{o.name}.glb', [o])
export('dome.glb', [o_dome, o_floor])
# every floor vertex stays on or inside the dome's rim (anything past the scene's edge would hide the whole model)
assert max(math.hypot(v.co.x, v.co.y) for v in o_floor.data.vertices) <= 1.0 + 1e-6
print('CHECK floor faces', len(o_floor.data.polygons))
