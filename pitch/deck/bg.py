"""Night-sky slide backgrounds in the Market Pulse palette (cobalt, turquoise, saffron).

Each background: deep night gradient, soft colour glows, a faint khatam (8-point star)
lattice, a star dust layer, optional perspective grid floor, grain and vignette.
"""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

W, H = 2667, 1500
rng = np.random.default_rng(7)

def hex2rgb(h):
    h = h.lstrip("#"); return np.array([int(h[i:i+2], 16) for i in (0, 2, 4)], dtype=np.float32)

NIGHT_TOP, NIGHT_BOT = hex2rgb("#060d22"), hex2rgb("#0b1836")
COBALT, COBALT2 = hex2rgb("#2a52b0"), hex2rgb("#1f3f8f")
TURQ, TURQ2 = hex2rgb("#22b8ad"), hex2rgb("#0b7f7a")
SAFFRON = hex2rgb("#ffd86b")
EMBER = hex2rgb("#c8352f")

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def base():
    t = (yy / H) * 0.8 + (xx / W) * 0.2
    return NIGHT_TOP[None, None, :] * (1 - t[..., None]) + NIGHT_BOT[None, None, :] * t[..., None]

def glow(img, cx, cy, r, color, s):
    d2 = ((xx - cx * W) ** 2 + (yy - cy * H) ** 2) / (r * W) ** 2
    a = np.exp(-d2 * 2.2) * s
    return img + (color[None, None, :] - img) * a[..., None] * 0.0 + color[None, None, :] * a[..., None]

def star_poly(cx, cy, R, r):
    pts = []
    for i in range(16):
        ang = math.radians(-90 + i * 22.5)
        d = R if i % 2 == 0 else r
        pts.append((cx + d * math.cos(ang), cy + d * math.sin(ang)))
    return pts

def lattice(alpha_max, step=118):
    lay = Image.new("L", (W * 2, H * 2), 0)
    d = ImageDraw.Draw(lay)
    s2 = step * 2
    for j in range(-1, H * 2 // s2 + 2):
        for i in range(-1, W * 2 // s2 + 2):
            cx, cy = i * s2 + (s2 // 2 if j % 2 else 0), j * s2
            pts = star_poly(cx, cy, s2 * 0.36, s2 * 0.27)
            d.line(pts + [pts[0]], fill=255, width=3)
            d.ellipse([cx - s2 * 0.09, cy - s2 * 0.09, cx + s2 * 0.09, cy + s2 * 0.09], outline=255, width=2)
    lay = lay.resize((W, H), Image.LANCZOS)
    return np.asarray(lay, dtype=np.float32) / 255.0 * alpha_max

def floor(alpha_max, horizon=0.66):
    lay = Image.new("L", (W * 2, H * 2), 0)
    d = ImageDraw.Draw(lay)
    hy = horizon * H * 2
    vx = W  # vanishing point x (center, in 2x coords)
    for k in range(-26, 27):
        xb = vx + k * 260
        d.line([(vx + k * 18, hy), (xb, H * 2 + 40)], fill=255, width=3)
    y = hy
    gap = 10.0
    while y < H * 2 + 40:
        d.line([(0, y), (W * 2, y)], fill=255, width=3)
        gap *= 1.32
        y += gap
    lay = lay.resize((W, H), Image.LANCZOS)
    a = np.asarray(lay, dtype=np.float32) / 255.0
    fade = np.clip((yy - horizon * H) / ((1 - horizon) * H), 0, 1) ** 0.9
    side = 1 - np.clip(np.abs(xx - W / 2) / (W * 0.62), 0, 1) ** 2
    return a * fade * side * alpha_max

def stars(n, seed):
    r = random.Random(seed)
    lay = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(lay)
    for _ in range(n):
        x, y = r.uniform(0, W), r.uniform(0, H * 0.75)
        rad = r.choice([0.8, 0.8, 1.0, 1.2, 1.6, 2.2])
        v = int(r.uniform(40, 170))
        d.ellipse([x - rad, y - rad, x + rad, y + rad], fill=v)
    lay = lay.filter(ImageFilter.GaussianBlur(0.6))
    return np.asarray(lay, dtype=np.float32) / 255.0

def finish(img, name, lat=0.05, lat_mask=None, flo=0.0, nstars=220, seed=1):
    if lat:
        L = lattice(lat)
        m = lat_mask if lat_mask is not None else 1.0
        img = img + np.array([150, 185, 255], np.float32)[None, None, :] * (L * m)[..., None]
    if flo:
        F = floor(flo)
        img = img + TURQ[None, None, :] * F[..., None] * 1.1
    S = stars(nstars, seed)
    img = img + 255 * S[..., None] * 0.55
    # vignette
    d = np.sqrt(((xx - W / 2) / (W * 0.62)) ** 2 + ((yy - H / 2) / (H * 0.75)) ** 2)
    img = img * (1 - 0.38 * np.clip(d - 0.35, 0, 1) ** 1.4)[..., None]
    # grain
    img = img + rng.normal(0, 3.2, (H, W, 1)).astype(np.float32)
    out = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")
    out.save(f"img/{name}.jpg", quality=86, subsampling=0)
    print("ok", name)

def radial_mask(cx, cy, r, inv=False):
    d = np.sqrt((xx - cx * W) ** 2 + (yy - cy * H) ** 2) / (r * W)
    m = np.clip(d, 0, 1) if inv else 1 - np.clip(d, 0, 1)
    return m

# 1 cover: strong glows, lattice, perspective floor
img = base()
img = glow(img, 0.10, 0.05, 0.55, COBALT, 0.55)
img = glow(img, 0.80, 0.30, 0.40, COBALT2, 0.35)
img = glow(img, 0.92, 0.95, 0.45, TURQ2, 0.55)
img = glow(img, 0.72, 0.52, 0.16, SAFFRON, 0.07)
finish(img, "bg1", lat=0.07, lat_mask=radial_mask(0.25, 0.2, 0.9) * 0.9 + 0.1, flo=0.20, seed=11)

# 2 problem: ember glow behind the chart, cobalt corner
img = base()
img = glow(img, 0.05, 0.02, 0.45, COBALT, 0.42)
img = glow(img, 0.38, 0.62, 0.42, EMBER, 0.22)
img = glow(img, 0.95, 0.95, 0.35, TURQ2, 0.30)
finish(img, "bg2", lat=0.04, lat_mask=radial_mask(0.9, 0.1, 0.8), seed=12)

# 3 scale: saffron glow under the waffle, cobalt top right
img = base()
img = glow(img, 0.95, 0.05, 0.50, COBALT, 0.45)
img = glow(img, 0.22, 0.62, 0.32, SAFFRON, 0.08)
img = glow(img, 0.08, 1.00, 0.40, TURQ2, 0.35)
finish(img, "bg3", lat=0.045, lat_mask=radial_mask(0.05, 0.1, 0.7), seed=13)

# 4 solution: turquoise band through the middle, floor
img = base()
img = glow(img, 0.50, 0.55, 0.55, TURQ2, 0.30)
img = glow(img, 0.05, 0.05, 0.45, COBALT, 0.45)
img = glow(img, 0.98, 0.10, 0.30, COBALT2, 0.30)
finish(img, "bg4", lat=0.04, lat_mask=radial_mask(0.95, 0.9, 0.7), flo=0.10, seed=14)

# 5 product: cobalt halo behind the screens
img = base()
img = glow(img, 0.62, 0.55, 0.55, COBALT, 0.40)
img = glow(img, 0.02, 0.98, 0.35, TURQ2, 0.35)
img = glow(img, 0.98, 0.02, 0.25, TURQ, 0.15)
finish(img, "bg5", lat=0.035, lat_mask=radial_mask(0.05, 0.08, 0.6), seed=15)

# 6 results: twin glows (left cobalt, right turquoise)
img = base()
img = glow(img, 0.20, 0.55, 0.42, COBALT, 0.40)
img = glow(img, 0.82, 0.55, 0.42, TURQ2, 0.32)
finish(img, "bg6", lat=0.04, lat_mask=radial_mask(0.5, 0.0, 0.6), seed=16)

# 7 business: saffron hint top-right, cobalt left
img = base()
img = glow(img, 0.05, 0.40, 0.45, COBALT, 0.42)
img = glow(img, 0.92, 0.08, 0.30, SAFFRON, 0.06)
img = glow(img, 0.75, 1.00, 0.45, TURQ2, 0.35)
finish(img, "bg7", lat=0.04, lat_mask=radial_mask(0.95, 0.5, 0.7), seed=17)

# 8 closing: like the cover, saffron centre glow, floor
img = base()
img = glow(img, 0.50, 0.10, 0.55, COBALT, 0.45)
img = glow(img, 0.15, 0.95, 0.40, TURQ2, 0.45)
img = glow(img, 0.88, 0.90, 0.40, TURQ2, 0.40)
img = glow(img, 0.80, 0.30, 0.20, SAFFRON, 0.07)
finish(img, "bg8", lat=0.06, lat_mask=radial_mask(0.5, 0.2, 0.8) * 0.85 + 0.15, flo=0.22, seed=18)
