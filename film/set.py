"""Exported Three.js geometry -> motion-blurred Embree scene."""

import ctypes as ct, json, struct, dataclasses as dc, math
from common import *
import cv2

cv2.setNumThreads(1)
fptr = ct.c_void_p
num = ct.c_int
clib = None


def lib():
    global clib
    if clib:
        return clib
    clib = ct.CDLL(str(movie / "projector.so"))

    def func(name, *args, result=None):
        fn = getattr(clib, name)
        fn.argtypes = args
        fn.restype = result

    func("start", fptr, num, fptr)
    func("uploadTexture", num, num, num, fptr)
    func("addInstances", fptr, num, fptr, num, num, num, num)
    func("assemble")
    func("render", num, num, num, num, fptr, fptr, fptr)
    func("finish")
    return clib


@dc.dataclass
class Camera:
    d: float = 0.0
    pos: tuple = (3.06, 2.2, -6.0)
    at: tuple = (0.0, 2.0, 2.0)
    fov: float = 39.0  # vertical field of view
    roll: float = 0.0
    focus: float = 0.0
    aperture: float = 0.009  # entrance pupil radius, metres
    door: float = 0.0
    opposing: float = -5000.0
    mph: float = 0.0
    light: float = 1.0
    sun: float = 0.15
    yaw: float = -2.38
    exposure: float = 1.0
    fog: float = 1.0
    lever: float = 0.0

    def pack(self, offset):
        return np.array(
            [
                self.d + offset,
                *self.pos,
                *self.at,
                self.fov,
                self.roll,
                self.focus,
                self.aperture,
                self.door,
                self.opposing + offset,
                self.light,
                self.sun,
                self.yaw,
                self.exposure,
                self.fog,
                self.lever,
            ],
            np.float32,
        )


def texture_image(file):
    pixels = cv2.imread(str(file), cv2.IMREAD_COLOR)
    if pixels is None:
        raise RuntimeError(file)
    return np.ascontiguousarray(pixels[::-1, :, ::-1] / np.float32(255))


class Scene:
    def __init__(self, line="7", world="723", tail=True, other=False):
        self.line = line
        self.world = world
        base = movie / "sets" / str(line)
        self.info = json.loads((base / "info.json").read_text())
        info = self.info
        self.pos = info["stations"][world]["d"]
        self.sky = int(info["stations"][world]["kind"] != "Subway")
        self.stn = int(world[0].isdigit() or len(world) == 3 and world[1:].isdigit())
        station = info["stations"][world]
        self.side = station["side"]
        self.lanes = station["tracks"]
        self.adjacent = min(self.lanes, key=abs) if self.lanes else -3.95
        self.len = info["spec"]["total"]
        coords = np.fromfile(base / "track.bin", np.float32).reshape(-1, 4)
        self.track = coords
        setup = np.array(
            [
                self.pos,
                self.sky,
                self.stn,
                self.len,
                info["spec"]["width"],
                info["spec"]["length"],
                info["spec"]["cars"],
                self.side,
                self.adjacent,
            ],
            np.float32,
        )
        self.cpp = c = lib()
        c.start(coords.ctypes.data, len(coords), setup.ctypes.data)
        self.textures = {"": -1}
        self.mph = -1
        for name in [world, "head"] + (["tail"] if tail else []) + (["opposing"] if other else []):
            objects = np.fromfile(base / (name + ".bin"), np.float32).reshape(-1, 23)
            for shape, t, first, n in info["batches"][name]:
                if t == "halo":
                    continue
                texturetype = 0
                if t == "glass":
                    texturetype = 1
                elif t in ("mat3", "skin3"):
                    texturetype = 2
                elif t == "mat2":
                    texturetype = 3
                elif t == "skin2":
                    texturetype = 13
                elif t == "disc":
                    texturetype = 4
                elif t.startswith("block"):
                    texturetype = 5
                elif t == "tactile":
                    texturetype = 6
                elif t in ("mat1", "skin1"):
                    texturetype = 7
                elif t == "instrument":
                    texturetype = 8
                elif t in ("destination", "monitor"):
                    texturetype = 9
                elif t.startswith("station"):
                    texturetype = 10
                elif t in ("mat0", "skin0"):
                    texturetype = 11
                elif t in ("flag", "ad", "poster", "strip", "number", "logo", "caution", "exit"):
                    texturetype = 12
                a = objects[first : first + n].copy()
                if name == world:
                    dz = -a[:, 14] - self.pos
                    a = a[((dz >= -265) & (dz <= 335)) | (a[:, 21] > 7.5)]
                if not len(a):
                    continue
                geo = np.fromfile(movie / "sets" / (shape + ".geo"), np.float32).reshape(-1, 8)
                if t not in self.textures:
                    file = base / (t + ".png")
                    if not file.exists():
                        file = game / "public" / "img" / (("mat3" if t == "glass" else t) + ".webp")
                    self.addTex(t, texture_image(file))
                cat = 0 if name == world else (2 if name == "opposing" else 1)
                c.addInstances(
                    geo.ctypes.data, len(geo), a.ctypes.data, len(a), cat, self.textures[t], texturetype
                )
        c.assemble()

    def addTex(self, key, values):
        idx = self.textures.setdefault(key, len(self.textures) - 1)
        self.cpp.uploadTexture(idx, values.shape[1], values.shape[0], values.ctypes.data)

    def frame(self, c0, c1=None, w=768, h=432, spp=2, seed=0):
        if c1 is None:
            c1 = c0
        mph = max(0, min(56, round((c0.mph + c1.mph) / 2)))
        if mph != self.mph:
            self.mph = mph
            self.addTex("instrument", texture_image(movie / "sets" / "mph" / f"{mph}.png"))
        image = np.zeros((h, w, 3), np.float32)
        a, b = c0.pack(self.pos), c1.pack(self.pos)
        self.cpp.render(w, h, spp, seed, a.ctypes.data, b.ctypes.data, image.ctypes.data)
        return image

    def close(self):
        self.cpp.finish()
