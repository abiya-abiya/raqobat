"""Crop app screenshots for the deck and round their corners."""
from PIL import Image, ImageDraw

def rounded(im, r):
    im = im.convert("RGBA")
    big = Image.new("L", (im.size[0] * 3, im.size[1] * 3), 0)
    ImageDraw.Draw(big).rounded_rectangle([0, 0, big.size[0] - 1, big.size[1] - 1], r * 3, fill=255)
    im.putalpha(big.resize(im.size, Image.LANCZOS))
    return im

def crop(src, box, out, width, r):
    im = Image.open(f"shots/{src}.png").crop(box)
    h = round(im.size[1] * width / im.size[0])
    im = im.resize((width, h), Image.LANCZOS)
    rounded(im, r).save(f"img/{out}.png", optimize=True)
    print(out, im.size, round(im.size[0] / im.size[1], 3))

crop("landing", (1700, 330, 2830, 1475), "hero-card", 1100, 44)
crop("landing", (0, 0, 3200, 1800), "landing-full", 1600, 24)
crop("alert-c", (150, 250, 3050, 1772), "shot-alert", 1700, 26)
crop("board-full", (0, 0, 3200, 1800), "shot-board", 2000, 28)
crop("wall", (150, 240, 3050, 1800), "shot-wall", 1500, 24)
