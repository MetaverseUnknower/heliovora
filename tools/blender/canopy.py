# The Heliovora's canopy (LIV-241; playtest: "make the boss monster look more like a biological dyson sphere...so thick
# that it blots out the entire sun but you can still see its pieces moving and orbiting, and when light cracks through
# it peeks through cracks in the sphere's infrastructure essentially as the sphere comes apart"). Three layers round a
# unit star (the scene scales them by the star's radius and turns each on its own axis, so they slide past each other):
#   canopy_plates_p1/p2/p3.glb  armoured plates tiling the sphere at r 0.97: overlapping and sealed (p1), hairline gaps
#                               with gold seams (p2), wide rents, a third gone, others lifted (p3)
#   canopy_fronds_p1/p3.glb     great leaf-fronds lying over the plates at r ~1.0, curling at their tips
#   canopy_trunks.glb           vascular trunks round the sphere at r ~1.03, branching filaments, nerve knots
# The gold star sits inside (starView scales it to 0.92 of the radius under the canopy); everything stays inside
# 1.05 of the radius, where a fighter counts as hitting the star. A near-black crust, fronds and nerve knots glowing in
# ultraviolet, gold only where the star's light breaks through (playtest). Textures are procedural for now (Unknower offered
# real ones: swap them into PLATE_TEX / FROND_TEX).
# Run: npm run models -- canopy.py   (PREVIEW=1 also renders docs/previews/canopy_*.png)
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bmesh, bpy
import numpy as np
from mathutils import Vector as V, Matrix
from waitlib import clear, export, fbm, image, mat, srgb

DOCS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'docs', 'previews')
PREVIEW = os.environ.get('PREVIEW') == '1'
clear()
scene = bpy.context.scene
R_PLATE, THICK, R_FROND, R_TRUNK = 0.97, 0.03, 1.0, 1.03


# ---- textures
def plate_tex(S=1024):  # was 512 (playtest: "some textures are a lil low res looking")
    """Armour: rows of overlapping scales, dark plum-black, pale violet rims, a faint vein network."""
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S
    k = 9
    row = np.floor(y * k)
    xs = x * k + 0.5 * (row % 2)
    cx, cy = (xs % 1) - 0.5, (y * k % 1) - 0.15
    d = np.sqrt(cx * cx + cy * cy * 1.4)
    rim = np.clip((d - 0.38) / 0.08, 0, 1) * np.clip((0.56 - d) / 0.06, 0, 1)
    n = fbm(S, S, 8, 4, 11)
    veins = np.clip(1 - np.abs(fbm(S, S, 5, 3, 12) - 0.5) * 22, 0, 1)
    # a near-black crust (playtest: "make the 'crust' of the Heliovora more black"): scales barely rimmed, faint
    # ultraviolet veins
    base = np.array(srgb('#09080c'), np.float32)
    rimc = np.array(srgb('#1d1a26'), np.float32)
    vein = np.array(srgb('#5a2a9a'), np.float32)
    rgb = base[None, None] * (0.7 + 0.6 * n[..., None]) + rimc[None, None] * rim[..., None] * 0.8 + vein[None, None] * veins[..., None] * 0.5
    return np.clip(rgb, 0, 1)


def frond_tex(S=1024):
    """A frond: dark green-violet, a pale midrib down the middle (v), side veins angling out to its edges."""
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) / S  # x across (0..1), y along
    mid = np.exp(-((x - 0.5) / 0.018) ** 2)
    side = np.clip(1 - np.abs(((y * 14 + np.abs(x - 0.5) * 9) % 1) - 0.5) * 16, 0, 1) * (np.abs(x - 0.5) > 0.03)
    n = fbm(S, S, 6, 3, 21)
    # fronds glowing in ultraviolet, like blacklight (playtest: "make the glowing leaves seem to glow in ultraviolet"):
    # deep violet leaves, bright UV midribs and veins
    base = np.array(srgb('#22073f'), np.float32)
    leaf = np.array(srgb('#5b16b0'), np.float32)
    vein = np.array(srgb('#d58bff'), np.float32)
    rgb = base[None, None] * (0.6 + 0.8 * n[..., None]) + leaf[None, None] * np.abs(x - 0.5)[..., None] + vein[None, None] * (mid * 0.9 + side * 0.25)[..., None]
    return np.clip(rgb, 0, 1)


PLATE_TEX = image('canopy_plate', plate_tex())
FROND_TEX = image('canopy_frond', frond_tex())
# the frond's picture as a file too: the game re-materials the fronds as the star weakens (their ultraviolet glow
# rising: src/client/starView.ts), and a material override needs the picture by path. (Blender writes its bottom-up
# rows top-down, the way the glTF UVs the override samples with expect.)
FROND_TEX.filepath_raw = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'images', 'canopy_frond.jpg')
FROND_TEX.file_format = 'JPEG'
FROND_TEX.save()
# lit from within (its own glow): in the fight only the star inside lights it, and its outer faces read as black
PLATE = mat('CanopyPlate', (1, 1, 1), PLATE_TEX, rough=.4, metal=.5, emit=0.6, emit_img=True)
FROND = mat('CanopyFrond', (1, 1, 1), FROND_TEX, rough=.7, emit=2.2, emit_img=True)  # the UV glow
FROND.use_backface_culling = False
UNDER = mat('CanopyUnder', srgb('#0b0910'), rough=.8)  # the plates' undersides: dark, so the gold only shows in the gaps
SEAM = mat('CanopySeam', srgb('#ffc860'), rough=.3, emit=7, emit_color=srgb('#ffb040'))  # plate edges lit by the star
BARK = mat('CanopyBark', srgb('#0d0b10'), rough=.7, metal=.3, emit=0.15, emit_color=srgb('#2a1a40'))
NERVE = mat('CanopyNerve', srgb('#c070ff'), rough=.4, emit=4, emit_color=srgb('#b060ff'))  # UV, like the fronds


def link(name, bm, mats):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    for m in mats:
        me.materials.append(m)
    return o


def sph(lat, lon, r):
    return V((r * math.cos(lat) * math.cos(lon), r * math.cos(lat) * math.sin(lon), r * math.sin(lat)))


# ---- plates
def plate(bm, uv, lat0, lat1, lon0, lon1, r, lift=0.0, tilt=0.0, n=6):
    """One armoured plate: a domed patch of the sphere, its underside, and its edges (gold: lit by the star behind)."""
    lc, oc = (lat0 + lat1) / 2, (lon0 + lon1) / 2
    centre = sph(lc, oc, 1)
    axis = centre.cross(V((0, 0, 1))).normalized() if abs(centre.z) < 0.99 else V((1, 0, 0))
    rot = Matrix.Rotation(tilt, 3, axis)
    grid = {}
    for side, rr in ((0, r), (1, r - THICK)):
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = i / n, j / n
                bulge = 0.018 * math.sin(math.pi * u) * math.sin(math.pi * v) if side == 0 else 0
                p = sph(lat0 + (lat1 - lat0) * v, lon0 + (lon1 - lon0) * u, rr + bulge + lift)
                p = rot @ (p - centre * (r + lift)) + centre * (r + lift)
                grid[side, i, j] = (bm.verts.new(p), u, v)

    def quad(a, b, c, d, m, flip=False):
        vs = [a, b, c, d][::-1] if flip else [a, b, c, d]
        f = bm.faces.new([x[0] for x in vs])
        f.material_index = m
        for loop, x in zip(f.loops, vs):
            loop[uv].uv = (x[1], x[2])
    for i in range(n):
        for j in range(n):
            quad(grid[0, i, j], grid[0, i + 1, j], grid[0, i + 1, j + 1], grid[0, i, j + 1], 0)
            quad(grid[1, i, j], grid[1, i + 1, j], grid[1, i + 1, j + 1], grid[1, i, j + 1], 1, flip=True)
    for k in range(n):  # the four edges
        quad(grid[0, k, 0], grid[1, k, 0], grid[1, k + 1, 0], grid[0, k + 1, 0], 2)
        quad(grid[0, k + 1, n], grid[1, k + 1, n], grid[1, k, n], grid[0, k, n], 2)
        quad(grid[0, 0, k + 1], grid[1, 0, k + 1], grid[1, 0, k], grid[0, 0, k], 2)
        quad(grid[0, n, k], grid[1, n, k], grid[1, n, k + 1], grid[0, n, k + 1], 2)


def plates(phase):
    rnd = random.Random(5)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    gap = {1: -1.2, 2: 0.45, 3: 1.4}[phase]  # degrees between plates: negative overlaps (sealed)
    bands = 16  # (was 9: more, smaller plates read as overlapping scales; playtest "more intricate")
    for b in range(bands):
        lat0 = -90 + b * 180 / bands
        lat1 = lat0 + 180 / bands
        mid = math.radians((lat0 + lat1) / 2)
        count = max(4, round(32 * math.cos(mid)))
        off = rnd.uniform(0, 360 / count)
        for c in range(count):
            lon0 = off + c * 360 / count
            lon1 = lon0 + 360 / count
            r = R_PLATE + 0.006 * ((b + c) % 3)  # staggered so overlaps don't flicker
            lift = tilt = 0.0
            if phase == 3:
                roll = rnd.random()
                if roll < 0.3:
                    continue  # torn away
                if roll < 0.45:
                    lift, tilt = rnd.uniform(0.02, 0.05), math.radians(rnd.uniform(6, 16))  # prised loose
            g = gap if abs(lat0) < 80 or phase > 1 else -3  # the polar caps close up
            plate(bm, uv, math.radians(lat0 + g / 2), math.radians(lat1 - g / 2),
                  math.radians(lon0 + g / 2), math.radians(lon1 - g / 2), r, lift, tilt, n=3)
    # sealed, the plates' edges are dark too: no light gets out (the gold edges showed where staggered plates overlap)
    return link(f'plates{phase}', bm, [PLATE, UNDER, SEAM if phase > 1 else UNDER])


# ---- fronds
def frond(bm, uv, c, d, length, width, r):
    """A great leaf lying on the sphere along d from c, widest in the middle, its tip curling outward."""
    b = c.cross(d).normalized()
    ns, nt = 33, 4
    rows = []
    for i in range(ns + 1):
        s = i / ns
        # serrated edges, like the slides' fronds
        w = (width * math.sin(math.pi * min(1, s * 1.15)) ** 0.7 + 0.004) * (1 - 0.22 * abs(math.sin(s * math.pi * 11)))
        row = []
        for j in range(nt + 1):
            t = j / nt * 2 - 1
            p = (c + d * ((s - 0.4) * length) + b * (t * w)).normalized() * (r + 0.006 * (1 - t * t) + 0.03 * s ** 3)
            # (the leaf's own point, and one a hair inside it for its underside)
            row.append((bm.verts.new(p), (t + 1) / 2, s, bm.verts.new(p * (1 - 0.0015))))
        rows.append(row)
    # its face points out, away from the star, and it has a real underside facing in: the explorer culls back faces,
    # and every leaf faced inward, so in the game they were invisible from outside (playtest: "i am not seeing the leafs
    # wrapped around the surface in world like i am seeing in the briefing video"; Blender drew both sides)
    for i in range(ns):
        for j in range(nt):
            q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]  # outward
            f = bm.faces.new([x[0] for x in q])
            for loop, x in zip(f.loops, q):
                loop[uv].uv = (x[1], x[2])
            q = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]  # the underside, inward
            f = bm.faces.new([x[3] for x in q])
            for loop, x in zip(f.loops, q):
                loop[uv].uv = (x[1], x[2])


def fronds(phase):
    rnd = random.Random(9)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    N = 64
    n = N if phase == 1 else 28
    for k in range(N):
        # spread over the sphere (a golden spiral), each pointing a different way
        z = 1 - 2 * (k + 0.5) / N
        a = k * 2.39996
        c = V((math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z))
        tang = c.cross(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()).normalized()
        if k < n:
            frond(bm, uv, c, tang, rnd.uniform(0.45, 0.75), rnd.uniform(0.09, 0.15), R_FROND + 0.004 * (k % 4))
    bm.normal_update()
    out = sum(1 for f in bm.faces if f.normal.dot(f.calc_center_median()) > 0)
    print('CHECK fronds', phase, 'faces', len(bm.faces), 'facing outward', out)
    assert out * 2 == len(bm.faces), (out, len(bm.faces))
    return link(f'fronds{phase}', bm, [FROND])


# ---- trunks
def trunks():
    rnd = random.Random(4)
    bm = bmesh.new()
    knots = bmesh.new()

    def tube(target, pts, rad):
        ring = 6
        prev = None
        for i, p in enumerate(pts):
            dvec = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            a = dvec.cross(p.normalized()).normalized()
            b = dvec.cross(a).normalized()
            cur = [target.verts.new(p + (a * math.cos(2 * math.pi * k / ring) + b * math.sin(2 * math.pi * k / ring)) * rad) for k in range(ring)]
            if prev:
                for k in range(ring):
                    target.faces.new([prev[k], prev[(k + 1) % ring], cur[(k + 1) % ring], cur[k]])
            prev = cur

    def arc(c, d, span, r, steps):
        return [(c * math.cos(span * s) + d * math.sin(span * s)).normalized() * r for s in np.linspace(0, 1, steps)]

    for k in range(14):  # great vascular trunks
        c = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()
        d = c.cross(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized()
        span = math.radians(rnd.uniform(140, 260))
        pts = arc(c, d, span, R_TRUNK, 60)
        tube(bm, pts, 0.014)
        for f in range(8):  # filaments branching off
            p = pts[rnd.randrange(5, 55)]
            d2 = p.normalized().cross(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized()
            tube(bm, arc(p.normalized(), d2, math.radians(rnd.uniform(15, 35)), R_TRUNK - 0.005, 12), 0.006)
        for q in range(6):  # nerve knots along it
            p = pts[rnd.randrange(4, 56)]
            bmesh.ops.create_icosphere(knots, subdivisions=1, radius=0.022, matrix=Matrix.Translation(p))
    for k in range(70):  # a web of fine veins over the plates
        c = V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized()
        d = c.cross(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1)))).normalized()
        tube(bm, arc(c, d, math.radians(rnd.uniform(20, 60)), R_TRUNK - 0.012, 10), 0.0045)
    t = link('trunks', bm, [BARK])
    kn = link('knots', knots, [NERVE])
    return [t, kn]


objs = {}
for ph in (1, 2, 3):
    objs[f'plates{ph}'] = plates(ph)
for ph in (1, 3):
    objs[f'fronds{ph}'] = fronds(ph)
objs['trunks'] = trunks()

for ph in (1, 2, 3):
    export(f'canopy_plates_p{ph}.glb', [objs[f'plates{ph}']])
for ph in (1, 3):
    export(f'canopy_fronds_p{ph}.glb', [objs[f'fronds{ph}']])
export('canopy_trunks.glb', objs['trunks'])

# ---- the shards: on the win the canopy falls away in pieces (playtest: "the dyson sphere should fall away in pieces after
# a victory"). Each phase-3 layer (plates, fronds, trunks) cut into 12 by which of an icosahedron's 12 directions each
# face is nearest; each shard re-centred on itself (so it tumbles about its own middle) and its centre written to
# src/shared/canopyShards.ts (in the scene's axes: Blender x, y, z -> x, z, -y).
PHI = (1 + 5 ** 0.5) / 2
DIRS = [V(v).normalized() for v in [(-1, PHI, 0), (1, PHI, 0), (-1, -PHI, 0), (1, -PHI, 0), (0, -1, PHI), (0, 1, PHI),
                                    (0, -1, -PHI), (0, 1, -PHI), (PHI, 0, -1), (PHI, 0, 1), (-PHI, 0, -1), (-PHI, 0, 1)]]
FLAT = {
    'plates': mat('ShardPlate', srgb('#0b0a10'), rough=.4, metal=.5, emit=0.5, emit_color=srgb('#2a1450')),
    'fronds': mat('ShardFrond', srgb('#4a14a0'), rough=.7, emit=2.0, emit_color=srgb('#7a2ad0')),
    'trunks': mat('ShardTrunk', srgb('#0d0b10'), rough=.7, metal=.3, emit=0.15, emit_color=srgb('#2a1a40')),
}
FLAT['fronds'].use_backface_culling = False
centres = {}
for layer, src in (('plates', objs['plates3']), ('fronds', objs['fronds3']), ('trunks', objs['trunks'])):
    sources = src if isinstance(src, list) else [src]
    centres[layer] = []
    for k in range(len(DIRS)):
        parts = []
        for o in sources:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            gone = [f for f in bm.faces if max(range(len(DIRS)), key=lambda j: f.calc_center_median().normalized().dot(DIRS[j])) != k]
            bmesh.ops.delete(bm, geom=gone, context='FACES')
            if bm.faces:
                me = bpy.data.meshes.new(f'{layer}_shard{k}')
                bm.to_mesh(me)
                # its materials, but plain colour for any that use a picture: 36 shards each carrying the layers'
                # textures came to 20 MB; tumbling away they read the same in flat colour
                for m in o.data.materials:
                    me.materials.append(FLAT.get(layer, m) if any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes) else m)
                c = o.copy()
                c.data = me
                scene.collection.objects.link(c)
                parts.append(c)
            bm.free()
        if not parts:  # nothing of this layer there (the torn canopy has few fronds): no shard (export([]) wrote the
            centres[layer].append(None)  # whole scene)
            continue
        vs = [v.co for c in parts for v in c.data.vertices]
        cen = sum(vs, V((0, 0, 0))) / max(1, len(vs))
        for c in parts:
            for v in c.data.vertices:
                v.co -= cen
        export(f'canopy_shard_{layer}_{k:02d}.glb', parts)
        centres[layer].append([round(cen.x, 4), round(cen.z, 4), round(-cen.y, 4)])
        for c in parts:
            c.hide_render = True
print('CHECK shards', {k: sum(1 for c in v if c) for k, v in centres.items()})
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'shared', 'canopyShards.ts'), 'w') as f:
    f.write('// Generated by tools/blender/canopy.py: the canopy\'s phase-3 layers cut into 12 shards each (assets/models/\n')
    f.write('// canopy_shard_<layer>_<k>.glb, each centred on itself); where each sat, on a unit sphere, in the scene\'s axes.\n')
    f.write('export const SHARD_LAYERS = [\'plates\', \'fronds\', \'trunks\'] as const\n')
    f.write('export const SHARD_CENTRES: Record<(typeof SHARD_LAYERS)[number], ([number, number, number] | null)[]> = ' + json.dumps(centres) + '\n')

if PREVIEW:
    star = bpy.data.objects.new('star', bpy.data.meshes.new('star'))
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=0.92)
    bm.to_mesh(star.data)
    bm.free()
    star.data.materials.append(mat('Sun', srgb('#ffc860'), emit=12, emit_color=srgb('#ffb040')))
    scene.collection.objects.link(star)
    try:
        scene.render.engine = 'BLENDER_EEVEE'
    except TypeError:
        pass
    scene.eevee.use_bloom = True
    scene.render.resolution_x, scene.render.resolution_y = 640, 640
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.004, 0.004, 0.008, 1)
    ld = bpy.data.lights.new('l', 'SUN'); ld.energy = 1.2
    lo = bpy.data.objects.new('l', ld); lo.rotation_euler = (math.radians(50), 0, math.radians(30)); scene.collection.objects.link(lo)
    cd = bpy.data.cameras.new('c'); cd.lens = 50
    cam = bpy.data.objects.new('c', cd); scene.collection.objects.link(cam); scene.camera = cam
    cam.location = (0, -4.2, 0.8)
    cam.rotation_euler = (V((0, 0, 0)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    os.makedirs(DOCS, exist_ok=True)
    for ph in (1, 2, 3):
        for k, o in objs.items():
            for x in (o if isinstance(o, list) else [o]):
                x.hide_render = not (k == f'plates{ph}' or k == f'fronds{1 if ph < 3 else 3}' or k == 'trunks')
        scene.render.filepath = os.path.join(DOCS, f'canopy_p{ph}.png')
        bpy.ops.render.render(write_still=True)
