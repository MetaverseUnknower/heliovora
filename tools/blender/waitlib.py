# Helpers for The Wait's environment scripts (hall_parts.py, small_parts.py, preview.py):
# a mesh builder with per-corner UVs and several materials, numpy texture generators, and the chair shell.
import math, os, random
import bpy
import numpy as np
from mathutils import Matrix, Vector

TEX = bpy.app.tempdir or '/tmp'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models')


def srgb(h):
    """'#rrggbb' -> linear RGB tuple (for Principled base colours)."""
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)


def hexs(h):
    """'#rrggbb' -> sRGB 0..1 tuple (for texture pixels)."""
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))


# ------------------------------------------------------------------ images
def image(name, rgb, alpha=None, jpeg=None):
    """Image from an (h, w, 3) sRGB array (and optional (h, w) alpha). Opaque images are saved as JPEG."""
    h, w, _ = rgb.shape
    a = np.ones((h, w, 1), np.float32) if alpha is None else np.clip(alpha, 0, 1)[..., None].astype(np.float32)
    px = np.concatenate([np.clip(rgb, 0, 1).astype(np.float32), a], 2)
    img = bpy.data.images.new(name, w, h, alpha=alpha is not None)
    img.pixels.foreach_set(px.ravel())
    jpeg = (alpha is None) if jpeg is None else jpeg
    if jpeg:
        img.filepath_raw = os.path.join(TEX, name + '.jpg')
        img.file_format = 'JPEG'
        bpy.context.scene.render.image_settings.quality = 88
    else:
        img.filepath_raw = os.path.join(TEX, name + '.png')
        img.file_format = 'PNG'
    img.save()
    return img


def vnoise(h, w, ny, nx, seed):
    """Tileable smooth value noise in 0..1, ny x nx lattice cells over the image."""
    rs = np.random.RandomState(seed)
    g = rs.rand(ny, nx).astype(np.float32)
    def axis(n, s):
        t = np.arange(s, dtype=np.float32) / s * n
        i0 = np.floor(t).astype(int)
        f = t - i0
        return i0 % n, (i0 + 1) % n, f * f * (3 - 2 * f)
    y0, y1, fy = axis(ny, h)
    x0, x1, fx = axis(nx, w)
    a = g[np.ix_(y0, x0)] * (1 - fx) + g[np.ix_(y0, x1)] * fx
    b = g[np.ix_(y1, x0)] * (1 - fx) + g[np.ix_(y1, x1)] * fx
    return a * (1 - fy[:, None]) + b * fy[:, None]


def fbm(h, w, n, octaves, seed, aspect=1.0):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for k in range(octaves):
        f = n * 2 ** k
        out += amp * vnoise(h, w, max(1, int(f)), max(1, int(f * aspect)), seed + k * 17)
        tot += amp
        amp *= .5
    return out / tot


def strokes(h, w, segs, width, soft=1.2):
    """Max-coverage of line segments (x0, y0, x1, y1) in pixels; each only touches its bounding box."""
    a = np.zeros((h, w), np.float32)
    pad = width + soft + 2
    for x0, y0, x1, y1 in segs:
        lx, hx = int(max(0, min(x0, x1) - pad)), int(min(w, max(x0, x1) + pad + 1))
        ly, hy = int(max(0, min(y0, y1) - pad)), int(min(h, max(y0, y1) + pad + 1))
        if lx >= hx or ly >= hy:
            continue
        yy, xx = np.mgrid[ly:hy, lx:hx].astype(np.float32)
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1.0
        t = np.clip(((xx - x0) * dx + (yy - y0) * dy) / L2, 0, 1)
        d = np.hypot(xx - (x0 + t * dx), yy - (y0 + t * dy))
        a[ly:hy, lx:hx] = np.maximum(a[ly:hy, lx:hx], np.clip(1.0 - (d - width) / soft, 0, 1))
    return a


def walk(rng, x, y, ang, n, step, jitter):
    """A wandering polyline as segments (cracks, scuffs)."""
    segs = []
    for _ in range(n):
        ang += rng.uniform(-jitter, jitter)
        nx, ny = x + step * math.cos(ang), y + step * math.sin(ang)
        segs.append((x, y, nx, ny))
        x, y = nx, ny
    return segs


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


# A little of each interior surface's own colour as emission: the fluorescent bounce light the explorer doesn't
# compute. Without it the night sky's purple ambient tints the room (seen in the explorer, 2026-11-25). Kept low so
# the room still goes dark when its panels die.
BOUNCE = {'Floor': .14, 'Wall': .16, 'CeilingTile': .26, 'Plastic': .12, 'Concrete': .08, 'CraterGround': .16,
          'CraterRubble': .16, 'Debris': .12, 'DoorWood': .1, 'Trim': .06, 'Rail': .08, 'PanelFrame': .2, 'Props': .1}


def mat(name, color=(1, 1, 1), img=None, rough=.8, metal=0.0, emit=0.0, emit_color=None, emit_img=False,
        blend=False, clip=False, alpha=1.0):
    if not emit and name in BOUNCE:
        emit, emit_img = BOUNCE[name], True
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Specular'].default_value = .5
    if img:
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
        if blend or clip:
            nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
        if emit and emit_img:
            nt.links.new(t.outputs['Color'], b.inputs['Emission'])
    if emit:
        if not (img and emit_img):
            b.inputs['Emission'].default_value = (*(emit_color or color), 1)
        b.inputs['Emission Strength'].default_value = emit
    if blend:
        m.blend_method = 'BLEND'
        m.shadow_method = 'NONE'
        m.show_transparent_back = False
    elif clip:
        m.blend_method = 'CLIP'
        m.alpha_threshold = .5
        m.shadow_method = 'CLIP'
    m.use_backface_culling = True
    return m


# ------------------------------------------------------------------ mesh builder
def newell(pts):
    n = Vector((0, 0, 0))
    for i in range(len(pts)):
        a, b = Vector(pts[i]), Vector(pts[(i + 1) % len(pts)])
        n.x += (a.y - b.y) * (a.z + b.z)
        n.y += (a.z - b.z) * (a.x + b.x)
        n.z += (a.x - b.x) * (a.y + b.y)
    return n


def planar(s=1.0, su=None, sv=None, ou=0.0, ov=0.0):
    """World-projected UVs picked by the dominant normal axis; s metres per texture repeat."""
    su = su or s
    sv = sv or s
    def f(p, n):
        ax = max(range(3), key=lambda i: abs(n[i]))
        if ax == 2:
            return (p[0] / su + ou, p[1] / sv + ov)
        if ax == 0:
            return (p[1] / su + ou, p[2] / sv + ov)
        return (p[0] / su + ou, p[2] / sv + ov)
    return f


def const_uv(u, v):
    return lambda p, n: (u, v)


class MB:
    """Collects polygons (with per-corner UVs and a material slot) and builds one Blender mesh object."""

    def __init__(self):
        self.V, self.F = [], []

    def vert(self, p):
        self.V.append(tuple(float(c) for c in p))
        return len(self.V) - 1

    def face_idx(self, idx, uvs, m=0, smooth=False):
        self.F.append((tuple(idx), [tuple(u) for u in uvs], m, smooth))

    def face(self, pts, uvs=None, m=0, uvf=None, want=None, smooth=False):
        pts = [tuple(float(c) for c in p) for p in pts]
        n = newell(pts)
        if want is not None and n.dot(Vector(want)) < 0:
            pts = pts[::-1]
            uvs = uvs[::-1] if uvs else None
            n = -n
        if uvs is None:
            uvs = [(uvf or planar())(p, n) for p in pts]
        self.face_idx([self.vert(p) for p in pts], uvs, m, smooth)

    def quad2(self, pts, uvs=None, m=0, uvf=None, want=None):
        """Both faces (for thin things seen from both sides)."""
        self.face(pts, uvs, m, uvf, want)
        self.face(pts[::-1], uvs[::-1] if uvs else None, m, uvf, None if want is None else tuple(-c for c in want))

    def box(self, mn, mx, m=0, uvf=None, M=None, skip=()):
        """Axis box (in its own frame, then transformed by M). skip: subset of '-x','+x','-y','+y','-z','+z'."""
        x0, y0, z0 = mn
        x1, y1, z1 = mx
        c = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        M = M or Matrix.Identity(4)
        w = [tuple(M @ Vector(p)) for p in c]
        ctr = (M @ Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)))
        for key, q in (('-z', (0, 3, 2, 1)), ('+z', (4, 5, 6, 7)), ('-y', (0, 1, 5, 4)), ('+y', (2, 3, 7, 6)),
                       ('-x', (3, 0, 4, 7)), ('+x', (1, 2, 6, 5))):
            if key in skip:
                continue
            pts = [w[i] for i in q]
            fc = sum((Vector(p) for p in pts), Vector()) / 4
            self.face(pts, None, m, uvf, want=tuple(fc - ctr))

    def lathe(self, prof, segs, m=0, M=None, uvf=None, smooth=True, a0=0.0, a1=2 * math.pi, flip=False, cap_uv=None):
        """Surface of revolution of (r, z) points about local Z. Faces point to the profile's left of travel
        (outward for a profile running bottom-to-top on the outside)."""
        M = M or Matrix.Identity(4)
        R = M.to_3x3()
        full = abs(a1 - a0 - 2 * math.pi) < 1e-6
        na = segs if full else segs + 1
        rings = []
        for (r, z) in prof:
            ring = []
            for i in range(na):
                a = a0 + (a1 - a0) * i / segs
                ring.append(self.vert(M @ Vector((r * math.cos(a), r * math.sin(a), z))))
            rings.append(ring)
        for j in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[j], prof[j + 1]
            nr, nz = (z1 - z0), -(r1 - r0)
            if flip:
                nr, nz = -nr, -nz
            for i in range(segs):
                i2 = (i + 1) % na
                a = a0 + (a1 - a0) * (i + .5) / segs
                want = R @ Vector((nr * math.cos(a), nr * math.sin(a), nz))
                idx = [rings[j][i], rings[j][i2], rings[j + 1][i2], rings[j + 1][i]]
                pts = [Vector(self.V[k]) for k in idx]
                if newell(pts).dot(want) < 0:
                    idx = idx[::-1]
                if uvf:
                    uvs = [uvf(self.V[k], want) for k in idx]
                else:
                    uvs = [(i / segs, j / max(1, len(prof) - 1))] * 4
                self.face_idx(idx, uvs, m, smooth)

    def cyl(self, r0, r1, z0, z1, segs, m=0, M=None, uvf=None, caps=(True, True), smooth=True):
        prof = []
        if caps[0]:
            prof.append((0.0, z0))
        prof += [(r0, z0), (r1, z1)]
        if caps[1]:
            prof.append((0.0, z1))
        # caps as separate flat faces so the sides stay smooth and the caps flat
        self.lathe([(r0, z0), (r1, z1)], segs, m, M, uvf, smooth)
        M = M or Matrix.Identity(4)
        for cap, z, r, sgn in ((caps[0], z0, r0, -1), (caps[1], z1, r1, 1)):
            if cap and r > 0:
                pts = [M @ Vector((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
                want = M.to_3x3() @ Vector((0, 0, sgn))
                self.face(pts, None, m, uvf or const_uv(.5, .5), want=tuple(want))

    def extend(self, other):
        off = len(self.V)
        self.V += other.V
        for idx, uvs, m, s in other.F:
            self.F.append((tuple(i + off for i in idx), uvs, m, s))

    def transformed(self, M):
        o = MB()
        o.V = [tuple(M @ Vector(v)) for v in self.V]
        o.F = list(self.F)
        return o

    def tris(self):
        return sum(len(f[0]) - 2 for f in self.F)

    def build(self, name, mats=()):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.V, [], [f[0] for f in self.F])
        me.validate(clean_customdata=False)
        uvl = me.uv_layers.new(name='UVMap')
        for poly, f in zip(me.polygons, self.F):
            for k, li in enumerate(poly.loop_indices):
                uvl.data[li].uv = f[1][k]
            poly.material_index = f[2]
            poly.use_smooth = f[3]
        for m in mats:
            me.materials.append(m)
        me.update()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def collider_box(name, mn, mx, M=None):
    b = MB()
    b.box(mn, mx, 0, const_uv(0, 0), M)
    return b.build(name)


def text_polys(body, size, M, extrude=0.0, res=2):
    """A text object converted to polygons (world points via M). Text lies in local XY facing +Z, centred."""
    cu = bpy.data.curves.new('txt', 'FONT')
    cu.body = body
    cu.size = size
    cu.align_x = 'CENTER'
    cu.align_y = 'CENTER'
    cu.extrude = extrude
    cu.resolution_u = res
    ob = bpy.data.objects.new('txt', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    polys = [[tuple(M @ me.vertices[i].co) for i in p.vertices] for p in me.polygons]
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    return polys


def export(fname, objs=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (objs or bpy.context.scene.objects):
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname), export_format='GLB', use_selection=True,
                              export_apply=True, export_image_format='AUTO', export_yup=True)
    print('EXPORTED', fname)


def clear():
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)


# ------------------------------------------------------------------ textures (sRGB arrays, row 0 = v 0)
def tex_floor(S=1024, seed=1):
    """Speckled vinyl composition tiles, 8 x 8 tiles of 0.3 m (the image repeats every 2.4 m)."""
    rng = random.Random(seed)
    T = S // 8
    yy, xx = np.mgrid[0:S, 0:S]
    tx, ty = xx // T, yy // T
    chipA = vnoise(S, S, 160, 300, seed + 1)           # small chips, slightly directional, quarter-turned per tile
    chipB = vnoise(S, S, 300, 160, seed + 2)
    chipC = vnoise(S, S, 420, 420, seed + 3)
    turn = ((tx + ty) % 2 == 0)
    chips = np.where(turn, chipA, chipB) * .5 + chipC * .5
    base = np.zeros((S, S, 3), np.float32)
    pal = [hexs('#bfb59f'), hexs('#bab3a1'), hexs('#c4bca8'), hexs('#aeaa9c'), hexs('#b8ad92')]
    for j in range(8):
        for i in range(8):
            c = np.array(rng.choices(pal, weights=[4, 3, 2, 2, 1])[0], np.float32) * rng.uniform(.95, 1.03)
            base[j * T:(j + 1) * T, i * T:(i + 1) * T] = c
    dark = smoothstep(.64, .74, chips)[..., None]
    light = smoothstep(.34, .26, chips)[..., None]
    img = base * (1 - .16 * dark) + (np.array(hexs('#ece6d8'), np.float32) - base) * .35 * light
    img *= (0.93 + .07 * fbm(S, S, 4, 3, seed + 4))[..., None]     # wax build-up, traffic
    # seams: a thin dirty line with grime collecting either side
    ex = np.minimum(xx % T, T - 1 - xx % T)
    ey = np.minimum(yy % T, T - 1 - yy % T)
    e = np.minimum(ex, ey).astype(np.float32)
    img *= (1 - .30 * (e < 1.5) - .07 * smoothstep(5, 1.5, e))[..., None]
    # scuffs and heel marks
    segs = []
    for _ in range(26):
        segs += walk(rng, rng.uniform(20, S - 20), rng.uniform(20, S - 20), rng.uniform(0, 6.3), rng.randint(2, 4), rng.uniform(4, 10), .5)
    sc = strokes(S, S, segs, .6, 1.4) * (.25 + .4 * vnoise(S, S, 30, 30, seed + 5))
    img *= (1 - .35 * sc)[..., None]
    grime = smoothstep(.55, .85, fbm(S, S, 6, 4, seed + 6))[..., None]
    img = img * (1 - .22 * grime) + np.array(hexs('#6b5f4c'), np.float32) * .22 * grime
    return img


def tex_wall(S=1024, seed=2, paint='#9faea5'):
    """Painted block wall, 4 m wide x 6 m tall per repeat; grime and scuffs near the floor."""
    rng = random.Random(seed)
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    hgt = yy / S * 6.0
    c = np.array(hexs(paint), np.float32)
    img = np.ones((S, S, 3), np.float32) * c
    mott = fbm(S, S, 3, 4, seed) - .5
    stip = vnoise(S, S, 300, 300, seed + 1) - .5
    img *= (1 + .05 * mott + .025 * stip)[..., None]
    # faint painted-over block joints (0.4 x 0.2 m blocks, stack bond)
    jx = np.abs(((xx / S * 4.0) % .4) - .2)
    jy = np.abs(((hgt) % .2) - .1)
    joint = np.maximum(smoothstep(.193, .2, jx), smoothstep(.093, .1, jy))
    img *= (1 - .045 * joint)[..., None]
    # grime band near the floor, tinted brown, blotchy
    g = smoothstep(.75, 0.0, hgt) * (.55 + .45 * fbm(S, S, 8, 3, seed + 2))
    brown = np.array(hexs('#5d5a48'), np.float32)
    img = img * (1 - .30 * g[..., None]) + brown * .30 * g[..., None]
    # mop splash speckles low down, trolley and shoe scuffs
    segs = []
    for _ in range(34):
        y = rng.uniform(.04, .5) / 6 * S
        x = rng.uniform(10, S - 10)
        segs += walk(rng, x, y, rng.uniform(-.3, .3) + (math.pi if rng.random() < .5 else 0), rng.randint(1, 4), rng.uniform(5, 16), .25)
    for _ in range(8):                         # chair backs rubbing above the rail
        y = rng.uniform(1.02, 1.12) / 6 * S
        x = rng.uniform(10, S - 10)
        segs += walk(rng, x, y, rng.uniform(-.1, .1), rng.randint(2, 5), rng.uniform(6, 14), .1)
    sc = strokes(S, S, segs, .5, 1.5) * (.3 + .5 * vnoise(S, S, 40, 40, seed + 3))
    img *= (1 - .16 * sc)[..., None]
    # chips showing pale filler
    chips = (vnoise(S, S, 260, 260, seed + 4) > .93) & (fbm(S, S, 6, 2, seed + 5) > .68)
    img[chips] = img[chips] * .7 + np.array(hexs('#d6d6cc'), np.float32) * .3
    # a few long drip stains
    segs = []
    for _ in range(6):
        x = rng.uniform(20, S - 20)
        y0 = rng.uniform(.25, .9) * S
        segs.append((x, y0, x + rng.uniform(-3, 3), y0 - rng.uniform(40, 160)))
    d = strokes(S, S, segs, 2.5, 6)
    img *= (1 - .04 * d)[..., None]
    return img


def tex_ceiling(S=1024, seed=3):
    """Fissured mineral-fibre ceiling tiles, 4 x 4 tiles of 0.6 m (repeat 2.4 m), T-bar grid on the tile borders."""
    rng = random.Random(seed)
    T = S // 4
    yy, xx = np.mgrid[0:S, 0:S]
    img = np.ones((S, S, 3), np.float32) * np.array(hexs('#dedbd1'), np.float32)
    for j in range(4):
        for i in range(4):
            k = rng.random()
            tint = hexs('#dcd6c6') if k < .25 else hexs('#d8d7d1') if k < .45 else hexs('#dfdcd3')
            img[j * T:(j + 1) * T, i * T:(i + 1) * T] = np.array(tint, np.float32) * rng.uniform(.985, 1.01)
    fis = np.maximum(vnoise(S, S, 90, 260, seed) * (vnoise(S, S, 14, 14, seed + 1) > .5),
                     vnoise(S, S, 260, 90, seed + 2) * (vnoise(S, S, 14, 14, seed + 1) <= .5))
    pits = smoothstep(.72, .86, fis) * (.5 + .5 * vnoise(S, S, 40, 40, seed + 3))
    img *= (1 - .28 * pits)[..., None]
    dots = vnoise(S, S, 400, 400, seed + 4) > .9
    img[dots] *= .86
    img *= (.96 + .04 * fbm(S, S, 5, 3, seed + 5))[..., None]
    # grid: white enamel T-bar 4 px each side of the border, a shadow line on the tile side
    ex = np.minimum(xx % T, T - 1 - xx % T)
    ey = np.minimum(yy % T, T - 1 - yy % T)
    e = np.minimum(ex, ey)
    bar = np.array(hexs('#e6e6e2'), np.float32)
    img[e < 4] = bar * .97
    img[(e >= 4) & (e < 6)] *= .62
    img[(e >= 6) & (e < 9)] *= .86
    return img


def tex_concrete(S=1024, seed=4):
    """Broken slab concrete and dirt, 3 m per repeat."""
    rng = random.Random(seed)
    base = np.array(hexs('#7d776d'), np.float32)
    n = fbm(S, S, 5, 5, seed)
    img = np.ones((S, S, 3), np.float32) * base * (.75 + .45 * n)[..., None]
    agg = vnoise(S, S, 180, 180, seed + 1)
    img *= (1 - .25 * smoothstep(.7, .85, agg) + .12 * smoothstep(.3, .15, agg))[..., None]
    dirt = smoothstep(.5, .7, fbm(S, S, 4, 4, seed + 2))[..., None]
    img = img * (1 - .55 * dirt) + np.array(hexs('#4a3d2e'), np.float32) * .55 * dirt
    segs = []
    for _ in range(24):
        segs += walk(rng, rng.uniform(40, S - 40), rng.uniform(40, S - 40), rng.uniform(0, 6.3), rng.randint(6, 18), rng.uniform(8, 20), .6)
    c = strokes(S, S, segs, .9, 1.5)
    img *= (1 - .6 * c)[..., None]
    return img


def tex_wood(S=512, seed=5, col='#b08a5e'):
    """Light wood veneer, grain running along v."""
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    w = vnoise(S, S, 3, 40, seed) * 2 + vnoise(S, S, 8, 120, seed + 1)
    g = .5 + .5 * np.sin(xx / S * 2 * math.pi * 26 + w * 6)
    img = np.ones((S, S, 3), np.float32) * np.array(hexs(col), np.float32)
    img *= (.86 + .14 * g + .05 * (vnoise(S, S, 200, 6, seed + 2) - .5))[..., None]
    return img


def tex_grass(S=1024, seed=6):
    rng = random.Random(seed)
    n1 = fbm(S, S, 4, 4, seed)
    blades = vnoise(S, S, 260, 260, seed + 1)
    img = np.zeros((S, S, 3), np.float32)
    g1, g2, dry = np.array(hexs('#4f7a2e'), np.float32), np.array(hexs('#6f9a3a'), np.float32), np.array(hexs('#a29a55'), np.float32)
    t = n1[..., None]
    img[:] = g1 * (1 - t) + g2 * t
    dryt = smoothstep(.6, .8, fbm(S, S, 3, 3, seed + 2))[..., None] * .5
    img = img * (1 - dryt) + dry * dryt
    img *= (.72 + .5 * blades)[..., None]
    segs = []
    for _ in range(5000):
        x, y = rng.uniform(4, S - 4), rng.uniform(4, S - 4)
        a = rng.uniform(0, 6.3)
        L = rng.uniform(3, 7)
        segs.append((x, y, x + L * math.cos(a), y + L * math.sin(a)))
    s = strokes(S, S, segs, .3, 1.0)
    img = img * (1 - .3 * s[..., None]) + np.array(hexs('#9cc25a'), np.float32) * .3 * s[..., None]
    return img


def tex_leaves(S=512, seed=7):
    n = vnoise(S, S, 60, 60, seed)
    m = vnoise(S, S, 130, 130, seed + 1)
    img = np.ones((S, S, 3), np.float32) * np.array(hexs('#3f6a2a'), np.float32)
    img *= (.55 + .6 * n * .6 + .5 * m * .6)[..., None]
    hi = smoothstep(.75, .9, m)[..., None]
    img = img * (1 - .4 * hi) + np.array(hexs('#86b24f'), np.float32) * .4 * hi
    img *= (1 - .55 * smoothstep(.3, .15, n))[..., None]
    return img


# ------------------------------------------------------------------ chairs
PLASTIC = '#c9b99a'
CHAIR_PITCH = .55
CHAIR_N = 6


def chair_row(lod='hi', n=CHAIR_N, keep=None):
    """A row of joined moulded chairs on a steel beam, centred on the origin at floor level, facing +Y.
    Material slots: 0 plastic, 1 steel, 2 black pads. keep(i) -> False drops chair i (and its arm posts)."""
    mb = MB()
    NU, prof = (4, None) if lod == 'hi' else (3, None)
    # side profile (y, z) from the front lip, along the seat, up the back
    P = [(.245, .405), (.25, .44), (.215, .462), (.12, .458), (0.0, .448), (-.12, .44), (-.19, .45),
         (-.235, .5), (-.255, .58), (-.27, .67), (-.288, .76), (-.305, .84), (-.31, .87)]
    W = [.44, .46, .47, .47, .47, .465, .46, .45, .445, .44, .435, .42, .36]
    if lod != 'hi':
        keep_i = [0, 2, 4, 6, 8, 10, 12]
        P, W = [P[i] for i in keep_i], [W[i] for i in keep_i]
    L = len(P)
    t = .007
    # profile normals (toward the sitter)
    N = []
    for j in range(L):
        a, b = P[max(0, j - 1)], P[min(L - 1, j + 1)]
        ty, tz = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(ty, tz)
        N.append((tz / ln, -ty / ln))   # tangent runs front->back->up; (tz, -ty) points up on the seat, forward on the back
    x0 = -(n - 1) * CHAIR_PITCH / 2
    for c in range(n):
        if keep and not keep(c):
            continue
        cx = x0 + c * CHAIR_PITCH
        grid_f, grid_b = [], []
        for j in range(L):
            yb, zb = P[j]
            back = j >= 7 if lod == 'hi' else j >= 4
            rf, rb = [], []
            for i in range(NU + 1):
                u = -1 + 2 * i / NU
                x = cx + u * W[j] / 2
                y, z = yb, zb
                if back:
                    y += .04 * u * u               # back wraps forward at the sides
                else:
                    z += .018 * u * u              # seat dishes up at the sides
                ny, nz = N[j]
                rf.append(mb.vert((x, y, z)))
                rb.append(mb.vert((x, y - ny * t, z - nz * t)))
            grid_f.append(rf)
            grid_b.append(rb)
        for j in range(L - 1):
            for i in range(NU):
                f = [grid_f[j][i], grid_f[j][i + 1], grid_f[j + 1][i + 1], grid_f[j + 1][i]]
                b = [grid_b[j][i], grid_b[j][i + 1], grid_b[j + 1][i + 1], grid_b[j + 1][i]]
                ny, nz = N[j]
                want = Vector((0, ny, nz))
                pts = [Vector(mb.V[k]) for k in f]
                if newell(pts).dot(want) < 0:
                    f = f[::-1]
                else:
                    b = b[::-1]
                uv = [(.5, .5)] * 4
                mb.face_idx(f, uv, 0, True)
                mb.face_idx(b, uv, 0, True)
        if lod == 'hi':                            # rim strips close the shell's edge
            def rim(a, b, want):
                q = [grid_f[a[0]][a[1]], grid_f[b[0]][b[1]], grid_b[b[0]][b[1]], grid_b[a[0]][a[1]]]
                pts = [Vector(mb.V[k]) for k in q]
                if newell(pts).dot(Vector(want)) < 0:
                    q = q[::-1]
                mb.face_idx(q, [(.5, .5)] * 4, 0, False)
            for j in range(L - 1):
                rim((j, 0), (j + 1, 0), (-1, 0, 0))
                rim((j, NU), (j + 1, NU), (1, 0, 0))
            for i in range(NU):
                rim((0, i), (0, i + 1), (0, .3, -1))
                rim((L - 1, i), (L - 1, i + 1), (0, -.3, 1))
        # bracket under the seat onto the beam
        mb.box((cx - .03, -.16, .39), (cx + .03, .12, .44), 1, const_uv(.5, .5), skip=('+z',))
    half = n * CHAIR_PITCH / 2
    # beam
    mb.box((-half + .04, -.06, .35), (half - .04, .0, .4), 1, const_uv(.5, .5))
    # leg frames: post + foot bar + glides, at both ends and the middle
    legs = [-half + .12, 0.0, half - .12] if n >= 4 else [-half + .12, half - .12]
    for lx in legs:
        mb.box((lx - .025, -.05, .03), (lx + .025, -.01, .35), 1, const_uv(.5, .5), skip=('+z', '-z'))
        mb.box((lx - .025, -.27, .0), (lx + .025, .2, .035), 1, const_uv(.5, .5), skip=('-z',))
    # arm rests between and beside the seats
    if lod == 'hi':
        for k in range(n + 1):
            ax = -half + k * CHAIR_PITCH
            if keep and not (keep(min(k, n - 1)) or keep(max(0, k - 1))):
                continue
            ax = max(-half + .02, min(half - .02, ax))
            mb.box((ax - .012, -.05, .4), (ax + .012, -.02, .62), 1, const_uv(.5, .5), skip=('-z',))
            mb.box((ax - .025, -.2, .62), (ax + .025, .17, .65), 2, const_uv(.5, .5))
    return mb


def chair_mats():
    return [mat('Plastic', srgb(PLASTIC), rough=.42), mat('Steel', srgb('#8d9093'), rough=.32, metal=.8),
            mat('ArmPad', srgb('#242322'), rough=.55)]


def tar_mat(name='Tar'):
    return mat(name, (0.012, 0.0016, 0.0022), rough=.34, metal=.1)  # rougher than you'd think: sharper tar mirrors the night sky and reads as water


def tex_rubble(S=1024, seed=12):
    """Crater ground: broken concrete, gravel and damp soil, 3 m per repeat."""
    rng = random.Random(seed)
    n = fbm(S, S, 4, 5, seed)
    soil = smoothstep(.45, .65, fbm(S, S, 3, 4, seed + 1))[..., None]
    conc = np.array(hexs('#6e6a63'), np.float32)
    dirt = np.array(hexs('#3e3328'), np.float32)
    img = (conc * (1 - soil) + dirt * soil) * (.75 + .45 * n)[..., None]
    g = vnoise(S, S, 240, 240, seed + 2)
    pebble = smoothstep(.68, .8, g)[..., None]
    img = img * (1 - .5 * pebble) + np.array(hexs('#8f8a80'), np.float32) * .5 * pebble * (.6 + .6 * vnoise(S, S, 60, 60, seed + 3))[..., None]
    img *= (1 - .35 * smoothstep(.3, .18, g))[..., None]
    damp = smoothstep(.55, .75, fbm(S, S, 5, 3, seed + 4))[..., None]
    img *= (1 - .35 * damp)
    segs = []
    for _ in range(30):
        segs += walk(rng, rng.uniform(40, S - 40), rng.uniform(40, S - 40), rng.uniform(0, 6.3), rng.randint(6, 18), rng.uniform(8, 20), .6)
    img *= (1 - .65 * strokes(S, S, segs, 1.0, 1.5))[..., None]
    return img
