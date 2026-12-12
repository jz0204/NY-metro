"""Frame-accurate assembly, colour pass, graphics and MP4 encoding.

Every picture in the final edit must come from a full-resolution render, a
browser frame at 1.5 device pixel ratio, or the animated typography.
"""

from common import *
from graphics import (
    canvas,
    resolve,
    map_art,
    map_crop,
    cinema_title,
    fleet_graphic,
    mark,
    cursor,
    title,
    ease,
    s,
    sat,
    mix,
    gold,
    label,
    ink,
    rect,
    dot,
)
from grades import grade
from shots import shots, total
import argparse, cv2, functools, json, math, subprocess, time
from shutil import move

cv2.setNumThreads(1)
W, H = 1920, 1080
framesize = W * H * 3 // 2
breaks = [
    0,
    84,
    132,
    180,
    336,
    420,
    480,
    528,
    576,
    660,
    684,
    768,
    804,
    828,
    852,
    864,
    876,
    888,
    936,
    996,
    1044,
    1092,
    1152,
    1296,
]
cuts = list(zip(breaks, breaks[1:]))
work = movie / "master"


@functools.lru_cache(None)
def read(path):
    return json.loads(path.read_text())


def source(k):
    if 180 <= k < 336:
        return movie / "map" / f"{k:04}.png"
    if 576 <= k < 660 or 684 <= k < 768:
        return movie / "play" / f"{k:04}.png"
    if 888 <= k < 936 or k >= 1152:
        return None
    return movie / "raw" / f"{k:04}.npy"


def in_game(im, t, button):
    surf, c = canvas(im)
    if 24 <= t < 27.5:
        if t >= 26.314:
            u = ease((t - 26.314) / 0.874)
            bx, by = button
            x = mix(1977, bx, u)
            y = mix(622, by, u) + math.sin(u * math.pi) * 32
            cursor(c, x, y, t - 27.358)
    if 28.5 <= t < 32.0:
        title(
            c,
            t,
            28.655,
            31.926,
            ["Take the", "controls."],
            92,
            442,
            98,
            "FIRST-PERSON GAMEPLAY",
            0.0,
            gold,
        )
    return resolve(surf)


def texture(frame):
    # Preserve graphic edges and film grain while suppressing small light
    # sampling errors on the darker steel and glaze.
    blur = cv2.GaussianBlur(frame, (3, 3), 0.698)
    differences = cv2.absdiff(frame, blur)
    contrast = cv2.cvtColor(differences, cv2.COLOR_RGB2GRAY)
    weight = np.maximum(0.0, 0.583 - contrast.astype("f") * 0.026)[:, :, None]
    return (frame + (blur.astype("f") - frame) * weight + 0.5).astype("uint8")


def finished(k, testing=False):
    t = (k + 0.5) / fps
    f = source(k)
    if f is None:
        return fleet_graphic(t) if k < 936 else mark(t)
    if not f.exists() and testing and f.parent.name == "play":
        f = movie / "scout" / f.name
    if not f.exists():
        raise FileNotFoundError(f)
    if f.suffix == ".npy":
        linear = np.load(f).astype("float32")
        if linear.shape != (H, W, 3) or not np.isfinite(linear).all():
            raise ValueError(str(f))
        im = texture((grade(linear) * 255 + 0.5).astype("uint8"))
        if k < 8:
            im = cv2.convertScaleAbs(im, alpha=s((t + 0.03) / 0.319))
        if 1147 <= k < 1152:
            im = cv2.convertScaleAbs(im, alpha=1.0 - 0.799 * ease((t - 47.78) / 0.218))
        return cinema_title(im, t)
    im = cv2.imread(str(f), cv2.IMREAD_COLOR)
    if im is None or im.shape != (H, W, 3):
        raise ValueError(str(f))
    im = cv2.cvtColor(im, cv2.COLOR_BGR2RGB)
    if f.parent.name == "map":
        return map_crop(map_art(im, t, read(f.parent / "take.json")[str(k)]), t)
    return in_game(im, t, read(f.parent / "button.json"))


def part(a, b):
    return work / ("%04d-%04d.yuv" % (a, b))


def correct(a, b):
    path = part(a, b)
    return path.exists() and path.stat().st_size == framesize * (b - a)


def make(a, b):
    dest = part(a, b)
    tmp = dest.with_suffix(".partial")
    start = time.time()
    cmd = [
        "ffmpeg",
        "-nostdin",
        "-loglevel",
        "error",
        "-y",
        "-f",
        "rawvideo",
        "-framerate",
        str(fps),
        "-pixel_format",
        "rgb24",
        "-video_size",
        f"{W}x{H}",
        "-i",
        "pipe:0",
        "-filter_threads",
        "1",
        "-vf",
        "scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p",
        "-threads",
        "1",
        "-f",
        "rawvideo",
        str(tmp),
    ]
    with subprocess.Popen(cmd, stdin=subprocess.PIPE) as ff:
        for k in range(a, b):
            frame = finished(k)
            if frame.shape != (H, W, 3) or frame.dtype != np.uint8:
                raise ValueError(k)
            ff.stdin.write(frame.tobytes())
    if ff.returncode:
        raise RuntimeError(ff.returncode)
    if tmp.stat().st_size != framesize * (b - a):
        raise ValueError(tmp)
    tmp.replace(dest)
    print("Graded %04d–%04d (%ds)" % (a, b - 1, round(time.time() - start)), flush=True)


def render(first, last, partial, replace):
    for a, b in cuts:
        if b <= first or a >= last:
            continue
        if correct(a, b) and not replace:
            continue
        missing = [k for k in range(a, b) if source(k) and not source(k).exists()]
        if missing:
            if not partial:
                raise FileNotFoundError(source(missing[0]))
            print(f"Still rendering from {missing[0]}", flush=True)
            continue
        make(a, b)


def encode(path, end, limited=False):
    selected = [(a, b) for a, b in cuts if b <= end]
    assert selected[-1][1] == end
    for a, b in selected:
        if not correct(a, b):
            raise FileNotFoundError(part(a, b))
    material = "concat:" + "|".join(str(part(a, b)) for a, b in selected)
    path = path.resolve()
    path.parent.mkdir(exist_ok=True, parents=True)
    tmp = path.with_suffix(".assembling.mp4")
    base = [
        "ffmpeg",
        "-y",
        "-nostdin",
        "-loglevel",
        "error",
        "-f",
        "rawvideo",
        "-video_size",
        f"{W}x{H}",
        "-pixel_format",
        "yuv420p",
        "-framerate",
        str(fps),
        "-i",
        material,
        "-i",
        str(movie / "audio" / "master.wav"),
        "-t",
        str(end / fps),
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-c:v",
        "libx264",
        "-preset",
        "slow",
        "-threads",
        "4",
        "-profile:v",
        "high",
        "-level:v",
        "4.1",
        "-pix_fmt",
        "yuv420p",
        "-color_trc",
        "bt709",
        "-color_primaries",
        "bt709",
        "-colorspace",
        "bt709",
        "-x264-params",
        "aq-mode=3:aq-strength=0.82:deblock=-1,-1:keyint=96:min-keyint=12:scenecut=42",
        "-force_key_frames",
        ",".join(str(a / fps) for a, _ in selected if a),
    ]
    tail = [
        "-movflags",
        "+faststart",
        "-metadata",
        "title=NYC Subway Simulator | Official Trailer",
        "-metadata",
        "comment=First-person browser gameplay and enhanced cinematic sequences filmed in NYC Subway Simulator. Independent simulation.",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-ar",
        "48000",
        "-ac",
        "2",
        str(tmp),
    ]
    if limited:
        rate = ["-b:v", "12900k", "-passlogfile", str(work / "bitrate")]
        subprocess.run(base + rate + ["-pass", "1", "-an", "-f", "null", "-"], check=True)
        subprocess.run(base + rate + ["-pass", "2"] + tail, check=True)
    else:
        subprocess.run(base + ["-crf", "14"] + tail, check=True)
    if tmp.stat().st_size >= 94 * 1024**2 and not limited:
        print("Rendering size-constrained version")
        # The output directory and the scratch area can be on different drives.
        move(tmp, work / "high-rate.mp4")
        return encode(path, end, True)
    tmp.replace(path)
    print(path, path.stat().st_size, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--first", type=int, default=0)
    parser.add_argument("--last", type=int, default=total)
    parser.add_argument("--ready", action="store_true", help="only grade complete shots")
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--assemble", action="store_true")
    parser.add_argument("--output", type=Path, default=work / "MetroSim-NYC-Trailer.mp4")
    parser.add_argument("--stills", type=int, nargs="+")
    args = parser.parse_args()
    if args.stills:
        for k in args.stills:
            cv2.imwrite(str(movie / "check" / f"edit{k:04}.png"), finished(k, True)[:, :, ::-1])
    elif args.assemble:
        encode(args.output, args.last)
    else:
        render(args.first, args.last, args.ready, args.replace)
