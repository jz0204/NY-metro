"""The Flushing Local. Original 120 bpm cue and world sound for 54 seconds."""

from common import movie
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, oaconvolve, resample_poly
import subprocess, json, math, os, sys
from functools import lru_cache

S = 48000
L = 54.0
N = round(S * L)
tau = 2 * np.pi
pitch = lambda n: 440.0 * 2 ** ((n - 69) / 12)
t = lambda d: np.arange(round(d * S), dtype=np.float64) / S
timeline = t(L)
exp = np.exp
sin = lambda x: np.sin(tau * x)
cl = lambda x: np.clip(x, 0.0, 1.0)


def smooth(x):
    y = cl(x)
    return y * y * (3.0 - 2.0 * y)


def env(x, a, b):
    return smooth(x / max(0.00001, a)) * smooth((x[-1] - x) / max(0.00001, b))


def curve(x, *v):
    return np.interp(x, v[::2], v[1::2])


def lp(y, f, o=2):
    return sosfilt(butter(o, f, fs=S, output="sos"), y, axis=0)


def hp(y, f, o=2):
    return sosfilt(butter(o, f, btype="high", fs=S, output="sos"), y, axis=0)


def bp(y, a, b, o=2):
    return sosfilt(butter(o, [a, b], btype="bandpass", fs=S, output="sos"), y, axis=0)


def rms(y):
    return np.sqrt(np.mean(y * y))


def level(y, q=1):
    return y * (q / (1.0e-9 + rms(y)))


def safe(y, q=1):
    return y * (q / (1.0e-9 + np.max(np.abs(y))))


def cumulative(y):
    return np.cumsum(y, dtype=np.float64) / S


rng = np.random.default_rng(472921)


def noise(x, a=160, b=4000, o=2):
    return level(bp(rng.normal(0, 1, len(x)), a, b, o))


def pan(y, p):
    if isinstance(p, np.ndarray):
        return np.stack((y * np.sqrt(1.0 - p), y * np.sqrt(1.0 + p)), axis=-1)
    return y[:, None] * np.sqrt([1.0 - p, 1.0 + p])[None, :]


def empty():
    return np.zeros((N, 2), dtype=np.float32)


def lay(bus, time, y, amp=1, position=0.0):
    ofs = round(S * time)
    start = max(0, -ofs)
    stop = min(y.shape[0], N - ofs)
    if stop <= start:
        return
    dst = bus[max(0, ofs) : ofs + stop]
    a = (y if y.ndim > 1 else pan(y, position))[start:stop]
    dst += a * amp


def room(y, delay, decay, low, high, width=1.0):
    x = t(decay * 1.22 + 0.1)
    a = np.zeros_like(y)
    for k in [0, 1]:
        ir = noise(x, low, high) * env(x, 0.014, 0.2) * exp(-6.9 * x / decay)
        ir[: round(delay * S)] = 0
        ir *= 0.93 / np.sqrt((ir * ir).sum())
        for dt, v in ((0.011, 0.22), (0.022, 0.21), (0.027, 0.24), (0.043, 0.15), (0.071, 0.16)):
            ir[round((dt + delay + 0.011 * rng.random()) * S)] += v * rng.choice([1, -1])
        a[:, k] = oaconvolve(y[:, k] * 0.7 + y[:, 1 - k] * 0.3, ir)[: len(y)]
    return a


def echo(y, t0=0.375, decay=0.488, feedback=4):
    a = np.zeros_like(y)
    for i in range(1, feedback + 1):
        x = round(t0 * S * i)
        a[x:] += y[:-x, :: (-1 if i % 2 else 1)] * decay**i
    return a


def pad(bus, when, duration, notes, volume, bright=False, attack=0.38, tail=1.22):
    x = t(duration + tail + 0.08)
    velocity = env(x, attack, tail)
    for i, n in enumerate(notes):
        f = pitch(n)
        shimmer = 0.085 * sin(x * rng.uniform(0.157, 0.32) + rng.random())
        q = x * f + shimmer
        drift = q + f * rng.uniform(0.003, 0.0067) * x + rng.random()
        far = q - f * rng.uniform(0.002, 0.005) * x + rng.random()
        part = velocity * (0.92 + 0.08 * sin(x * 0.48 + rng.random())) * volume / (len(notes) ** 0.62)
        # Joined lower partials, with independently moving upper strings.
        for j, v in enumerate([far, q, drift]):
            w = 0.49 if j == 1 else 0.39
            a = sin(v) + 0.39 * sin(v * 2) + 0.18 * sin(v * 3 + 0.23) + 0.085 * sin(v * 4 + 0.3)
            if bright:
                a += (
                    0.087 * sin(5 * v + 0.23)
                    + 0.056 * sin(6 * v - 0.1)
                    + 0.042 * sin(8 * v + 0.1)
                    + 0.027 * sin(9 * v)
                    + 0.007 * sin(10 * v)
                )
            lay(bus, when - 0.08, part * a, w, 0.76 * (j - 1) + 0.18 * sin(float(i) * 0.38))


def low(bus, when, duration, n, amp=0.18, edge=0.02):
    x = t(duration + 0.155)
    f = pitch(n)
    q = f * x + 0.009 * sin(5.7 * x)
    vib = 0.12 + 0.9 * exp(-x / 0.34)
    a = sin(q) + 0.46 * sin(q * 2 + 0.012) + vib * (0.204 * sin(3 * q) + 0.079 * sin(4 * q))
    lay(bus, when, np.tanh(a * 1.17) * env(x, edge, 0.166), amp)


def pluck(bus, when, n, volume=0.078, p=0, decay=0.19, tone=1):
    x = t(decay * 5 + 0.14)
    f = pitch(n)
    q = x * f + 0.038 * exp(-63 * x) + 0.011 * sin(4.256 * x)
    a = (sin(q) + sin(q * 1.0018 + 0.024)) * 0.5
    a += tone * (
        0.41 * exp(-x / 0.18) * sin(2.001 * q)
        + 0.19 * exp(-x / 0.095) * sin(3.02 * q + 0.27)
        + 0.095 * exp(-x / 0.13) * sin(4.016 * q - 0.187)
    )
    b = 0.028 * noise(x, 1200, 8700) * exp(-x / 0.011)
    lay(bus, when, (a * exp(-x / decay) + b) * env(x, 0.004, 0.064), volume, p)


def bell(bus, when, n, amp=0.11, p=0.0, decay=1.15):
    x = t(decay * 4.8 + 0.05)
    f = pitch(n)
    q = x * f
    a = np.zeros_like(q)
    for r, g, half in [
        (1.0, 1.0, 1.0),
        (2.006, 0.18, 0.77),
        (2.761, 0.21, 0.28),
        (4.086, 0.18, 0.11),
        (5.341, 0.081, 0.092),
        (0.998, 0.267, 0.877),
    ]:
        a += g * exp(-x / (decay * half)) * sin(r * q + rng.random())
    lay(bus, when, a * env(x, 0.005, 0.168), amp, p)


def rise(bus, when, n, amp=0.083, d=0.424, position=0.0):
    x = t(d + 0.024)
    q = pitch(n) * x
    res = (
        (sin(q) + 0.36 * sin(q * 2.003 + 0.121) + 0.22 * sin(q * 3.004))
        * env(x, 0.1, 0.056)
        * exp(5.4 * (x - d) / d)
    )
    lay(bus, when - d, res, amp, position)


def kick(bus, when, amp=1, wide=False):
    x = t(0.95 if wide else 0.64)
    q = 46.25 * x + 2.04 * (1 - exp(-x / 0.029)) + 0.63 * (1 - exp(-x / 0.0033))
    y = np.tanh(1.56 * sin(q) + 0.38 * sin(q * 2.005) * exp(-17 * x))
    y *= exp(-x / (0.21 if wide else 0.108))
    y += noise(x, 570, 6500) * 0.135 * exp(-x / 0.010)
    lay(bus, when, y * env(x, 0.0017, 0.087), 0.361 * amp)


def snare(bus, when, amp=1):
    x = t(0.52)
    q = 174 * x + 1.17 * (1 - exp(-x / 0.015))
    y = level(bp(rng.normal(size=len(x)), 1030, 9290), 0.094) * exp(-x / 0.087)
    y += 0.091 * noise(x, 312, 1340) * exp(-x / 0.083)
    y += 0.169 * sin(q) * exp(-x / 0.075) + 0.062 * sin(q * 1.761) * exp(-x / 0.067)
    lay(bus, when, env(x, 0.00075, 0.066) * y, amp, -0.09)
    for i in range(3):
        a = t(0.145)
        lay(
            bus,
            when + 0.014 * i,
            env(a, 0.0015, 0.04) * exp(-a / 0.027) * noise(a, 780, 4200),
            0.032 * amp,
            [0.37, -0.3, 0.243][i],
        )


def hat(bus, when, amp=1, wide=False, p=0.32):
    x = t(0.45 if wide else 0.12)
    a = noise(x, 6700, 16100) + 0.35 * noise(x, 2420, 8300)
    for f in [5010, 6521, 9893, 11086]:
        a += 0.185 * sin(x * f)
    lay(bus, when, a * 0.035 * env(x, 0.0008, 0.035) * exp(-x / (0.114 if wide else 0.023)), amp, p)


def hit(bus, when, amp=1, n=32):
    x = t(1.9)
    f = pitch(n)
    q = f * x + 6.1 * (1 - exp(-x / 0.178))
    y = 0.226 * sin(q) * exp(-x / 0.48) + 0.079 * sin(q * 2.037) * exp(-x / 0.39)
    y += noise(x, 42, 148) * 0.095 * exp(-x / 0.47) + noise(x, 1120, 7290) * 0.091 * exp(-x / 0.084)
    lay(bus, when, env(x, 0.003, 0.16) * y, amp)
    for p in [-0.91, 0.91]:
        a = noise(x, 4300, 11100) * 0.087 * exp(-x / 0.376) + noise(x, 78, 712) * 0.1 * exp(-x / 0.417)
        lay(bus, when, a * env(x, 0.018, 0.151), amp * 0.54, p)


def swell(bus, end, duration, amp=1, trailing=0.415, high=1, panStart=-0.82):
    x = t(duration + trailing)
    u = x / duration
    e = np.minimum(u**3, 1) * exp(-np.maximum(0, x - duration) * 4.81 / trailing) * env(x, 0.044, 0.037)
    a = (
        noise(x, 98, 492) * 0.073
        + noise(x, 666, 2450) * 0.048
        + noise(x, 2551, 9578) * 0.056 * high * cl(u)
    )
    p = panStart * (1.0 - 2.0 * smooth((u - 0.68) / 0.53))
    lay(bus, end - duration, a * e, amp, p)


def compose():
    padbus = empty()
    keys = empty()
    bass = empty()
    drums = empty()
    atmos = empty()
    top = empty()
    # The B and G door notes are the motif. The other instruments shadow
    # the sounds of the rails at a half-second pulse.
    chords = {
        "Em": (28, [40, 47, 55, 62, 66, 71], [64, 71, 79, 76, 66, 74, 71, 79]),
        "Em2": (28, [40, 52, 59, 62, 67, 71], [59, 67, 71, 76, 78, 76, 71, 67]),
        "C": (36, [48, 55, 59, 64, 67, 74], [60, 67, 71, 76, 62, 74, 71, 67]),
        "C2": (36, [48, 55, 62, 64, 67, 71], [64, 67, 79, 76, 62, 74, 71, 67]),
        "D": (38, [50, 57, 62, 66, 69, 76], [62, 69, 78, 76, 66, 74, 69, 81]),
        "A": (33, [45, 52, 60, 64, 67, 71], [60, 64, 79, 76, 62, 67, 71, 76]),
        "Bm": (35, [47, 54, 62, 66, 69, 74], [62, 66, 74, 78, 59, 66, 69, 74]),
        "G": (31, [43, 50, 59, 62, 67, 69], [62, 67, 79, 76, 59, 74, 71, 79]),
        "G2": (31, [43, 50, 55, 62, 67, 71], [59, 62, 67, 71, 79, 76, 74, 71]),
    }

    def harmony(start, end, name, gain, density=0, shape=0):
        n, pch, notes = chords[name]
        d = end - start
        pad(padbus, start, d, pch, gain, density > 1, 0.1 if density >= 2 else 0.42, 0.84)
        if density == 0:
            low(bass, start, d - 0.07, n, 1.12 * gain, 0.23)
            return
        arp = (
            [1, 0.44, 0.68, 0.39, 0.59, 0.78, 0.58, 0.41]
            if density <= 2
            else [1, 0.51, 0.82, 0.53, 0.71, 0.8, 0.63, 0.59]
        )
        for i in range(int(d * 4)):
            at = start + i * 0.25
            if density == 1 and i % 4 not in (0, 2, 3):
                continue
            n2 = notes[(i + shape) % 8]
            pluck(
                keys,
                at,
                n2,
                1.13 * gain * arp[i % 8],
                0.377 * sin(i * 0.406 + 0.81),
                0.278 if density < 3 else 0.158,
                0.98,
            )
            if density >= 3:
                off = at + 0.125
                pluck(
                    keys,
                    off,
                    notes[(i + 4) % 8] - 12,
                    gain * 0.43,
                    0.51 * sin(i * 0.3 + 0.4),
                    0.126,
                    1.26,
                )
            if i % 4 == 0:
                low(bass, at, min(0.76, end - at - 0.01), n, gain * 1.384, 0.016)
            elif i % 4 == 3 and at < end - 0.03:
                low(bass, at, 0.164, n + 12, gain * 0.779, 0.011)

    def rhythm(start, end, force, busy=0):
        beat = 0
        while (at := start + beat * 0.5) < end - 0.02:
            if beat % 2 == 0 or busy > 1:
                kick(drums, at, force * (0.83 if beat % 2 else 1.0))
            if beat % 2:
                snare(drums, at, force * (1 if busy else 0.7))
            if beat % 4 == 2 and busy:
                kick(drums, at + 0.361, force * 0.62)
            if beat % 4 == 3 and busy > 1:
                kick(drums, at + 0.239, force * 0.57)
            if busy >= 0:
                hat(drums, at + 0.247, force * (0.64 if not busy else 0.924), beat % 4 == 2)
            if busy:
                hat(drums, at + 0.005, force * 0.41, False, -0.3)
                hat(drums, at + 0.378, force * 0.306, False, -0.46)
                if beat % 4 == 3:
                    hat(drums, at + 0.132, force * 0.544, False, 0.24)
            beat += 1

    harmony(0.0, 3.5, "Em", 0.042)
    pad(padbus, 1.0, 2.47, [59, 66, 71], 0.025, True, 1.34, 1.177)
    rise(top, 3.46, 71, 0.061, 1.35, -0.51)
    harmony(3.5, 5.5, "C", 0.094, 1)
    harmony(5.5, 7.5, "D", 0.089, 1)
    for a in (3.5, 4.98, 5.5, 6.25):
        kick(drums, a, 0.79)
    for a, n, vol in [(3.512, 83, 0.053), (4.27, 79, 0.046), (5.523, 78, 0.061), (6.51, 76, 0.04)]:
        bell(top, a, n, vol, 0.18, 0.86)
    for j in range(12):
        hat(drums, 6 + j * 0.125, 0.28 + 0.67 * (j / 11) ** 1.6, False, (-1) ** j * 0.35)
    swell(atmos, 7.47, 2.21, 0.78)
    hit(atmos, 7.51, 0.68, 28)
    for k, (a, b, ch) in enumerate(
        [(7.5, 9.5, "Em"), (9.5, 11.5, "C"), (11.5, 13.5, "G"), (13.5, 15.5, "D"), (15.5, 17.5, "A")]
    ):
        harmony(a, b, ch, 0.104, 2, k % 2 * 2)
    rhythm(7.5, 17.21, 0.879, 1)
    for a, n, volume, d in [
        (7.51, 83, 0.063, 0.871),
        (8.25, 79, 0.066, 1.537),
        (9.53, 83, 0.057, 0.67),
        (10.28, 81, 0.052, 0.83),
        (11.51, 79, 0.061, 0.858),
        (12.25, 74, 0.054, 1.42),
        (13.97, 78, 0.067, 0.87),
        (14.74, 76, 0.057, 1.18),
        (15.52, 79, 0.056, 1.0),
        (16.26, 76, 0.052, 1.54),
    ]:
        bell(top, a, n, volume, 0.17, d)
    swell(atmos, 11.0, 0.88, 0.32)
    swell(atmos, 13.97, 1.725, 0.67)
    kick(drums, 14.0, 1.0, True)
    hit(atmos, 14.0, 0.28, 38)
    harmony(17.5, 20.0, "Em2", 0.042)
    hit(atmos, 17.5, 0.38, 28)
    # Drop into near silence for the PA, the closing chime and door latch.
    pad(padbus, 19.6, 2.4, [52, 59, 64], 0.014, False, 0.45, 0.71)
    swell(atmos, 21.99, 1.143, 0.275, 0.23, 0.22)
    for k, (a, b, ch) in enumerate(
        [
            (22, 24, "Em2"),
            (24, 26, "C2"),
            (26, 27.5, "G"),
            (27.5, 28.5, "Bm"),
            (28.5, 30, "C"),
            (30, 32, "A"),
        ]
    ):
        harmony(a, b, ch, 0.093 if a < 27 else 0.113, 1 if a < 24 else 2, k % 2 * 4)
    rhythm(22, 24, 0.68, -1)
    rhythm(24, 27.34, 0.792, 1)
    # Keep the backbeat under the controller clicks and lead into the roll.
    snare(drums, 27.5, 0.56)
    hat(drums, 27.75, 0.47)
    rhythm(28, 32, 0.924, 2)
    kick(drums, 32, 0.84)
    kick(drums, 32.5, 0.67)
    kick(drums, 33, 0.78)
    for a, n in [
        (22, 71),
        (22.76, 67),
        (24.0, 71),
        (24.75, 67),
        (26, 74),
        (26.75, 71),
        (28.5, 71),
        (29.23, 76),
        (30, 79),
        (30.75, 83),
    ]:
        bell(top, a, n, 0.066, -0.116, 0.865)
    swell(atmos, 27.49, 1.82, 0.66, 0.31)
    kick(drums, 27.5, 0.65, True)
    rise(top, 28.51, 79, 0.082, 0.79, 0.44)
    hit(atmos, 28.5, 0.64, 36)
    pad(padbus, 32, 1.5, [50, 57, 62, 66, 69, 76], 0.086, True, 0.166, 0.581)
    low(bass, 32, 1.44, 38, 0.135)
    for i in range(12):
        pluck(
            keys, 32 + 0.125 * i, [62, 69, 74, 78][i % 4], 0.063 + 0.004 * i, (-1) ** i * 0.39, 0.12, 1.51
        )
        if i > 2:
            snare(drums, 32 + i * 0.125, 0.14 + 0.029 * i)
    swell(atmos, 33.49, 1.72, 0.91)
    rise(top, 33.49, 83, 0.127, 1.25, 0.11)
    for k, (a, b, ch) in enumerate(
        [
            (33.5, 34.5, "Em"),
            (34.5, 35.5, "G"),
            (35.5, 36.5, "A"),
            (36.5, 37.5, "C2"),
            (37.5, 39.5, "D"),
            (39.5, 41.5, "G2"),
            (41.5, 43.5, "D"),
            (43.5, 45.5, "C"),
            (45.5, 47.5, "Em2"),
        ]
    ):
        gain = 0.125 if a < 43 else (0.115 if a < 45 else 0.102)
        harmony(a, b, ch, gain, 3 if a < 43 else 2, k % 2 * 2)
    # Eight bars at 120 BPM from the montage through the title chord.
    # The shot at 39 lands on beat four, a pickup into G on the next downbeat.
    rhythm(33.5, 43.5, 1.035, 2)
    rhythm(43.5, 45.5, 0.953, 2)
    rhythm(45.5, 47.5, 0.819, 1)
    kick(drums, 47.5, 0.77, True)
    hat(drums, 47.75, 0.52)
    snare(drums, 48, 0.59)
    hat(drums, 48.25, 0.41, True)
    kick(drums, 48.5, 0.56)
    hat(drums, 48.75, 0.36)
    snare(drums, 49, 0.32)
    for a in [33.5, 34.5, 35.5, 36, 36.5, 37.0]:
        hit(atmos, a, 0.69 if a == 33.5 else 0.36, 28 if a < 35.5 else 36)
        swell(atmos, a, 0.351, 0.435, 0.21, 0.4, (-1) ** int(2 * a) * 0.84)
    for a, n in [
        (33.51, 83),
        (34.49, 79),
        (35.49, 84),
        (35.99, 83),
        (36.51, 79),
        (37.017, 76),
        (37.52, 78),
        (38.23, 81),
        (39.51, 83),
        (40.25, 79),
        (41.01, 86),
        (41.504, 81),
        (42.23, 78),
        (42.998, 74),
        (43.526, 79),
        (44.24, 76),
        (45.51, 83),
        (46.24, 79),
        (47.01, 76),
        (47.51, 79),
        (48.25, 76),
        (49.01, 74),
    ]:
        velocity = 0.069 if a < 47 else 0.054
        bell(top, a, n, velocity, 0.145, 1.075)
        pluck(top, a + 0.007, n - 12, velocity, -0.107, 0.557, 0.72)
    for i in range(14):
        hat(drums, 37.25 + i * 0.125, 0.222 + i * 0.05)
    swell(atmos, 38.99, 2.18, 0.78)
    hit(atmos, 39.0, 0.38, 38)
    hit(atmos, 39.5, 0.57, 31)
    swell(atmos, 41.5, 1.23, 0.484)
    swell(atmos, 43.46, 0.94, 0.39)
    hit(atmos, 45.51, 0.37, 28)
    # Resolve the door interval to the major theme and leave air after the logo.
    # Carry the common G and D across the opening doors and into the ident.
    pad(padbus, 44.75, 5.02, [55, 62, 67, 74], 0.048, False, 1.45, 1.72)
    harmony(47.5, 49.5, "C2", 0.098, 2)
    swell(atmos, 48.0, 1.496, 0.43, 0.81)
    rise(top, 49.5, 74, 0.072, 1.56, -0.31)
    hit(atmos, 48.0, 0.32, 36)
    pad(padbus, 49.5, 2.08, [43, 50, 55, 59, 62, 69, 71], 0.126, True, 0.167, 2.18)
    low(bass, 49.5, 2.1, 31, 0.138, 0.033)
    hit(atmos, 49.5, 0.71, 31)
    kick(drums, 49.5, 0.8, True)
    for i, n in enumerate([55, 62, 67, 71, 74, 79]):
        pluck(keys, 49.5 + i * 0.024, n, 0.082, -0.22 + 0.071 * i, 0.733)
    bell(top, 49.515, 83, 0.073, -0.12, 0.758)
    bell(top, 50.0, 79, 0.073, 0.23, 1.416)
    bell(top, 50.01, 67, 0.046, 0.07, 1.86)
    beats = np.maximum(0.0, np.mean(drums, axis=1) ** 2)
    pulse = np.sqrt(np.maximum(0, lp(beats, 5.8, 1)))
    pump = (1 - 0.287 * cl(pulse * 5.3))[:, None]
    keys = hp(keys, 125)
    top = hp(top, 170)
    pads = hp(padbus, 78)
    tonal = pads + room(pads, 0.022, 2.77, 330, 8220) * 0.203
    tonal += keys + echo(keys) + top + echo(top, 0.375, 0.314)
    tonal += room(top + keys, 0.028, 2.674, 322, 8190) * 0.277
    drums += room(hp(drums, 278), 0.008, 0.874, 317, 8660) * 0.24
    swellmix = atmos + room(atmos, 0.02, 1.9, 108, 7350) * 0.293
    mix = (tonal * 1.18 + lp(bass, 708) * 1.27) * pump + drums + swellmix
    return mix


def harmonics():
    """Bowed upper register and a softly distorted rhythm section."""
    global rng
    rng = np.random.default_rng(472921)
    bow = empty()
    sub = empty()
    eighths = empty()

    def strings(at, notes, len_, gain, cut=0.95):
        x = t(len_ + 0.622)
        e = env(x, min(len_ * 0.48, 0.315), 0.688)
        for i, n in enumerate(notes):
            for j, p in enumerate([-0.67, 0.61]):
                f = pitch(n + rng.uniform(-0.12, 0.12))
                th = (
                    x * f
                    + sin(x * rng.uniform(4.2, 5.7) + rng.uniform(0, 6)) * 0.029
                    + sin(0.35 * x + rng.uniform(0, 8)) * 0.13
                )
                rich = cl(0.86 - sin(x * 0.4 + rng.random()) * 0.22)
                osc = np.zeros_like(x)
                for k in [1, 2, 3, 4, 5, 6, 7, 9, 11, 13]:
                    osc += (
                        sin(k * th + rng.random()) * np.exp(-k * 0.11 * f / 420.0 / cut) / k**0.699 * rich
                    )
                lay(bow, at - 0.045, osc * e, gain / len(notes) ** 0.7, p + rng.uniform(-0.2, 0.2))

    def step(at, n, vel, d=0.213):
        x = t(d + 0.074)
        f = pitch(n)
        a = x * f
        y = np.tanh(1.32 * sin(a) + 0.34 * sin(a * 2.013) + 0.23 * sin(a * 3.022) + 0.11 * sin(a * 7.018))
        buzz = lp(sin(a) * 0.3 + sin(1.99 * a) * 0.48 + sin(4.007 * a) * 0.33 + sin(a * 5.06) * 0.47, 745)
        v = env(x, 0.02, 0.112) * (y * 0.6 + buzz * exp(-4.5 * x)) * (0.25 + 0.75 * exp(-7 * x))
        lay(eighths, at, v, vel, 0.021)

    for a, n, g, d in [
        (0, [40, 47, 54], 0.033, 3.35),
        (2.75, [59, 66], 0.027, 1.67),
        (3.5, [55, 62, 67], 0.042, 2.082),
        (5.5, [57, 62, 66, 69], 0.05, 2.0),
        (7.5, [47, 59, 62, 67], 0.047, 2.0),
        (9.5, [48, 55, 64, 71], 0.045, 2.0),
        (11.5, [43, 55, 62, 69], 0.047, 2.0),
        (13.5, [50, 57, 62, 66], 0.048, 2.0),
        (15.5, [45, 52, 60, 64], 0.052, 1.6),
        (17.5, [40, 47, 55], 0.022, 2.27),
        (20.75, [40, 47, 55], 0.014, 2.397),
        (22.0, [40, 59, 67], 0.041, 2.21),
        (24.0, [48, 55, 64, 67], 0.05, 2.0),
        (26.0, [43, 55, 62, 71], 0.05, 1.5),
        (27.45, [47, 54, 62, 66], 0.047, 1.0),
        (28.5, [48, 55, 64, 71], 0.052, 1.5),
        (30.0, [45, 52, 60, 67], 0.067, 2.0),
        (32.0, [50, 57, 66, 69], 0.057, 1.5),
        (33.5, [40, 47, 59, 67, 71], 0.066, 1.0),
        (34.5, [43, 50, 59, 67, 74], 0.072, 1.0),
        (35.5, [45, 52, 60, 64, 72], 0.067, 1.0),
        (36.5, [48, 55, 59, 67, 71], 0.077, 1.0),
        (37.5, [50, 57, 62, 66, 74], 0.073, 2.0),
        (39.5, [43, 50, 59, 62, 71, 79], 0.082, 2.0),
        (41.5, [50, 57, 62, 69, 78], 0.074, 2.0),
        (43.5, [48, 55, 62, 67, 76], 0.066, 2.0),
        (45.5, [40, 55, 62, 67, 71], 0.063, 2.0),
        (47.5, [48, 55, 62, 67, 71], 0.065, 2.0),
        (49.5, [43, 55, 62, 67, 71, 74], 0.069, 2.75),
    ]:
        strings(a, n, d, g)
        if a in [
            3.5,
            5.5,
            7.5,
            9.5,
            11.5,
            13.5,
            15.5,
            22.0,
            24.0,
            26.0,
            28.5,
            30.0,
            32.0,
            33.5,
            34.5,
            35.5,
            36.5,
            37.5,
            39.5,
            41.5,
            43.5,
            45.5,
        ]:
            for j in range(int(4 * d)):
                note = n[0] + (12 if j % 4 == 3 else 0)
                step(
                    a + 0.25 * j,
                    note,
                    [0.114, 0.058, 0.088, 0.064][j % 4] * (0.69 if a < 22 else 1),
                    0.219,
                )
        if a >= 32 or a in [3.5, 5.5, 7.5, 13.5, 22.0, 27.45]:
            ns = n[0] if n[0] <= 46 else n[0] - 12
            x = t(d + 0.47)
            partial = sin(x * pitch(ns))
            y = sin(x * pitch(ns) / 2) + 0.42 * partial
            gliss = sin(x * pitch(ns) * 1.007 + 0.66 * exp(-21 * x))
            y += gliss * 0.21
            lay(sub, a, (np.tanh(y * 1.84) - 0.23 * y) * env(x, 0.025, 0.61) * exp(-x / 0.65), 0.117)
    out = hp(bow, 113) + 0.281 * room(bow, 0.028, 2.0, 270, 6780) + sub + eighths
    return out


def station_foley():
    amb = empty()
    effects = empty()
    rail = empty()
    doors = empty()
    vox = empty()
    # Station air ducts, mains and distant wheel resonances.
    x = timeline
    levelcurve = curve(
        x,
        0,
        0.2,
        3.1,
        0.72,
        3.5,
        1.0,
        7.48,
        0.62,
        7.57,
        0.09,
        13.29,
        0.13,
        13.95,
        1.0,
        17.6,
        0.93,
        18.7,
        0.52,
        20,
        0.78,
        21.66,
        0.11,
        22.22,
        0.31,
        27.46,
        0.29,
        27.57,
        0.08,
        33.3,
        0.13,
        33.45,
        0.53,
        37.0,
        0.12,
        39,
        0.18,
        43.35,
        0.24,
        43.5,
        1.0,
        47.74,
        0.88,
        48.04,
        0.07,
        52,
        0,
    )
    for p in [-0.88, 0.88]:
        y = (
            noise(x, 70, 190) * 0.016
            + noise(x, 333, 514) * 0.006
            + noise(x, 390, 1550) * 0.009
            + noise(x, 2245, 8470) * 0.004
        )
        lay(amb, 0, y * levelcurve, 0.76, p)
    hum = (
        exp(-0.1 * sin(0.185 * x))
        * levelcurve
        * (
            sin(x * 59.94) * 0.021
            + sin(x * 120.02 + 0.033 * sin(0.4 * x)) * 0.019
            + 0.004 * sin(x * 480.05)
        )
    )
    lay(amb, 0, hum)

    def slide(at, length, pos, open_, loud=1.0):
        # Brake reservoir release, latch and pneumatic slide.
        x = t(length + 0.49)
        phase = 0.097 + 0.883 * (1.0 - np.cos(tau * cl(x / length))) * 0.5
        sweep = env(x, 0.078, 0.575) * cl(phase + 0.4)
        psi = exp(-2.38 * x) * env(x, 0.043, 0.65)
        y = 0.068 * noise(x, 3300, 6900) * psi + 0.039 * noise(x, 754, 3200) * psi
        q = cumulative(156.0 + phase * 167.0 + cosine_noise(x) * 1.3)
        y += sweep * (
            0.047 * noise(x, 223, 773)
            + 0.03 * noise(x, 55, 210)
            + 0.033 * sin(q)
            + 0.017 * sin(2.38 * q)
            + 0.009 * sin(4.1 * q)
        )
        y += sweep * noise(x, 2530, 3610) * 0.014 * (0.57 + 0.42 * sin(cumulative(37.0 + phase * 51.0)))
        lay(doors, at, y, loud, pos)
        for dt, vol in [
            (0, 0.644),
            (0.107, 0.38),
            (length - 0.05, 0.721),
            (length, 1.14),
            (length + 0.052, 0.571),
            (length + 0.183, 0.207),
        ]:
            tap(doors, at + dt, loud * vol, pos, 156 if open_ else 131)

    def cosine_noise(x):
        return sin(21 * x) * 0.38 + sin(x * 33.03)

    def tap(bus, at, vol=1.0, pan_=0.37, f=120):
        a = t(0.6)
        shock = 0.146 * sin(a * f + 0.235 * exp(-25 * a)) * exp(-27 * a) + 0.083 * sin(
            a * f * 2.74
        ) * exp(-32 * a)
        shock += 0.078 * noise(a, 220, 918) * exp(-a / 0.047) + 0.071 * noise(a, 1320, 7310) * exp(
            -a / 0.026
        )
        shock += 0.058 * noise(a, 47, 113) * exp(-a / 0.091) + 0.033 * sin(a * 62.51) * exp(-13 * a)
        lay(bus, at, shock * env(a, 0.002, 0.165), vol, pan_)

    def chime(at, f, level_=1.0, p=0):
        x = t(1.11)
        phase = f * x
        y = (
            sin(phase)
            + 0.158 * sin(2.001 * phase)
            + 0.052 * sin(3.035 * phase + 0.04)
            + 0.053 * sin(0.994 * phase)
        )
        y *= env(x, 0.007, 0.238) * exp(-x / 0.281)
        y += 0.072 * noise(x, 2380, 5230) * env(x, 0.0006, 0.105) * exp(-x / 0.027)
        lay(doors, at, y, 0.176 * level_, p)

    def pa(at, key, ratio=1.0, level_=1.0, distance=False):
        a, sr = sf.read(movie / "voice" / (key + ".wav"))
        # Slightly quicker delivery for the waiting platform announcement.
        a = resample_poly(a, round(2000), int(round(1000 * ratio)))
        a = level(a, 0.125)
        y = bp(a, 274 if distance else 212, 4390, 2)
        y = np.tanh(y * 2 + 0.41 * bp(y, 930, 2560)) * 0.713
        y = level(lp(y, 5560), 0.139) * level_
        v = t(len(y) / S)
        y += noise(v, 199, 4330) * 0.0048
        lay(vox, at, y * env(v, 0.002, 0.064), 1.0, -0.08 if distance else 0.03)
        for dt, vol, p in [
            (0.025, 0.132, 0.78),
            (0.074, 0.17, -0.86),
            (0.138, 0.092, -0.17),
            (0.203, 0.063, 0.69),
        ]:
            lay(vox, at + dt, lp(y, 3164), vol * (1 if distance else 0.38), p)
        tap(vox, at - 0.052, 0.3, -0.18, 348)
        tap(vox, at + len(a) / S - 0.042, 0.234, 0.27, 391)

    def joint(at, vol=1, p=0.5):
        f = rng.uniform(87, 134)
        x = t(0.361)
        y = exp(-x / 0.051) * (0.071 * noise(x, 133, 760) + 0.084 * sin(f * x))
        y += 0.065 * noise(x, 1090, 4900) * exp(-x / 0.0207) + 0.044 * noise(x, 36, 111) * exp(-x / 0.078)
        y += 0.016 * sin(1.858 * f * x) * exp(-x / 0.087) + 0.012 * sin(6.21 * f * x) * exp(-x / 0.043)
        lay(rail, at, env(x, 0.0014, 0.133) * y, vol, p)

    def roll(a, b, volume, speeds, stereo=0.0, wind=0.0):
        x = t(b - a)
        v = curve(x, *speeds)
        amp = curve(x, *volume) * env(x, 0.073, 0.124)
        w = cl(v / 16.0)
        # Broadband trackbed sound plus multiple car-body resonances.
        for p in (-0.79, 0.79):
            base = 0.074 * noise(x, 39, 99) + 0.035 * noise(x, 89, 183) + 0.016 * noise(x, 267, 609)
            ripple = (
                1.0
                + 0.064 * sin(6.33 * x)
                + 0.081 * sin(7.1 * x)
                + 0.115 * sin(cumulative(v * 0.48) + rng.random())
            )
            base += 0.033 * noise(x, 615, 1530) * w + 0.015 * noise(x, 1800, 6720) * w
            base += noise(x, 320, 2670) * wind * 0.027
            lay(rail, a, base * ripple * amp, 0.726, np.clip(stereo + p * 0.62, -0.98, 0.98))
        distance = cumulative(v)
        ph = 0.021 * sin(11.2 * x) + cumulative(51 + v * 3.15)
        y = 0.053 * sin(ph) + 0.034 * sin(ph * 1.36) + 0.015 * sin(ph * 3.331)
        y += 0.027 * sin(1.36 * ph + 0.17 * sin(x * 1.66))
        lay(rail, a, y * amp, 1.0, stereo)
        for m in np.arange(0.18, distance[-1], 12.196):
            for offset, p, l in [
                (0, -0.45, 0.87),
                (1.885, 0.42, 0.82),
                (4.354, 0.62, 0.36),
                (6.228, -0.76, 0.31),
            ]:
                i = np.searchsorted(distance, m + offset)
                if i >= len(x):
                    continue
                joint(a + x[i], l * amp[i], cl(0.5 + p * 0.31 + stereo * 0.5) * 1.99 - 1)

    def motor(at, dur, v0, v1, volume, bend=1.0):
        x = t(dur)
        v = v0 + (v1 - v0) * cl(x / dur) ** bend
        base = cumulative(31 + v * 7.9)
        y = 0.31 * sin(base) + 0.24 * sin(2 * base) + 0.11 * sin(3 * base) + 0.072 * sin(6 * base)
        for u, r, o in [(0, 4, 326), (4, 10, 435), (10, 16, 582), (16, 28, 628)]:
            start = cl((v - u) * 5)
            stop = 1.0 - cl((v - r) * 5)
            q = cumulative(o + (v - u) * (96 if u == 0 else 66)) + 0.012 * sin(31 * x)
            y += (
                start
                * stop
                * (
                    0.11 * sin(q)
                    + 0.058 * sin(q * 2)
                    + 0.021 * sin(3 * q)
                    + 0.027 * sin(q + 2 * base)
                    + 0.039 * sin(q - base)
                )
            )
        lay(rail, at, y * env(x, 0.34, 0.368), volume, -0.11)

    def brake(at, dur, amp, p=0.19):
        x = t(dur)
        u = x / dur
        flutter = sin(x * 11.1) + 0.4 * sin(x * 23.78) + 0.2 * sin(x * 37.121)
        q = cumulative(1510 + 255 * (1.0 - u) + 4 * flutter - 27 * sin(0.95 * x))
        phi = curve(u, 0, 0, 0.16, 0.42, 0.33, 0.36, 0.67, 1, 0.82, 0.7, 0.95, 1, 1, 0)
        mod = exp(0.282 * flutter)
        y = 0.027 * sin(q) * mod + 0.014 * sin(1.573 * q + 0.41 * sin(4.13 * x)) + 0.008 * sin(2.026 * q)
        y += 0.029 * noise(x, 1734, 1986) + 0.018 * noise(x, 1210, 4680) + 0.013 * noise(x, 3800, 6910)
        lay(rail, at, phi * y * env(x, 0.127, 0.133), amp, p)
        y = t(1.369)
        lay(
            rail,
            at + dur - 0.169,
            noise(y, 2400, 7000) * env(y, 0.051, 0.2) * exp(-y / 0.365),
            amp * 0.075,
            p,
        )
        tap(effects, at + dur - 0.013, 0.383 * amp, p, 93)

    def passby(at, dur, vol, direction=1.0):
        x = t(dur)
        d = (x / dur - 0.51) * 9.3
        near = 1 / np.sqrt(1 + d * d)
        dop = 1.0 - 0.149 * d * near
        p = np.clip(d * near * 0.89 * direction, -1, 1)
        q = cumulative(dop * 217)
        a = 0.075 * noise(x, 74, 248) + 0.046 * noise(x, 464, 2300) + 0.021 * noise(x, 3770, 8520)
        a += 0.049 * sin(q) + 0.021 * sin(q * 2.789) + 0.016 * sin(3.2 * q)
        a += noise(x, 96, 990) * 0.061 * (1.0 + 0.53 * sin(cumulative(dop * 3.03)))
        lay(effects, at - dur * 0.51, near * env(x, 0.17, 0.19) * a, vol, p)

    def step(at, weight, p):
        x = t(0.32)
        y = noise(x, 67, 166) * 0.077 + noise(x, 670, 3330) * 0.019 + 0.057 * sin(x * 118.0)
        lay(effects, at, y * env(x, 0.003, 0.086) * exp(-x / 0.046), weight, p)
        lay(
            effects,
            at + 0.079,
            noise(x, 1550, 8100) * exp(-x / 0.039) * env(x, 0.005, 0.081),
            0.032 * weight,
            p,
        )

    pa(0.123, "platform", 1.071, 1.02, True)
    roll(
        0,
        5.821,
        (0, 0.1, 2.5, 0.39, 3.41, 0.893, 3.64, 0.599, 4.41, 0.85, 5.12, 0.734, 5.82, 0),
        (0, 16, 3.49, 17, 4.66, 11, 5.82, 4),
        -0.1,
    )
    motor(0.008, 3.472, 9.1, 16.33, 0.077)
    passby(3.439, 1.09, 0.796, -1.0)
    passby(4.891, 1.58, 1.07, 1.0)
    brake(4.668, 2.061, 0.739, -0.456)
    slide(6.747, 0.71, 0.46, True, 0.42)
    for a in [11.255, 12.673, 13.847]:
        tap(effects, a, 0.295, 0.38, 491)
    slide(13.78, 1.223, -0.42, True, 0.468)
    for i, a in enumerate(
        [
            14.09,
            14.527,
            14.973,
            15.417,
            15.834,
            16.269,
            16.743,
            17.212,
            17.702,
            18.138,
            18.631,
            19.12,
            19.537,
        ]
    ):
        step(a, 0.71 if i < 9 else 0.49, (-1) ** i * 0.31)
    pa(17.626, "stand", 1.018, 1.057, False)
    chime(20.084, 987.77, 1.0, -0.19)
    chime(20.449, 783.99, 1.012, -0.08)
    slide(20.632, 1.124, -0.47, False, 0.928)
    tap(doors, 21.813, 0.69, 0.318, 98)
    roll(
        21.866,
        32.961,
        (0, 0.034, 2, 0.23, 4, 0.41, 7, 0.576, 10.2, 0.812, 11.1, 0.511),
        (0, 0, 2.0, 2.5, 5.5, 7.3, 6.5, 8.56, 10.2, 14, 11.1, 17.24),
        -0.11,
    )
    motor(21.912, 10.537, 0.262, 15.52, 0.176, 1.067)
    for i in range(6):
        step(24.089 + 0.419 * i, 0.672, (-1) ** i * 0.25)
    tap(effects, 27.36, 0.54, 0.37, 483)
    for i in range(5):
        tap(effects, 27.6 + 0.117 * i, 0.53 + 0.081 * i, 0.519, 271 - i * 14)
    passby(32.644, 1.585, 1.328, -1.0)
    roll(32.094, 33.772, (0, 0.365, 0.51, 0.915, 1.51, 0.648, 1.7, 0.093), (0, 28, 1.69, 27), -0.421, 1.0)
    for i, a in enumerate([33.5, 34.5, 35.5, 36.0, 36.5]):
        joint(a, 0.77, 0.29 * (-1) ** i)
        passby(a + 0.21, 0.721, 0.496, (-1) ** i * 0.72)
    for i in range(13):
        tap(effects, 37.0 + 0.125 * i, 0.254 + i * 0.016, math.sin(i * 0.58) * 0.79, 399 + 15 * i)
    roll(
        38.732,
        45.593,
        (0, 0.138, 0.32, 0.646, 2.62, 0.879, 3.33, 1, 4.56, 0.78, 5.526, 0.684, 6.78, 0.08),
        (0, 17, 2.7, 19.0, 4.85, 18.0, 5.0, 6, 6.8, 0),
        0.071,
        1.16,
    )
    motor(39.0, 4.33, 13.0, 21.0, 0.116)
    passby(40.911, 2.743, 0.712, 1.0)
    passby(42.233, 1.52, 1.075, -1.0)
    motor(43.412, 2.03, 8.0, 0.0, 0.119)
    brake(43.312, 2.206, 1.033, 0.389)
    slide(45.46, 1.097, 0.611, True, 0.958)
    tap(effects, 47.826, 0.636, 0.12, 77)
    chime(49.511, 987.77, 0.516, 0.24)
    chime(50.002, 783.99, 0.49, -0.067)
    tone = vox + room(vox, 0.018, 1.431, 215, 5360) * 0.258
    station = (
        amb
        + rail
        + effects
        + doors
        + room(doors + effects + rail * 0.783, 0.021, 1.863, 137, 5350) * 0.277
    )
    return tone, station


def write(name, y):
    sf.write(movie / "audio" / name, y, S, subtype="FLOAT")
    print(
        "%s  rms %.2f dB · peak %.2f dB"
        % (name, 20 * np.log10(rms(y)), 20 * np.log10(np.max(np.abs(y)))),
        flush=True,
    )


def run():
    directory = movie / "audio"

    def load(name, f):
        if "refresh" not in sys.argv and (directory / name).is_file():
            return sf.read(directory / name, dtype="float32")[0]
        # Render at the same precision whether the stems are cached or new.
        y = f().astype("float32", copy=False)
        write(name, y)
        return y

    music = load("music-v2.wav", compose)
    extra = load("harmonics-v2.wav", harmonics)
    if "refresh" in sys.argv or "fx" in sys.argv or not all(
        (directory / stem).is_file() for stem in ("pa.wav", "rails.wav")
    ):
        pa, fx = station_foley()
        write("pa.wav", pa)
        write("rails.wav", fx)
    pa = sf.read(directory / "pa.wav")[0]
    fx = sf.read(directory / "rails.wav")[0]
    x = timeline
    under = curve(
        x,
        0,
        0.52,
        2.84,
        0.474,
        3.478,
        0.96,
        7.61,
        1.0,
        13.65,
        0.97,
        14.23,
        0.83,
        17.12,
        0.89,
        17.59,
        0.38,
        20.92,
        0.32,
        21.773,
        0.47,
        22.0,
        0.85,
        24.0,
        0.98,
        27.31,
        0.89,
        27.61,
        0.743,
        28.47,
        1.0,
        31.756,
        0.935,
        32.72,
        0.902,
        33.376,
        0.98,
        38.17,
        1.0,
        39.5,
        1.014,
        42.46,
        0.98,
        43.49,
        0.902,
        45.4,
        0.9,
        47.5,
        0.96,
        49.1,
        1.0,
        49.51,
        0.926,
        50.0,
        0.96,
        51.6,
        0.86,
        54.0,
        0.0,
    )[:, None]
    diag = curve(
        x,
        0,
        0.756,
        2.92,
        0.823,
        3.372,
        1.05,
        7.433,
        0.869,
        8.0,
        0.63,
        13.92,
        0.74,
        14.03,
        1.08,
        17.345,
        0.87,
        17.606,
        0.651,
        19.69,
        0.7,
        20.0,
        1.0,
        21.892,
        1.21,
        22.154,
        1.11,
        27.384,
        0.985,
        27.5,
        1.22,
        28.53,
        0.971,
        31.97,
        1.01,
        32.61,
        0.736,
        33.504,
        0.876,
        37.225,
        0.81,
        39.0,
        0.95,
        41.576,
        0.78,
        42.23,
        0.675,
        43.46,
        0.92,
        45.46,
        0.9,
        46.55,
        0.753,
        47.2,
        0.97,
        48.0,
        1.0,
        52,
        0.47,
        54.0,
        0.0,
    )[:, None]
    y = hp((music * 0.817 + extra * 0.934) * under + fx * diag + pa * 0.994, 27, 2)
    y += hp(y, 5550) * 0.093
    y = y * env(x, 0.077, 1.14)[:, None]
    write("premix.wav", np.tanh(y * 0.985) * 0.986)
    if "master" in sys.argv:
        master()


def master():
    d = movie / "audio"
    scan = "loudnorm=I=-15.1:TP=-1.35:LRA=9:print_format=json"

    def cmd(extra):
        return [
            "ffmpeg",
            "-hide_banner",
            "-y",
            "-nostats",
            "-i",
            str(d / "premix.wav"),
            "-af",
            scan + extra,
        ]

    measure = subprocess.run(
        cmd("") + ["-f", "null", "-"], check=True, stderr=subprocess.PIPE
    ).stderr.decode()
    v = json.loads(measure[measure.rindex("{") : measure.rindex("}") + 1])
    more = ":linear=true:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}".format(
        **v
    )
    p = subprocess.run(
        cmd(more) + ["-ar", str(S), "-c:a", "pcm_s24le", str(d / "master.wav")],
        check=True,
        stderr=subprocess.PIPE,
    ).stderr.decode()
    print(p[p.rindex("{") :])


if __name__ == "__main__":
    run()
