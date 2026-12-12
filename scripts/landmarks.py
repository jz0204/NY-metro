"""Extract distant towers, bridge supports and extra subway tracks from OSM."""

from collections import defaultdict
import gzip
import json
import math
import re

import osmium
import shapely as sh
from osm import src, directory, project

scale = 1.81
cache = directory / "horizon-ways.gz"


def measure(v):
    if not v:
        return 0
    t = re.match(r"\s*(\d+(?:\.\d+)?)", v.strip())
    return 0 if not t else float(t[1]) * (0.3048 if "ft" in v or "'" in v else 1)


def records():
    if cache.exists():
        return json.load(gzip.open(cache))
    store = defaultdict(list)
    reader = (
        osmium.FileProcessor(src)
        .with_locations("flex_mem")
        .with_filter(
            osmium.filter.KeyFilter(
                "height", "building:levels", "man_made", "bridge:support", "railway", "bridge:structure"
            )
        )
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    )
    for w in reader:
        if len(w.nodes) < 2 or not w.nodes[0].location.valid():
            continue
        t = w.tags
        if t.get("railway") == "subway" and t.get("service") in {"yard", "siding", "spur"}:
            kind = "depot"
        elif (
            t.get("man_made") in ("bridge", "tower", "bridge_tower")
            or t.get("bridge:support")
            or t.get("bridge:structure")
        ):
            kind = "bridge"
        elif t.get("building") and (
            measure(t.get("height")) >= 31 or measure(t.get("building:levels")) >= 10
        ):
            kind = "building"
        elif t.get("building:part") and measure(t.get("height")) >= 77:
            kind = "part"
        else:
            continue
        pts = [project(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if len(pts) < 2:
            continue
        store[kind].append([w.id, dict(t), pts])
    cache.write_bytes(
        gzip.compress(json.dumps(store, separators=(",", ":")).encode(), compresslevel=3, mtime=0)
    )
    return store


def sidings():
    for key, t, pts in records()["depot"]:
        if t.get("operator") in (
            "New York City Transit Authority",
            "Staten Island Rapid Transit Operating Authority",
        ):
            yield key, (pts, t, None)


def rectangle(geometry):
    rect = geometry.minimum_rotated_rectangle
    if rect.geom_type != "Polygon":
        return None
    (a, b), (c, d), (e, f), *_ = rect.exterior.coords
    l = math.hypot(a - c, b - d) * scale
    w = math.hypot(c - e, d - f) * scale
    if min(l, w) < 0.25 or max(l, w) > 212:
        return None
    # Orient the facade along the first side. The Three.js rotation has
    # the opposite sign to the angle in our east/south ground plane.
    angle = math.atan2(b - d, c - a)
    return [
        round((a + e) * scale / 2),
        round((b + f) * scale / 2),
        max(1, round(l)),
        max(1, round(w)),
        round(angle * 100),
    ]


def blocks(items):
    shapes = []
    tags = []
    for code, t, p in items:
        if len(p) < 4 or t.get("building") in {"no", "construction", "proposed", "roof"}:
            continue
        h = measure(t.get("height")) or 3.16 * measure(t.get("building:levels"))
        if h < 31 or h > 545:
            continue
        shape = sh.Polygon(p)
        if shape.area < 0.07:
            continue
        shapes.append(shape)
        tags.append((t, h, code))
    return shapes, tags


def skyline(db):
    # Small buildings get one oriented prism. Tall buildings use separately
    # mapped roof sections. Include high-rise parts even where the main
    # multipolygon is absent from the way table.
    buildings, base = blocks(db["building"])
    parts, info = blocks(db["part"])
    parents = sh.STRtree(buildings)
    groups = defaultdict(list)
    result = []
    for shape, (t, h, code) in zip(parts, info):
        mid = shape.centroid
        candidates = parents.query(mid, predicate="intersects")
        slab = rectangle(shape)
        if not slab or h < 88 or (slab[2] * slab[3] < 27 and h < 187):
            continue
        start = round(measure(t.get("min_height")) or measure(t.get("building:min_level")) * 3.14)
        if start >= round(h):
            continue
        target = min(candidates, key=lambda i: abs(base[i][1] - h)) if len(candidates) else -1
        groups[target].append([*slab, round(h), start, code % 6])
    for i, (shape, (t, h, code)) in enumerate(zip(buildings, base)):
        slab = rectangle(shape)
        if not slab:
            continue
        layers = groups[i]
        # A consistent facade on setback towers, with the original footprint
        # below their highest occupied podium.
        key = code % 6
        detailed = layers and max(p[5] for p in layers) > max(100, h * 0.82)
        if detailed:
            for p in layers:
                p[7] = key
                p[6] = 0
            result.extend(layers)
            decks = [p[6] for p in layers if p[6] > 0]
            if any(p[6] < 8 and p[2] * p[3] > slab[2] * slab[3] * 0.37 for p in layers):
                continue
            h = min(h * 0.68, min(decks) if decks else h * 0.39)
        if h > 2:
            result.append([*slab, round(h), 0, key])
    for row in groups[-1]:
        row[6] = 0
        result.append(row)
    return sorted(result, key=lambda r: -r[5])


def piers(db):
    pairs = {
        "Manhattan Bridge": [1255353996, 317352033],
        "Brooklyn Bridge": [1255363983, 317352708],
        "Williamsburg Bridge": [1016434034, 1016434035],
        "Broadway Bridge": [1016658464, 1016658466],
        "Beach Channel Drawbridge": [22693646],
        "North Channel Swing Bridge": [291270060],
    }
    shapes = {i: sh.Polygon(pts) for i, t, pts in db["bridge"] if len(pts) > 3}

    def center(i):
        mid = shapes[i].centroid
        return [round(mid.x, 2), round(mid.y, 2)]

    return {name: [center(i) for i in ids if i in shapes] for name, ids in pairs.items()}


def water_tiles(paths):
    """Clip overlapping padded vector tiles, preserving holes around islands."""
    from collections import defaultdict

    wet = defaultdict(list)
    for path in paths:
        for x, y, size, layers in json.load(gzip.open(path)):
            # The exterior winding is positive in the map's east/south coordinates.
            polygons = []
            for ring in layers[2]:
                if len(ring) < 8:
                    continue
                p = sh.Polygon(list(zip(ring[::2], ring[1::2])))
                if p.exterior.is_ccw:
                    polygons.append([p.exterior, []])
                elif polygons:
                    polygons[-1][1].append(p.exterior)
            if not polygons:
                continue
            tile = sh.box(x, y, x + size, y + size)
            joined = sh.union_all([sh.Polygon(p, h).buffer(0) for p, h in polygons])
            joined = joined.simplify(1.6).intersection(tile)
            for a in range(x, x + size, 512):
                for b in range(y, y + size, 512):
                    rows = []
                    chunk = joined.intersection(sh.box(a, b, a + 512, b + 512))
                    for p in sh.get_parts(chunk):
                        if p.geom_type != "Polygon" or p.area < 114:
                            continue

                        def ring(points):
                            return [round(val * scale) for xy in list(points.coords)[:-1] for val in xy]

                        rows.append(
                            [ring(p.exterior), *[ring(q) for q in p.interiors if sh.Polygon(q).area > 67]]
                        )
                    if rows:
                        wet[f"{a // 512},{b // 512}"] = rows
    return wet


def water_frontage(water):
    """Catch lower buildings lining the principal waterfronts visible from trains."""
    from scipy.spatial import cKDTree
    import numpy as np

    cache_file = directory / "waterfront-blocks.json.gz"
    if cache_file.exists():
        return json.load(gzip.open(cache_file))
    bank = []
    # Retain denser detail within view of the East River crossings, Harlem,
    # the Rockaways, Staten Island and the Flushing line over Queens.
    centres = [
        (626, 4526),
        (1480, 4121),
        (4324, -5733),
        (8326, 8393),
        (9006, 11345),
        (2646, 1844),
        (6931, 1743),
        (2160, -2190),
        (2822, -2501),
        (728, 6268),
        (-501, 8517),
    ]
    near = cKDTree(centres)
    for shapes in water.values():
        for rings in shapes:
            for ring in rings:
                line = sh.LineString(list(zip(ring[::2], ring[1::2])))
                if line.length < 142:
                    continue
                bank.extend(
                    sh.get_coordinates(sh.line_interpolate_point(line, np.arange(0, line.length, 21)))
                    / scale
                )
    shore = np.array(bank)
    coast = cKDTree(shore[near.query(shore)[0] < 1570])
    keys = set()
    for x, y in coast.data:
        for i in range(-3, 4):
            for j in range(-3, 4):
                keys.add((math.floor(x / 87) + i, math.floor(y / 87) + j))
    reader = (
        osmium.FileProcessor(src)
        .with_locations("flex_mem")
        .with_filter(osmium.filter.KeyFilter("building"))
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    )
    candidates = []
    for w in reader:
        if len(w.nodes) < 4 or not w.nodes[0].location.valid():
            continue
        x, y = project(w.nodes[0].lon, w.nodes[0].lat)
        if (math.floor(x / 87), math.floor(y / 87)) not in keys:
            continue
        t = w.tags
        key = t.get("building", "")
        if key in [
            "no",
            "roof",
            "proposed",
            "construction",
            "garage",
            "garages",
            "shed",
            "hut",
            "kiosk",
            "service",
        ]:
            continue
        h = measure(t.get("height")) or 3.16 * measure(t.get("building:levels"))
        if h >= 31:
            continue
        if not h:
            h = 13.4 if key in ["office", "apartments", "commercial"] else 8.2
        if h < 4:
            continue
        pts = [project(v.lon, v.lat) for v in w.nodes if v.location.valid()]
        if len(pts) > 3:
            candidates.append([h, w.id, pts])
    banks = defaultdict(list)
    dist, _ = coast.query([row[2][0] for row in candidates])
    for d, (h, code, pts) in zip(dist, candidates):
        if d > 193:
            continue
        shape = sh.Polygon(pts)
        if shape.area * scale**2 < (70 if d < 66 else 183) and h < 16:
            continue
        prism = rectangle(shape)
        if not prism:
            continue
        x, y = prism[:2]
        banks[f"{x // 384},{y // 384}"].append([*prism, round(h), 1 + (code % 2)])
    print("Waterfront buildings", sum(len(v) for v in banks.values()), flush=True)
    cache_file.write_bytes(gzip.compress(json.dumps(banks, separators=(",", ":")).encode(), mtime=0))
    return banks


if __name__ == "__main__":
    from pathlib import Path

    db = records()
    path = Path("public/corridors.gz")
    city = json.load(gzip.open(path))
    city["towers"] = skyline(db)
    city["piers"] = piers(db)
    city["water"] = water_tiles([Path("public/city.gz"), Path("public/outer.gz")])
    city["frontage"] = water_frontage(city["water"])
    path.write_bytes(gzip.compress(json.dumps(city, separators=(",", ":")).encode(), mtime=0))
    print(
        "Distant buildings and parts",
        len(city["towers"]),
        "bridge supports",
        city["piers"],
        "bytes",
        path.stat().st_size,
    )
