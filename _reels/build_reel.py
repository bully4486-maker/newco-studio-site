#!/usr/bin/env python3
"""Music-only 1080x1920 Reel renderer.

Scenes and on-screen copy come from a JSON spec in `_reels/specs/`.
The frame (colours, type, logo, safe area, fade-through-teal, end card)
stays the house style from fbad03 Reel B / tpl_site99_phone_v1.

  python3 build_reel.py                 # render every spec to _reels/out/
  python3 build_reel.py --stills        # settled frames only (no video)
  python3 build_reel.py specs/one.json
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.request
from dataclasses import dataclass
from datetime import date
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
SPECS = HERE / 'specs'
OUT_DIR = HERE / 'out'
WORK = HERE / 'work'
LOGO = HERE / 'newco_studio_logo.png'
MUSIC = HERE / 'music' / 'city-loop.mp3'
FONT_DIR = HERE / 'fonts'
JK_FILE = FONT_DIR / 'PlusJakartaSans-Variable.ttf'
IN_FILE = FONT_DIR / 'Inter-Variable.ttf'

JK_URL = 'https://github.com/google/fonts/raw/main/ofl/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf'
IN_URL = 'https://github.com/google/fonts/raw/main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf'
MUSIC_URL = 'https://opengameart.org/sites/default/files/city-loop.mp3'
MUSIC_PAGE = 'https://opengameart.org/content/city-loop-0'

BG, PANEL, MINT, WHITE = '#00292D', '#02505A', '#9CC4B8', '#FFFFFF'
ELLIPSE = '#013A40'
PHONE_CHROME = '#0B1416'
PHONE_SCREEN = '#F6F8F7'
ROW_LINE = '#D5DEDB'
W, H = 1080, 1920
SAFE_TOP, SAFE_BOT = 269, 1248
# Ink may slide down POP_PX at the start of a scene, so rest positions
# stay this far above the bottom of the safe box.
POP_PX = 28
INK_BOT = SAFE_BOT - POP_PX
SIDE = 65
# v2 reels (Christmas 2026) raise this to 42. The end-card URL may be smaller.
MIN_TEXT_PX = 0
FPS = 30
POP_S = 0.25
FADE_OUT = 5
FADE_IN = 5

FILLS = {'white': WHITE, 'mint': MINT, 'bg': BG, 'panel': PANEL}

# Prices that may appear on screen, by template. End card always carries £99 and £19.
ALLOWED_PRICES = {
    'tpl_site99_phone_v1': {'99', '19'},
    'tpl_fix19_phone_v1': {'99', '19'},
    'tpl_freecheck_v1': {'99', '19'},
    'tpl_etsy_seller_fees_v1': {'99', '19', '9.59'},
    'tpl_counterbook_sa_v1': {'99', '19', '11.99'},
    'tpl_landlord_tracker_v1': {'99', '19', '10.79'},
    'tpl_maker_pricing_v1': {'99', '19', '7.19'},
    # Payhip books show their own price. They do not use the studio end card.
    'tpl_book_payhip_v1': {'4.99', '3.59'},
    # Christmas 2026. Service end card v2 also prints the £299 line.
    'tpl_site299_phone_v2': {'299', '99', '19'},
    'tpl_newyear99_phone_v1': {'299', '99', '19'},
    'tpl_book_bundle_v1': {'11.99'},
}

SERVICE_V2 = {'tpl_site299_phone_v2', 'tpl_newyear99_phone_v1'}
BOOK_V2 = {'tpl_book_bundle_v1'}

# Product price that must actually appear, in addition to the studio end card.
MUST_SHOW_PRICE = {
    'tpl_etsy_seller_fees_v1': '9.59',
    'tpl_counterbook_sa_v1': '11.99',
    'tpl_landlord_tracker_v1': '10.79',
    'tpl_maker_pricing_v1': '7.19',
}

BOOK_BANNED = [
    r'hmrc-approved', r'hmrc approved', r'everything you need', r'file for you',
    r'\bvat\b',
]

BANNED = [
    r'\bartificial intelligence\b', r'\bchatgpt\b', r'\bai\b',
    r'demo site', r'\bfictional\b', r'\bfounding\b', r'first 3 clients',
    r'\bclients?\b', r'\breviews?\b', r'\bratings?\b', r'\btestimonials?\b',
    r'\bhurry\b', r'\blimited time\b', r'last chance', r"don't miss", r'dont miss',
    r'\bact now\b', r'today only', r'\bspots\b', r'selling fast', r'\burgent\b',
    r'mtd-ready', r'\boxfordshire\b', r'50/50', r'50 / 50', r'\bhandmade\b',
]

_FONT_CACHE: dict = {}


def ensure_fonts() -> tuple[str, str]:
    FONT_DIR.mkdir(parents=True, exist_ok=True)
    pairs = (
        (JK_FILE, JK_URL, 'Plus Jakarta Sans'),
        (IN_FILE, IN_URL, 'Inter'),
    )
    for path, url, label in pairs:
        if path.exists() and path.stat().st_size > 1000:
            continue
        sys.stderr.write(f'Downloading {label} from Google Fonts\n')
        urllib.request.urlretrieve(url, path)
    return str(JK_FILE), str(IN_FILE)


def ensure_music() -> Path:
    MUSIC.parent.mkdir(parents=True, exist_ok=True)
    marker = MUSIC.with_suffix('.downloaded.txt')
    if not MUSIC.exists() or MUSIC.stat().st_size < 1000:
        sys.stderr.write(f'Downloading City Loop from {MUSIC_URL}\n')
        urllib.request.urlretrieve(MUSIC_URL, MUSIC)
        marker.write_text(date.today().isoformat() + '\n')
    if not marker.exists():
        marker.write_text(date.today().isoformat() + '\n')
    return MUSIC


def font(path: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    key = (path, size, weight)
    hit = _FONT_CACHE.get(key)
    if hit is not None:
        return hit
    f = ImageFont.truetype(path, size)
    try:
        if 'Inter' in path:
            f.set_variation_by_axes([14, weight])
        else:
            f.set_variation_by_axes([weight])
    except Exception:
        pass
    _FONT_CACHE[key] = f
    return f


def ease_out(t: float) -> float:
    t = 0.0 if t < 0 else 1.0 if t > 1 else t
    return 1.0 - (1.0 - t) ** 3


def fill_of(name: str) -> str:
    return FILLS.get(name, name)


def face(name: str, jk: str, inn: str) -> str:
    return inn if name == 'inter' else jk


@dataclass
class Layer:
    name: str
    im: Image.Image
    x: int
    y: int
    delay: float = 0.0
    is_text: bool = True
    y_ink_top: int = 0
    y_ink_bottom: int = 0
    x_ink_left: int = 0
    x_ink_right: int = 0
    size: int = 0


def _measure(text, fnt):
    dummy = ImageDraw.Draw(Image.new('RGBA', (1, 1)))
    b = dummy.textbbox((0, 0), text, font=fnt)
    return b, b[2] - b[0], b[3] - b[1]


def apply_safe_zone(spec) -> str:
    """v1 keeps the original y 269–1248 box. v2 is top 14% and bottom 20%."""
    global SAFE_TOP, SAFE_BOT, INK_BOT, SIDE, MIN_TEXT_PX
    mode = spec.get('safe_zone') or 'v1'
    if mode == 'v2':
        # 14% of 1920 is 268.8, so the first open row is 269.
        # Bottom 20% starts at 1536, so the last open row is 1535.
        SAFE_TOP = 269
        SAFE_BOT = 1535
        SIDE = 65
        INK_BOT = SAFE_BOT - POP_PX
        MIN_TEXT_PX = 42
    elif mode == 'v1':
        SAFE_TOP = 269
        SAFE_BOT = 1248
        SIDE = 65
        INK_BOT = SAFE_BOT - POP_PX
        MIN_TEXT_PX = 0
    else:
        raise SystemExit(f'unknown safe_zone {mode}')
    return mode


def make_text(name, text, x, y_top, size, fill, weight, path, delay, centre=False) -> Layer:
    if MIN_TEXT_PX and size < MIN_TEXT_PX and not str(name).startswith('end_url'):
        raise SystemExit(f'{name!r} is {size}px, minimum {MIN_TEXT_PX}: {text!r}')
    fnt = font(path, size, weight)
    b, tw, th = _measure(text, fnt)
    if centre:
        x = (W - tw) // 2
    im = Image.new('RGBA', (max(tw, 1), max(th, 1)), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((-b[0], -b[1]), text, font=fnt, fill=fill)
    y_bot = y_top + th - 1
    if tw > (W - 2 * SIDE):
        raise SystemExit(f'{name!r} is {tw}px wide, max {W - 2 * SIDE}: {text!r}')
    if y_top < SAFE_TOP or y_bot > INK_BOT:
        raise SystemExit(f'{name!r} y {y_top}–{y_bot} outside {SAFE_TOP}–{INK_BOT}: {text!r}')
    if x < SIDE or x + tw - 1 > W - 1 - SIDE:
        raise SystemExit(f'{name!r} x {x}–{x + tw - 1} outside side margins: {text!r}')
    return Layer(name, im, x, y_top, delay, True, y_top, y_bot, x, x + tw - 1, size)


def centred(name, text, y, size, fill, weight, path, delay) -> Layer:
    return make_text(name, text, 0, y, size, fill, weight, path, delay, centre=True)


def background() -> Image.Image:
    im = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(im)
    d.ellipse((620, 1380, 1400, 2160), fill=ELLIPSE)
    d.ellipse((-300, -260, 380, 420), fill=ELLIPSE)
    return im


def wordmark_layer(jk, delay=0.0) -> Layer:
    return centred('wordmark', 'NEWCO STUDIO', 308, 30, MINT, 800, jk, delay)


def mark_image() -> Image.Image:
    """The original <N> ink, with the white square and the teal tile removed.

    The tile is the same teal as the end-card panel, so keeping it draws a box.
    Light pixels outside the tile (the white canvas) are flooded away. The
    strokes themselves are the original file, not a redraw.
    """
    src = Image.open(LOGO).convert('RGBA')
    crop = np.array(src.crop((167, 79, 635, 543)))
    h, w = crop.shape[:2]
    r = crop[:, :, 0].astype(np.int16)
    g = crop[:, :, 1].astype(np.int16)
    b = crop[:, :, 2].astype(np.int16)
    dark = (r < 140) & (g < 150) & (b < 170) & (g > 30)
    outside = np.zeros((h, w), dtype=bool)
    stack = []
    for x in range(w):
        for y in (0, h - 1):
            if not dark[y, x]:
                outside[y, x] = True
                stack.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if not dark[y, x] and not outside[y, x]:
                outside[y, x] = True
                stack.append((y, x))
    while stack:
        y, x = stack.pop()
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and not outside[ny, nx] and not dark[ny, nx]:
                outside[ny, nx] = True
                stack.append((ny, nx))
    light = (r.astype(np.int16) + g + b)
    # Interior ink only. The tile and the white canvas stay transparent.
    alpha = np.where(outside | dark, 0, np.clip((light - 280) * 2, 0, 255)).astype(np.uint8)
    out = np.zeros_like(crop)
    out[:, :, 0] = 255
    out[:, :, 1] = 255
    out[:, :, 2] = 255
    out[:, :, 3] = alpha
    im = Image.fromarray(out, 'RGBA')
    box = im.getbbox()
    if box is None:
        raise SystemExit('logo mark has no light ink')
    return im.crop(box)


def mark_layer(y, height, delay=0.05) -> Layer:
    src = mark_image()
    width = max(1, int(round(src.width * height / src.height)))
    im = src.resize((width, height), Image.Resampling.LANCZOS)
    x = (W - width) // 2
    yb, xr = y + height - 1, x + width - 1
    if y < SAFE_TOP or yb > INK_BOT or x < SIDE or xr > W - 1 - SIDE:
        raise SystemExit(f'mark outside safe box {x,y,xr,yb}')
    return Layer('logo', im, x, y, delay, False, y, yb, x, xr)


def logo_layer(y=360, size=200, delay=0.06) -> Layer:
    src = Image.open(LOGO).convert('RGBA')
    # Scale only. The white square and the mark are not redrawn.
    if src.size != (size, size):
        src = src.resize((size, size), Image.Resampling.LANCZOS)
    x = (W - size) // 2
    y_bot = y + size - 1
    if y < SAFE_TOP or y_bot > INK_BOT:
        raise SystemExit(f'logo y {y}–{y_bot} outside safe box')
    return Layer('logo', src, x, y, delay, False, y, y_bot, x, x + size - 1)


def line_spec(raw, default_size, default_fill, default_weight, default_font):
    if isinstance(raw, str):
        return raw, default_size, default_fill, default_weight, default_font
    return (
        raw['text'],
        raw.get('size', default_size),
        raw.get('fill', default_fill),
        raw.get('weight', default_weight),
        raw.get('font', default_font),
    )


def stack_centred(layers, lines, y, jk, inn, delay0=0.04, gap=10, name='line'):
    for i, raw in enumerate(lines):
        text, size, fill, weight, face_name = line_spec(raw, 64, 'white', 800, 'jakarta')
        layer = centred(
            f'{name}_{i+1}', text, y, size, fill_of(fill), weight,
            face(face_name, jk, inn), delay0 + i * 0.06,
        )
        layers.append(layer)
        y = layer.y_ink_bottom + 1 + gap
    return y


def draw_check(d, cx, cy, r, colour):
    d.line((cx - r, cy, cx - r // 3, cy + r), fill=colour, width=max(4, r // 2))
    d.line((cx - r // 3, cy + r, cx + r + 2, cy - r), fill=colour, width=max(4, r // 2))


def layout_hook_phone(scene, jk, inn):
    layers = [wordmark_layer(jk)]
    y = stack_centred(layers, scene['lines'], 368, jk, inn, 0.04, 8, 'hook')
    phone_top = y + 16
    ph = min(620, INK_BOT - phone_top + 1)
    if ph < 520:
        raise SystemExit(f'phone does not fit under the hook (height {ph})')
    pw = int(round(ph * 340 / 620))
    px = (W - pw) // 2
    im, extra = draw_phone(pw, ph, scene['phone'], px, phone_top, inn)
    layers.append(Layer(
        'phone', im, px, phone_top, 0.14, False,
        phone_top, phone_top + ph - 1, px, px + pw - 1,
    ))
    return background(), layers, extra


def draw_phone(pw, ph, ui, ox, oy, inn):
    im = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    scale = ph / 620.0

    def S(n):
        return max(8, int(round(n * scale)))

    d.rounded_rectangle((0, 0, pw - 1, ph - 1), radius=S(48), fill=PHONE_CHROME)
    pad = S(16)
    sx, sy, sr, sb = pad, pad, pw - pad - 1, ph - pad - 1
    d.rounded_rectangle((sx, sy, sr, sb), radius=S(36), fill=PHONE_SCREEN)
    notch_w = S(96)
    d.rounded_rectangle((pw // 2 - notch_w // 2, S(10), pw // 2 + notch_w // 2, S(26)), radius=S(8), fill=PHONE_CHROME)

    btn_h = S(44)
    btn_x0, btn_x1 = sx + S(22), sr - S(22)
    btn_y0 = sy + S(124)
    btn_y1 = btn_y0 + btn_h
    header_top = sy + S(36)
    header_bottom = btn_y1 + S(16)
    d.rectangle((sx, header_top, sr, header_bottom), fill=PANEL)

    extra = []

    def ui_text(name, text, lx, ly, size, fill, weight):
        fnt = font(inn, S(size), weight)
        b = d.textbbox((0, 0), text, font=fnt)
        tw, th = b[2] - b[0], b[3] - b[1]
        d.text((lx - b[0], ly - b[1]), text, font=fnt, fill=fill)
        ink_l, ink_r = ox + lx, ox + lx + tw - 1
        ink_top, ink_bot = oy + ly, oy + ly + th - 1
        if ink_l < SIDE or ink_r > W - 1 - SIDE or ink_top < SAFE_TOP or ink_bot > INK_BOT:
            raise SystemExit(f'{name} outside safe box: {text}')
        extra.append({
            'name': name, 'text': text,
            'y_top': ink_top, 'y_bottom': ink_bot,
            'x_left': ink_l, 'x_right': ink_r,
            'inside_269_1248': True,
        })
        return tw, th

    ui_text('phone_title', ui['title'], sx + S(22), sy + S(52), 26, WHITE, 800)
    ui_text('phone_sub', ui['subtitle'], sx + S(22), sy + S(90), 15, MINT, 600)

    if not (btn_x0 > sx and btn_x1 < sr and btn_y0 > sy and btn_y1 < sb):
        raise SystemExit('Get in touch button is not inside the phone screen')
    d.rounded_rectangle((btn_x0, btn_y0, btn_x1, btn_y1), radius=S(18), fill=MINT)
    label = ui.get('button', 'Get in touch')
    fbtn = font(inn, S(16), 700)
    bb = d.textbbox((0, 0), label, font=fbtn)
    ltw, lth = bb[2] - bb[0], bb[3] - bb[1]
    lx = btn_x0 + (btn_x1 - btn_x0 - ltw) // 2
    ly = btn_y0 + (btn_h - lth) // 2
    if lx < btn_x0 + S(6) or lx + ltw > btn_x1 - S(6) or ly < btn_y0 + S(4) or ly + lth > btn_y1 - S(4):
        raise SystemExit(f'button label does not fit inside the button: {label!r}')
    d.text((lx - bb[0], ly - bb[1]), label, font=fbtn, fill=BG)
    extra.append({
        'name': 'phone_button', 'text': label,
        'y_top': oy + ly, 'y_bottom': oy + ly + lth - 1,
        'x_left': ox + lx, 'x_right': ox + lx + ltw - 1,
        'button_inside_bezel': True,
        'inside_269_1248': True,
    })

    rows = ui.get('rows', ['Services', 'Prices', 'Contact'])
    header_bottom = btn_y1 + S(16)
    yy = header_bottom + S(8)
    gap = S(12)
    avail = (sb - S(10)) - yy
    row_h = min(S(112), (avail - gap * (len(rows) - 1)) // max(len(rows), 1))
    if row_h < S(64):
        raise SystemExit('phone rows do not fit inside the screen')
    for title in rows:
        box_bottom = yy + row_h
        if box_bottom >= sb:
            raise SystemExit(f'phone row {title!r} escapes the screen')
        d.rounded_rectangle((sx + S(16), yy, sr - S(16), box_bottom), radius=S(14), fill=WHITE, outline=ROW_LINE, width=2)
        ui_text(f'phone_row_{title.lower()}', title, sx + S(32), yy + S(16), 20, BG, 800)
        if row_h > S(70):
            for k in range(2):
                d.rounded_rectangle(
                    (sx + S(32), yy + S(52) + k * S(22), sr - S(48) - k * S(24), yy + S(64) + k * S(22)),
                    radius=S(5), fill=ROW_LINE,
                )
        yy = box_bottom + gap
    return im, extra


def layout_hook_type(scene, jk, inn):
    layers = [wordmark_layer(jk)]
    measured = []
    for raw in scene['lines']:
        text, size, fill, weight, face_name = line_spec(raw, 72, 'white', 800, 'jakarta')
        fnt = font(face(face_name, jk, inn), size, weight)
        _, tw, th = _measure(text, fnt)
        measured.append((text, size, fill, weight, face_name, th))
    gap = 12
    block = sum(m[5] for m in measured) + gap * (len(measured) - 1)
    region_top, region_bot = 400, 1140
    if block > region_bot - region_top:
        raise SystemExit('hook lines do not fit in the safe box')
    y = region_top + (region_bot - region_top - block) // 2
    for i, (text, size, fill, weight, face_name, th) in enumerate(measured):
        layers.append(centred(
            f'hook_{i+1}', text, y, size, fill_of(fill), weight,
            face(face_name, jk, inn), 0.04 + i * 0.06,
        ))
        y += th + gap
    return background(), layers, []


def layout_ticks(scene, jk, inn):
    layers = [wordmark_layer(jk)]
    y = 360
    title = scene.get('title')
    if title:
        layer = centred('ticks_title', title, y, scene.get('title_size', 56), WHITE, 800, jk, 0.04)
        layers.append(layer)
        y = layer.y_ink_bottom + 36
    items = scene['items']
    item_size = scene.get('item_size', 46)
    circle = 58
    avail = INK_BOT - y
    pitch = min(128, avail // len(items))
    if pitch < circle + 16:
        raise SystemExit('tick list does not fit in the safe box')
    sample = font(jk, item_size, 700)
    widths = []
    heights = []
    for label in items:
        _, tw, th = _measure(label, sample)
        widths.append(tw)
        heights.append(th)
    block = circle + 28 + max(widths)
    tick_x = max(SIDE, (W - block) // 2)
    lab_x = tick_x + circle + 28
    for i, label in enumerate(items):
        tw, th = widths[i], heights[i]
        row_y = y + i * pitch
        circ = Image.new('RGBA', (circle, circle), (0, 0, 0, 0))
        cd = ImageDraw.Draw(circ)
        cd.ellipse((0, 0, circle - 1, circle - 1), fill=MINT)
        draw_check(cd, circle // 2 - 2, circle // 2 - 2, 12, BG)
        if row_y < SAFE_TOP or row_y + circle - 1 > INK_BOT:
            raise SystemExit(f'tick {label!r} outside safe box')
        layers.append(Layer(
            f'tick_{i+1}', circ, tick_x, row_y, 0.10 + i * 0.06, False,
            row_y, row_y + circle - 1, tick_x, tick_x + circle - 1,
        ))
        lab_y = row_y + (circle - th) // 2
        layers.append(make_text(
            f'label_{i+1}', label, lab_x, lab_y, item_size, WHITE, 700, jk, 0.10 + i * 0.06,
        ))
    return background(), layers, []


def layout_panel(scene, jk, inn):
    layers = [wordmark_layer(jk)]
    y = stack_centred(layers, scene['lines'], 356, jk, inn, 0.04, 8, 'title')
    y += 16
    texts = scene['panel']
    size = scene.get('panel_size', 48)
    fnt = font(jk, size, 700)
    heights = [_measure(t, fnt)[2] for t in texts]
    gap = 20
    block = sum(heights) + gap * (len(texts) - 1)
    footnote = scene.get('footnote')
    foot_block = 0
    if footnote:
        foot_block = _measure(footnote, font(inn, 32, 600))[2] + 28
    room = INK_BOT - y - foot_block
    panel_h = max(block + 64, min(380, room))
    if block + 48 > panel_h:
        raise SystemExit('panel lines do not fit')
    x0, x1 = 120, 960
    y1 = y + panel_h
    im = Image.new('RGBA', (x1 - x0, panel_h), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, x1 - x0 - 1, panel_h - 1), radius=36, fill=PANEL)
    layers.append(Layer('panel', im, x0, y, 0.12, False, y, y1 - 1, x0, x1 - 1))
    start = y + (panel_h - block) // 2
    yy = start
    for i, (text, th) in enumerate(zip(texts, heights)):
        layers.append(centred(f'panel_{i+1}', text, yy, size, MINT, 700, jk, 0.16 + i * 0.05))
        yy += th + gap
    if footnote:
        layers.append(centred('footnote', footnote, y1 + 22, 32, WHITE, 600, inn, 0.34))
    return background(), layers, []


def layout_sheet(scene, jk, inn):
    layers = [wordmark_layer(jk)]
    y = 348
    if scene.get('lines'):
        y = stack_centred(layers, scene['lines'], y, jk, inn, 0.04, 8, 'sheet_title')
        y += 12
    rows = scene['rows']
    row_h = 78
    header_h = 70
    panel_h = header_h + row_h * len(rows)
    if y + panel_h - 1 > INK_BOT:
        raise SystemExit(f'sheet is too tall ({y + panel_h} > {INK_BOT})')
    x0, x1 = 110, 970
    pw, phh = x1 - x0, panel_h
    im = Image.new('RGBA', (pw, phh), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, pw - 1, phh - 1), radius=28, fill=PANEL)
    d.rounded_rectangle((10, header_h - 8, pw - 11, phh - 11), radius=20, fill=PHONE_SCREEN)
    hf = font(jk, 30, 700)
    left_h = scene.get('col_left', 'Per order')
    right_h = scene.get('col_right', 'In the sheet')
    hb = d.textbbox((0, 0), left_h, font=hf)
    d.text((28, (header_h - (hb[3] - hb[1])) // 2 - hb[1]), left_h, font=hf, fill=WHITE)
    rb = d.textbbox((0, 0), right_h, font=hf)
    rw = rb[2] - rb[0]
    d.text((pw - 28 - rw, (header_h - (rb[3] - rb[1])) // 2 - rb[1]), right_h, font=hf, fill=MINT)
    rf = font(jk, 36, 700)
    for i, row in enumerate(rows):
        ry = header_h + i * row_h
        if i:
            d.line((28, ry, pw - 28, ry), fill=ROW_LINE, width=2)
        cy = ry + row_h // 2
        d.ellipse((32, cy - 16, 64, cy + 16), fill=MINT)
        draw_check(d, 46, cy - 2, 8, BG)
        b = d.textbbox((0, 0), row, font=rf)
        th = b[3] - b[1]
        d.text((80, cy - th // 2 - b[1]), row, font=rf, fill=BG)
        tw = b[2] - b[0]
        if 80 + tw > pw - 36:
            raise SystemExit(f'sheet row too wide: {row!r}')
    layers.append(Layer('sheet', im, x0, y, 0.12, False, y, y + phh - 1, x0, x1 - 1))
    return background(), layers, []


def layout_endcard(scene, jk, inn):
    cta = scene.get('cta', 'Message us · link in bio')
    layers = [wordmark_layer(jk, 0.0)]
    layers.append(logo_layer(352, 196, 0.05))
    y = 568
    rows = [
        ('end_name', 'NewCo Studio', 60, WHITE, 800, jk, 0.10),
        ('end_price_1', 'Websites from £99', 46, MINT, 700, jk, 0.15),
        ('end_price_2', 'Fixes from £19', 46, MINT, 700, jk, 0.19),
        ('end_cta', cta, 42, WHITE, 800, jk, 0.23),
        ('end_url', 'studio.newcopacks.co.uk', 32, WHITE, 600, inn, 0.27),
        ('end_geo', 'UK-wide & worldwide, fully remote', 30, WHITE, 600, inn, 0.31),
    ]
    for name, text, size, col, weight, path, delay in rows:
        layer = centred(name, text, y, size, col, weight, path, delay)
        layers.append(layer)
        y = layer.y_ink_bottom + 14
    return background(), layers, []


def book_image(rel: str, outer_w: int, outer_h: int) -> Image.Image:
    """Fit a real cover or page inside a panel. The artwork is not redrawn."""
    root = (HERE / 'assets' / 'books').resolve()
    path = (HERE / rel).resolve()
    if path != root and root not in path.parents:
        raise SystemExit(f'book image must live under assets/books: {rel}')
    if not path.is_file():
        raise SystemExit(f'missing book image {rel}')
    pad = 12
    src = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    src.thumbnail((max(8, outer_w - pad * 2), max(8, outer_h - pad * 2)), Image.Resampling.LANCZOS)
    canvas = Image.new('RGBA', (src.width + pad * 2, src.height + pad * 2), (0, 0, 0, 0))
    ImageDraw.Draw(canvas).rounded_rectangle(
        (0, 0, canvas.width - 1, canvas.height - 1), radius=26, fill=PANEL,
    )
    mask = Image.new('L', src.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, src.width - 1, src.height - 1), radius=16, fill=255)
    framed = src.convert('RGBA')
    framed.putalpha(mask)
    canvas.paste(framed, (pad, pad), framed)
    return canvas


def layout_book_page(scene, jk, inn):
    """Real cover or page, with the spec lines on the teal ground underneath."""
    layers = [wordmark_layer(jk)]
    images = list(scene.get('images') or [])
    if scene.get('image'):
        images.insert(0, scene['image'])
    if not images:
        raise SystemExit('book_page needs an image')
    measured = []
    for raw in scene.get('lines', []):
        text, size, fill, weight, face_name = line_spec(raw, 48, 'white', 800, 'jakarta')
        fnt = font(face(face_name, jk, inn), size, weight)
        _, tw, th = _measure(text, fnt)
        if tw > (W - 2 * SIDE):
            raise SystemExit(f'book line is too wide: {text!r}')
        measured.append((text, size, fill, weight, face_name, th))
    gap = 8
    text_gap = 20 if measured else 0
    text_block = 0
    if measured:
        text_block = sum(m[5] for m in measured) + gap * (len(measured) - 1)
    top = 368
    room = INK_BOT - top - text_block - text_gap
    if room < 360:
        raise SystemExit('book image does not fit in the safe box')
    n = len(images)
    gutter = 20
    outer_w = (W - 160 - gutter * (n - 1)) // n
    ims = [book_image(p, outer_w, room) for p in images]
    group_w = sum(im.width for im in ims) + gutter * (n - 1)
    group_h = max(im.height for im in ims)
    spare = room - group_h
    img_y = top + max(0, spare // 5)
    x = (W - group_w) // 2
    if x < SIDE:
        raise SystemExit('book image is wider than the safe box')
    for i, im in enumerate(ims):
        iy = img_y + (group_h - im.height) // 2
        y_bot = iy + im.height - 1
        x_right = x + im.width - 1
        if x < SIDE or x_right > W - 1 - SIDE or iy < SAFE_TOP or y_bot > INK_BOT:
            raise SystemExit('book image outside the safe box')
        layers.append(Layer(
            f'book_{i+1}', im, x, iy, 0.08, False,
            iy, y_bot, x, x_right,
        ))
        x += im.width + gutter
    y = img_y + group_h + text_gap
    for i, (text, size, fill, weight, face_name, th) in enumerate(measured):
        layers.append(centred(
            f'book_line_{i+1}', text, y, size, fill_of(fill), weight,
            face(face_name, jk, inn), 0.14 + i * 0.05,
        ))
        y += th + gap
    return background(), layers, []


def layout_endcard_payhip(scene, jk, inn):
    """Payhip URL only. No studio prices and no studio.newcopacks.co.uk."""
    url = scene.get('url', '').strip()
    if not url.startswith('payhip.com/'):
        raise SystemExit(f'Payhip end card needs a payhip.com URL, got {url!r}')
    layers = [wordmark_layer(jk, 0.0)]
    layers.append(logo_layer(460, 220, 0.06))
    layers.append(centred('end_url', url, 730, 52, MINT, 700, inn, 0.16))
    return background(), layers, []


def rect_layer(name, x, y, w, h, fill, radius, delay) -> Layer:
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=fill)
    yb, xr = y + h - 1, x + w - 1
    if y < SAFE_TOP or yb > SAFE_BOT or x < SIDE or xr > W - 1 - SIDE:
        raise SystemExit(f'{name} outside safe box x {x}–{xr} y {y}–{yb}')
    return Layer(name, im, x, y, delay, False, y, yb, x, xr)


def _as_lines(raw):
    if isinstance(raw, list):
        return [str(part) for part in raw]
    return [str(raw)]


def _split_card(pw: int, ph: int) -> Image.Image:
    """Dark panel with a mint lower half. Corners stay rounded. Nothing is redrawn type."""
    paint = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(paint)
    d.rectangle((0, 0, pw - 1, ph - 1), fill=PANEL)
    d.rectangle((0, ph // 2, pw - 1, ph - 1), fill=MINT)
    mask = Image.new('L', (pw, ph), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw - 1, ph - 1), radius=40, fill=255)
    paint.putalpha(mask)
    return paint


def _place_lines(layers, measured, y0, y1, name, overrides, jk, inn):
    gap = 18
    block = sum(m[5] for m in measured) + gap * (len(measured) - 1)
    if block > y1 - y0:
        raise SystemExit(f'{name} does not fit in its half of the card')
    yy = y0 + (y1 - y0 - block) // 2
    for i, (text, size, fill, weight, face_name, th) in enumerate(measured):
        layers.append(centred(
            f'{name}_{i+1}', text, yy, size, fill_of(overrides.get(i, fill)), weight,
            face(face_name, jk, inn), 0.06 + i * 0.05,
        ))
        yy += th + gap


def _solid_card(pw: int, ph: int) -> Image.Image:
    paint = Image.new('RGBA', (pw, ph), PANEL)
    mask = Image.new('L', (pw, ph), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, pw - 1, ph - 1), radius=40, fill=255)
    paint.putalpha(mask)
    return paint


def layout_poster(scene, jk, inn):
    """Full card in the v2 safe band.

    split true (the default when there are two or more lines): earlier lines on
    the dark half, the last line on the mint half. Use split false when every
    line is one sentence and must stay on one colour.
    """
    x, y, pw, ph = 72, 290, 936, 1200
    measured = []
    for raw in scene['lines']:
        text, size, fill, weight, face_name = line_spec(raw, 72, 'white', 800, 'jakarta')
        fnt = font(face(face_name, jk, inn), size, weight)
        _, _tw, th = _measure(text, fnt)
        measured.append((text, size, fill, weight, face_name, th))
    split = bool(scene.get('split', len(measured) >= 2)) and len(measured) >= 2
    card = _split_card(pw, ph) if split else _solid_card(pw, ph)
    yb, xr = y + ph - 1, x + pw - 1
    layers = [Layer('poster_panel', card, x, y, 0.0, False, y, yb, x, xr)]
    if split:
        _place_lines(layers, measured[:-1], y + 36, y + ph // 2 - 16, 'poster', {}, jk, inn)
        # The lower half is mint, so the last line is the dark brand colour.
        _place_lines(
            layers, measured[-1:], y + ph // 2 + 16, y + ph - 36, 'poster_mint',
            {0: BG}, jk, inn,
        )
    else:
        _place_lines(layers, measured, y + 48, y + ph - 48, 'poster', {}, jk, inn)
    return background(), layers, []


def layout_cards(scene, jk, inn):
    """Full-width rows. Each item is one string or a list of wrapped lines."""
    layers = []
    items = [_as_lines(item) for item in scene['items']]
    size = scene.get('item_size', 60)
    if size < MIN_TEXT_PX:
        raise SystemExit(f'card text {size}px is under {MIN_TEXT_PX}px')
    top, bot = 290, 1490
    gap = 20
    n = len(items)
    card_h = (bot - top - gap * (n - 1)) // n
    if card_h < 160:
        raise SystemExit('cards do not fit in the safe band')
    fnt = font(jk, size, 800)
    for i, lines in enumerate(items):
        cy = top + i * (card_h + gap)
        layers.append(rect_layer(f'card_{i+1}', 72, cy, 936, card_h, PANEL, 32, 0.04 + i * 0.04))
        heights = []
        for line in lines:
            _, tw, th = _measure(line, fnt)
            if tw > 760:
                raise SystemExit(f'card line is too wide at {size}px: {line!r} ({tw}px)')
            heights.append(th)
        text_gap = 8
        block = sum(heights) + text_gap * (len(lines) - 1)
        circle = 64
        if block > card_h - 36:
            raise SystemExit(f'card text does not fit: {lines}')
        circ = Image.new('RGBA', (circle, circle), (0, 0, 0, 0))
        cd = ImageDraw.Draw(circ)
        cd.ellipse((0, 0, circle - 1, circle - 1), fill=MINT)
        draw_check(cd, circle // 2 - 2, circle // 2 - 2, 14, BG)
        tick_y = cy + (card_h - circle) // 2
        layers.append(Layer(
            f'card_tick_{i+1}', circ, 108, tick_y, 0.08 + i * 0.04, False,
            tick_y, tick_y + circle - 1, 108, 108 + circle - 1,
        ))
        yy = cy + (card_h - block) // 2
        for j, (line, th) in enumerate(zip(lines, heights)):
            layers.append(make_text(
                f'card_label_{i+1}_{j+1}', line, 196, yy, size, WHITE, 800, jk,
                0.08 + i * 0.04,
            ))
            yy += th + text_gap
    return background(), layers, []


def layout_phone_pages(scene, jk, inn):
    """A tall phone. Page names are at least 42px. No extra marketing lines."""
    ui = scene['phone']
    pw, ph = 740, 1200
    px, py = (W - pw) // 2, 290
    im = Image.new('RGBA', (pw, ph), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((0, 0, pw - 1, ph - 1), radius=68, fill=PHONE_CHROME)
    pad = 16
    d.rounded_rectangle((pad, pad, pw - 1 - pad, ph - 1 - pad), radius=54, fill=PHONE_SCREEN)
    notch = 128
    d.rounded_rectangle((pw // 2 - notch // 2, 12, pw // 2 + notch // 2, 34), radius=12, fill=PHONE_CHROME)
    header_top, header_bot = 52, 168
    d.rectangle((pad, header_top, pw - 1 - pad, header_bot), fill=PANEL)
    d.rectangle((pad, header_bot, pw - 1 - pad, header_bot + 8), fill=MINT)

    extra = []

    def paint(name, text, size, fill, weight, box, cy):
        fnt = font(jk, size, weight)
        b, tw, th = _measure(text, fnt)
        x0, x1 = box
        if tw > x1 - x0:
            raise SystemExit(f'{name} does not fit in the phone at {size}px: {text!r} ({tw}px)')
        lx = x0 + (x1 - x0 - tw) // 2
        ly = cy - th // 2
        d.text((lx - b[0], ly - b[1]), text, font=fnt, fill=fill)
        abs_l, abs_r = px + lx, px + lx + tw - 1
        abs_t, abs_b = py + ly, py + ly + th - 1
        if abs_l < SIDE or abs_r > W - 1 - SIDE or abs_t < SAFE_TOP or abs_b > INK_BOT:
            raise SystemExit(f'{name} outside safe box: {text!r}')
        extra.append({
            'name': name, 'text': text, 'size': size,
            'y_top': abs_t, 'y_bottom': abs_b,
            'x_left': abs_l, 'x_right': abs_r,
            'inside_safe': True,
        })

    title = ui['title']
    title_size = 52
    paint('phone_title', title, title_size, WHITE, 800, (pad + 24, pw - pad - 24), (header_top + header_bot) // 2)

    rows = [_as_lines(row) for row in ui['rows']]
    row_size = 48
    inner_left, inner_right = pad + 22, pw - pad - 22
    text_left, text_right = inner_left + 16, inner_right - 16
    widest = 0
    for lines in rows:
        for line in lines:
            _b, tw, _th = _measure(line, font(jk, row_size, 800))
            widest = max(widest, tw)
    while widest > (text_right - text_left) and row_size > 42:
        row_size -= 2
        widest = 0
        for lines in rows:
            for line in lines:
                _b, tw, _th = _measure(line, font(jk, row_size, 800))
                widest = max(widest, tw)
    if widest > (text_right - text_left):
        raise SystemExit(f'phone rows do not fit at 42px (widest {widest}px)')

    area_top = header_bot + 28
    area_bot = ph - pad - 20
    gap = 14
    row_h = (area_bot - area_top - gap * (len(rows) - 1)) // len(rows)
    yy = area_top
    for i, lines in enumerate(rows):
        d.rounded_rectangle((inner_left, yy, inner_right, yy + row_h), radius=18, fill=WHITE)
        heights = [_measure(line, font(jk, row_size, 800))[2] for line in lines]
        block = sum(heights) + 6 * (len(lines) - 1)
        cy = yy + (row_h - block) // 2
        for j, (line, th) in enumerate(zip(lines, heights)):
            paint(f'phone_row_{i+1}_{j+1}', line, row_size, BG, 800, (text_left, text_right), cy + th // 2)
            cy += th + 6
        yy += row_h + gap
    yb, xr = py + ph - 1, px + pw - 1
    if py < SAFE_TOP or yb > INK_BOT or px < SIDE or xr > W - 1 - SIDE:
        raise SystemExit(f'phone outside safe box {px,py,xr,yb}')
    layers = [Layer('phone', im, px, py, 0.08, False, py, yb, px, xr)]
    return background(), layers, extra


def layout_cover_rows(scene, jk, inn):
    """One real cover beside its name, four rows, filling the safe band."""
    images = list(scene.get('images') or [])
    labels = []
    for raw in scene.get('lines', []):
        text, size, fill, weight, face_name = line_spec(raw, 48, 'white', 800, 'jakarta')
        labels.append((text, size, fill, weight, face_name))
    if len(images) != len(labels) or not images:
        raise SystemExit('cover rows need one line per image')
    top, bot = 290, 1490
    gap = 16
    n = len(images)
    card_h = (bot - top - gap * (n - 1)) // n
    layers = []
    slot_w, slot_h = 248, card_h - 28
    for i, (rel, (text, size, fill, weight, face_name)) in enumerate(zip(images, labels)):
        cy = top + i * (card_h + gap)
        layers.append(rect_layer(f'cover_card_{i+1}', 72, cy, 936, card_h, PANEL, 28, 0.04 + i * 0.04))
        art = book_image(rel, slot_w, slot_h)
        ax = 92
        ay = cy + (card_h - art.height) // 2
        layers.append(Layer(
            f'cover_{i+1}', art, ax, ay, 0.08 + i * 0.04, False,
            ay, ay + art.height - 1, ax, ax + art.width - 1,
        ))
        fnt = font(face(face_name, jk, inn), size, weight)
        _, tw, th = _measure(text, fnt)
        tx = ax + slot_w + 28
        if tx + tw - 1 > W - 1 - SIDE:
            raise SystemExit(f'cover label does not fit at {size}px: {text!r} ({tw}px)')
        ty = cy + (card_h - th) // 2
        layers.append(make_text(
            f'cover_label_{i+1}', text, tx, ty, size, fill_of(fill), weight,
            face(face_name, jk, inn), 0.1 + i * 0.04,
        ))
    return background(), layers, []


def layout_endcard_v2(scene, jk, inn):
    """Shared end card. variant service | book. One scene, both wordings.

    Service: NewCo Studio / Websites £299 / One page £99 / Fixes from £19 /
    Shop link in bio / studio.newcopacks.co.uk
    Book: NewCo Studio / Shop link in bio. No price line and no studio URL.
    The VAT line stays off the card. The mark is the original <N>, with no white box.
    """
    variant = scene.get('variant', 'service')
    if variant not in ('service', 'book'):
        raise SystemExit(f'end card variant must be service or book, got {variant!r}')
    x, y, pw, ph = 72, 290, 936, 1200
    if variant == 'book':
        card = _split_card(pw, ph)
        layers = [Layer('end_panel', card, x, y, 0.0, False, y, y + ph - 1, x, x + pw - 1)]
        layers.append(mark_layer(y + 70, 200, 0.05))
        layers.append(centred('end_name', 'NewCo Studio', y + 300, 72, WHITE, 800, jk, 0.1))
        band_top, band_bot = y + ph // 2 + 20, y + ph - 40
        _, _, th = _measure('Shop link in bio', font(jk, 72, 800))
        cta_y = band_top + (band_bot - band_top - th) // 2
        layers.append(centred('end_cta', 'Shop link in bio', cta_y, 72, BG, 800, jk, 0.16))
        return background(), layers, []
    layers = [rect_layer('end_panel', x, y, pw, ph, PANEL, 40, 0.0)]
    layers.append(mark_layer(y + 36, 210, 0.04))
    rows = [
        ('end_name', 'NewCo Studio', 64, WHITE, 800, jk, 0.08, y + 270),
        ('end_price_1', 'Websites £299', 52, MINT, 800, jk, 0.12, y + 390),
        ('end_price_2', 'One page £99', 52, MINT, 800, jk, 0.16, y + 470),
        ('end_price_3', 'Fixes from £19', 52, MINT, 800, jk, 0.20, y + 550),
        ('end_cta', 'Shop link in bio', 56, WHITE, 800, jk, 0.26, y + 860),
        ('end_url', 'studio.newcopacks.co.uk', 46, WHITE, 700, inn, 0.30, y + 1000),
    ]
    for name, text, size, col, weight, path, delay, yy in rows:
        layers.append(centred(name, text, yy, size, col, weight, path, delay))
    return background(), layers, []


LAYOUTS = {
    'hook_phone': layout_hook_phone,
    'hook_type': layout_hook_type,
    'ticks': layout_ticks,
    'panel': layout_panel,
    'sheet': layout_sheet,
    'endcard': layout_endcard,
    'book_page': layout_book_page,
    'endcard_payhip': layout_endcard_payhip,
    'poster': layout_poster,
    'cards': layout_cards,
    'phone_pages': layout_phone_pages,
    'cover_rows': layout_cover_rows,
    'endcard_v2': layout_endcard_v2,
}


def _texts(value) -> list[str]:
    if isinstance(value, dict):
        return [str(value['text'])]
    if isinstance(value, list):
        out = []
        for part in value:
            out.extend(_texts(part))
        return out
    return [str(value)]


def on_screen_strings(spec) -> list[str]:
    layouts = [s['layout'] for s in spec['scenes']]
    # The small all-caps wordmark is only drawn on the original layouts.
    found = [] if spec.get('safe_zone') == 'v2' else ['NEWCO STUDIO']
    if 'endcard' in layouts:
        found += [
            'NewCo Studio', 'Websites from £99', 'Fixes from £19',
            'studio.newcopacks.co.uk', 'UK-wide & worldwide, fully remote',
        ]
    for scene in spec['scenes']:
        if scene.get('cta'):
            found.append(scene['cta'])
        elif scene['layout'] == 'endcard':
            found.append('Message us · link in bio')
        if scene['layout'] == 'endcard_v2' and scene.get('variant') == 'book':
            found += ['NewCo Studio', 'Shop link in bio']
        elif scene['layout'] == 'endcard_v2':
            found += [
                'NewCo Studio',
                'Websites £299',
                'One page £99',
                'Fixes from £19',
                'Shop link in bio',
                'studio.newcopacks.co.uk',
            ]
        if scene.get('url'):
            found.append(scene['url'])
        for key in ('title', 'footnote', 'col_left', 'col_right'):
            if scene.get(key):
                found.append(scene[key])
        for raw in scene.get('lines', []):
            found.extend(_texts(raw))
        for key in ('panel', 'items', 'rows'):
            for item in scene.get(key, []):
                found.extend(_texts(item))
        phone = scene.get('phone') or {}
        for key in ('title', 'subtitle', 'button'):
            if phone.get(key):
                found.append(phone[key])
        for row in phone.get('rows', []):
            found.extend(_texts(row))
    return found


def lint_spec(spec):
    tid = spec['template_id']
    if tid not in ALLOWED_PRICES:
        raise SystemExit(f'unknown template_id {tid}')
    strings = on_screen_strings(spec)
    blob = '\n'.join(strings)
    prose = ' '.join(strings)
    for pat in BANNED:
        if re.search(pat, blob, flags=re.IGNORECASE):
            raise SystemExit(f'banned wording {pat!r} in {spec.get("asset_id")}')
    prices = set(re.findall(r'£\s?(\d+(?:\.\d+)?)', blob))
    allowed = ALLOWED_PRICES[tid]
    extra = prices - allowed
    if extra:
        raise SystemExit(f'unexpected price {extra} on {tid}')
    layouts = [s['layout'] for s in spec['scenes']]
    if tid in BOOK_V2:
        if spec.get('safe_zone') != 'v2':
            raise SystemExit(f'{tid} must set safe_zone v2')
        variants = [s.get('variant') for s in spec['scenes'] if s['layout'] == 'endcard_v2']
        if variants != ['book']:
            raise SystemExit('bundle reel needs one book end card v2')
        if 'endcard' in layouts or 'endcard_payhip' in layouts:
            raise SystemExit('bundle reel does not use the old end card')
        captions = '\n'.join(spec.get('captions', {}).values())
        # The live Payhip line names VAT. The other book bans still apply.
        for pat in BOOK_BANNED:
            if pat == r'\bvat\b':
                continue
            if re.search(pat, blob, flags=re.IGNORECASE) or re.search(pat, captions, flags=re.IGNORECASE):
                raise SystemExit(f'book wording {pat!r} in {spec.get("asset_id")}')
        if prices != {'11.99'}:
            raise SystemExit(f'bundle price shown {prices}, expected 11.99')
        if 'studio.newcopacks.co.uk' in blob:
            raise SystemExit('book end card must not show the studio URL')
    elif tid in SERVICE_V2:
        if spec.get('safe_zone') != 'v2':
            raise SystemExit(f'{tid} must set safe_zone v2')
        variants = [s.get('variant', 'service') for s in spec['scenes'] if s['layout'] == 'endcard_v2']
        if variants != ['service']:
            raise SystemExit('service reel needs one service end card v2')
        if 'endcard' in layouts or 'endcard_payhip' in layouts:
            raise SystemExit('service v2 reel does not use the old end card')
        for price in ('299', '99', '19'):
            if price not in prices:
                raise SystemExit(f'{tid} must show £{price}')
    elif tid == 'tpl_book_payhip_v1':
        if 'endcard' in layouts:
            raise SystemExit('book reel uses the Payhip end card, not the studio end card')
        if layouts.count('endcard_payhip') != 1:
            raise SystemExit('book reel needs one Payhip end card')
        captions = '\n'.join(spec.get('captions', {}).values())
        for pat in BOOK_BANNED:
            if re.search(pat, blob, flags=re.IGNORECASE) or re.search(pat, captions, flags=re.IGNORECASE):
                raise SystemExit(f'book wording {pat!r} in {spec.get("asset_id")}')
        expect = {str(spec.get('price', ''))}
        if prices != expect:
            raise SystemExit(f'book price shown {prices}, expected {expect}')
        if 'studio.newcopacks.co.uk' in blob:
            raise SystemExit('book end card must not show the studio URL')
    else:
        if 'endcard' not in layouts:
            raise SystemExit('spec is missing an end card')
        if 'endcard_payhip' in layouts:
            raise SystemExit('Payhip end card is only for tpl_book_payhip_v1')
        if '99' not in prices or '19' not in prices:
            raise SystemExit('end card must show £99 and £19')
        must = MUST_SHOW_PRICE.get(tid)
        if must and must not in prices:
            raise SystemExit(f'{tid} must show £{must}')
    for phrase in spec.get('required_phrases', []):
        if phrase not in prose and phrase not in blob:
            raise SystemExit(f'missing required phrase {phrase!r} in {spec.get("asset_id")}')


def build_scenes(spec, jk, inn):
    lint_spec(spec)
    scenes = []
    bounds = []
    for idx, scene in enumerate(spec['scenes'], start=1):
        layout = scene['layout']
        if layout not in LAYOUTS:
            raise SystemExit(f'unknown layout {layout}')
        base, layers, extra = LAYOUTS[layout](scene, jk, inn)
        hold = float(scene['hold_s'])
        n = max(1, int(round(hold * FPS)))
        for layer in layers:
            bounds.append({
                'scene': idx,
                'name': layer.name,
                'y_top': layer.y_ink_top,
                'y_bottom': layer.y_ink_bottom,
                'x_left': layer.x_ink_left,
                'x_right': layer.x_ink_right,
                'size': layer.size,
                'inside_safe': SAFE_TOP <= layer.y_ink_top and layer.y_ink_bottom <= SAFE_BOT,
            })
        for row in extra:
            row = dict(row)
            row['scene'] = idx
            bounds.append(row)
        scenes.append({'base': base, 'layers': layers, 'frames': n, 'id': scene.get('id', layout)})
    bad = [b for b in bounds if not b.get('inside_safe', b.get('inside_269_1248', False))]
    if bad:
        raise SystemExit(f'safe-zone failed: {bad}')
    if spec.get('safe_zone') == 'v2':
        crop_h = (W * 4) // 3
        crop_top = (H - crop_h) // 2
        crop_bot = crop_top + crop_h - 1
        outside = [
            b for b in bounds
            if b.get('y_top', crop_top) < crop_top or b.get('y_bottom', crop_bot) > crop_bot
        ]
        if outside:
            raise SystemExit(f'outside the centre 3:4 crop: {outside[:4]}')
    n_scenes = len(scenes)
    total = sum(s['frames'] for s in scenes) + (n_scenes - 1) * (FADE_OUT + FADE_IN)
    duration = total / FPS
    if not (15.0 <= duration <= 26.0):
        raise SystemExit(f'duration {duration:.2f}s is outside 15–26s')
    # This batch is posted at about 16–22 seconds. November files stay as rendered.
    if spec.get('date', '') >= '2026-11-30' and not (16.0 <= duration <= 22.0):
        raise SystemExit(f'duration {duration:.2f}s is outside 16–22s')
    return scenes, bounds, duration, total


def compose(base, layers, t_local: float) -> Image.Image:
    frame = base.copy()
    for layer in layers:
        p = ease_out((t_local - layer.delay) / POP_S)
        if p <= 0:
            continue
        dy = int(round(POP_PX * (1.0 - p)))
        im = layer.im
        if p < 0.999:
            r, g, b, a = im.split()
            a = a.point(lambda v, al=p: int(v * al))
            im = Image.merge('RGBA', (r, g, b, a))
        frame.paste(im, (layer.x, layer.y + dy), im)
    return frame


def fade_towards(src, dst, p):
    p = 0.0 if p < 0 else 1.0 if p > 1 else p
    return Image.blend(src.convert('RGB'), dst.convert('RGB'), p)


def settled_frame(scene):
    return compose(scene['base'], scene['layers'], t_local=2.0)


def render_stills(spec, scenes, work: Path):
    work.mkdir(parents=True, exist_ok=True)
    paths = []
    for i, scene in enumerate(scenes, start=1):
        im = settled_frame(scene)
        assert_text_contrast(im, scene['layers'], i)
        path = work / f'0{i}_settled.png'
        im.save(path)
        paths.append(path)
    sheet = contact_sheet(paths)
    sheet.save(work / 'contact.png')
    return paths


def contact_sheet(paths: list[Path]) -> Image.Image:
    cell_w, cell_h = 360, 640
    sheet = Image.new('RGB', (cell_w * len(paths), cell_h), BG)
    for i, path in enumerate(paths):
        im = Image.open(path).convert('RGB').resize((cell_w, cell_h), Image.Resampling.LANCZOS)
        sheet.paste(im, (i * cell_w, 0))
    return sheet


def _channel(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def contrast_ratio(a, b) -> float:
    la = 0.2126 * _channel(a[0]) + 0.7152 * _channel(a[1]) + 0.0722 * _channel(a[2])
    lb = 0.2126 * _channel(b[0]) + 0.7152 * _channel(b[1]) + 0.0722 * _channel(b[2])
    lighter, darker = max(la, lb), min(la, lb)
    return (lighter + 0.05) / (darker + 0.05)


def opaque_colour(im: Image.Image):
    px = im.convert('RGBA').load()
    w, h = im.size
    best = None
    best_a = 0
    # Strokes are small. Step across and keep the most opaque pixel.
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b, a = px[x, y]
            if a > best_a:
                best_a = a
                best = (r, g, b)
                if a == 255:
                    return best
    return best


def assert_text_contrast(frame: Image.Image, layers, scene_no: int):
    rgb = frame.convert('RGB')
    pix = rgb.load()
    for layer in layers:
        if not layer.is_text:
            continue
        colour = opaque_colour(layer.im)
        if colour is None:
            continue
        sx = max(0, layer.x - 8)
        sy = min(H - 1, max(0, layer.y + layer.im.height // 2))
        bg = pix[sx, sy]
        ratio = contrast_ratio(colour, bg)
        if ratio < 4.5:
            raise SystemExit(
                f'scene {scene_no} {layer.name} contrast {ratio:.2f} '
                f'{colour} on {bg}'
            )


def ink_mask(arr: np.ndarray) -> np.ndarray:
    r = arr[:, :, 0].astype(np.int16)
    g = arr[:, :, 1].astype(np.int16)
    b = arr[:, :, 2].astype(np.int16)
    white = (r > 200) & (g > 200) & (b > 200)
    mint = (
        (np.abs(r - 0x9C) < 45) & (np.abs(g - 0xC4) < 45) & (np.abs(b - 0xB8) < 45)
        & ((r + g + b) > 280)
    )
    dark = (r < 40) & (g < 50) & (b < 55)
    bg = (np.abs(r) <= 8) & (np.abs(g - 0x29) <= 16) & (np.abs(b - 0x2D) <= 16)
    return white | mint | (dark & ~bg)


def ink_outside(im: Image.Image):
    """Type-like pixels outside the safe box, or in the side margins."""
    mask = ink_mask(np.asarray(im.convert('RGB')))
    hits = []
    bands = (
        mask[:SAFE_TOP, :],
        mask[SAFE_BOT + 1:, :],
        mask[:, :SIDE],
        mask[:, W - SIDE:],
    )
    origins = ((0, 0), (0, SAFE_BOT + 1), (0, 0), (W - SIDE, 0))
    for band, (ox, oy) in zip(bands, origins):
        if not band.any():
            continue
        ys, xs = np.where(band)
        hits.append((int(ox + xs[0]), int(oy + ys[0])))
        if len(hits) >= 3:
            break
    return hits


def verify_frame(path: Path, scene_no: int):
    im = Image.open(path).convert('RGB')
    pix = im.load()

    def is_type_pixel(r, g, b):
        if r > 200 and g > 200 and b > 200:
            return True
        if abs(r - 0x9C) < 45 and abs(g - 0xC4) < 45 and abs(b - 0xB8) < 45 and (r + g + b) > 280:
            return True
        if r < 40 and g < 50 and b < 55 and not (
            abs(r - 0x00) <= 8 and abs(g - 0x29) <= 16 and abs(b - 0x2D) <= 16
        ):
            return True
        return False

    unsafe = []
    for y in list(range(0, SAFE_TOP)) + list(range(SAFE_BOT + 1, H)):
        for x in range(0, W, 2):
            if is_type_pixel(*pix[x, y]):
                unsafe.append((x, y))
                break
    if unsafe:
        raise SystemExit(f'scene {scene_no} has type outside the safe box, e.g. {unsafe[:4]}')


def encode(spec, scenes, duration, out_mp4: Path):
    out_mp4.parent.mkdir(parents=True, exist_ok=True)
    music = ensure_music()
    cmd = [
        'ffmpeg', '-v', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', 'pipe:0',
        '-stream_loop', '-1', '-i', str(music),
        '-filter_complex',
        (
            f'[1:a]atrim=0:{duration:.4f},afade=t=in:st=0:d=0.3,'
            f'afade=t=out:st={max(0.0, duration - 1.5):.4f}:d=1.5,'
            f'loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000,aformat=channel_layouts=stereo[aout]'
        ),
        '-map', '0:v', '-map', '[aout]',
        '-t', f'{duration:.4f}',
        '-c:v', 'libx264', '-preset', 'medium', '-profile:v', 'high', '-level', '4.2',
        '-crf', '18', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k', '-ac', '2', '-ar', '48000',
        '-movflags', '+faststart', '-map_metadata', '-1',
        str(out_mp4),
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    teal = background()
    mids = {}
    written = 0

    def write(im):
        nonlocal written
        hits = ink_outside(im)
        if hits:
            proc.kill()
            raise SystemExit(f'{out_mp4.name} frame {written} has ink outside the safe box, e.g. {hits}')
        proc.stdin.write(im.convert('RGB').tobytes())
        written += 1

    try:
        for i, scene in enumerate(scenes):
            # Scene 0 starts at t=0. Later scenes already used FADE_IN frames
            # of local time during the transition, so the hold continues.
            t0 = 0.0 if i == 0 else FADE_IN / FPS
            mid_k = scene['frames'] // 2
            for k in range(scene['frames']):
                t_local = t0 + k / FPS
                frame = compose(scene['base'], scene['layers'], t_local)
                if k == mid_k:
                    mids[i] = frame.copy()
                write(frame)
            if i < len(scenes) - 1:
                end_still = settled_frame(scene)
                for k in range(FADE_OUT):
                    p = (k + 1) / FADE_OUT
                    write(fade_towards(end_still, teal, p))
                nxt = scenes[i + 1]
                for k in range(FADE_IN):
                    p = (k + 1) / FADE_IN
                    frame = compose(nxt['base'], nxt['layers'], k / FPS)
                    write(fade_towards(teal, frame, p))
        proc.stdin.close()
        rc = proc.wait()
        if rc != 0:
            raise SystemExit(f'ffmpeg failed with {rc}')
    except BrokenPipeError:
        rc = proc.wait()
        raise SystemExit(f'ffmpeg pipe broke, rc={rc}')
    return mids, written


def probe(path: Path) -> dict:
    raw = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries',
        'format=duration:stream=codec_type,codec_name,profile,width,height,pix_fmt,avg_frame_rate,sample_rate,channels',
        '-of', 'json', str(path),
    ], text=True)
    return json.loads(raw)


def audio_mean_db(path: Path) -> float:
    proc = subprocess.run(
        ['ffmpeg', '-v', 'info', '-i', str(path), '-af', 'volumedetect', '-f', 'null', '-'],
        capture_output=True, text=True,
    )
    blob = proc.stderr
    match = re.search(r'mean_volume:\s*(-?\d+(?:\.\d+)?) dB', blob)
    if not match:
        raise SystemExit(f'could not read loudness of {path.name}\n{blob[-400:]}')
    return float(match.group(1))


def write_licence(path: Path, music: Path):
    digest = hashlib.sha256(music.read_bytes()).hexdigest()
    marker = music.with_suffix('.downloaded.txt')
    downloaded = marker.read_text().strip() if marker.exists() else date.today().isoformat()
    duration = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=nw=1:nk=1', str(music),
    ], text=True).strip()
    path.write_text(
        f'''# Music licence proof

This Reel uses one music bed. No other track, voiceover, or TTS.

- Track: City Loop
- Author: wipics
- Source page: {MUSIC_PAGE}
- File downloaded: {MUSIC_URL}
- Terms: CC0 1.0 Universal (public domain). The person who associated the work with this deed has dedicated it to the public domain by waiving all of their rights to the work worldwide under copyright law, including all related and neighbouring rights, to the extent allowed by law. You can copy, modify, distribute and perform the work, even for commercial purposes, all without asking permission. Deed: https://creativecommons.org/publicdomain/zero/1.0/
- Download date: {downloaded}
- File duration: {duration} seconds
- SHA-256: `{digest}`
- Reference proof: {Path(os.path.relpath(HERE / 'licence' / 'CITY_LOOP_LICENCE_PROOF.md', start=path.parent)).as_posix()}

No attribution is required under CC0. The uploader's authorship claim is not independently verified.
'''
    )


def deliver_dir(spec, spec_path: Path) -> tuple[Path, str]:
    deliver = spec.get('deliver') or {}
    if deliver.get('dir'):
        return HERE / deliver['dir'], deliver.get('stem') or spec_path.stem
    return OUT_DIR, spec_path.stem


def write_frame_strip(paths: list[Path], dest: Path, width: int = 340) -> None:
    frames = []
    height = round(width * H / W)
    for path in paths:
        frames.append(Image.open(path).convert('RGB').resize((width, height), Image.Resampling.LANCZOS))
    sheet = Image.new('RGB', (width * len(frames), height), BG)
    for i, frame in enumerate(frames):
        sheet.paste(frame, (i * width, 0))
    dest.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(dest)


def extract_frames(mp4: Path, count: int, dest: Path) -> list[Path]:
    dest.mkdir(parents=True, exist_ok=True)
    raw = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
        '-of', 'default=nw=1:nk=1', str(mp4),
    ], text=True).strip()
    duration = float(raw)
    paths = []
    for i in range(count):
        # Sit inside each slice so a fade does not dominate the sheet.
        timestamp = (i + 0.35) * duration / count
        path = dest / f'frame_{i+1:02d}.png'
        subprocess.run([
            'ffmpeg', '-v', 'error', '-y', '-ss', f'{timestamp:.3f}',
            '-i', str(mp4), '-frames:v', '1', str(path),
        ], check=True)
        paths.append(path)
    return paths


def render_p6() -> None:
    """Drop 'Every' from the EP5 title band. The rest of the pin is unchanged."""
    src_path = HERE / 'assets' / 'pins' / 'EP5.png'
    if not src_path.is_file():
        raise SystemExit(f'missing pin {src_path}')
    original = Image.open(src_path).convert('RGB')
    if original.size != (1000, 1500):
        raise SystemExit(f'EP5 is {original.size}, expected 1000x1500')
    im = original.copy()
    d = ImageDraw.Draw(im)
    # Title ink sits between the ETSY FEES pill and the mint subtitle.
    d.rectangle((40, 165, 960, 348), fill=BG)
    jk, _inn = ensure_fonts()
    lines = ('Etsy fees worked', 'out per order')
    size = 72
    fnt = font(jk, size, 800)
    gap = 18
    heights = []
    for line in lines:
        _b, _tw, th = _measure(line, fnt)
        heights.append(th)
    block = sum(heights) + gap
    yy = 165 + (348 - 165 - block) // 2
    for line, th in zip(lines, heights):
        b, tw, _th = _measure(line, fnt)
        x = (1000 - tw) // 2
        d.text((x - b[0], yy - b[1]), line, font=fnt, fill=WHITE)
        yy += th + gap
    out = HERE / 'out' / 'xmas26' / 'P6'
    out.mkdir(parents=True, exist_ok=True)
    dest = out / 'EP5_fees_worked_out.png'
    im.save(dest)
    before = np.array(original)
    after = np.array(im)
    mask = np.ones(before.shape[:2], dtype=bool)
    mask[165:349, 40:961] = False
    changed = int(np.any(before[mask] != after[mask], axis=-1).sum())
    if changed:
        raise SystemExit(f'P6 changed {changed} pixels outside the title band')
    preview = im.resize((340, 510), Image.Resampling.LANCZOS)
    preview.save(out / 'EP5_fees_worked_out.340.png')
    (out / 'P6_check.json').write_text(json.dumps({
        'source': 'assets/pins/EP5.png',
        'output': 'out/xmas26/P6/EP5_fees_worked_out.png',
        'size': [1000, 1500],
        'title': 'Etsy fees worked out per order',
        'pixels_changed_outside_title_band': changed,
    }, indent=2) + '\n')
    print(f'wrote {dest.name} title band only, outside pixels changed {changed}')


def render_endcard_proofs(jk: str, inn: str) -> None:
    """Settled frames of the shared end card, service and book."""
    out = HERE / 'out' / 'xmas26' / 'N4'
    out.mkdir(parents=True, exist_ok=True)
    apply_safe_zone({'safe_zone': 'v2'})
    for variant in ('service', 'book'):
        base, layers, _extra = layout_endcard_v2({'variant': variant}, jk, inn)
        frame = compose(base, layers, 2.0)
        assert_text_contrast(frame, layers, 1)
        path = out / f'endcard_v2_{variant}.png'
        frame.save(path)
        bounds = [{
            'scene': 1,
            'name': layer.name,
            'y_top': layer.y_ink_top,
            'y_bottom': layer.y_ink_bottom,
            'x_left': layer.x_ink_left,
            'x_right': layer.x_ink_right,
            'size': layer.size,
        } for layer in layers]
        (out / f'endcard_v2_{variant}.text_bounds.json').write_text(json.dumps({
            'safe_zone': 'v2',
            'variant': variant,
            'elements': bounds,
        }, indent=2) + '\n')
        print(f'end card proof {path.name}')


def render_one(spec_path: Path, jk: str, inn: str, stills_only: bool) -> dict | None:
    spec = json.loads(spec_path.read_text())
    if spec.get('status') == 'blocked':
        print(f'skip {spec_path.name}: {spec.get("blocked_reason", "blocked")}')
        return None
    apply_safe_zone(spec)
    scenes, bounds, duration, total = build_scenes(spec, jk, inn)
    out_dir, stem = deliver_dir(spec, spec_path)
    work = WORK / stem
    still_paths = render_stills(spec, scenes, work)
    for i, path in enumerate(still_paths, start=1):
        verify_frame(path, i)
    bounds_doc = {
        'safe_zone': spec.get('safe_zone', 'v1'),
        'duration_s': duration,
        'frames': total,
        'elements': bounds,
    }
    (work / 'text_bounds.json').write_text(json.dumps(bounds_doc, indent=2) + '\n')
    hook_lines = []
    for raw in spec['scenes'][0].get('lines', []):
        hook_lines.append(raw['text'] if isinstance(raw, dict) else raw)
    info = {
        'asset_id': spec['asset_id'],
        'template_id': spec['template_id'],
        'date': spec['date'],
        'weekday': spec.get('weekday', ''),
        'file': f'{stem}.mp4' if not spec.get('deliver') else f'{stem}.mp4',
        'duration_s': round(duration, 3),
        'frames': total,
        'captions': spec['captions'],
        'links': spec['links'],
        'hook': ' / '.join(hook_lines),
        'compliance': spec.get('compliance', ''),
        'price': spec.get('price', ''),
    }
    if stills_only:
        if spec.get('deliver'):
            preview = out_dir / 'preview'
            preview.mkdir(parents=True, exist_ok=True)
            for i, path in enumerate(still_paths, start=1):
                image = Image.open(path).convert('RGB')
                image.save(preview / f'{i:02d}_full.png')
                image.resize((340, round(340 * H / W)), Image.Resampling.LANCZOS).save(preview / f'{i:02d}_340.png')
            write_frame_strip(still_paths, preview / 'strip_340.png')
        print(f'stills {stem} {duration:.2f}s')
        return info
    out_dir.mkdir(parents=True, exist_ok=True)
    out_mp4 = out_dir / f'{stem}.mp4'
    mids, written = encode(spec, scenes, duration, out_mp4)
    if written != total:
        raise SystemExit(f'frame count {written} != {total} for {stem}')
    mid_paths = []
    for i, im in mids.items():
        path = work / f'0{i+1}_mid.png'
        im.save(path)
        verify_frame(path, i + 1)
        mid_paths.append(path)
    cover = out_dir / f'{stem}.cover.png'
    contact = out_dir / f'{stem}.contact.png'
    # Cover is the settled hook, the frame people see as the thumbnail.
    Image.open(still_paths[0]).save(cover, optimize=True)
    contact_sheet(mid_paths).save(contact, optimize=True)
    if spec.get('deliver'):
        write_frame_strip(still_paths, out_dir / f'{stem}.340.png')
        frames = extract_frames(out_mp4, 12, work / 'frames12')
        contact_sheet(frames).save(out_dir / f'{stem}.contact12.png')
        (out_dir / 'text_bounds.json').write_text(json.dumps(bounds_doc, indent=2) + '\n')
        (out_dir / spec_path.name).write_text(spec_path.read_text())
    info['qa_frames'] = [
        str(mid_paths[0]),
        str(mid_paths[len(mid_paths) // 2]),
        str(mid_paths[-1]),
    ]
    write_licence(out_dir / f'{stem}.LICENCE_PROOF.md', MUSIC)
    meta = probe(out_mp4)
    streams = meta['streams']
    video = next(s for s in streams if s['codec_type'] == 'video')
    audio = next(s for s in streams if s['codec_type'] == 'audio')
    got = float(meta['format']['duration'])
    if video.get('width') != W or video.get('height') != H:
        raise SystemExit(f'{stem} is {video.get("width")}x{video.get("height")}')
    if spec.get('deliver'):
        if video.get('profile') != 'High':
            raise SystemExit(f'{stem} profile is {video.get("profile")}')
        if video.get('pix_fmt') != 'yuv420p':
            raise SystemExit(f'{stem} pix_fmt is {video.get("pix_fmt")}')
        if str(audio.get('sample_rate')) != '48000' or audio.get('channels') != 2:
            raise SystemExit(f'{stem} audio is {audio.get("sample_rate")} Hz {audio.get("channels")} ch')
    if audio.get('codec_name') != 'aac':
        raise SystemExit(f'{stem} audio is {audio.get("codec_name")}')
    if abs(got - duration) > 0.15:
        raise SystemExit(f'{stem} duration {got} != {duration}')
    mean_db = audio_mean_db(out_mp4)
    if mean_db < -30:
        raise SystemExit(f'{stem} music is too quiet ({mean_db} dB)')
    info['mean_volume_db'] = mean_db
    info['probed_duration_s'] = round(got, 3)
    print(f'wrote {out_mp4.name} {got:.2f}s mean {mean_db:.1f} dB')
    return info


def write_schedule(rows: list[dict]):
    lines = [
        '# Reel schedule — 17 to 27 November 2026',
        '',
        'One music-only Reel per posting weekday. 16 November is already filled and is not in this batch.',
        'Post around 12:30 Europe/London. Same master on Facebook, Instagram and TikTok; captions and links differ.',
        'Do not publish from this file until the slot is confirmed empty.',
        '',
        'Music on every file: City Loop by wipics, CC0. See each `*.LICENCE_PROOF.md` and `../licence/CITY_LOOP_LICENCE_PROOF.md`.',
        '',
    ]
    for row in sorted(rows, key=lambda r: r['date']):
        y, m, d = row['date'].split('-')
        months = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
        when = f"{row['weekday']} {int(d)} {months[int(m)]} {y}"
        length = row.get('probed_duration_s', row['duration_s'])
        lines += [
            f'## {when}',
            '',
            f'- Date: {row["date"]}',
            f'- template_id: `{row["template_id"]}`',
            f'- asset_id: `{row["asset_id"]}`',
            f'- File: `{row["file"]}`',
            f'- Length: {length:.2f}s',
            f'- Cover: `{Path(row["file"]).stem}.cover.png`',
            f'- QA contact sheet: `{Path(row["file"]).stem}.contact.png`',
            f'- Licence: `{Path(row["file"]).stem}.LICENCE_PROOF.md`',
            '',
            '### Facebook caption',
            '',
            row['captions']['facebook'].strip(),
            '',
            '### Instagram and TikTok caption',
            '',
            row['captions']['instagram_tiktok'].strip(),
            '',
            '### Links',
            '',
        ]
        for key, url in row['links'].items():
            lines.append(f'- {key}: {url}')
        lines.append('')
    (OUT_DIR / 'SCHEDULE.md').write_text('\n'.join(lines))


DEC_DATES = {
    '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04',
    '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11',
    '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18',
}


def write_dec_schedule(rows: list[dict]):
    lines = [
        '# Reel schedule — 30 November to 18 December 2026',
        '',
        'One music-only Reel per posting weekday. Post around 12:30 Europe/London.',
        'Same master on Facebook, Instagram and TikTok; captions and links differ.',
        'Do not publish from this file until the slot is confirmed empty.',
        'The 17–27 November Reels are unchanged.',
        '',
        'Music on every file: City Loop by wipics, CC0. See each `*.LICENCE_PROOF.md` and `../licence/CITY_LOOP_LICENCE_PROOF.md`.',
        '',
        'Book Reels on 2 December (SA guide) and 16 December (Receipt and Accounts Log): Compliance pre-check required before scheduling.',
        '',
        'Contact sheet, hook / middle scene / end card: `CONTACT_2026-11-30_to_12-18.png`.',
        '',
        '| Date | template_id | asset_id | Length |',
        '| --- | --- | --- | --- |',
    ]
    months = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    ordered = sorted(rows, key=lambda r: r['date'])
    for row in ordered:
        length = row.get('probed_duration_s', row['duration_s'])
        lines.append(f'| {row["date"]} | `{row["template_id"]}` | `{row["asset_id"]}` | {length:.2f}s |')
    lines.append('')
    for row in ordered:
        y, m, d = row['date'].split('-')
        when = f"{row['weekday']} {int(d)} {months[int(m)]} {y}"
        length = row.get('probed_duration_s', row['duration_s'])
        lines += [
            f'## {when}',
            '',
            f'- Date: {row["date"]}',
            f'- template_id: `{row["template_id"]}`',
            f'- asset_id: `{row["asset_id"]}`',
            f'- File: `{row["file"]}`',
            f'- Length: {length:.2f}s',
            f'- Hook: {row.get("hook", "")}',
            f'- Cover: `{Path(row["file"]).stem}.cover.png`',
            f'- QA contact sheet: `{Path(row["file"]).stem}.contact.png`',
            f'- Licence: `{Path(row["file"]).stem}.LICENCE_PROOF.md`',
            '',
        ]
        if row.get('compliance'):
            lines += [f'**{row["compliance"]}**', '']
        captions = row['captions']
        tiktok = captions.get('tiktok', '')
        if tiktok and tiktok.strip() != captions['facebook'].strip():
            lines += ['### Facebook caption', '', captions['facebook'].strip(), '', '### TikTok caption', '', tiktok.strip(), '']
        elif tiktok:
            lines += ['### Facebook and TikTok caption', '', captions['facebook'].strip(), '']
        else:
            lines += ['### Facebook caption', '', captions['facebook'].strip(), '']
        ig = captions.get('instagram') or captions.get('instagram_tiktok', '')
        heading = '### Instagram caption' if captions.get('instagram') else '### Instagram and TikTok caption'
        lines += [heading, '', ig.strip(), '', '### Links', '']
        for key, url in row['links'].items():
            lines.append(f'- {key}: {url}')
        lines.append('')
    path = OUT_DIR / 'SCHEDULE_2026-11-30_to_12-18.md'
    path.write_text('\n'.join(lines))
    print(f'wrote {path.name}')


def write_batch_contact(rows: list[dict]):
    """One sheet: hook, middle scene and end card for each Reel in this batch."""
    ordered = sorted(rows, key=lambda r: r['date'])
    cell_w, cell_h = 270, 480
    label_h = 52
    sheet = Image.new('RGB', (cell_w * 3, (cell_h + label_h) * len(ordered)), BG)
    draw = ImageDraw.Draw(sheet)
    fnt = font(str(JK_FILE), 22, 700)
    small = font(str(IN_FILE), 18, 600)
    for i, row in enumerate(ordered):
        frames = row.get('qa_frames') or []
        if len(frames) != 3:
            raise SystemExit(f'{row["file"]} is missing first/middle/last frames')
        y0 = i * (cell_h + label_h)
        draw.text((16, y0 + 8), f"{row['date']}  {row['weekday']}", font=fnt, fill=MINT)
        draw.text((16, y0 + 30), row['template_id'], font=small, fill=WHITE)
        for c, src in enumerate(frames):
            im = Image.open(src).convert('RGB').resize((cell_w, cell_h), Image.Resampling.LANCZOS)
            sheet.paste(im, (c * cell_w, y0 + label_h))
    out = OUT_DIR / 'CONTACT_2026-11-30_to_12-18.png'
    sheet.save(out, optimize=True)
    print(f'wrote {out.name} {sheet.size[0]}x{sheet.size[1]}')


def main(argv: list[str]):
    stills_only = '--stills' in argv
    proof = '--endcard-v2-proof' in argv
    p6 = '--p6' in argv
    args = [a for a in argv if a not in ('--stills', '--endcard-v2-proof', '--p6')]
    jk, inn = ensure_fonts()
    if p6:
        render_p6()
        if not args and not proof:
            return
    if proof:
        render_endcard_proofs(jk, inn)
        if not args:
            return
    # The 17–27 November Reels are finished. A bare run must not rewrite them.
    protected = {f'2026-11-{d:02d}' for d in (17, 18, 19, 20, 23, 24, 25, 26, 27)}
    if not args:
        spec_paths = [p for p in sorted(SPECS.glob('*.json')) if p.name[:10] not in protected]
    else:
        spec_paths = [Path(a) if Path(a).is_absolute() else HERE / a for a in args]
    if not spec_paths:
        raise SystemExit(f'no specs in {SPECS}')
    if not stills_only:
        ensure_music()
    rows = []
    for path in spec_paths:
        row = render_one(path, jk, inn, stills_only)
        if row is not None:
            rows.append(row)
    if stills_only or not rows:
        return
    nov_dates = {f'2026-11-{d:02d}' for d in (17, 18, 19, 20, 23, 24, 25, 26, 27)}
    got_dates = {r['date'] for r in rows}
    # A full run now includes both batches. Do not fold December into the
    # November schedule, and do not rewrite November when only December was rendered.
    if got_dates == nov_dates:
        write_schedule(rows)
        print(f'wrote {OUT_DIR / "SCHEDULE.md"}')
    elif got_dates == DEC_DATES:
        write_dec_schedule(rows)
        write_batch_contact(rows)
    elif got_dates == nov_dates | DEC_DATES:
        dec_rows = [r for r in rows if r['date'] in DEC_DATES]
        write_dec_schedule(dec_rows)
        write_batch_contact(dec_rows)
        print('left SCHEDULE.md unchanged')


if __name__ == '__main__':
    main(sys.argv[1:])
