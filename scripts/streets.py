"""Compile real street segments, surface railways and tree positions near the subway.
Reads the same OSM snapshot as the track compiler and the NYC tree census.
"""

from collections import defaultdict, Counter
from math import floor, ceil, dist
from pathlib import Path
import gzip
import json
import math
import re

import numpy as np
import shapely as sh
from scipy.spatial import cKDTree
import osmium
from osm import src, project, private_cache
from access import compact
from street_trees import census


meters = 1.81
blocks = defaultdict(lambda: [[], [], [], []])


def cell(x, y):
    return blocks[f"{floor(x / 128)},{floor(y / 128)}"]


def outdoors():
    _, ways, _, _ = private_cache()
    locations = []
    for pts, tags, *_ in ways.values():
        if tags.get("operator") not in (
            "New York City Transit Authority",
            "Staten Island Rapid Transit Operating Authority",
        ):
            continue
        if tags.get("tunnel") == "yes" or tags.get("location") == "underground":
            continue
        line = sh.LineString(pts)
        locations.extend(
            sh.get_coordinates(sh.line_interpolate_point(line, np.arange(0, line.length, 3.5)))
        )
    return cKDTree(locations)


def trees(index):
    count = 0
    for rows in census():
        raw = np.array(
            [
                [r["longitude"], r["latitude"], r["tree_dbh"]]
                for r in rows
                if r["latitude"] and r["longitude"] and r["tree_dbh"]
            ],
            dtype=float,
        )
        if not len(raw):
            break
        lon, lat, d = raw.T
        x = ((lon + 180) / 360 * 4096 - 1206) * 4096
        y = ((1 - np.arcsinh(np.tan(np.deg2rad(lat))) / np.pi) * 2048 - 1539) * 4096
        distance, _ = index.query(np.c_[x, y], distance_upper_bound=73)
        keep = (distance * meters > 7.8) & (distance * meters < 115) & (d > 0)
        for a, b, dbh in zip(x[keep], y[keep], d[keep]):
            cell(a, b)[1].append([round(a * 10), round(b * 10), min(46, round(dbh))])
            count += 1
    print("Visible street tree records", count, flush=True)


def source(index):
    names = {}
    foot = []
    lookup = set()
    for x, y in index.data:
        for i in range(-2, 3):
            for j in range(-2, 3):
                lookup.add((floor(x / 64) + i, floor(y / 64) + j))
    kinds = {
        "motorway": 3,
        "trunk": 3,
        "primary": 3,
        "secondary": 2,
        "tertiary": 2,
        "residential": 1,
        "unclassified": 1,
        "motorway_link": 1,
        "trunk_link": 1,
        "primary_link": 1,
        "living_street": 1,
        "pedestrian": 1,
    }
    reader = (
        osmium.FileProcessor(src)
        .with_locations("flex_mem")
        .with_filter(osmium.filter.KeyFilter("railway", "highway", "leisure", "landuse", "natural"))
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
    )
    for w in reader:
        if len(w.nodes) < 2 or not w.nodes[0].location.valid():
            continue
        h = w.tags.get("highway")
        road = h in kinds
        rail = w.tags.get("railway") in ["rail", "light_rail"]
        green = (
            w.tags.get("leisure") in ("park", "garden", "pitch", "playground", "golf_course")
            or w.tags.get("landuse") in ("grass", "meadow", "forest", "cemetery", "village_green")
            or w.tags.get("natural") in ("wood", "water", "grassland")
        )
        if not (road or rail or green) or w.tags.get("tunnel") == "yes":
            continue
        x, y = project(w.nodes[0].lon, w.nodes[0].lat)
        if (floor(x / 64), floor(y / 64)) not in lookup:
            continue
        pts = [project(n.lon, n.lat) for n in w.nodes if n.location.valid()]
        if len(pts) < 2:
            continue
        if green and len(pts) > 3 and pts[0] == pts[-1]:
            poly = sh.Polygon(pts).buffer(0).simplify(0.65)
            if poly.geom_type == "Polygon" and 33 < poly.area < 1_000_000:
                mid = poly.centroid
                key = w.tags.get("natural") == "water"
                flat = np.rint(np.array(poly.exterior.coords)[:-1] * 10).astype("int32")
                if len(flat) > 2:
                    cell(mid.x, mid.y)[2].append([1 if key else 0, *flat.ravel().tolist()])
        if not (rail or road):
            continue
        if rail:
            info = None
        else:
            width = w.tags.get("width") or ""
            one = w.tags.get("oneway") in ("yes", "-1", "1", "true") or h == "motorway"
            lanes = w.tags.get("lanes", "")
            count = int(lanes) if lanes.isdigit() else (kinds[h] if one else max(2, kinds[h] + 1))
            count = max(1, min(count, 6))
            if w.tags.get("oneway") == "-1":
                pts.reverse()
            park = (
                0 if h in ["motorway", "trunk", "motorway_link", "trunk_link", "primary_link"] else 2.05
            )
            radius = (
                float(width) / 2 if re.fullmatch(r"[0-9]+(\.[0-9]+)?", width) else count * 1.484 + park
            )
            name = compact(w.tags.get("name", ""))
            info = [
                min(160, max(24, round(radius * 10))),
                -count if one else count,
                names.setdefault(name, len(names)),
            ]
        line = sh.LineString(pts).simplify(0.25)
        nodes = list(line.coords)
        for a, b in zip(nodes, nodes[1:]):
            length = dist(a, b) * meters
            if length < 0.65:
                continue
            segments = max(1, ceil(length / 66))
            for k in range(segments):
                start = tuple(x + (y - x) * k / segments for x, y in zip(a, b))
                end = tuple(x + (y - x) * (k + 1) / segments for x, y in zip(a, b))
                mid = tuple((x + y) * 0.5 for x, y in zip(start, end))
                foot.append((mid, start, end, info))
    print("Road and rail segments", len(foot), flush=True)
    near, _ = index.query([i[0] for i in foot], distance_upper_bound=85)
    intersections = Counter()
    for d, ((x, y), a, b, info) in zip(near, foot):
        if not math.isfinite(d):
            continue
        coords = [int(round(q * 10)) for q in (*a, *b)]
        if not info:
            cell(x, y)[3].append(coords)
        elif d * meters <= 121:
            road = [*coords, *info]
            cell(x, y)[0].append(road)
            intersections[tuple(coords[:2])] += 1
            intersections[tuple(coords[2:])] += 1
    for roads, _, _, _ in blocks.values():
        for r in roads:
            r.append(int(intersections[tuple(r[:2])] > 2) + 2 * int(intersections[tuple(r[2:4])] > 2))
    return list(names)


if __name__ == "__main__":
    index = outdoors()
    print("Outdoor samples", index.n, flush=True)
    cached = Path(".cache/road-segments.gz")
    if cached.exists():
        names, material = json.load(gzip.open(cached))
        blocks.update(material)
    else:
        names = source(index)
        cached.write_bytes(
            gzip.compress(json.dumps([names, blocks], separators=(",", ":")).encode(), mtime=0)
        )
    import sys

    if "--streets-only" in sys.argv:
        print("Saved road and rail positions", len(names), flush=True)
        sys.exit()
    trees(index)
    data = Path("public/corridors.gz")
    src = json.load(gzip.open(data))
    src["streets"] = {"tiles": blocks, "names": names}
    print(
        "Street sections, trees, polygons, other rails",
        np.sum([[len(x) for x in tile] for tile in blocks.values()], axis=0),
        flush=True,
    )
    data.write_bytes(gzip.compress(json.dumps(src, separators=(",", ":")).encode(), mtime=0))
    print("Size", data.stat().st_size, flush=True)
