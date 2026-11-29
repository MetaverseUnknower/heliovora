"""The phone's sky tile (assets/images/phone_sky.jpg): a seamless starfield, repeated over the inside of the World's
box on phones, whose explorer draws its own daytime sky and ground instead of our Skybox (playtest on mobile: "the
ground still shows, our custom skybox is not visible at all, and it seems like it's daytime"). Stars wrap at the
edges, the faint violet haze is blurred on a 3 x 3 tiling, so the tile repeats without a seam."""
import os, random
from PIL import Image, ImageDraw, ImageFilter
N = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'images', 'phone_sky.jpg')
rnd = random.Random(7)

def wrapped_blur(im, r):
    big = Image.new(im.mode, (N * 3, N * 3))
    for i in range(3):
        for j in range(3):
            big.paste(im, (i * N, j * N))
    return big.filter(ImageFilter.GaussianBlur(r)).crop((N, N, 2 * N, 2 * N))

# haze: a few soft violet and teal clouds
haze = Image.new('RGB', (N, N), (0, 0, 0))
d = ImageDraw.Draw(haze)
for _ in range(14):
    x, y, r = rnd.uniform(0, N), rnd.uniform(0, N), rnd.uniform(80, 260)
    c = rnd.choice([(34, 10, 52), (22, 8, 40), (8, 22, 34)])
    for dx in (-N, 0, N):
        for dy in (-N, 0, N):
            d.ellipse((x + dx - r, y + dy - r, x + dx + r, y + dy + r), fill=c)
sky = wrapped_blur(haze, 90)
# stars: many faint, a few bright, a little colour; drawn wrapped
stars = Image.new('RGB', (N, N), (0, 0, 0))
d = ImageDraw.Draw(stars)
def star(x, y, r, c):
    for dx in (-N, 0, N):
        for dy in (-N, 0, N):
            d.ellipse((x + dx - r, y + dy - r, x + dx + r, y + dy + r), fill=c)
for _ in range(900):
    v = rnd.randint(70, 170)
    star(rnd.uniform(0, N), rnd.uniform(0, N), rnd.uniform(1.0, 1.8), (v, v, min(255, v + 20)))
for _ in range(90):
    t = rnd.choice([(255, 244, 220), (210, 230, 255), (255, 255, 255), (255, 214, 190)])
    star(rnd.uniform(0, N), rnd.uniform(0, N), rnd.uniform(2.2, 3.4), t)
glow = wrapped_blur(stars, 2.5)
out = Image.blend(sky, Image.new('RGB', (N, N)), 0)
px = [tuple(min(255, a + b + c) for a, b, c in zip(p, q, r)) for p, q, r in zip(sky.getdata(), stars.getdata(), glow.getdata())]
out.putdata(px)
out.save(OUT, quality=88)
print(OUT, os.path.getsize(OUT) // 1024, 'KB')
