#!/usr/bin/env python3
"""Render the brand PNGs from the OKLCH favicon and sRGB OG source.

- Converts oklch(...) in assets/favicon.svg to sRGB hex (librsvg cannot parse oklch).
- Renders assets/icon-180.png and assets/icon-512.png.
- Renders assets/og.png from assets/og.svg using the project's Anton and IBM Plex Mono fonts.
- Run `make assets` afterwards to embed the new PNGs into src/binary_assets.blood.

Requires: rsvg-convert and woff2_decompress (from the woff2 package).
"""
import math
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OKLCH = re.compile(r"oklch\(\s*([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*\)")
FONTS = ["anton.woff2", "ibm-plex-mono-400.woff2", "ibm-plex-mono-500.woff2"]


def oklch_to_hex(match: re.Match) -> str:
    L, C, h = (float(x) for x in match.groups())
    hr = math.radians(h)
    a, b = C * math.cos(hr), C * math.sin(hr)
    l_ = L + 0.3963377774 * a + 0.2158037573 * b
    m_ = L - 0.1055613458 * a - 0.0638541728 * b
    s_ = L - 0.0894841775 * a - 1.2914855480 * b
    l, m, s = l_**3, m_**3, s_**3
    r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
    g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
    bb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s

    def gamma(x: float) -> int:
        x = max(0.0, min(1.0, x))
        return round((12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) * 255)

    return "#%02x%02x%02x" % (gamma(r), gamma(g), gamma(bb))


def run(cmd, **kwargs):
    subprocess.run(cmd, check=True, **kwargs)


def main() -> None:
    for tool in ("rsvg-convert", "woff2_decompress"):
        if shutil.which(tool) is None:
            raise SystemExit(f"render_brand_assets.py: missing required tool: {tool}")

    with tempfile.TemporaryDirectory(prefix="hookd-brand-") as td:
        tmp = Path(td)

        # PNG icons: favicon.svg uses OKLCH; librsvg needs sRGB hex.
        svg = (ROOT / "assets/favicon.svg").read_text()
        srgb = OKLCH.sub(oklch_to_hex, svg)
        if "oklch(" in srgb:
            raise SystemExit("render_brand_assets.py: unconverted oklch() remains in favicon")
        icon_svg = tmp / "favicon-srgb.svg"
        icon_svg.write_text(srgb)
        for size in (180, 512):
            run([
                "rsvg-convert", "-w", str(size), "-h", str(size),
                str(icon_svg), "-o", str(ROOT / f"assets/icon-{size}.png"),
            ])

        # OG card: give fontconfig only the project's decompressed web fonts.
        font_dir = tmp / "fonts"
        font_dir.mkdir()
        for name in FONTS:
            shutil.copy(ROOT / "assets/fonts" / name, font_dir / name)
            run(["woff2_decompress", name], cwd=font_dir)
        fonts_conf = tmp / "fonts.conf"
        fonts_conf.write_text(
            '<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n'
            f"<fontconfig><dir>{font_dir}</dir><cachedir>{tmp / 'fc-cache'}</cachedir></fontconfig>\n"
        )
        env = dict(os.environ, FONTCONFIG_FILE=str(fonts_conf))
        run([
            "rsvg-convert", "-w", "1200", "-h", "630",
            str(ROOT / "assets/og.svg"), "-o", str(ROOT / "assets/og.png"),
        ], env=env)

    print("rendered assets/icon-180.png, assets/icon-512.png, assets/og.png")


if __name__ == "__main__":
    main()
