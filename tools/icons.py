"""Dibuja los íconos de la app y la roseta de líneas finas de los billetes."""
from math import cos, pi, sin
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parent.parent
out = root / "icons"
out.mkdir(exist_ok=True)
# Los cinco billetes: 1.000, 5.000, 10.000 y 20.000 sobre el azul de 2.000
BLUE, BANDS = "#0b5cad", ("#b8232d", "#f7c62f", "#1b7340", "#f08a35")


def icon(size, inset, radius):
    s = size * 4
    im = Image.new("RGB", (s, s), BLUE)
    d = ImageDraw.Draw(im)
    h = s * (0.07 + inset * 0.35)
    for i, c in enumerate(BANDS):
        d.rectangle((s * i / 4, s - h, s * (i + 1) / 4, s), fill=c)
    font = ImageFont.truetype("segoeuib.ttf", round(s * (0.74 - inset)))
    d.text((s / 2, (s - h) / 2), "\u20a1", font=font, fill="#ffffff", anchor="mm")
    if radius:
        m = Image.new("L", (s, s), 0)
        ImageDraw.Draw(m).rounded_rectangle((0, 0, s - 1, s - 1), radius=s * radius, fill=255)
        im.putalpha(m)
    return im.resize((size, size), Image.LANCZOS)


icon(192, 0, 0.22).save(out / "icon-192.png")
icon(512, 0, 0.22).save(out / "icon-512.png")
icon(512, 0.2, 0).save(out / "maskable-512.png")


def rosette(k, amp, base, phase):
    pts = []
    for i in range(0, 361, 2):
        t = 2 * pi * i / 360
        r = base + amp * cos(k * t + phase)
        pts.append(f"{100 + r * cos(t):.1f} {100 + r * sin(t):.1f}")
    return "M" + "L".join(pts) + "Z"


paths = "".join(rosette(12, 16, base, j * pi / 6) for base in (30, 54, 78) for j in range(0, 12, 2))
(root / "css" / "guilloche.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><path d="{paths}" fill="none" stroke="#fff" stroke-width=".9"/></svg>\n', encoding="utf-8", newline="\n")
