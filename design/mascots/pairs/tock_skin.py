"""The print on Tock's poncho, drawn flat."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont
import numpy as np

def draw(path, W=2048, H=1024):
    im = Image.new("RGB", (W, H), "#2F2479"); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, 150], fill="#241B60")
    for x in range(0, W, 8): d.line([(x, 0), (x, H)], fill=(43, 33, 112), width=2)          # weave
    for y in range(0, H, 8): d.line([(0, y), (W, y)], fill=(52, 41, 132), width=2)
    d.rectangle([0, H - 210, W, H - 190], fill="#FF3DA8"); d.rectangle([0, H - 172, W, H - 166], fill="#79E4FF")
    try: f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 48)
    except OSError: f = ImageFont.load_default(48)
    d.text((664, 645), "GUILD\u00b7RUN 07", font=f, fill="#A08CFF")
    for i in range(7): d.polygon([(674 + i * 40, 560), (696 + i * 40, 560), (676 + i * 40, 606), (654 + i * 40, 606)], fill="#E9B24F")
    im.save(path)
