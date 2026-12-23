#!/usr/bin/env python3
"""The mascot in movable pieces, cut from the same approved pictures (logo/mascote/*.png), in every bot color:
mobile/assets/mascot/rig/<color>-<piece>.webp plus index.js with where each piece goes. mobile/MascotRig.js moves them.

The face is taken out of the head (eyes, mouth and cheeks are drawn by the app, so they can blink, look and talk).
Run after changing a pose: python3 scripts/build-mascot-rig.py
"""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT = os.path.join(ROOT, 'logo/mascote'), os.path.join(ROOT, 'mobile/assets/mascot/rig')
N = 512
Y, X = np.mgrid[0:N, 0:N].astype(np.float64)

def load(pose): return np.asarray(Image.open(os.path.join(SRC, pose + '.png')).convert('RGBA')).astype(np.float64) / 255
def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-int(3 * r), int(3 * r) + 1) / r) ** 2); k /= k.sum(); p = len(k) // 2
    out = a.reshape(a.shape[0], a.shape[1], -1)
    for axis in (0, 1):
        pad = [(p, p) if i == axis else (0, 0) for i in range(3)]; ext = np.pad(out, pad, mode='edge')
        out = sum(w * np.take(ext, np.arange(i, i + N), axis=axis) for i, w in enumerate(k))
    return out.reshape(a.shape)
def smooth(e0, e1, v): t = np.clip((v - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def poly(points, feather=1.2):
    im = Image.new('L', (N * 4, N * 4)); ImageDraw.Draw(im).polygon([(x * 4, y * 4) for x, y in points], fill=255)
    return blur(np.asarray(im.resize((N, N), Image.LANCZOS)).astype(np.float64) / 255, feather)
def fill(values, known):
    """Colors for the unknown pixels, spread smoothly from the known ones (push-pull pyramid, then relaxed)."""
    levels = [(values * known[..., None], known.astype(np.float64))]
    while levels[-1][1].shape[0] > 2:
        v, w = levels[-1]; h = v.shape[0] // 2
        v2 = v.reshape(h, 2, h, 2, -1).sum((1, 3)); w2 = w.reshape(h, 2, h, 2).sum((1, 3)); s = np.where(w2 > 0, np.minimum(1, w2) / np.maximum(w2, 1e-9), 0)
        levels.append((v2 * s[..., None], np.minimum(1, w2)))
    out = levels[-1][0] / np.maximum(levels[-1][1], 1e-9)[..., None]
    for v, w in reversed(levels[:-1]): out = v + (1 - w)[..., None] * out.repeat(2, 0).repeat(2, 1)
    hole = known < 0.5
    for _ in range(400):
        mean = (np.roll(out, 1, 0) + np.roll(out, -1, 0) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 4
        out[hole] = mean[hole]
    return out

def clone(rgb, hole, dx, dy):
    """Hide a drawn detail with fur copied from (dx, dy) away, its tone matched to the edge of the hole."""
    source = np.roll(np.roll(rgb, -dy, 0), -dx, 1); known = hole < 0.02
    tone = fill(rgb - source, known.astype(np.float64)); m = hole[..., None]
    return rgb * (1 - m) + (source + tone) * m
def circle(cx, cy, rx, ry, feather): return 1 - smooth(1 - feather, 1 + feather, np.hypot((X - cx) / rx, (Y - cy) / ry))

def head():
    a = load('parado'); rgb, alpha = a[..., :3].copy(), a[..., 3]
    # Cheeks: keep the fur's grain and take the pink out (the app draws them, so they keep their pink in every color).
    for cx in (171, 345):
        hole = circle(cx, 212, 36, 36, 0.12); lum = rgb.mean(-1); grain = lum - blur(lum, 5)
        flat = fill(blur(rgb, 2), (hole < 0.02).astype(np.float64)); m = hole[..., None]
        rgb = rgb * (1 - m) + (flat + grain[..., None]) * m
    for cx in (203, 313): rgb = clone(rgb, circle(cx, 186, 25, 25, 0.15), 0, -56)
    rgb = clone(rgb, circle(258, 208, 27, 14, 0.12), 0, 30)
    chin = 302 - 7 * ((X - 256) / 84) ** 2
    return rgb, alpha * (1 - smooth(-1.2, 1.2, Y - chin))

def torso():
    a = load('comemorando'); b = load('parado'); alpha = a[..., 3]
    # Arms up leaves the sides of the body clean from the armpits down; above them the shoulders are rounded by hand.
    left = np.interp(Y, [286, 300, 318, 338, 350, 356, 357], [196, 181, 173, 170, 167, 166, 0]); right = np.interp(Y, [286, 300, 318, 338, 350, 356, 357], [316, 331, 339, 342, 345, 347, 512])
    keep = smooth(-1.5, 1.5, X - left) * (1 - smooth(-1.5, 1.5, X - right))
    chin = 306
    rgb = fill(a[..., :3], ((Y > chin) & (alpha > 0.6) & (keep > 0.6)).astype(np.float64))
    inside = np.where(Y < chin, 1.0, alpha) * keep * smooth(284, 288, Y)
    return rgb, inside

def arm(side):
    a = load('parado'); alpha = a[..., 3]
    right = [(338, 293), (352, 298), (380, 320), (405, 350), (405, 412), (350, 412), (345, 392), (343, 374), (338, 352), (330, 332), (323, 314), (321, 301)]
    points = right if side == 'right' else [(512 - x, y) for x, y in right]
    mask = poly(points, 1.6) * alpha
    # The shoulder end melts into the body when the arm goes up.
    along = ((X - 330) if side == 'right' else (182 - X)) * 0.5 + (Y - 298) * 0.866
    mask = mask * smooth(-6, 4, along)
    # ... and is round, so it never shows a corner: the arm is a capsule from the shoulder to the hand.
    sx, hx = (344, 374) if side == 'right' else (168, 138); sy, hy = 317, 380
    t = np.clip(((X - sx) * (hx - sx) + (Y - sy) * (hy - sy)) / ((hx - sx) ** 2 + (hy - sy) ** 2), 0, 1)
    away = np.hypot(X - sx - t * (hx - sx), Y - sy - t * (hy - sy)) - (20 + 16 * t)
    mask = mask * (1 - smooth(-3, 1.5, away))
    rgb = fill(a[..., :3], (alpha > 0.6).astype(np.float64))
    return rgb, mask

def sitting(pose, chin, hands=()):
    a = load(pose); alpha = a[..., 3]
    below = Y > chin
    rgb = fill(a[..., :3], (below & (alpha > 0.6)).astype(np.float64))
    # A little neck goes up behind the head, so a gap never opens when it moves.
    cx = 235 if pose == 'trabalhando' else 268
    neck = circle(cx, float(chin[0, cx]) + 6, 62, 34, 0.06) * (Y <= chin + 2) * (np.abs(X - cx) < 60)
    mask = np.maximum(alpha * smooth(-1, 1, Y - chin), neck)
    pieces = []
    for points in hands:
        m = poly(points, 1.0) * alpha
        pieces.append((a[..., :3].copy(), m))
        rgb = fill(rgb, (m < 0.02).astype(np.float64))
    return (rgb, mask), pieces

def build():
    chin_work = 317 - 10 * ((X - 235) / 78) ** 2
    chin_sleep = 324 - 0.10 * (X - 262) - 7 * ((X - 262) / 88) ** 2
    work, hands = sitting('trabalhando', chin_work, [
        [(150, 352), (172, 344), (205, 342), (240, 356), (262, 378), (257, 391), (247, 395), (236, 398), (222, 397), (200, 398), (170, 398), (146, 388), (138, 370)],
        [(276, 356), (287, 346), (303, 341), (317, 343), (311, 360), (301, 384), (292, 387), (279, 386), (271, 377)]])
    sleep, _ = sitting('dormindo', chin_sleep)
    return {'head': head(), 'body': torso(), 'armL': arm('left'), 'armR': arm('right'), 'work': work, 'handL': hands[0], 'handR': hands[1], 'sleep': sleep}

if __name__ == '__main__':
    spec = importlib.util.spec_from_file_location('mascot', os.path.join(ROOT, 'scripts/build-mascot.py')); mascot = importlib.util.module_from_spec(spec); spec.loader.exec_module(mascot)
    pieces = build(); os.makedirs(OUT, exist_ok=True); boxes = {}; tones = {}
    reference = Image.open(os.path.join(SRC, 'parado.png')).convert('RGBA')
    for name, (rgb, alpha) in pieces.items():
        ys, xs = np.where(alpha > 0.01); boxes[name] = [int(xs.min()) - 2, int(ys.min()) - 2, int(xs.max()) + 3, int(ys.max()) + 3]
        boxes[name] = [max(0, boxes[name][0]), max(0, boxes[name][1]), min(N, boxes[name][2]), min(N, boxes[name][3])]
    keys = []
    for hex_, _ in mascot.COLORS[:int(sys.argv[1]) if len(sys.argv) > 1 else None]:
        key = hex_[1:].lower(); keys.append(key)
        for name, (rgb, alpha) in pieces.items():
            img = Image.fromarray((np.dstack([np.clip(rgb, 0, 1), np.clip(alpha, 0, 1)]) * 255).round().astype(np.uint8), 'RGBA')
            if key != '34c9a8': img = mascot.recolor(img, hex_, reference)
            if name == 'head': tones[key] = '#%02x%02x%02x' % tuple(np.asarray(img)[150:170, 240:270, :3].reshape(-1, 3).mean(0).round().astype(int))
            img.crop(boxes[name]).save(os.path.join(OUT, f'{key}-{name}.webp'), 'WEBP', quality=86, method=6)
    lines = ['// Made by scripts/build-mascot-rig.py: do not edit.', '// Each piece: left, top, right, bottom in a 512 × 512 picture.',
             'export const BOX = ' + json.dumps(boxes) + ';', 'export const FUR = ' + json.dumps(tones) + ';', 'export const RIG = {']
    lines += [f"  '{key}': {{ " + ', '.join(f"{n}: require('./{key}-{n}.webp')" for n in pieces) + ' },' for key in keys] + ['};']
    open(os.path.join(OUT, 'index.js'), 'w').write('\n'.join(lines) + '\n')
    print(len(keys) * len(pieces), 'peças')
