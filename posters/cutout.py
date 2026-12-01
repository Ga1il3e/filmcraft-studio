#!/usr/bin/env python3
"""Turn a Google AI Studio render (subject on a plain white sweep) into a cut-out PNG.

The poster prompts always ask for a pure white seamless background, so the
background is the white region connected to the edges of the frame. Flood
filling from the border keeps white *inside* the subject (a lab coat, teeth,
a glass of water) opaque, which a plain threshold would eat.

  python3 posters/cutout.py in.png out.png [--thr 236] [--feather 1.2]
"""
import argparse
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, ImageFilter


def fade_bottom(im, frac=0.16):
    """A subject cropped by the frame ends in a hard horizontal line, which looks
    pasted on. If the alpha still runs along the bottom edge, fade it out."""
    a = np.asarray(im).copy()
    h, w = a.shape[:2]
    edge = a[h - 1, :, 3]
    if (edge > 40).mean() < 0.12:        # it already ends inside the frame
        return im
    n = max(8, int(h * frac))
    ramp = np.linspace(1.0, 0.0, n) ** 1.4
    a[h - n:, :, 3] = (a[h - n:, :, 3] * ramp[:, None]).astype(np.uint8)
    return Image.fromarray(a)


def cutout(src, dst=None, thr=236, feather=1.2, pad=6, fade=True):
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGBA")
    a = np.asarray(im)
    h, w = a.shape[:2]
    rgb = a[:, :, :3].astype(np.int16)
    # "white enough and not very colourful"
    light = rgb.min(axis=2) >= thr
    flat = (rgb.max(axis=2) - rgb.min(axis=2)) <= 16
    bg = light & flat

    seen = np.zeros((h, w), bool)
    q = deque()
    for x in range(w):
        for y in (0, h - 1):
            if bg[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if bg[y, x] and not seen[y, x]:
                seen[y, x] = True; q.append((y, x))
    while q:
        y, x = q.popleft()
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            ny, nx = y + dy, x + dx
            if 0 <= ny < h and 0 <= nx < w and bg[ny, nx] and not seen[ny, nx]:
                seen[ny, nx] = True; q.append((ny, nx))

    alpha = np.where(seen, 0, 255).astype(np.uint8)
    am = Image.fromarray(alpha)
    if feather:
        am = am.filter(ImageFilter.GaussianBlur(feather))
    out = a.copy()
    out[:, :, 3] = np.asarray(am)
    im2 = Image.fromarray(out)
    if fade:
        im2 = fade_bottom(im2)
    box = im2.split()[3].point(lambda v: 255 if v > 8 else 0).getbbox()
    if box:
        x0, y0, x1, y1 = box
        im2 = im2.crop((max(0, x0 - pad), max(0, y0 - pad), min(w, x1 + pad), min(h, y1 + pad)))
    kept = round(100 * (1 - seen.mean()), 1)
    if dst:
        Path(dst).parent.mkdir(parents=True, exist_ok=True)
        im2.save(dst)
    return im2, kept


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("dst")
    ap.add_argument("--thr", type=int, default=236); ap.add_argument("--feather", type=float, default=1.2)
    ap.add_argument("--no-fade", action="store_true", help="keep a hard bottom edge")
    a = ap.parse_args()
    im, kept = cutout(a.src, a.dst, a.thr, a.feather, fade=not a.no_fade)
    print(f"{a.dst}: {im.size[0]}x{im.size[1]}, {kept}% kept")
