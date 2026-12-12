"""Shot list. Eyes are composed in rail coordinates, in real metres."""

from set import Camera as C
import dataclasses as dc, math
from math import pi, sin, cos


def mix(a, b, t):
    if type(a) is tuple:
        return tuple(mix(m, n, t) for m, n in zip(a, b))
    return a + (b - a) * t


def cap(t):
    return max(0, min(1, t))


def smooth(t, a=0, b=1):
    k = cap((t - a) / (b - a))
    return k * k * (3 - 2 * k)


def hermite(a, b, t, u, v):
    return mix(a, b, smooth(t)) + t * (t - 1) * ((t - 1) * u + t * v)


def kick(t):
    return 0.5 * (1.0 - cos(pi * cap(t)))


def ramp(t):
    return 0.54 * t + 0.46 * smooth(t)


def shake(t, intensity=0.003):
    return intensity * (
        0.38 * sin(37 * t) + 0.563 * sin(18 * t) + 0.221 * sin(63 * t) + 0.52 * sin(13 * t)
    )


@dc.dataclass
class Shot:
    name: str
    start: float
    end: float
    stage: str
    lens: object
    line: str = "7"
    spp: int = 16
    angle: float = 0.52
    tail: bool = True
    other: bool = False

    def shot(self, t):
        return self.lens(cap(t))

    def frames(self, n):
        d = (self.end - self.start) * 24
        return (self.shot((n + 0.5 - 0.5 * self.angle) / d), self.shot((n + 0.5 + 0.5 * self.angle) / d))


def trainlight(t):
    # The 7 in the East River tunnel. Camera mounted near the running rail.
    a = 0.36 * t + 0.64 * t * t
    z = -56.0 + 54.1 * t
    x = mix(0.42, -1.12, a)
    y = mix(0.47, 1.55, ramp(t))
    return C(
        d=z + 1.9,
        pos=(x, y + shake(t * 3, 0.004), z),
        at=(mix(0.5, -0.34, a), mix(1.45, 1.96, t), 0.12),
        fov=15.5 + 22 * t**3,
        roll=-1.3 + 0.95 * t,
        aperture=0.011,
        exposure=1.09,
        fog=0.87,
    )


def arrival(t):
    # A low tracking shot on the Grand Central platform.
    z = -14 + 21.5 * t
    return C(
        d=-108 + 20.7 * t - 1.53 * t * t,
        pos=(-2.188, 1.425 + 0.468 * t, z),
        at=(0.06 - 1.21 * ramp(t), 2.01 + shake(t * 1.75), max(0.59, z + 3.43)),
        roll=-1.68 + 1.68 * t,
        fov=25 + 29 * smooth(t, 0, 0.623),
        aperture=0.009,
        exposure=0.935,
        fog=0.84,
    )


def medallion(t):
    q = 0.65 * t + 0.35 * t**2
    x = 0.823 + 0.857 * (1 - q)
    y = 3.242 - 0.56 * (1 - q)
    z = -0.48 - 1.86 * (1 - q)
    return C(
        d=-2.46 * (1 - t) ** 2,
        pos=(x, y, z),
        at=(0.823, 3.244, -0.142),
        fov=29.5 + 3 * t,
        aperture=0.0035,
        focus=math.sqrt((x - 0.823) ** 2 + (y - 3.244) ** 2 + (0.142 + z) ** 2),
        door=0,
        exposure=0.8,
        fog=0.7,
    )


def platform(t):
    u = ramp(t)
    z = -5.81 + 9.28 * u
    p = (-2.978 + 0.555 * u, 2.428 + 0.227 * u, z)
    return C(
        pos=p,
        at=(-1.19 - 0.249 * u, 2.264, 2.94 + 6.64 * u),
        door=1.0,
        fov=50.7 + 4.5 * t,
        roll=0.75 - 0.61 * t,
        exposure=0.933,
        aperture=0.012,
    )


def embark(t):
    u = ramp(t)
    z = 7.825
    p = (
        -3.267 + 2.93 * u,
        2.67 - 0.069 * u + shake(t * 1.01, 0.034),
        z + 0.13 - 0.15 * u + 0.03 * cos(4 * pi * t),
    )
    turn = smooth(u, 0.55, 1.0)
    a = (0.431 - 0.219 * turn, 2.296 + 0.061 * turn, z - 6.137 * turn)
    return C(
        pos=p,
        at=a,
        door=1.0,
        fov=65.5 - 1.7 * u,
        roll=0.442 * sin(5 * pi * t),
        exposure=0.843,
        aperture=0.0045,
        focus=2.61,
    )


def chime(t):
    door = 1 - smooth(t, 0.32, 0.887)
    return C(
        pos=(0.555 + 0.087 * t, 2.377 + 0.013 * t, 7.71 - 0.29 * t),
        at=(-1.248, 2.19 + 0.127 * t, 7.833),
        fov=60.4 - 6.7 * t,
        exposure=0.911,
        aperture=0.008,
        focus=mix(4.1, 1.838, smooth(t, 0.1, 0.634)),
        door=door,
    )


def metro(t):
    z = 12.82 - 4.497 * ramp(t)
    return C(
        d=0.45 + 4.21 * t * t,
        pos=(0.245 + 0.044 * sin(t * 4.9), 2.26 + 0.207 * t, z),
        at=(-0.258, 2.332, 2.063),
        fov=57.0 - 1.65 * t,
        aperture=0.007,
        exposure=0.79,
    )


def throttle(t):
    u = ramp(t)
    return C(
        d=25 + 8.37 * t,
        pos=(0.683 + 0.231 * u, 2.545 - 0.09 * u, 0.578),
        at=(1.011 - 0.162 * u, 2.367 - 0.043 * u, 0.193),
        fov=33 + 2 * t,
        aperture=0.0044,
        focus=mix(0.459, 0.442, u),
        lever=mix(0.15, 1, smooth(t, 0.146, 0.675)),
        mph=16 + 3.2 * t,
        exposure=1.099,
    )


def cross(t):
    return C(
        d=-24.3 + 26.5 * t,
        pos=(-0.957, 1.297, -2.294),
        at=(-5.13, 1.823, -14.51),
        opposing=17.24 - 26.8 * t,
        fov=40.1 + 4 * t,
        roll=2.1 - 3.4 * t,
        exposure=1.094,
        aperture=0.008,
    )


def fleet(side=1, where=0):
    def shot(t):
        u = ramp(t)
        if where == 0:
            p = (side * (2.28 + 0.75 * u), 1.375 + 0.776 * u, -4.08 - 2.98 * u)
            a = (0.16 * side, 2.05 + 0.193 * u, 0.231 + 0.231 * u)
            d = -4.73 + 4.18 * t
            return C(d=d, pos=p, at=a, fov=42.0 - 10 * u, aperture=0.013, exposure=0.917)
        elif where == 1:
            p = (side * (2.645 + 0.366 * u), 3.077 - 0.535 * u, -5.3 + 2.02 * u)
            return C(
                d=-1 + 0.8 * u,
                pos=p,
                at=(0.122, 2.36, 0.406),
                fov=32.1 + 8.78 * u,
                aperture=0.018,
                exposure=0.82,
            )
        elif where == 2:
            p = (side * (3.004 - 0.691 * u), 2.316 - 0.942 * u, -7.9 + 2.423 * u)
            return C(
                d=-19 + 6.83 * t,
                pos=p,
                at=(0.072 * side, 1.91, 0.07),
                fov=26.2 + 5.1 * u,
                aperture=0.016,
                exposure=1.0,
            )
        else:
            p = (side * (2.622 - 0.46 * u), 1.776 + 0.748 * u, -6.79 + 3.774 * u)
            return C(
                pos=p,
                at=(0.26 * side, 2.233, 0.547),
                fov=30.14 + 12.64 * u,
                aperture=0.019,
                exposure=0.93,
                door=1.0,
            )

    return shot


def sunrail(t):
    x = mix(15.2, 4.07, t)
    z = mix(9.7, -9.86, ramp(t))
    return C(
        d=-24 + 48 * t,
        pos=(x, 5.98 - 3.896 * t, z),
        at=(0.0, 2.27, mix(15.716, 1.563, t)),
        fov=34 - 2.8 * t,
        roll=-0.8 + 1.66 * ramp(t),
        aperture=0.013,
        exposure=0.72,
        fog=0.37,
        sun=0.174,
        yaw=2.36,
    )


def rush(t):
    return C(
        d=-19 + 34 * t,
        pos=(2.515 + 0.65 * t, 1.131 + 0.86 * t, -6.879 - 1.86 * t),
        at=(0.04, 1.754 + 0.195 * t, 1.644 * t),
        fov=31.1 - 5.51 * t,
        roll=0.48 * t,
        aperture=0.018,
        exposure=0.78,
        fog=0.32,
        sun=0.197,
        yaw=1.99,
    )


def brake(t):
    d = -5.76 * (1 - t) ** 2
    return C(
        d=d,
        pos=(2.366 + 0.462 * t, 1.446 + 0.494 * t, -4.756 + d + 0.336 * t),
        at=(0.072, 1.918 + 0.21 * t, 0.087),
        fov=39.6 - 2.987 * t,
        door=smooth(t, 0.929, 1.0),
        aperture=0.014,
        exposure=0.87,
    )


def promise(t):
    k = ramp(t)
    return C(
        pos=(3.15 - 0.28 * k, 2.59 - 0.338 * k, -6.11 + 0.48 * k),
        at=(-0.62 + 0.32 * k, 2.07, 1.654),
        fov=38.53 - 2.86 * k,
        door=smooth(t, -0.08, 0.46),
        aperture=0.022,
        exposure=0.929,
    )


shots = [
    Shot("headlamps", 0, 3.5, "bottle", trainlight, tail=False, spp=16),
    Shot("arrival", 3.5, 5.5, "723", arrival, spp=26),
    Shot("seven", 5.5, 7.5, "723", medallion, spp=22, tail=False),
    Shot("platform", 14, 17.5, "723", platform, spp=18),
    Shot("embark", 17.5, 20, "723", embark, tail=False, spp=18),
    Shot("chime", 20, 22, "723", chime, tail=False, spp=20),
    Shot("metro", 22, 24, "723", metro, tail=False, spp=18),
    Shot("throttle", 27.5, 28.5, "bottle", throttle, tail=False, spp=24),
    Shot("cross", 32, 33.5, "timing", cross, tail=False, other=True, spp=20),
    Shot("one", 33.5, 34.5, "127", fleet(-1, 1), "1"),
    Shot("ace", 34.5, 35.5, "A31", fleet(1, 0), "A"),
    Shot("broadway", 35.5, 36, "R16", fleet(1, 2), "Q"),
    Shot("bryant", 36, 36.5, "D16", fleet(1, 3), "D"),
    Shot("lex", 36.5, 37, "631", fleet(1, 0), "4"),
    Shot("sunrail", 39, 41.5, "lincoln", sunrail, spp=18),
    Shot("rush", 41.5, 43.5, "plaza", rush, spp=18),
    Shot("brake", 43.5, 45.5, "721", brake, spp=18),
    Shot("promise", 45.5, 48, "721", promise, spp=20),
]
total = 54 * 24
references = {s.name: s for s in shots}
