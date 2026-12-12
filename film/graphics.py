"""Wayfinding-inspired kinetic typography and camera graphics."""

from common import *
import math, skia, cv2, functools
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from math import pi, sin, cos, exp, sqrt

W, H = 1920, 1080
cv2.setNumThreads(1)
gold = 0xFFCF30
snow = 0xF9F9FD
coal = 0x0A0C11
violet = 0xAA42C7
red, orange, yellow, green, blue = 0xF33936, 0xFF6722, 0xFFCB1C, 0x079865, 0x166CEC
palette = [red, orange, yellow, green, blue, violet]


def sat(x):
    return max(0.0, min(1.0, x))


def s(x):
    x = sat(x)
    return x * x * (3.0 - 2 * x)


def ease(x):
    x = sat(x)
    return x**3 * (10.0 - 15.0 * x + 6.0 * x**2)


def power(x, n=3.7):
    return 1.0 - (1.0 - sat(x)) ** n


def mix(a, b, x):
    return a + (b - a) * x


def alpha(c, a=1):
    return (round(255 * sat(a)) << 24) | c


def ink(c, op=1):
    return skia.Paint(AntiAlias=True, Color=alpha(c, op))


def line(color, width, op=1):
    paint = ink(color, op)
    paint.setStrokeWidth(width)
    paint.setStrokeCap(skia.Paint.kRound_Cap)
    paint.setStrokeJoin(skia.Paint.kRound_Join)
    paint.setStyle(skia.Paint.kStroke_Style)
    return paint


def rect(x, y, w, h):
    return skia.Rect.MakeXYWH(x, y, w, h)


def path(points):
    p = skia.Path().moveTo(*points[0])
    for a in points[1:]:
        (p.lineTo if len(a) == 2 else p.quadTo if len(a) == 4 else p.cubicTo)(*a)
    return p


def dot(c, x, y, r, col, a=1):
    if r > 0.15:
        c.drawCircle(x, y, r, ink(col, a))


def stripe(c, x, y, x1, y1, size, col, a=1):
    c.drawLine(x, y, x1, y1, line(col, size, a))


def fade(c, a, b, col, opacity, reverse=False):
    sh = skia.GradientShader.MakeLinear([a, b], [alpha(col, opacity), alpha(col, 0.0)])
    p = skia.Paint(Shader=sh)
    c.drawRect(rect(0, 0, W, H), p)


def glow(c, x, y, r, col, op=0.32):
    if op <= 0 or r < 0.01:
        return
    sh = skia.GradientShader.MakeRadial(
        (x, y), r, [alpha(col, op), alpha(col, op * 0.29), alpha(col, 0.0)], [0, 0.434, 1]
    )
    c.drawRect(rect(x - r, y - r, r * 2, r * 2), skia.Paint(Shader=sh))


@functools.lru_cache(maxsize=12)
def family(weight=750):
    out = movie / "graphics" / f"font-{weight}.ttf"
    if not out.exists():
        root = game / "node_modules"
        src = root / (
            "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2"
            if weight == 0
            else "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"
        )
        f = TTFont(src)
        if weight > 0:
            f = instantiateVariableFont(f, {"wght": weight}, inplace=True)
        f.flavor = None
        f.save(out)
    return skia.Typeface.MakeFromFile(str(out))


@functools.lru_cache(maxsize=220)
def font(size, weight):
    f = skia.Font(family(weight), size)
    f.setSubpixel(True)
    f.setEdging(skia.Font.Edging.kAntiAlias)
    f.setHinting(skia.FontHinting.kNone)
    f.setLinearMetrics(True)
    return f


def width(text, size, weight=770, kern=-0.05):
    return font(size, weight).measureText(text) + max(0, len(text) - 1) * size * kern


def label(c, text, x, y, size, weight=770, col=snow, op=1, kern=-0.05, align=0):
    if op < 0.002 or size < 2:
        return x
    f = font(size, weight)
    x -= align * width(text, size, weight, kern)
    p = ink(col, op)
    for letter in text:
        c.drawString(letter, x, y, f, p)
        x += f.measureText(letter) + size * kern
    return x - size * kern


def canvas(img=None, bg=coal):
    if img is None:
        surf = skia.Surface(W, H)
        c = surf.getCanvas()
        c.clear(alpha(bg))
        return surf, c
    buff = np.empty((H, W, 4), dtype="uint8")
    buff[:, :, :3] = img
    buff[:, :, 3] = 255
    surf = skia.Surface(buff, colorType=skia.kRGBA_8888_ColorType, alphaType=skia.kOpaque_AlphaType)
    return (surf, buff), surf.getCanvas()


def resolve(surf):
    if isinstance(surf, tuple):
        return surf[1][:, :, :3].copy()
    return surf.makeImageSnapshot().toarray(colorType=skia.kRGBA_8888_ColorType)[:, :, :3].copy()


def route(c, x, y, r, letter, col, op=1.0, ring=0.0):
    if r < 1:
        return
    diamond = letter.endswith("X")
    letter = letter.rstrip("X")
    if diamond:
        c.save()
        c.translate(x, y)
        c.rotate(45)
        c.drawRoundRect(
            rect(-r * 0.844, -r * 0.844, r * 1.688, r * 1.688), 0.076 * r, 0.076 * r, ink(col, op)
        )
        c.restore()
    else:
        if ring:
            dot(c, x, y, r + ring, snow, op)
        dot(c, x, y, r, col, op)
    size = r * (1.261 if len(letter) == 1 else 0.881)
    fc = 0x111418 if col == yellow else 0xFFFFFF
    label(c, letter, x, y + 0.361 * size, size, 775, fc, op, -0.043, 0.5)


def title(c, t, start, end, lines, x, y, size, sub="", align=0.0, col=gold, reverse=False):
    if t <= start or t >= end:
        return
    fadeout = sat((end - t) / 0.257)
    p = power((t - start) / 0.553)
    a = s((t - start) / 0.155) * s(fadeout)
    isleft = align < 0.5
    if isleft:
        fade(c, (0, y), (x + 938, y - 163), 0x03070E, 0.746 * a)
    else:
        fade(c, (W, y), (x - 993, y - 393), 0x03070E, 0.773 * a)
    if sub:
        yy = y - size * 1.012
        off = 23 * (1 - p)
        w = width(sub, 24, 0, 0.072)
        xx = x - (w + 41) * align
        dot(c, xx + 9, yy - 9 + off, 8, col, a)
        glow(c, xx + 9, yy - 9 + off, 22, col, 0.27 * a)
        label(c, sub, xx + 32, yy + off, 24, 0, 0xF0F3FA, a, 0.072)
    for j, text in enumerate(lines):
        it = t - start - j * 0.094
        rise = power(it / 0.552, 4.35)
        base = y + j * size * 0.98
        yy = base + (1.0 - rise) * size * 1.132 - 24 * (1 - s(fadeout)) - 6 * (t - start) / (end - start)
        c.save()
        c.clipRect(rect(0, base - 0.884 * size, W, 1.137 * size))
        label(c, text, x, yy, size, 795, snow if j == 0 else col, a, -0.057, align)
        c.restore()


def icon(c, x, y, d, op=1.0, reveal=1.0):
    # Redrawn from the product mark so the reveal stays sharp at any scale.
    c.save()
    c.translate(x - d * 0.5, y - d * 0.5)
    c.scale(d / 40, d / 40)
    c.drawRoundRect(rect(0, 0, 40, 40), 11, 11, ink(gold, op))
    a = op * reveal
    p = path(
        [
            (9, 11),
            (9, 6, 20, 6),
            (31, 6, 31, 11),
            (31, 24),
            (31, 28, 26, 28),
            (31, 34),
            (26, 34),
            (23, 30),
            (17, 30),
            (14, 34),
            (9, 34),
            (14, 28),
            (9, 28, 9, 24),
        ]
    )
    c.drawPath(p.close(), ink(0x111419, a))
    c.drawRoundRect(rect(12, 13, 16, 7), 1.6, 1.6, ink(gold, a))
    c.drawRoundRect(rect(17, 9, 6, 1.7), 0.85, 0.85, ink(gold, a))
    for i in [14, 26]:
        dot(c, i, 24, 1.6, gold, a)
    c.restore()


def cursor(c, x, y, press=0):
    z = 1.0 - 0.187 * exp(-((press / 0.084) ** 2))
    if -0.027 < press < 0.401:
        d = sat(press / 0.401)
        c.drawCircle(x, y, 18 + 67 * power(d, 1.72), line(gold, 5 - 3 * d, 1.0 - s(d)))
    c.save()
    c.translate(x, y)
    c.scale(z, z)
    p = path([(0, 0), (3, 40), (13, 30), (22, 49), (30, 45), (21, 27), (36, 27)]).close()
    c.translate(1, 3)
    c.drawPath(p, line(coal, 7, 0.43))
    c.translate(-1, -3)
    c.drawPath(p, line(0x06070A, 3, 0.92))
    c.drawPath(p, ink(0xFFFFFF))
    c.restore()


def map_art(img, t, pos):
    surf, c = canvas(img)
    # Follow the header slide in capture.py on the archived map footage.
    c.save()
    c.translate(0, 90 * 1.09 * (power((t - 7.5 - 3.22) / 0.56, 4) - 1))
    c.drawRect(rect(99, 6, 253, 75), ink(0x0E1117))
    label(c, "NYC Subway", 106, 43, 31, 800, snow, 1, -0.045)
    label(c, "SIMULATOR", 107, 68, 15, 730, gold, 1, 0.54)
    c.restore()
    x, y, bx, by = pos
    q = t - 7.5
    if q < 1.15:
        k = sat(q / 0.879)
        r = 31.0 + 1048 * (1 - k) ** 4.11
        y -= 79 * exp(-q / 0.128)
        a = 1.0 - s((q - 0.672) / 0.254)
        if a > 0.004:
            glow(c, x, y, r * 1.72, violet, 0.443 * a)
            route(c, x, y, r, "7", violet, a, 2.5 * ease((q - 0.45) / 0.31))
            if q < 0.235:
                dot(c, x, y, r, 0xFF74FB, 0.331 * (1.0 - q / 0.235))
        if q < 0.19:
            c.drawRect(rect(0, 0, W, H), ink(0xFBD3FA, 0.18 * exp(-q / 0.052)))
    title(c, t, 8.031, 10.775, ["Follow", "live trains."], 124, 518, 128, "MTA REALTIME", 0, 0x4EE7AB)
    if t >= 11.13:
        u = ease((t - 11.39) / 1.658)
        z = ease((t - 12.811) / 0.431)
        mx = mix(x + 43, bx, u) + 29 * sin(u * pi)
        my = mix(y + 26, by, u) - 69 * sin(u * pi) - 9 * (1 - z)
        if t < 11.5:
            mx += 53 * (1.0 - power((t - 11.13) / 0.37))
        cursor(c, mx, my, t - 13.697)
    return resolve(surf)


def map_crop(img, t):
    if t < 11.083:
        return img
    # An eased push toward the selected train card, retaining the feed clock
    # until the entire HUD is established.
    k = 1.0 + 0.256 * ease((t - 11.139) / 2.167) + 0.027 * s((t - 13.55) / 0.46)
    x, y = 27, 639
    return cv2.warpAffine(
        img,
        np.float32([[k, 0, (1 - k) * x], [0, k, (1 - k) * y]]),
        (W, H),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REFLECT_101,
    )


def entry(c, t):
    # Two off-centre rows include express diamonds and the three shuttles.
    rows = [
        [
            ("1", red),
            ("2", red),
            ("3", red),
            ("4", green),
            ("5", green),
            ("6", green),
            ("6X", green),
            ("7", violet),
            ("7X", violet),
            ("A", blue),
            ("C", blue),
            ("E", blue),
            ("B", orange),
            ("D", orange),
            ("F", orange),
        ],
        [
            ("FX", orange),
            ("M", orange),
            ("G", 0x80BD40),
            ("J", 0xA36635),
            ("Z", 0xA36635),
            ("L", 0x909BA6),
            ("N", yellow),
            ("Q", yellow),
            ("R", yellow),
            ("W", yellow),
            ("S", 0x6E7880),
            ("S", 0x6E7880),
            ("S", 0x6E7880),
            ("SI", 0x1078C7),
        ],
    ]
    u = t - 37.0
    q = 1 - s((u - 1.67) / 0.33)
    glow(c, 277, 195, 1147, 0x112C4F, 0.49)
    glow(c, 1655, 905, 887, 0x281443, 0.58)
    # Offset horizontal rails echo printed route maps.
    for j, row in enumerate(rows):
        y = 298 + 486 * j
        direction = 1 if j == 0 else -1
        dx = 112.0
        p = power((u - 0.016) / 0.531)
        x0 = W * 0.5 + (1 - p) * direction * -420
        stripe(c, 0, y, W, y, 4, 0x687582, 0.41)
        for i, (letter, col) in enumerate(row):
            k = i if j == 0 else len(row) - 1 - i
            x = x0 + (i - (len(row) - 1) / 2) * dx + direction * (u - 0.94) * 8.9
            enter = power((u + 0.028 - 0.025 * k - 0.043 * j) / 0.323, 3.68)
            leave = pow(sat((u - 1.629 - 0.012 * (len(row) - k)) / 0.232), 1.75)
            a = enter * (1.0 - leave)
            dot(c, x, y, 5, 0x9AA1B0)
            if enter > 0:
                r = 45.0 * (enter + 0.068 * sin(pi * enter)) * (1.0 - 0.68 * leave)
                x += direction * 155 * leave
                glow(c, x, y, r * 2.4, col, 0.134 * a)
                route(c, x, y, r, letter, col, a)
    v = power((u - 0.088) / 0.513)
    size = 148 + 4.0 * u
    text = "All five boroughs."
    c.save()
    c.clipRect(rect(0, 380, W, 286))
    label(
        c,
        text,
        W / 2,
        589.0 + (1.0 - v) * 211.0 - (1.0 - q) * 162.0,
        size,
        805,
        0xF5F6FA,
        s(u / 0.293) * q,
        -0.061,
        0.5,
    )
    c.restore()


def fleet_graphic(t):
    surf, c = canvas(bg=0x080C14)
    entry(c, t)
    return resolve(surf)


def path_end(c, t, stay):
    # Hand-drawn service ribbons join at the train icon.
    for i, color in enumerate(palette):
        r = i - 2.5
        y = 503 + r * 13.652
        k = power((t - 0.035 * i) / 1.196)
        p = path(
            [
                (-59, 509 + r * 168),
                (124, 509 + r * 168),
                (285, 509 + r * 168, 455, y, 581, y),
                (1085, y),
                (1284, y, 1397, 525 - r * 146, 1560, 525 - r * 146),
                (1991, 525 - r * 146),
            ]
        )
        z = 0.72 + 0.28 * stay
        if t < 1.72:
            end = power((t - i * 0.026) / 1.836)
            c.save()
            c.translate(960, 507)
            c.scale(1.0 + 0.82 * (1.0 - end), 1.0 + 0.52 * (1.0 - end))
            c.translate(-960, -507)
            c.drawPath(p, line(color, 12.8, z))
            trajectory = skia.PathMeasure(p, False)
            spot, _ = trajectory.getPosTan(trajectory.getLength() * end)
            dot(c, spot.x(), spot.y(), 7.5, snow, 1.0 - stay)
            c.restore()


def mark(t):
    u = t - 48
    surf, c = canvas(bg=0x090D15)
    a = power((u - 0.523) / 1.0)
    re = s((u - 0.423) / 0.834)
    move = ease((u - 1.116) / 0.916)
    show = s((u - 1.322) / 0.494)
    opacity = 1.0 - s((u - 5.158) / 0.751)
    glow(c, 697, 93, 1210, 0x1D344B, 0.264)
    glow(c, 1910, 1074, 1214, 0x46234C, 0.131)
    if u < 1.749:
        e = power((u - 0.219) / 1.468)
        c.save()
        c.translate(960, 503)
        c.rotate(-16 * (1 - e))
        c.translate(-960, -503)
        c.clipRect(rect(0, 0, W, 1080))
        path_end(c, u, e)
        c.restore()
        fadeout = ease((u - 0.645) / 0.848)
        c.drawRect(rect(0, 0, W, H), ink(0x090D15, fadeout))
        if u > 1.485:
            c.drawRect(rect(0, 0, W, H), ink(0x090D15, 1.0 - ease((u - 1.485) / 0.269)))
    d = 148.0
    font_size = 127.0
    wt = 796
    k = -0.041
    margin = 35.0
    w = width("NYC Subway", font_size, wt, k)
    total = d + margin + w + 30 + width("Simulator", font_size, wt, k)
    start = (W - total) * 0.5
    cx = mix(960, start + d / 2, move)
    cy = mix(503, 465, move)
    dim = mix(0, 230, power((u - 0.207) / 0.733, 3.6)) - (230 - d) * move
    dim += 5.4 * sin(sat((u - 0.454) / 0.577) * pi)
    if u < 1.28:
        glow(c, cx, cy, 276, gold, 0.28 * re)
    ready = power((u - 0.477) / 0.68)
    if u > 0.233:
        icon(c, cx, cy, dim, 1, ready)
    xx = start + d + margin
    if move > 0:
        c.save()
        c.clipRect(rect(cx + dim * 0.5 + 18, 341, 1596, 243))
        drift = (1.0 - move) * 193
        baseline = 506 + drift * 0.15
        label(c, "NYC Subway", xx + drift, baseline, font_size, wt, snow, show, k)
        op = s((u - 1.609) / 0.441)
        label(c, "Simulator", xx + drift + w + 30, baseline, font_size, wt, gold, op, k)
        c.restore()
        b = power((u - 1.861) / 0.617)
        label(c, "Every line. Every station. Your train.", W * 0.5, 647 + (1 - b) * 43, 48, 550, 0xD6DAE0, b, -0.026, 0.5)
        f = power((u - 2.18) / 0.625)
        for i, col in enumerate(palette):
            dot(c, W * 0.5 + (i - 2.5) * 24, 721, 5.5 * f, col, f)
        label(c, "nyc-subway-simulator.vercel.app", W * 0.5, 814, 39, 600, snow, f, -0.018, 0.5)
    if opacity < 1:
        c.drawRect(rect(0, 0, W, H), ink(0x000000, 1 - opacity))
    return resolve(surf)


def cinema_title(img, t):
    if 14.0 <= t < 17.5:
        surf, c = canvas(img)
        title(
            c,
            t,
            14.23,
            17.415,
            ["Explore", "on foot."],
            W - 117,
            747,
            120,
            "GRAND CENTRAL–42 ST",
            1.0,
            gold,
        )
        return resolve(surf)
    if 22 <= t < 24:
        surf, c = canvas(img)
        title(c, t, 22.004, 24.0, ["Ride along."], 118, 876, 113, "", 0.0, gold)
        return resolve(surf)
    return img


def preview(out, img):
    cv2.imwrite(
        str(movie / "check" / out), cv2.resize(img, (960, 540), interpolation=cv2.INTER_AREA)[:, :, ::-1]
    )


if __name__ == "__main__":
    for i, u in enumerate([0.1, 0.43, 0.85, 1.47, 1.9]):
        preview(f"f_{i}.png", fleet_graphic(37 + u))
    for i, u in enumerate([0.016, 0.337, 0.54, 0.8, 1.36, 1.64, 1.82, 2.115, 2.8, 5.35]):
        preview(f"end_{i}.png", mark(48 + u))
    for i, u in enumerate([14.8, 16.5, 22.932]):
        name = ["platform_021", "platform_062", "metro_024"][i]
        im = cv2.imread(str(movie / "check" / (name + ".png")))
        if im is None:
            continue
        img = cv2.resize(im, (W, H), interpolation=cv2.INTER_CUBIC)[:, :, ::-1]
        preview(f"cap_{i}.png", cinema_title(img, u))
