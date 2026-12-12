"""Fit clothed adult commuters, bake ambient occlusion and pack two mesh LODs.

Uses only the CC0 assets of MakeHuman. No MakeHuman code or runtime is used.
Run from the repository root with the optional commuter requirements installed.
"""

import gzip
import io
import json
import os
import re
import struct
import subprocess
from ctypes import POINTER, c_float, c_size_t, c_ubyte, c_uint
from functools import lru_cache
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile

import cv2
import meshoptimizer
import numpy as np
from embreex.mesh_construction import TriangleMesh
from embreex.rtcore_scene import EmbreeScene
from meshoptimizer.simplifier import lib

cache = Path(os.getenv("COMMUTER_CACHE", ".cache/commuters"))
cache.mkdir(parents=True, exist_ok=True)
revision = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
base_url = f"https://raw.githubusercontent.com/makehumancommunity/makehuman/{revision}/makehuman/data/"
archive = "https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip"
fingerprint = "b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107"
cv2.setNumThreads(1)
# 0.2.30a0 exposes the attribute-aware call but omits its C declaration.
# Use the signature of meshopt_simplifyWithAttributes in meshoptimizer.h,
# including 64-bit strides and counts on 64-bit platforms.
lib.meshopt_simplifyWithAttributes.restype = c_size_t
lib.meshopt_simplifyWithAttributes.argtypes = [
    POINTER(c_uint),
    POINTER(c_uint),
    c_size_t,
    POINTER(c_float),
    c_size_t,
    c_size_t,
    POINTER(c_float),
    c_size_t,
    POINTER(c_float),
    c_size_t,
    POINTER(c_ubyte),
    c_size_t,
    c_float,
    c_uint,
    POINTER(c_float),
]


def fetch(path, url=None):
    file = cache / path
    if not file.exists():
        file.parent.mkdir(parents=True, exist_ok=True)
        tmp = file.with_suffix(".part")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", url or base_url + path, "-o", str(tmp)], check=True
        )
        tmp.replace(file)
    return file


@lru_cache
def wardrobe():
    path = fetch("system.zip", archive)
    with path.open("rb") as fd:
        digest = sha256()
        while buf := fd.read(1 << 20):
            digest.update(buf)
    if digest.hexdigest() != fingerprint:
        raise ValueError("System pack changed. Review the new meshes and materials before regenerating.")
    return ZipFile(path)


def source(path):
    if path.startswith(("3dobjs/", "rigs/", "targets/", "eyes/low-poly/")):
        return fetch(path).read_bytes()
    return wardrobe().read(path)


@lru_cache
def obj(path):
    vertices, uv, faces = [], [], []
    body = True
    for row in source(path).decode("utf-8-sig").splitlines():
        if row.startswith("v "):
            vertices.append(row.split()[1:4])
        elif row.startswith("vt "):
            uv.append(row.split()[1:3])
        elif row.startswith("g ") and path == "3dobjs/base.obj":
            body = row.strip() == "g body"
        elif body and row.startswith("f "):
            bits = [p.split("/")[:2] for p in row.split()[1:]]
            for j in range(1, len(bits) - 1):
                faces.append([bits[0], bits[j], bits[j + 1]])
    pairs, elements = np.unique(np.array(faces, "i").reshape(-1, 2), axis=0, return_inverse=True)
    return (
        np.array(vertices, "f"),
        pairs[:, 0] - 1,
        np.array(uv, "f")[pairs[:, 1] - 1],
        elements.reshape(-1, 3).astype("i"),
    )


@lru_cache
def target(key):
    text = source(f"targets/macrodetails/{key}-young.target")
    rows = np.loadtxt(io.BytesIO(text), dtype="f")
    delta = np.zeros_like(obj("3dobjs/base.obj")[0])
    delta[rows[:, 0].astype("i")] = rows[:, 1:]
    return delta


# Order matches the animation palette in src/riders.js. The exact pivot
# locations vary per person. Both halves of each limb share a single frame.
sides = ("L", "R")
limbs = ("upperarm01", "lowerarm01", "wrist", "upperleg01", "lowerleg01", "foot")
bones = ["root", "spine03", "neck01", "head"] + [k + "." + s for s in sides for k in limbs]
bones += ["finger" + d + "-1." + s for s in sides for d in ("1", "2")]


@lru_cache
def rig():
    skeleton = json.loads(source("rigs/default.mhskel"))
    weights = json.loads(source("rigs/default_weights.mhw"))
    assert skeleton["license"] == weights["license"] == "CC0"
    w = np.zeros((len(obj("3dobjs/base.obj")[0]), len(bones)), "f")
    for name, portion in weights["weights"].items():
        if name.startswith(("finger3-", "finger4-", "finger5-")):
            name = "finger2-1." + name[-1]
        while name not in bones:
            name = skeleton["bones"][name]["parent"]
        if portion:
            a = np.asarray(portion)
            w[a[:, 0].astype("i"), bones.index(name)] += a[:, 1]
    joints = [skeleton["joints"][skeleton["bones"][key]["head"]] for key in bones]
    for i, side in enumerate(sides):
        joints[17 + 2 * i] = skeleton["joints"][skeleton["bones"]["finger3-1." + side]["head"]]
    return joints, w / w.sum(axis=1, keepdims=True)


@lru_cache
def binding(item):
    path = item + "/" + item.split("/")[-1]
    lines = source(path + ".mhclo").decode("utf-8-sig").splitlines()
    factors, rows, hidden = {}, [], []
    part = ""
    for line in lines:
        fields = line.split()
        if not fields or line.startswith("#"):
            continue
        if fields[0] in ("x_scale", "y_scale", "z_scale"):
            factors[fields[0][0]] = (int(fields[1]), int(fields[2]), float(fields[3]))
        elif fields[0] in ("verts", "delete_verts"):
            part = fields[0]
        elif fields[0].isdigit() and part == "verts":
            rows.append(fields if len(fields) > 1 else fields * 3 + [1, 0, 0, 0, 0, 0])
        elif fields[0].isdigit() and part == "delete_verts":
            for a, b in re.findall(r"(\d+)(?:\s*-\s*(\d+))?", line):
                hidden.extend(range(int(a), int(b or a) + 1))
    table = np.array(rows, "f")
    ref, pick, uv, faces = obj(path + ".obj")
    assert len(table) == len(ref), item
    return table[:, :3].astype("i"), table[:, 3:6], table[:, 6:9], factors, hidden, pick, uv, faces


def dress(vertices, weights, item):
    ids, mix, offset, factors, hidden, pick, uv, faces = binding(item)
    scale = np.ones(3, "f")
    for j, axis in enumerate("xyz"):
        if axis in factors:
            a, b, original = factors[axis]
            scale[j] = abs(vertices[a, j] - vertices[b, j]) / original
    xyz = np.einsum("ijk,ij->ik", vertices[ids], mix) + offset * scale
    w = np.maximum(0, np.einsum("ijk,ij->ik", weights[ids], mix))
    if item.startswith(("hair/", "eyebrows/", "eyes/")):
        w.fill(0)
        w[:, 3] = 1
    return (xyz, pick, uv, faces, w), hidden


def normalize(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=1, keepdims=True))


def normals(v, f):
    # Average across texture seams, retaining the original index for rigging.
    n = np.zeros(v.shape, "f")
    a, b, c = v[f].transpose(1, 0, 2)
    d = np.cross(b - a, c - a)
    for ix in f.T:
        np.add.at(n, ix, d)
    return normalize(n)


def occlusion(parts):
    # Ignore alpha billboards such as eyebrows and the upper layers of hair.
    scene = EmbreeScene()
    models = []
    for key, (v, pick, uv, f, w) in parts.items():
        if not key.startswith(("hair/", "eyes/", "eyebrows/")):
            models.append(
                TriangleMesh(scene, np.ascontiguousarray(v, "f"), np.ascontiguousarray(pick[f], "i"))
            )
    v = np.concatenate([p[0][p[1]] for p in parts.values()])
    n = np.concatenate([normals(p[0], p[1][p[3]])[p[1]] for p in parts.values()])
    origin = np.ascontiguousarray(v + 0.0021 * n, "f")
    r = np.zeros(len(v), "f")
    count = 56
    for j in range(count):
        z = 1 - 2 * (j + 0.5) / count
        q = np.sqrt(1 - z * z)
        direction = normalize(n + np.array([q * np.cos(2.4 * j), z, q * np.sin(2.4 * j)], "f"))
        depth = scene.run(origin, np.ascontiguousarray(direction, "f"), query="DISTANCE")
        r += 1 / (1 + 22 * np.minimum(depth, 5) ** 2)
    return n, np.clip(1 - r / count, 0.13, 1)


def fit(outfit):
    sex, ethnicity, outfit, hair, shoes, brow, height = outfit
    body, pick, uv, faces = obj("3dobjs/base.obj")
    v = body.copy()
    for key, weight in ethnicity:
        v += weight * target(key + "-" + sex)
    pivots, weights = rig()
    centers = np.array([v[p].mean(0) for p in pivots], "f")
    items = [
        "clothes/" + outfit,
        "clothes/" + shoes,
        "hair/" + hair,
        "eyebrows/" + brow,
        "eyes/low-poly",
    ]
    parts = {}
    deleted = np.zeros(len(v), bool)
    for item in items:
        part, hide = dress(v, weights, item)
        parts[item] = part
        if item.startswith("clothes/"):
            deleted[hide] = True
    # All models wear full-length trousers. Retain only the exposed skin
    # of the head, neck, arms and hands. Never pack hidden body surfaces.
    expose = ((body[:, 1] > 4.25) | (np.abs(body[:, 0]) > 1.92)) & (body[:, 1] > 0.83)
    visible = faces[np.any((expose & ~deleted)[pick[faces]], axis=1)]
    skin = "skins/young_" + ethnicity[0][0] + "_" + sex
    parts[skin] = (v, pick, uv, visible, weights)
    bottom = parts["clothes/" + shoes][0][:, 1].min()
    scale = height / (v[pick, 1].max() - bottom)
    off = np.array([centers[0, 0], bottom, centers[0, 2]], "f")
    for item, (vv, p, u, f, w) in parts.items():
        parts[item] = ((vv - off) * scale, p, u, f, w)
    return (centers - off) * scale, parts


def member(sex, base, second, suit, style, shoes, brow, height):
    return (
        sex,
        [(base, 0.82), (second, 0.18)],
        suit,
        style,
        "shoes0" + str(shoes),
        "eyebrow00" + str(brow),
        height,
    )


members = [
    member("male", "african", "asian", "male_casualsuit05", "short01", 4, 4, 1.794),
    member("female", "caucasian", "african", "male_casualsuit01", "bob01", 5, 1, 1.664),
    member("male", "asian", "caucasian", "male_elegantsuit01", "short04", 3, 4, 1.732),
    member("female", "african", "caucasian", "male_casualsuit06", "afro01", 5, 1, 1.728),
    member("female", "asian", "african", "male_casualsuit05", "ponytail01", 1, 1, 1.621),
    member("male", "caucasian", "asian", "male_casualsuit03", "short02", 1, 4, 1.825),
    member("male", "african", "caucasian", "male_casualsuit06", "short04", 6, 4, 1.748),
    member("female", "caucasian", "asian", "male_casualsuit04", "short03", 4, 1, 1.695),
]


def image(item, size, visible):
    if item.startswith("eyes/"):
        name = "eyes/materials/brown_eye.png"
    else:
        names = [f for f in wardrobe().namelist() if f.startswith(item + "/") and f.endswith(".png")]
        name = next((f for f in names if "diffuse" in f), names[0])
    tex = cv2.imdecode(np.frombuffer(source(name), np.uint8), cv2.IMREAD_UNCHANGED)
    if tex.shape[-1] == 3:
        tex = cv2.cvtColor(tex, cv2.COLOR_BGR2BGRA)
    if item.startswith("skins/"):
        mask = np.zeros(tex.shape[:2], np.uint8)
        for tri in visible:
            xy = tri * [1, -1] + [0, 1]
            points = np.round(xy * (np.array(mask.shape[::-1]) - 1)).astype("i")
            for face in points:
                cv2.fillConvexPoly(mask, face, 255)
        mask = cv2.dilate(mask, np.ones((21, 21), np.uint8))
        tex[mask == 0] = (89, 95, 102, 255)
    if item.startswith(("clothes/", "skins/", "eyes/")):
        tex[:, :, 3] = 255
    out = cv2.resize(tex, (size, size), interpolation=cv2.INTER_AREA)
    if item.startswith("hair/"):
        out[:, :, 3] = np.minimum(255, out[:, :, 3].astype(float) * 1.35).astype(np.uint8)
    return out


def atlas(all_parts):
    # 12 large patches for outfits and exposed skin. Smaller details fit
    # in the two remaining columns. Keep a gutter around each texture.
    patches = {}
    step = 384
    width = 8 * step
    atlas = np.zeros((width, width, 4), np.uint8)
    big = small = 0
    items = sorted({item for _, parts in all_parts for item in parts})
    for item in items:
        if item.startswith(("hair/", "eyebrows/", "eyes/", "clothes/shoes")):
            x, y, size = 6 + small % 2, small // 2, 1
            small += 1
        else:
            x, y, size = (big % 3) * 2, (big // 3) * 2, 2
            big += 1
        assert big <= 12 and small <= 16
        visible = [uv[f] for _, parts in all_parts if item in parts for _, _, uv, f, _ in [parts[item]]]
        x0, y0 = x * step, y * step
        side = step * size
        patch = image(item, side - 10, visible)
        atlas[y0 : y0 + side, x0 : x0 + side] = cv2.copyMakeBorder(
            patch, 5, 5, 5, 5, cv2.BORDER_REPLICATE
        )
        patches[item] = (np.array([x0 + 5.5, width - y0 - side + 5.5]) / width, (side - 11) / width)
    dest = Path("public/img/commuters.webp")
    if not cv2.imwrite(str(dest), atlas, [cv2.IMWRITE_WEBP_QUALITY, 89]):
        raise OSError(dest)
    print(dest, dest.stat().st_size, flush=True)
    return patches


def simplify(v, uv, normal, faces, budget, coarse=False):
    indices = np.ascontiguousarray(faces.reshape(-1), "uint32")
    if len(indices) <= budget * 3:
        return indices
    # Meshoptimizer keeps split UV seams connected. Preserve silhouettes
    # and normals on the face, and reduce their cost at platform distances.
    attr = np.ascontiguousarray(np.c_[normal, uv], "f")
    weights = np.array([0.017, 0.017, 0.017, 0.074, 0.074], "f")
    if coarse:
        weights *= 0.112
    result = np.zeros_like(indices)
    count = meshoptimizer.simplify_with_attributes(
        result,
        indices,
        np.ascontiguousarray(v, "f"),
        attr,
        weights,
        target_index_count=budget * 3,
        target_error=0.18 if coarse else 0.048,
        options=meshoptimizer.SIMPLIFY_PRUNE if coarse else 0,
    )
    return result[:count]


def budget(name):
    if name.startswith("clothes/shoes"):
        return 3, 656, 131
    if name.startswith("clothes/"):
        return 1, 3192, 832
    if name.startswith("hair/"):
        return 4, 1408, 264
    if name.startswith("eyes/"):
        return 5, 172, 0
    if name.startswith("eyebrows/"):
        return 6, 132, 0
    return 0, 3196, 598


def bake(patches, centers, parts):
    norm, ao = occlusion(parts)
    off = 0
    attributes, fine, low = [], [], []
    count = 0
    for item, (v, p, uv, f, w) in parts.items():
        n = norm[off : off + len(p)]
        shade = ao[off : off + len(p)]
        off += len(p)
        kind, full, coarse = budget(item)
        first = simplify(v[p], uv, n, f, full)
        second = simplify(v[p], uv, n, first, coarse, True) if coarse else np.zeros(0, dtype="i")
        used, both = np.unique(np.r_[first, second], return_inverse=True)
        fine.append(both[: len(first)] + count)
        low.append(both[len(first) :] + count)
        vv = v[p[used]]
        ww = w[p[used]]
        idx = np.argsort(-ww, axis=1)[:, :3]
        top = np.take_along_axis(ww, idx, axis=1)
        blend = top / np.maximum(1e-8, top.sum(axis=1, keepdims=True))
        corner, span = patches[item]
        tex = corner + span * np.clip(uv[used], 0, 1)
        material = np.full(len(vv), kind)
        if kind == 1:
            material[vv[:, 1] < centers[0, 1] - 0.058] = 2
        attributes.append((vv, tex, n[used], shade[used], idx, material, blend))
        count += len(used)
    assert count < 65535
    v, uv, n, r, b, type_id, w = [np.concatenate(a) for a in zip(*attributes)]
    hi = np.concatenate(fine)
    lo = np.concatenate(low)
    assert np.isfinite(v).all() and np.isfinite(n).all() and np.max(abs(v)) < 2.2
    # Positions, UVs, normals + ambient visibility, bone indices +
    # material, then first two weights. The last weight is implicit.
    record = b"".join(
        [
            np.round(14000 * v).astype("<i2").tobytes(),
            np.round(65535 * uv).astype("<u2").tobytes(),
            np.round(127 * np.c_[n, r]).astype("i1").tobytes(),
            np.c_[b, type_id].astype("u1").tobytes(),
            np.round(255 * w[:, :2]).astype("u1").tobytes(),
            np.r_[hi, lo].astype("<u2").tobytes(),
        ]
    )
    assert len(record) == count * 20 + (len(hi) + len(lo)) * 2
    print("Vertices", count, "faces", len(hi) // 3, len(lo) // 3, flush=True)
    return [count, len(hi), len(lo), np.round(centers * 1e5).astype(int).tolist()], record


def main():
    parts = [fit(style) for style in members]
    patches = atlas(parts)
    data = [bake(patches, *p) for p in parts]
    description = json.dumps([meta for meta, _ in data], separators=(",", ":")).encode()
    if len(description) % 2:
        description += b" "
    blob = struct.pack("<I", len(description)) + description + b"".join(r for _, r in data)
    output = Path("public/commuters.gz")
    output.write_bytes(gzip.compress(blob, compresslevel=9, mtime=0))
    print(output, output.stat().st_size, flush=True)


if __name__ == "__main__":
    main()
