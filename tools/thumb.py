"""The scene thumbnail (scene.json navmapThumbnail): the key art (tools/blender/keyart.py renders it) with the title.
Run: Blender -b --factory-startup --python tools/blender/keyart.py -- RAW.png; python3 tools/thumb.py RAW.png
"""
import sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

TITLE = 'HELIOVORA'


def main(raw, out='assets/scene/scene-thumb.png'):
    im = Image.open(raw).convert('RGB')
    W, H = im.size
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Futura.ttc', 150, index=4)
    d = ImageDraw.Draw(im)
    bb = d.textbbox((0, 0), TITLE, font=font)
    tw, th = bb[2] - bb[0], bb[3] - bb[1]
    x, y = (W - tw) // 2, H - th - 95
    # a dark band so it reads, a soft gold glow, then the title
    band = Image.new('L', (W, H), 0)
    ImageDraw.Draw(band).rectangle([0, y - 40, W, H], fill=150)
    im = Image.composite(Image.new('RGB', (W, H)), im, band.filter(ImageFilter.GaussianBlur(40)))
    glow = Image.new('RGB', (W, H))
    ImageDraw.Draw(glow).text((x, y - bb[1]), TITLE, font=font, fill=(255, 170, 40))
    im = ImageChops.add(im, glow.filter(ImageFilter.GaussianBlur(18)))
    ImageDraw.Draw(im).text((x, y - bb[1]), TITLE, font=font, fill=(255, 205, 90))
    im.save(out, optimize=True)
    print('wrote', out, im.size)


if __name__ == '__main__':
    main(*sys.argv[1:])
