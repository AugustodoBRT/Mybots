#!/usr/bin/env python3
"""The bot's mascot in every bot color: logo/mascote/<pose>.png (mint, transparent) -> mobile/assets/mascot/<color>-<pose>.webp.

Only the fur changes color (the green hues); cheeks, eyes and the laptop stay. Run after changing a pose: python3 scripts/build-mascot.py
"""
import colorsys, json, os, re, subprocess
import numpy as np
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'logo/mascote'), os.path.join(ROOT, 'mobile/assets/mascot')
ANDROID_OUT = os.path.join(ROOT, 'mobile/modules/mybots-native/android/src/main/assets/mascot')
POSES = ['parado', 'trabalhando', 'pensando', 'dormindo', 'acenando', 'comemorando']
mimo = open(os.path.join(ROOT, 'lib/mimo.mjs')).read()
COLORS = re.findall(r"\['(#[0-9A-Fa-f]{6})', '([^']+)'\]", mimo.split('FACE_COLORS =', 1)[1].split('\n', 1)[0])
SIZE = 384

def rgb_to_hsv(a):
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mx, mn = a.max(-1), a.min(-1); d = mx - mn
    h = np.zeros_like(mx)
    m = d > 1e-6
    rc = np.where(m, (mx - r) / np.where(m, d, 1), 0); gc = np.where(m, (mx - g) / np.where(m, d, 1), 0); bc = np.where(m, (mx - b) / np.where(m, d, 1), 0)
    h = np.where(r == mx, bc - gc, np.where(g == mx, 2 + rc - bc, 4 + gc - rc)); h = (h / 6) % 1
    s = np.where(mx > 0, d / np.where(mx > 0, mx, 1), 0)
    return h, s, mx

def hsv_to_rgb(h, s, v):
    i = np.floor(h * 6).astype(int) % 6; f = h * 6 - np.floor(h * 6)
    p, q, t = v * (1 - s), v * (1 - s * f), v * (1 - s * (1 - f))
    choices = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]
    out = np.zeros(h.shape + (3,))
    for k, (r, g, b) in enumerate(choices):
        sel = i == k; out[sel] = np.stack([r[sel], g[sel], b[sel]], -1)
    return out

def recolor(img, hex_, reference=None):
    """`reference` gives the fur's own tone when the picture is only a piece of the mascot."""
    a = np.asarray(img).astype(np.float64) / 255; rgb, alpha = a[..., :3], a[..., 3]
    h, s, v = rgb_to_hsv(rgb)
    fur = (h > 100 / 360) & (h < 200 / 360) & (s > 0.12)
    base = np.asarray(reference or img).astype(np.float64) / 255; bh, bs, bv = rgb_to_hsv(base[..., :3]); own = (bh > 100 / 360) & (bh < 200 / 360) & (bs > 0.12) & (base[..., 3] > 0.9)
    base_h, base_s, base_v = np.median(bh[own]), np.median(bs[own]), np.median(bv[own])
    th, ts, tv = colorsys.rgb_to_hsv(*(int(hex_[i:i + 2], 16) / 255 for i in (1, 3, 5)))
    nh = np.where(fur, (h - base_h + th) % 1, h)
    ns = np.where(fur, np.clip(s * ts / base_s, 0, 1), s)
    nv = np.where(fur, np.clip(v * tv / base_v, 0, 1), v)
    out = hsv_to_rgb(nh, ns, nv)
    # The edge of a cheek is pink over fur: only the fur under it changes color (recoloring the mix left a green halo).
    pink = np.array([232, 146, 142]) / 255; mint = np.array(colorsys.hsv_to_rgb(base_h, base_s, base_v)); axis = pink - mint
    mix = np.clip(((rgb - mint) @ axis) / (axis @ axis), 0, 1); red = np.clip((rgb[..., 0] - rgb[..., 2]) / 0.25 + 0.55, 0, 1)
    dark = v < 0.35
    near = np.asarray(Image.fromarray(((~fur & ~dark & (rgb[..., 0] > rgb[..., 2] + 0.02) & (rgb[..., 0] > rgb[..., 1])) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(31))) > 0
    target = np.array(colorsys.hsv_to_rgb(th, ts, tv)); shade = (v / base_v)[..., None]
    cheek = (mix[..., None] * pink + (1 - mix[..., None]) * target) * np.clip(shade, 0.6, 1.15)
    use = (near & ~dark & (alpha > 0.5) & (mix > 0.04))[..., None]
    out = np.where(use, np.clip(cheek, 0, 1), out)
    return Image.fromarray((np.dstack([out, alpha]) * 255).round().astype(np.uint8), 'RGBA')

def main():
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(ANDROID_OUT, exist_ok=True)
    names = {}
    for hex_, name in COLORS:
        key = hex_[1:].lower(); names[key] = name
        for pose in POSES:
            img = Image.open(os.path.join(SRC, pose + '.png')).convert('RGBA')
            img = (img if key == '34c9a8' else recolor(img, hex_)).resize((SIZE, SIZE), Image.LANCZOS)
            filename = f'{key}-{pose}.webp'
            img.save(os.path.join(OUT, filename), 'WEBP', quality=86, method=6)
            img.save(os.path.join(ANDROID_OUT, filename), 'WEBP', quality=86, method=6)
    # Where the head is in each pose (center x, center y, radius, as fractions of the picture), for round avatars that show only the head.
    def head(pose):
        a = np.asarray(Image.open(os.path.join(SRC, pose + '.png')).getchannel('A')) > 128
        rows = np.where(a.any(1))[0]; top, bottom = rows[0], rows[-1]
        widths = [(y, np.where(a[y])[0]) for y in range(top, top + int((bottom - top) * 0.32))]
        y, xs = max(widths, key=lambda item: item[1][-1] - item[1][0])
        r = (xs[-1] - xs[0]) / 2
        return round((xs[0] + xs[-1]) / 2 / a.shape[1], 3), round((top + r) / a.shape[0], 3), round(r / a.shape[1], 3)
    # The require() table the app reads (Metro needs static paths).
    lines = ['// Made by scripts/build-mascot.py: do not edit.', 'export const HEAD = ' + json.dumps({p: head(p) for p in POSES}) + ';', 'export const MASCOT = {']
    for key in names:
        lines.append(f"  '{key}': {{ " + ', '.join(f"{p}: require('./{key}-{p}.webp')" for p in POSES) + ' },')
    lines.append('};')
    open(os.path.join(OUT, 'index.js'), 'w').write('\n'.join(lines) + '\n')
    print(len(names) * len(POSES), 'imagens')

if __name__ == '__main__':
    main()
