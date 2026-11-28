"""Dynamic 9:19.5 iPhone Lockscreen Wallpaper generator for iOS Shortcuts.

Composites the user's latest Locket moment + sender + caption + posting streak onto an
iPhone 1170x2532 (9:19.5) wallpaper with a clean dark blurred ambient background and a
reserved top zone for the iOS Lock Screen clock and date widgets.
"""
from __future__ import annotations

import io
from pathlib import Path
from typing import Optional

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont, ImageOps

WALLPAPER_W = 1170
WALLPAPER_H = 2532

_FONT_CANDIDATES_BOLD = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "C:/Windows/Fonts/segoeuib.ttf",
    "C:/Windows/Fonts/arialbd.ttf",
)
_FONT_CANDIDATES_REG = (
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
    "C:/Windows/Fonts/segoeui.ttf",
    "C:/Windows/Fonts/arial.ttf",
)


def _load_font(size: int, *, bold: bool = False) -> ImageFont.ImageFont:
    candidates = _FONT_CANDIDATES_BOLD if bold else _FONT_CANDIDATES_REG
    for path in candidates:
        if Path(path).is_file():
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


def _truncate_text(draw: ImageDraw.ImageDraw, text: str, font: ImageFont.ImageFont, max_w: int) -> str:
    clean = " ".join((text or "").split())
    if not clean:
        return ""
    if draw.textlength(clean, font=font) <= max_w:
        return clean
    while len(clean) > 3 and draw.textlength(clean + "…", font=font) > max_w:
        clean = clean[:-1]
    return clean.rstrip() + "…"


def _rounded_mask(w: int, h: int, r: int) -> Image.Image:
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=r, fill=255)
    return mask


def render_lockscreen_wallpaper(
    photo_bytes: Optional[bytes],
    *,
    sender_name: str = "Locket",
    caption: str = "",
    streak: int = 0,
    date_label: str = "",
) -> bytes:
    """Render an 1170x2532 (9:19.5) JPEG lockscreen wallpaper."""
    photo: Optional[Image.Image] = None
    if photo_bytes:
        try:
            src = Image.open(io.BytesIO(photo_bytes))
            photo = ImageOps.exif_transpose(src).convert("RGB")
        except Exception:
            photo = None

    # 1. Background canvas (blurred darkened ambient photo or sleek obsidian gold gradient)
    if photo is not None:
        bg = ImageOps.fit(photo, (WALLPAPER_W, WALLPAPER_H), method=Image.LANCZOS)
        bg = bg.filter(ImageFilter.GaussianBlur(radius=54))
        bg = ImageEnhance.Brightness(bg).enhance(0.32)
        bg = ImageEnhance.Color(bg).enhance(1.18)
    else:
        bg = Image.new("RGB", (WALLPAPER_W, WALLPAPER_H), (14, 14, 18))
        d_bg = ImageDraw.Draw(bg)
        for y in range(0, WALLPAPER_H, 4):
            t = y / WALLPAPER_H
            r_c = int(16 + 18 * (1 - abs(t - 0.45)))
            g_c = int(15 + 14 * (1 - abs(t - 0.45)))
            b_c = int(20 + 10 * (1 - t))
            d_bg.rectangle((0, y, WALLPAPER_W, y + 4), fill=(r_c, g_c, b_c))

    canvas = bg.convert("RGBA")

    # Subtle top & bottom readability gradient (keeps iOS clock & bottom buttons crystal clear)
    grad = Image.new("RGBA", (WALLPAPER_W, WALLPAPER_H), (0, 0, 0, 0))
    dg = ImageDraw.Draw(grad)
    for y in range(0, 760, 4):
        alpha = int(150 * (1.0 - y / 760.0))
        dg.rectangle((0, y, WALLPAPER_W, y + 4), fill=(0, 0, 0, alpha))
    for y in range(1950, WALLPAPER_H, 4):
        alpha = int(170 * ((y - 1950) / (WALLPAPER_H - 1950)))
        dg.rectangle((0, y, WALLPAPER_W, y + 4), fill=(0, 0, 0, alpha))
    canvas = Image.alpha_composite(canvas, grad)

    # 2. Framed square Locket photo centered below the iOS Lock Screen clock zone
    card_side = 940
    card_x = (WALLPAPER_W - card_side) // 2
    card_y = 830
    card_r = 76

    # Soft drop shadow under card
    shadow_layer = Image.new("RGBA", (WALLPAPER_W, WALLPAPER_H), (0, 0, 0, 0))
    ds = ImageDraw.Draw(shadow_layer)
    ds.rounded_rectangle(
        (card_x + 4, card_y + 22, card_x + card_side - 4, card_y + card_side + 22),
        radius=card_r,
        fill=(0, 0, 0, 165),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=34))
    canvas = Image.alpha_composite(canvas, shadow_layer)

    if photo is not None:
        sq = ImageOps.fit(photo, (card_side, card_side), method=Image.LANCZOS).convert("RGBA")
    else:
        sq = Image.new("RGBA", (card_side, card_side), (28, 28, 34, 255))
        dp = ImageDraw.Draw(sq)
        f_ph = _load_font(54, bold=True)
        msg = "Chưa có khoảnh khắc mới"
        tw = dp.textlength(msg, font=f_ph)
        dp.text(((card_side - tw) / 2, card_side / 2 - 30), msg, font=f_ph, fill=(255, 198, 41, 230))

    # Crisp glass inner border + rounded clip
    mask = _rounded_mask(card_side, card_side, card_r)
    canvas.paste(sq, (card_x, card_y), mask)

    overlay = Image.new("RGBA", (WALLPAPER_W, WALLPAPER_H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    draw.rounded_rectangle(
        (card_x, card_y, card_x + card_side, card_y + card_side),
        radius=card_r,
        outline=(255, 255, 255, 72),
        width=5,
    )

    # 3. Caption pill overlaid neatly near bottom of photo (like native Locket widget)
    font_cap = _load_font(40, bold=True)
    clean_cap = _truncate_text(draw, caption, font_cap, card_side - 140)
    if clean_cap:
        cap_w = int(draw.textlength(clean_cap, font=font_cap))
        pill_w = min(card_side - 72, cap_w + 74)
        pill_h = 84
        pill_x = (WALLPAPER_W - pill_w) // 2
        pill_y = card_y + card_side - pill_h - 36
        draw.rounded_rectangle(
            (pill_x, pill_y, pill_x + pill_w, pill_y + pill_h),
            radius=pill_h // 2,
            fill=(14, 14, 18, 188),
            outline=(255, 255, 255, 50),
            width=2,
        )
        draw.text(
            ((WALLPAPER_W - cap_w) / 2, pill_y + 18),
            clean_cap,
            font=font_cap,
            fill=(255, 255, 255, 245),
        )

    # 4. Sender & Streak glass pills below the photo card
    info_y = card_y + card_side + 54
    font_meta = _load_font(38, bold=True)
    font_sub = _load_font(30, bold=False)

    sender_clean = _truncate_text(draw, sender_name or "Locket", font_meta, 560)
    streak_int = max(0, int(streak or 0))
    streak_text = f"Chuỗi {streak_int} ngày" if streak_int > 0 else "Locket Live"

    # Left pill: sender name · Right pill: glowing gold streak badge
    s_w = int(draw.textlength(sender_clean, font=font_meta)) + 68
    st_w = int(draw.textlength(streak_text, font=font_meta)) + 84
    gap = 24
    total_w = s_w + gap + st_w
    if total_w > card_side:
        s_w = min(s_w, card_side - st_w - gap)
        total_w = s_w + gap + st_w
    start_x = (WALLPAPER_W - total_w) // 2
    pill_h = 84

    # Sender pill
    draw.rounded_rectangle(
        (start_x, info_y, start_x + s_w, info_y + pill_h),
        radius=pill_h // 2,
        fill=(28, 28, 34, 200),
        outline=(255, 255, 255, 42),
        width=2,
    )
    sender_fit = _truncate_text(draw, sender_clean, font_meta, s_w - 44)
    sf_w = draw.textlength(sender_fit, font=font_meta)
    draw.text((start_x + (s_w - sf_w) / 2, info_y + 19), sender_fit, font=font_meta, fill=(255, 255, 255, 240))

    # Streak gold pill
    st_x = start_x + s_w + gap
    draw.rounded_rectangle(
        (st_x, info_y, st_x + st_w, info_y + pill_h),
        radius=pill_h // 2,
        fill=(255, 198, 41, 232),
        outline=(255, 236, 153, 255),
        width=3,
    )
    # Minimal flame/dot vector icon inside streak pill
    dot_cx = st_x + 36
    dot_cy = info_y + pill_h // 2
    draw.ellipse((dot_cx - 11, dot_cy - 11, dot_cx + 11, dot_cy + 11), fill=(217, 70, 15, 255))
    draw.text((st_x + 58, info_y + 19), streak_text, font=font_meta, fill=(18, 16, 12, 255))

    if date_label:
        dl = _truncate_text(draw, date_label, font_sub, card_side)
        dl_w = draw.textlength(dl, font=font_sub)
        draw.text(((WALLPAPER_W - dl_w) / 2, info_y + pill_h + 26), dl, font=font_sub, fill=(255, 255, 255, 155))

    final = Image.alpha_composite(canvas, overlay).convert("RGB")
    out = io.BytesIO()
    final.save(out, format="JPEG", quality=92, optimize=True)
    return out.getvalue()
