#!/usr/bin/env python3
"""Safe-zone check for a 1080×1920 Reel or still.

On-image text stays out of the top 14% and the bottom 20%, at least 6% in
from each side. Headlines sit inside the centre 3:4 crop. Nothing is cut off.

    python3 safe_zone_check.py path/to/file_safe.mp4
    python3 safe_zone_check.py still.png --bounds text_bounds.json

Writes verdict.json next to the file. Exit status is 0 on PASS and 1 on FAIL.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

W, H = 1080, 1920
TOP = 269            # first row after the top 14% (0.14 * 1920 = 268.8)
BOTTOM = 1536        # first row of the bottom 20%
SIDE = 65            # 6% of 1080 is 64.8
CROP_H = (W * 4) // 3
CROP_TOP = (H - CROP_H) // 2
CROP_BOT = CROP_TOP + CROP_H - 1
QUARTER = H // 4
WORD_PATTERNS = [
    (r'\bdemo\b', 'demo'),
    (r'\bfictional\b', 'fictional'),
    (r'\bfounding\b', 'founding'),
    (r'\bfirst\s+\d+', 'first N'),
    (r'hearth\s*&\s*crumb', 'Hearth & Crumb'),
    (r'\bhalvercroft\b', 'Halvercroft'),
    (r'paws parlour', 'Paws Parlour'),
    (r'\breviews?\b', 'review'),
    (r'\bratings?\b', 'rating'),
    (r'\burgency\b', 'urgency'),
    (r'\burgent\b', 'urgent'),
    (r'\bsale\b', 'sale'),
    (r'\bdiscounts?\b', 'discount'),
    (r'\bartificial intelligence\b', 'artificial intelligence'),
    (r'\bchatgpt\b', 'ChatGPT'),
    (r'\bai\b', 'AI'),
    (r'human-made', 'human-made'),
    (r'\bno ai\b', 'no AI'),
    (r'taxday20', 'TAXDAY20'),
    (r'save £', 'save £'),
    (r'hmrc-approved', 'HMRC-approved'),
    (r'hmrc approved', 'HMRC approved'),
    (r'everything you need', 'everything you need'),
    (r'file for you', 'file for you'),
    (r'avoid penalties', 'avoid penalties'),
    (r'free hosting', 'free hosting'),
    (r'live in 24 hours', 'live in 24 hours'),
    (r'more customers', 'more customers'),
    (r'\bone-off\b', 'one-off'),
]


def _ink(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    white = (r > 186) & (g > 186) & (b > 186)
    mint = (
        (np.abs(r - 156) < 48) & (np.abs(g - 196) < 48) & (np.abs(b - 184) < 48)
        & ((r + g + b) > 420)
    )
    # Phone chrome and near-black type. The teal ground is lighter than this.
    dark = (r < 28) & (g < 28) & (b < 28)
    return white | mint | dark


def _forbidden(h: int, w: int) -> np.ndarray:
    mask = np.zeros((h, w), dtype=bool)
    mask[:TOP, :] = True
    mask[BOTTOM:, :] = True
    mask[:, :SIDE] = True
    mask[:, w - SIDE:] = True
    return mask


def _empty_rows(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    ground = (
        (np.abs(r - 0) <= 18) & (np.abs(g - 0x29) <= 18) & (np.abs(b - 0x2D) <= 18)
    )
    ellipse = (
        (np.abs(r - 1) <= 18) & (np.abs(g - 0x3A) <= 18) & (np.abs(b - 0x40) <= 18)
    )
    return ((ground | ellipse).mean(axis=1) > 0.985)


def longest_run(flags: np.ndarray) -> int:
    best = current = 0
    for flag in flags:
        if flag:
            current += 1
            best = max(best, current)
        else:
            current = 0
    return int(best)


def _ground_fraction(arr: np.ndarray) -> float:
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    ground = (
        (np.abs(r - 0) <= 18) & (np.abs(g - 0x29) <= 18) & (np.abs(b - 0x2D) <= 18)
    )
    ellipse = (
        (np.abs(r - 1) <= 18) & (np.abs(g - 0x3A) <= 18) & (np.abs(b - 0x40) <= 18)
    )
    return float((ground | ellipse).mean())


def check_image(path: Path) -> dict:
    im = Image.open(path).convert('RGB')
    if im.size != (W, H):
        return {
            'frame': path.name,
            'ok': False,
            'reason': f'size {im.size[0]}x{im.size[1]}',
            'offending_pixels': None,
            'max_vertical_empty_band_px': None,
            'transition': False,
        }
    arr = np.asarray(im)
    offenders = int((_ink(arr) & _forbidden(H, W)).sum())
    empty = longest_run(_empty_rows(arr))
    # Fades dip through the teal ground for a third of a second. Those frames
    # are not held scenes, so the fill rule is judged on frames that still show the card.
    transition = _ground_fraction(arr) > 0.72
    return {
        'frame': path.name,
        'ok': offenders <= 40 and (transition or empty <= QUARTER),
        'offending_pixels': offenders,
        'max_vertical_empty_band_px': empty,
        'transition': transition,
    }


def frames_of(path: Path, work: Path) -> list[Path]:
    if path.suffix.lower() in {'.png', '.jpg', '.jpeg', '.webp'}:
        return [path]
    work.mkdir(parents=True, exist_ok=True)
    raw = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=nw=1:nk=1', str(path),
    ], text=True).strip()
    duration = float(raw)
    paths = []
    for i in range(12):
        timestamp = (i + 0.35) * duration / 12
        dest = work / f'check_{i+1:02d}.png'
        subprocess.run([
            'ffmpeg', '-v', 'error', '-y', '-ss', f'{timestamp:.3f}',
            '-i', str(path), '-frames:v', '1', str(dest),
        ], check=True)
        paths.append(dest)
    return paths


def headline_name(name: str) -> bool:
    return name.startswith((
        'poster_', 'end_name', 'hook_', 'phone_title', 'card_label_', 'end_cta', 'end_price_',
    ))


def check_bounds(path: Path) -> dict:
    data = json.loads(path.read_text())
    problems = []
    small = []
    for el in data.get('elements', []):
        name = el.get('name', '')
        x0, x1 = el.get('x_left'), el.get('x_right')
        y0, y1 = el.get('y_top'), el.get('y_bottom')
        if None in (x0, x1, y0, y1):
            continue
        if x0 < 0 or y0 < 0 or x1 >= W or y1 >= H:
            problems.append(f'{name} is cut off at the frame edge')
        if x0 < SIDE or x1 > W - 1 - SIDE or y0 < TOP or y1 >= BOTTOM:
            problems.append(f'{name} leaves the safe zone ({x0},{y0})-({x1},{y1})')
        size = el.get('size') or 0
        if size and size < 42 and not str(name).startswith('end_url'):
            small.append(f'{name} is {size}px')
        if headline_name(name) and (y0 < CROP_TOP or y1 > CROP_BOT or x0 < SIDE or x1 > W - 1 - SIDE):
            problems.append(f'headline {name} is outside the centre 3:4 crop')
    return {
        'bounds': str(path),
        'ok': not problems and not small,
        'problems': problems,
        'under_42px': small,
    }


def scan_words(spec_path: Path) -> dict:
    spec = json.loads(spec_path.read_text())
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import build_reel
    strings = build_reel.on_screen_strings(spec)
    captions = spec.get('captions') or {}
    blob = '\n'.join(strings + list(captions.values()))
    hits = []
    for pattern, label in WORD_PATTERNS:
        if re.search(pattern, blob, flags=re.IGNORECASE):
            hits.append(label)
    return {
        'spec': spec_path.name,
        'on_screen': strings,
        'hits': hits,
        'verdict': 'PASS' if not hits else 'FAIL',
    }


def main(argv: list[str]) -> int:
    parser = argparse.ArgumentParser(description='Check a Reel against the safe zone.')
    parser.add_argument('file', type=Path)
    parser.add_argument('--bounds', type=Path)
    parser.add_argument('--words', type=Path, help='Spec JSON to scan for banned wording')
    parser.add_argument('--verdict', type=Path, help='Where to write verdict.json')
    args = parser.parse_args(argv)
    source = args.file.resolve()
    verdict_path = args.verdict or (source.parent / 'verdict.json')
    with tempfile.TemporaryDirectory(prefix='safezone-') as tmp:
        paths = frames_of(source, Path(tmp))
        frame_reports = [check_image(path) for path in paths]
    offending = max((r['offending_pixels'] or 0) for r in frame_reports)
    held = [r for r in frame_reports if not r.get('transition')]
    empty = max((r['max_vertical_empty_band_px'] or 0) for r in (held or frame_reports))
    zone_clear = offending <= 40
    band_ok = empty <= QUARTER and bool(held)
    size_ok = all(r.get('reason') is None for r in frame_reports)
    bounds_path = args.bounds
    if bounds_path is None:
        sibling = source.parent / 'text_bounds.json'
        if sibling.is_file():
            bounds_path = sibling
    bounds_report = check_bounds(bounds_path) if bounds_path and bounds_path.is_file() else None
    rules = {
        'top_14_clear': zone_clear,
        'bottom_20_clear': zone_clear,
        'side_margin_6': zone_clear,
        'headline_in_centre_3_4': bounds_report['ok'] if bounds_report else False,
        'nothing_cut_off': (bounds_report['ok'] if bounds_report else False) and size_ok,
        'frame_1080x1920': size_ok,
        'empty_band_under_quarter': band_ok,
    }
    if bounds_report is None:
        rules['headline_in_centre_3_4'] = False
        rules['nothing_cut_off'] = False
    passed = all(rules.values())
    verdict = {
        'file': str(source),
        'verdict': 'PASS' if passed else 'FAIL',
        'width': W,
        'height': H,
        'frames_checked': len(frame_reports),
        'rules': rules,
        'offending_pixels_max': offending,
        'max_vertical_empty_band_px': empty,
        'quarter_px': QUARTER,
        'safe_zone': {
            'top_px': TOP,
            'bottom_starts_px': BOTTOM,
            'side_px': SIDE,
            'centre_3_4': [CROP_TOP, CROP_BOT],
        },
        'frames': frame_reports,
        'bounds': bounds_report,
        'notes': [
            'Top 14% is y 0–268. Bottom 20% is y 1536–1919. Side margin is 65px.',
            'An empty vertical band wider than 480px fails the phone-size fill rule.',
            'Up to 40 stray ink pixels are allowed for H.264 ringing on the mp4.',
        ],
    }
    verdict_path.write_text(json.dumps(verdict, indent=2) + '\n')
    print(f'{verdict["verdict"]} {source.name} -> {verdict_path}')
    if args.words:
        report = scan_words(args.words)
        words_path = source.parent / 'word_scan.json'
        words_path.write_text(json.dumps(report, indent=2) + '\n')
        print(f'{report["verdict"]} word scan -> {words_path} hits={report["hits"]}')
        if report['hits']:
            return 1
    return 0 if passed else 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
