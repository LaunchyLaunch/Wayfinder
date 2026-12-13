# SPDX-License-Identifier: AGPL-3.0-or-later
# Copyright (c) 2026 Launch Machine, LLC
"""Draws the Wayfinder app icons (the eight-petal compass mark) into icons/.

Run from the repo folder:  python tools/make_icons.py
Needs Pillow. The petal shapes and colors match the header mark drawn in src/app.js
(drawBrandMark) and the core colors in data/feelings.js, so the icon and the page agree.
"""
import math
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ICON_DIR = os.path.join(HERE, "..", "icons")

BACKGROUND = (17, 20, 27, 255)          # the page's dark paper, #11141b
PETAL_COLORS = ["#F2B705", "#E05A8A", "#3FA7A0", "#3B6FB6", "#D64545", "#7B57B8", "#8A6A4F", "#F28C28"]
PETAL_OPACITY = 0.92
SUPERSAMPLE = 4                          # draw big, shrink once, for smooth edges

# The mark lives in a 100 x 100 box centred on 0,0 (same numbers as the header SVG).
PETAL_CENTER_Y, PETAL_RX, PETAL_RY, HUB_RADIUS = -27, 10, 21, 7
MARK_REACH = 48                          # farthest point of a petal from the centre, in mark units

# How much of the icon the mark may reach. A maskable icon is cropped by the phone to a circle
# or squircle, so its mark must sit inside the central 80% (radius 0.4 of the side).
REACH_SHARE_ANY = 0.46
REACH_SHARE_MASKABLE = 0.36


def petal_points(angle_degrees, scale, centre):
    points = []
    for step in range(72):
        t = 2 * math.pi * step / 72
        x = PETAL_RX * math.cos(t)
        y = PETAL_CENTER_Y + PETAL_RY * math.sin(t)
        a = math.radians(angle_degrees)
        rotated_x = x * math.cos(a) - y * math.sin(a)
        rotated_y = x * math.sin(a) + y * math.cos(a)
        points.append((centre + rotated_x * scale, centre + rotated_y * scale))
    return points


def draw_icon(side, reach_share, with_background):
    big = side * SUPERSAMPLE
    centre = big / 2
    scale = big * reach_share / MARK_REACH
    image = Image.new("RGBA", (big, big), BACKGROUND if with_background else (0, 0, 0, 0))
    for index, color in enumerate(PETAL_COLORS):
        layer = Image.new("RGBA", (big, big), (0, 0, 0, 0))
        red, green, blue = (int(color[i:i + 2], 16) for i in (1, 3, 5))
        ImageDraw.Draw(layer).polygon(
            petal_points(index * 360 / len(PETAL_COLORS), scale, centre),
            fill=(red, green, blue, round(255 * PETAL_OPACITY)))
        image = Image.alpha_composite(image, layer)
    hub = ImageDraw.Draw(image)
    hub_size = HUB_RADIUS * scale
    hub.ellipse([centre - hub_size, centre - hub_size, centre + hub_size, centre + hub_size], fill=BACKGROUND)
    return image.resize((side, side), Image.LANCZOS)


def write_svg(path):
    petals = "".join(
        '<ellipse cx="0" cy="{cy}" rx="{rx}" ry="{ry}" fill="{fill}" opacity="{op}" transform="rotate({rot})"/>'.format(
            cy=PETAL_CENTER_Y, rx=PETAL_RX, ry=PETAL_RY, fill=color, op=PETAL_OPACITY, rot=index * 45)
        for index, color in enumerate(PETAL_COLORS))
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">'
           '<rect x="-50" y="-50" width="100" height="100" fill="#11141b"/>' + petals +
           '<circle r="{}" fill="#11141b"/></svg>\n'.format(HUB_RADIUS))
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(svg)


def main():
    os.makedirs(ICON_DIR, exist_ok=True)
    draw_icon(192, REACH_SHARE_ANY, True).save(os.path.join(ICON_DIR, "icon-192.png"))
    draw_icon(512, REACH_SHARE_ANY, True).save(os.path.join(ICON_DIR, "icon-512.png"))
    draw_icon(512, REACH_SHARE_MASKABLE, True).save(os.path.join(ICON_DIR, "icon-maskable-512.png"))
    draw_icon(180, REACH_SHARE_MASKABLE + 0.04, True).save(os.path.join(ICON_DIR, "apple-touch-icon.png"))
    write_svg(os.path.join(ICON_DIR, "icon.svg"))
    print("icons written to", os.path.normpath(ICON_DIR))


main()
