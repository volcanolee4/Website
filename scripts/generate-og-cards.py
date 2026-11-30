#!/usr/bin/env python
"""Generate 1200x630 social share cards (og:image) for every site route.

Why: the product photos are 750x750 squares. twitter:card is
summary_large_image, which crops a square to a thin centre band on LinkedIn,
WhatsApp, X and Slack. Each card here is a 1200x630 composition: product photo
on a light panel, category + name + spec on the right, white brand footer with
the real black/red logo (never reversed, never recoloured).

Output: apps/web/public/og/{home,products-index,about,contact,catalogue}.jpg
        apps/web/public/og/products/<id>.jpg
        apps/web/public/og/categories/<slug>.jpg

Usage (needs pillow + fonttools + brotli):
    uv run --with pillow --with fonttools --with brotli python scripts/generate-og-cards.py
    ... --only 6400-a,indexing-plunger,home    # render a sample set
Re-run after adding or renaming a product, then commit the JPGs.
"""
import json
import os
import sys
import tempfile

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from fontTools.ttLib import TTFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, 'apps', 'web')
PUB = os.path.join(WEB, 'public')
OUT = os.path.join(PUB, 'og')
FONT_SRC = os.path.join(PUB, 'fonts')

W, H = 1200, 630
NAVY = (10, 22, 36)
NAVY_TOP = (15, 32, 54)
ORANGE = (233, 93, 12)
PANEL = (240, 240, 240)
MUTED = (157, 176, 198)
WHITE = (255, 255, 255)
INK = (24, 30, 38)

TMP = tempfile.mkdtemp(prefix='ogfonts_')


def font(name, size):
    """Decompress the self-hosted woff2 once, cache the ttf."""
    ttf = os.path.join(TMP, name + '.ttf')
    if not os.path.exists(ttf):
        f = TTFont(os.path.join(FONT_SRC, name + '.woff2'))
        f.flavor = None
        f.save(ttf)
    return ImageFont.truetype(ttf, size)


def wrap(draw, text, fnt, max_w, max_lines):
    words = text.split()
    lines, cur = [], ''
    for word in words:
        trial = (cur + ' ' + word).strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
            if len(lines) == max_lines:
                break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    # Drop anything that did not fit, then mark the cut.
    if ' '.join(lines) != text:
        lines[-1] = lines[-1].rstrip(' .,;:-') + '…'
    return lines


def tracked(draw, xy, text, fnt, fill, tracking):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking


def fit_name(draw, text, max_w, max_lines=3, hi=62, lo=34):
    for size in range(hi, lo - 1, -2):
        fnt = font('barlowcondensed-700', size)
        lines = wrap(draw, text, fnt, max_w, max_lines)
        if ' '.join(lines).replace('…', '') == text or len(lines) <= max_lines:
            if all(draw.textlength(l, font=fnt) <= max_w for l in lines):
                return fnt, lines
    fnt = font('barlowcondensed-700', lo)
    return fnt, wrap(draw, text, fnt, max_w, max_lines)


def background():
    im = Image.new('RGB', (W, H), NAVY)
    d = ImageDraw.Draw(im)
    for y in range(H):
        t = min(y / (H * 0.62), 1.0)
        c = tuple(round(NAVY_TOP[i] + (NAVY[i] - NAVY_TOP[i]) * t) for i in range(3))
        d.line([(0, y), (W, y)], fill=c)
    # Faint engineering grid.
    for x in range(0, W, 96):
        d.line([(x, 0), (x, 540)], fill=(255, 255, 255, 0), width=1)
    grid = Image.new('RGB', (W, 540), NAVY)
    gd = ImageDraw.Draw(grid)
    for x in range(0, W, 96):
        gd.line([(x, 0), (x, 540)], fill=(19, 34, 54))
    for y in range(0, 540, 96):
        gd.line([(0, y), (W, y)], fill=(19, 34, 54))
    im.paste(grid, (0, 0))
    # Warm glow behind the photo panel.
    glow = Image.new('L', (W, H), 0)
    ImageDraw.Draw(glow).ellipse([-340, -40, 520, 560], fill=22)
    glow = glow.filter(ImageFilter.GaussianBlur(110))
    im.paste(Image.new('RGB', (W, H), ORANGE), (0, 0), glow)
    return im


def product_panel(im, photo_path, fit='contain'):
    """Light panel + product photo. The panel takes the photo's own corner
    colour so a 750x750 studio shot never shows a tone seam against the card."""
    px, py, pw = 64, 46, 432
    ph = None
    if photo_path and os.path.exists(photo_path):
        ph = Image.open(photo_path)
        if ph.mode in ('RGBA', 'P'):
            ph = ph.convert('RGBA')
            bg = Image.new('RGB', ph.size, (240, 240, 240))
            bg.paste(ph, (0, 0), ph)
            ph = bg
        else:
            ph = ph.convert('RGB')

    fill = (240, 240, 240)
    if ph is not None:
        w, h = ph.size
        corners = [ph.getpixel((2, 2)), ph.getpixel((w - 3, 2)),
                   ph.getpixel((2, h - 3)), ph.getpixel((w - 3, h - 3))]
        fill = tuple(sorted(c[i] for c in corners)[1] for i in range(3))

    panel = Image.new('RGB', (pw, pw), fill)
    if ph is not None:
        if fit == 'cover':
            k = max(pw / ph.width, pw / ph.height)
            ph = ph.resize((max(1, int(ph.width * k)), max(1, int(ph.height * k))), Image.LANCZOS)
            left = (ph.width - pw) // 2
            top = (ph.height - pw) // 2
            panel.paste(ph.crop([left, top, left + pw, top + pw]), (0, 0))
        else:
            box = pw - 24
            k = min(box / ph.width, box / ph.height)
            ph = ph.resize((max(1, int(ph.width * k)), max(1, int(ph.height * k))), Image.LANCZOS)
            panel.paste(ph, ((pw - ph.width) // 2, (pw - ph.height) // 2))
    im.paste(panel, (px, py))
    return px + pw, py + pw


def footer(im, right_text):
    top = 528
    d = ImageDraw.Draw(im)
    d.rectangle([0, top, W, H], fill=WHITE)
    d.rectangle([0, top, W, top + 4], fill=ORANGE)
    logo_path = os.path.join(PUB, 'images', 'logo-a.webp')
    if os.path.exists(logo_path):
        logo = Image.open(logo_path).convert('RGB')
        # The brand file has a wide white margin; trim it so the mark reads at
        # footer scale without shrinking the wordmark.
        box = logo.convert('L').point(lambda v: 0 if v > 244 else 255).getbbox()
        if box:
            logo = logo.crop((max(0, box[0] - 8), max(0, box[1] - 8),
                              min(logo.width, box[2] + 8), min(logo.height, box[3] + 8)))
        lh = 58
        logo = logo.resize((int(logo.width * lh / logo.height), lh), Image.LANCZOS)
        im.paste(logo, (56, top + (H - top - lh) // 2))
    f = font('barlowcondensed-600', 34)
    fsmall = font('barlow-400', 21)
    tw = d.textlength(right_text, font=f)
    d.text((W - 56 - tw, top + 22), right_text, font=f, fill=INK)
    sub = 'ISO 9001:2015 · Since 2009 · Ningbo, China'
    sw = d.textlength(sub, font=fsmall)
    d.text((W - 56 - sw, top + 66), sub, font=fsmall, fill=(122, 130, 140))


def card(out_path, photo, eyebrow, title, spec, footer_right, fit='contain'):
    im = background()
    draw = ImageDraw.Draw(im)
    right_x, _ = product_panel(im, photo, fit)
    x = 596
    max_w = 1136 - x
    draw.line([(right_x + 44, 46), (right_x + 44, 486)], fill=(38, 54, 74), width=2)

    f_eyebrow = font('barlowcondensed-600', 22)
    name_font, name_lines = fit_name(draw, title, max_w, 3)
    name_lines = name_lines[:3]
    spec_lines = wrap(draw, spec, font('barlow-400', 22), max_w, 2)[:2] if spec else []

    name_lh = int(name_font.size * 1.02)
    block_h = 28 + 12 + name_lh * len(name_lines) + (24 + 31 * len(spec_lines) if spec_lines else 0) + 30
    top = 46
    bottom = 486
    y = top + max(0, (bottom - top - block_h) // 2)

    tracked(draw, (x, y), eyebrow.upper(), f_eyebrow, ORANGE, 3.4)
    y += 28 + 12
    for line in name_lines:
        draw.text((x, y), line, font=name_font, fill=WHITE)
        y += name_lh
    if spec_lines:
        y += 14
        fspec = font('barlow-400', 22)
        for line in spec_lines:
            draw.text((x, y), line, font=fspec, fill=MUTED)
            y += 31
    y += 26
    draw.rectangle([x, y, x + 88, y + 4], fill=ORANGE)

    footer(im, footer_right)
    im.save(out_path, 'JPEG', quality=84, optimize=True, progressive=True)
    return os.path.getsize(out_path)


def main():
    only = None
    if '--only' in sys.argv:
        only = set(sys.argv[sys.argv.index('--only') + 1].split(','))
    root = os.path.join(OUT)
    os.makedirs(os.path.join(root, 'products'), exist_ok=True)
    os.makedirs(os.path.join(root, 'categories'), exist_ok=True)

    products = json.load(open(os.path.join(WEB, 'src/content/products.json'), encoding='utf-8'))['products']
    categories = json.load(open(os.path.join(WEB, 'src/content/categories.json'), encoding='utf-8'))['categories']
    cat_names = {c['slug']: c['name'] for c in categories}

    def want(key):
        return only is None or key in only

    total = 0
    written = 0
    for p in products:
        if not want(p['id']):
            continue
        spec = (p.get('spec') or '').replace('·', '·')
        size = card(
            os.path.join(root, 'products', f"{p['id']}.jpg"),
            os.path.join(PUB, p['image'].lstrip('/')),
            cat_names.get(p['category'], p['category']),
            p['name'],
            spec,
            f"hygoal.com/products/{p['id']}/",
        )
        total += size
        written += 1

    for c in categories:
        if not want(c['slug']):
            continue
        size = card(
            os.path.join(root, 'categories', f"{c['slug']}.jpg"),
            os.path.join(PUB, c['image'].lstrip('/')),
            'Product range',
            c['name'],
            c.get('blurb', ''),
            f"hygoal.com/{c['slug']}/",
        )
        total += size
        written += 1

    static_cards = [
        ('home', '/images/1698647051683fb62bd92b8dd7ed94e44ded91fdc23be.png',
         'Precision machine components', 'Engineered to Hold. Built to Last.',
         'Indexing plungers, leveling feet and cam levers to DIN/GN standards.', 'hygoal.com'),
        ('products-index', '/images/170107883515732fdccd81899e30be3b4860cec3169a1.png',
         'Product range', '34 Series of Standard Machine Components',
         'Indexing plungers, leveling feet, cam levers and custom machined parts.', 'hygoal.com/products/'),
        ('about', '/images/factory2-By8e9.jpg',
         'About HYGOAL', 'Manufacturing in Ningbo Since 2009',
         'Own machining, OEM / ODM to drawing, export to 40+ countries.', 'hygoal.com/about/'),
        ('contact', '/images/1698647051683fb62bd92b8dd7ed94e44ded91fdc23be.png',
         'Contact', 'Request a Quotation Within 48 Hours',
         'Send the part number, drawing or quantity — we quote to your port.', 'hygoal.com/contact/'),
        ('catalogue', '/images/catalogue-cover.jpg',
         'Catalogue 2026', 'HYGOAL Product Catalogue (PDF)',
         '40 pages: 34 series with full metric and inch size tables.', 'hygoal.com/catalogue/'),
    ]
    for key, photo, eyebrow, title, spec, right in static_cards:
        if not want(key):
            continue
        size = card(os.path.join(root, f'{key}.jpg'), os.path.join(PUB, photo.lstrip('/')),
                    eyebrow, title, spec, right, fit='cover' if key == 'about' else 'contain')
        total += size
        written += 1

    print(f'wrote {written} cards, {total/1024:.0f} KB total -> {root}')


if __name__ == '__main__':
    main()
