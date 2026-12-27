#!/usr/bin/env python3
"""Check the observation metadata, hashes and sampled relative registration.

Offline check of the shipped assets. Requires Pillow, NumPy and SciPy.
Reference windows in satellite.json are pixel coordinates, not map coordinates.
This is a consistency check at selected landmarks, not georeferencing.
"""
from datetime import date
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "data/reading/explore/satellite.json").read_text())
OBS = {row["path"]: row for row in json.loads((ROOT / "data/reading/earth-observations.json").read_text())}


def image_values(frame, size):
    path = ROOT / "public" / frame["path"]
    assert sha256(path.read_bytes()).hexdigest() == frame["sha256"], path
    original = OBS.get(frame["path"])
    if original:
        assert original["originalSha256"] == frame["originalSha256"]
        assert original["originalUrl"] == frame["originalUrl"]
        assert original["observedAt"] == frame["date"]
    else:
        assert frame["sha256"] == frame["originalSha256"]
        assert frame["originalUrl"].endswith("/" + path.name)
    with Image.open(path) as image:
        assert image.size == size
        gray = np.array(image)[..., :3] @ np.array([.299, .587, .114])
        # Remove smoothly varying brightness so a seasonal change in lighting
        # does not dominate the local texture score.
        return gray - gaussian_filter(gray, 2.5)


def peak(a, b, x, y):
    radius, search = 24, 6
    limit = radius + search
    ref = a[y-radius:y+radius, x-radius:x+radius]
    chip = b[y-limit:y+limit, x-limit:x+limit]
    assert chip.shape == (2*limit, 2*limit)
    windows = np.lib.stride_tricks.sliding_window_view(chip, ref.shape)
    ref = ref - ref.mean()
    score = np.einsum('ijkl,kl->ij', windows, ref) / (np.linalg.norm(ref) * windows.std(axis=(2, 3)) * 2 * radius)
    j, i = np.unravel_index(np.argmax(score), score.shape)
    assert score[j, i] > .2, (x, y, score[j, i])
    return int(i-search), int(j-search)


for site in DATA["sites"]:
    size = (site["width"], site["height"])
    dates = [date.fromisoformat(f["date"]) for f in site["frames"]]
    assert sorted(set(dates)) == dates and len(dates) >= 2
    assert len(site["checks"]) == 4
    ref = image_values(site["frames"][0], size)
    for frame in site["frames"][1:]:
        target = image_values(frame, size)
        offsets = [peak(ref, target, x, y) for x, y in site["checks"]]
        print(site["id"], dates[0], frame["date"], offsets)
        assert all(abs(dx) <= 1 and abs(dy) <= 1 for dx, dy in offsets)
