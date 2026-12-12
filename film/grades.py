from common import *
import cv2, functools

cv2.setNumThreads(1)


@functools.lru_cache(maxsize=None)
def vignette(h, w):
    x = np.linspace(-1, 1, w, dtype="f")[None, :]
    y = np.linspace(-1, 1, h, dtype="f")[:, None]
    return (1.0 - 0.27 * (0.76 * x * x + 0.62 * y * y) ** 1.57)[:, :, None]


def bloom(im):
    def down(a):
        return cv2.resize(
            a, (max(1, a.shape[1] // 2), max(1, a.shape[0] // 2)), interpolation=cv2.INTER_AREA
        )

    def up(a, b):
        return cv2.resize(a, (b.shape[1], b.shape[0]), interpolation=cv2.INTER_LINEAR)

    a = down(im)
    f = np.maximum(0, a - 0.62)
    b = np.zeros_like(f)
    for weight in [0.036, 0.056, 0.064, 0.066, 0.044, 0.034]:
        g = cv2.GaussianBlur(f, (5, 5), 1.35)
        b += up(g, b) * weight
        f = down(f)
    return up(b, im)


def grade(frame, expo=1, film=True):
    h, w = frame.shape[:2]
    f = frame.copy()
    f = (f + bloom(f)) * vignette(h, w) * expo * 0.87
    if film:
        y = cv2.cvtColor(f, cv2.COLOR_RGB2GRAY)[:, :, None]
        f += np.array([-0.006, 0.002, 0.008], np.float32)[None, None, :] * np.maximum(0, 1 - y)
        f += np.maximum(0, y - 0.21) * np.array([0.1, 0.035, -0.036], np.float32)[None, None, :]
        f = f * 1.07 - 0.07 * y
    f = np.maximum(0.0001, f)
    f = np.minimum(1, (f * (2.51 * f + 0.03)) / (f * (2.43 * f + 0.59) + 0.14))
    return np.clip(f ** (1 / 2.24) * 0.984 + 0.014, 0, 1)


def output(file, frame):
    cv2.imwrite(str(file), np.round(grade(frame)[:, :, ::-1] * 255).astype("uint8"))
