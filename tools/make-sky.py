# The skybox: an equirectangular (2:1) starfield. The image centre faces scene +Z (north, toward the star from the
# carrier), the top row is the zenith. Landmarks for steering: a tilted band of the galaxy, a magenta nebula in the
# north-east, a gold star low in the east, a blue one high in the west, a red one low in the south.
# Run: python3 tools/make-sky.py   (writes assets/images/space-sky.jpg)
import math, os
import numpy as np
from PIL import Image

W, H = 4096, 2048
rng = np.random.default_rng(7)
img = np.zeros((H, W, 3), np.float32)
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'images', 'space-sky.jpg')

# pixel <-> direction. u: 0 at the left edge; the centre (u = 0.5) faces +Z; longitude grows toward +X (east).
def to_px(d):
    x, y, z = d
    lon = math.atan2(x, z)              # 0 at +Z, +90° at +X
    lat = math.asin(max(-1, min(1, y)))
    u = (0.5 + lon / (2 * math.pi)) % 1
    v = 0.5 - lat / math.pi             # top row = zenith
    return u * W, v * H, lat

lat_rows = (0.5 - (np.arange(H) + 0.5) / H) * math.pi
lon_cols = ((np.arange(W) + 0.5) / W - 0.5) * 2 * math.pi
LAT, LON = np.meshgrid(lat_rows, lon_cols, indexing='ij')
DIR = np.stack([np.cos(LAT) * np.sin(LON), np.sin(LAT), np.cos(LAT) * np.cos(LON)], -1)

def fbm(seed, octaves=5, base=4):
    out = np.zeros((H, W), np.float32)
    r = np.random.default_rng(seed)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n = base * 2 ** o
        g = r.random((n + 1, 2 * n + 1)).astype(np.float32)
        ys = np.linspace(0, n, H); xs = np.linspace(0, 2 * n, W)
        y0 = np.floor(ys).astype(int).clip(0, n - 1); x0 = np.floor(xs).astype(int).clip(0, 2 * n - 1)
        fy = (ys - y0)[:, None]; fx = (xs - x0)[None, :]
        fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
        a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
        out += amp * (a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy)
        tot += amp; amp *= 0.5
    return out / tot

# the galaxy: a band around a tilted great circle, dim violet-blue with dust
band_n = np.array([0.42, 0.78, -0.46]); band_n /= np.linalg.norm(band_n)
band = np.exp(-((DIR @ band_n) / 0.16) ** 2)
dust = fbm(3)
glow = band * np.clip((dust - 0.35) * 2.2, 0, 1)
img += glow[..., None] * np.array([0.16, 0.13, 0.26])
# the nebula, north-east and a little up
neb_c = np.array([0.62, 0.25, 0.74]); neb_c /= np.linalg.norm(neb_c)
neb = np.exp(-((1 - DIR @ neb_c) / 0.02)) * np.clip(fbm(11, 5, 6) * 1.6 - 0.5, 0, 1)
img += neb[..., None] * np.array([0.75, 0.12, 0.6])

def splat(px, py, lat, col, b, big):
    wx = max(1, min(8, int(round(1 / max(0.12, math.cos(lat))))))
    r = 1 if big else 0
    for dy in range(-r, r + 1):
        for dx in range(-wx * (r + 1) + 1, wx * (r + 1)):
            f = 1.0 if (dy == 0 and abs(dx) < wx) else 0.35
            yy, xx = int(py) + dy, (int(px) + dx) % W
            if 0 <= yy < H:
                img[yy, xx] = np.maximum(img[yy, xx], np.array(col) * b * f)

TINTS = [(1, 1, 1), (0.78, 0.86, 1), (1, 0.88, 0.7), (1, 0.95, 0.85)]
for i in range(30000):
    d = rng.normal(size=3); d /= np.linalg.norm(d)
    if i % 2 == 0:  # half of them crowd into the galaxy band
        d = d - band_n * (d @ band_n) * 0.9; d /= np.linalg.norm(d)
    px, py, lat = to_px(d)
    b = min(1.0, 0.25 + rng.exponential(0.28))
    splat(px, py, lat, TINTS[rng.integers(len(TINTS))], b, b > 0.85)

# bright landmark stars with a soft halo
def beacon(d, col, size):
    d = np.array(d, float); d /= np.linalg.norm(d)
    c = DIR @ d
    halo = np.exp(-((1 - c) / (size * 6e-5))) + 0.35 * np.exp(-((1 - c) / (size * 6e-4)))
    # a cross flare, so it reads as a star and not a planet
    px, py, lat = to_px(d)
    wx = 1 / max(0.12, math.cos(lat))
    yy, xx = np.ogrid[:H, :W]
    dx = np.minimum(np.abs(xx - px), W - np.abs(xx - px)) / wx
    dy = np.abs(yy - py)
    flare = (np.exp(-dy / 1.2) * np.exp(-dx / (40 * size)) + np.exp(-dx / 1.2) * np.exp(-dy / (40 * size))) * 0.8
    img[:] = np.maximum(img, np.minimum(1.0, halo + flare)[..., None] * np.array(col))
beacon((1, 0.12, 0.25), (1.0, 0.8, 0.35), 1.2)    # gold, low in the east
beacon((-0.7, 0.62, 0.2), (0.45, 0.7, 1.0), 1.0)  # blue, high in the west
beacon((0.1, 0.05, -1), (1.0, 0.35, 0.25), 1.0)   # red, low in the south

Image.fromarray((np.clip(img, 0, 1) ** (1 / 1.0) * 255).astype(np.uint8)).save(OUT, quality=90)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
