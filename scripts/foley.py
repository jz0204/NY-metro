"""Make the small mono, time-indexed Web Audio effects library.

Original synthesized Foley. A single PCM file makes for gapless transients in
all browsers, with individual stereo positioning and Doppler at playback time.
Run from the repository root with numpy + scipy. No recordings or downloads.
"""

from pathlib import Path
import json
import wave

import numpy as np
from numpy import exp, sin, pi
from scipy.signal import butter, sosfilt

rate = 32000
tau = 2 * pi
rng = np.random.default_rng(1898)
root = Path(__file__).resolve().parents[1]
cues = {}
pcm = bytearray()


def t(duration):
    return np.arange(round(duration * rate)) / rate


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def window(x, up=0.002, down=0.02):
    return smooth(x / up) * smooth((x[-1] - x) / down)


def hz(f):
    return np.cumsum(f) * (tau / rate)


def wind(x, lo, hi, order=2):
    filt = butter(order, (lo, hi), 'bandpass', fs=rate, output='sos')
    y = sosfilt(filt, rng.standard_normal(len(x)))
    return y / np.std(y)


def crest(y):
    return y / np.max(np.abs(y))


def lay(out, at, source, gain=1):
    i = round(rate * at)
    width = min(len(out) - i, len(source))
    if width > 0:
        out[i:i + width] += gain * source[:width]


def save(name, y):
    # Normalised peak, not RMS, to leave space for the joint and wheel impulses.
    y = sosfilt(butter(2, 27, 'highpass', fs=rate, output='sos'), y)
    y = crest(np.tanh(y) * window(t(len(y) / rate), 0.0007, 0.024))
    cues[name] = [len(pcm) // 2 / rate, len(y) / rate]
    pcm.extend((y * 30900).round().astype('<i2').tobytes())
    pcm.extend(b'\0\0' * int(rate * 0.015))


def knock(f=130, r=0.055, bright=1, length=0.37):
    x = t(length)
    # A springy chassis hit with a short, brighter metal contact.
    v = 0.32 * sin(tau * f * x - 0.75 * exp(-78 * x)) * exp(-x / r)
    v += 0.19 * sin(tau * f * 2.76 * x) * exp(-1.43 * x / r)
    v += 0.23 * wind(x, 54, 178) * exp(-0.85 * x / r)
    v += 0.167 * wind(x, 256, 909) * exp(-1.4 * x / r)
    v += 0.175 * bright * wind(x, 1900, 8430) * exp(-3.9 * x / r)
    return crest(v * window(x, 0.0012))


def joint(i):
    x = t(0.36)
    f = [86, 92, 71, 106][i]
    tail = 0.063 + 0.01 * i
    y = knock(f, tail, 0.51, x[-1] + 1 / rate) * 0.86
    y += 0.35 * sin(x * tau * (f * 0.65) - 2.5 * exp(-68 * x)) * exp(-x / 0.062)
    # Modal ringing of the wheel flange and the second strike on the opposite rail.
    for a, mode in enumerate([492, 821, 1940, 3320]):
        y += (0.1 - a * 0.022) * sin(tau * mode * (1 + i * 0.003) * x) * exp(-x / (0.068 - a * 0.012))
    lay(y, 0.009 + i * 0.0015, knock(f * 1.36, 0.033, 1.3), 0.43)
    return y


def chime():
    out = t(1.49) * 0
    for at, f, power in [(0, 987.77, 0.8), (0.351, 783.99, 0.78)]:
        x = t(1.10)
        q = tau * f * x
        y = sin(q) + 0.14 * sin(q * 2.002) + 0.052 * sin(q * 3.024 + 0.1)
        y += 0.058 * sin(q * 1.005) + 0.024 * sin(q * 0.993)
        y *= exp(-x / 0.272)
        y += 0.08 * wind(x, 1200, 5000) * exp(-x / 0.016)
        lay(out, at, y * window(x, 0.005, 0.19), power)
    return out


def slide(pneumatic):
    x = t(1.58)
    # The latch, stop and bell are separate sources. The rolling phase is
    # time-scaled to the actual door travel, including 2x or 4x playback.
    speed = np.interp(x, [0, 0.05, 0.32, 1.08, 1.35, 1.58], [0.06, 0.13, 0.89, 1, 0.76, 0])
    mod = 1 + 0.1 * sin(x * tau * 4.9) + 0.05 * sin(x * tau * 20)
    y = (wind(x, 50, 182) * 0.102 + wind(x, 238, 708) * 0.137) * speed * mod
    y += wind(x, 1912, 3870) * (0.044 + 0.029 * sin(hz(speed * 58 + 5))) * speed
    phase = hz(147 + 169 * speed + sin(tau * 14 * x) * 3)
    y += speed * (sin(phase) + 0.69 * sin(2 * phase) + 0.35 * sin(4.02 * phase)) * (0.024 if pneumatic else 0.099)
    y += (0.23 if pneumatic else 0.088) * (wind(x, 1670, 9300) + 0.49 * wind(x, 746, 1088)) * exp(-x / 0.29)
    y += 0.07 * sin(hz(890 * speed + 171)) * smooth((x - 1.13) / 0.21)
    for at, gain in [(0, 0.7), (0.092, 0.41), (0.55, 0.23), (1.11, 0.17)]:
        lay(y, at, knock(197, 0.034), gain)
    return y * window(x, 0.004, 0.074)


def latch(close):
    y = t(0.46) * 0
    lay(y, 0, knock(145, 0.043, 0.92), 0.61)
    lay(y, 0.031, knock(94 if close else 147, 0.064), 0.97)
    lay(y, 0.074, knock(284, 0.031, 1.25), 0.49)
    lay(y, 0.141 if close else 0.183, knock(387, 0.023, 1.51), 0.32 if close else 0.16)
    return y


def release():
    x = t(1.26)
    y = 0.225 * wind(x, 3400, 10240) + 0.156 * wind(x, 814, 2900) + 0.07 * wind(x, 217, 751)
    y += 0.091 * sin(hz(1466 - 219 * x)) * wind(x, 4, 49)
    y *= exp(-x / 0.376) * (0.73 + 0.27 * smooth((x - 0.12) / 0.06))
    y *= window(x, 0.026, 0.33)
    lay(y, 0, knock(216, 0.032, 0.67), 0.6)
    return y


def foot(area):
    x = t(0.332)
    f = dict(car=104, tile=155, step=189)[area] * rng.uniform(0.93, 1.05)
    y = 0.38 * wind(x, 56, 134) * exp(-x / 0.041)
    y += 0.48 * sin(tau * f * x - 1.12 * exp(-x / 0.021)) * exp(-x / 0.037)
    y += wind(x, 202, 820) * 0.16 * exp(-x / 0.025)
    y += (0.13 if area == 'car' else 0.23) * wind(x, 772, 4820) * exp(-x / 0.015)
    y *= window(x, 0.005)
    p = t(0.19)
    shoe = wind(p, 900, 6580) * 0.076 + wind(p, 100, 710) * 0.095
    shoe *= window(p, 0.013, 0.068) * exp(-p / 0.053)
    lay(y, rng.uniform(0.044, 0.081), shoe)
    if area == 'step':
        lay(y, 0.025, knock(284, 0.045, 1.2), 0.38)
    if area == 'car':
        y += 0.24 * sin(tau * 91 * x) * exp(-x / 0.077) * window(x, 0.011)
    return y


def horn():
    # Dual reeds with an air-valve transient, independently settling into tune.
    x = t(1.065)
    out = x * 0
    for at, k in [(0, 233), (0.016, 293)]:
        a = t(0.94)
        q = hz(k * (1 - 0.10 * exp(-a / 0.029) - 0.06 * smooth((a - 0.72) / 0.132)) + 0.48 * wind(a, 2, 21))
        v = 0
        for i, level in enumerate([0.35, 0.71, 0.573, 0.29, 0.26, 0.19, 0.119, 0.069, 0.051, 0.039, 0.02], start=1):
            v += level * sin(i * q + 0.36 * i**0.71)
        v = np.tanh(v * 1.07) * (0.72 + 0.022 * wind(a, 2, 43))
        v += 0.04 * wind(a, 1230, 5712)
        lay(out, at, v * window(a, 0.049, 0.214))
    lay(out, 0, release() * 0.41)
    lay(out, 0.765, release() * 0.21)
    return out


save('chime', chime())
save('servo', slide(False))
save('pneumatic', slide(True))
save('latch', latch(True))
save('stop', latch(False))
save('release', release())
save('horn', horn())
for i in range(4):
    save('rail' + str(i), joint(i))
for area in ['tile', 'step', 'car']:
    for i in range(3):
        save(area + str(i), foot(area))
click = t(0.169) * 0
lay(click, 0, knock(419, 0.017, 2.8), 0.74)
lay(click, 0.024, knock(310, 0.022, 1.65))
save('click', click)
relay = t(0.287) * 0
lay(relay, 0, knock(160, 0.036, 0.75))
lay(relay, 0.041, knock(300, 0.025, 1.25), 0.72)
save('relay', relay)

with wave.open(str(root / 'public' / 'transit.wav'), 'wb') as wav:
    wav.setparams((1, 2, rate, 0, 'NONE', 'not compressed'))
    wav.writeframes(pcm)
(root / 'src' / 'foley.json').write_text(json.dumps(cues, indent=2) + '\n')
print(len(cues), 'cues,', len(pcm), 'bytes')
