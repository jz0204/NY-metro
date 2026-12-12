from shots import *
from grades import *
from set import Scene
import time, sys, os


def capture(scene, shot, n, width, spp, final=False):
    t = time.time()
    cameras = shot.frames(n)
    frame = scene.frame(*cameras, w=width, h=width * 9 // 16, spp=spp, seed=n * 19 + 23)
    if not np.isfinite(frame).all():
        raise ValueError("Invalid values")
    idx = int(shot.start * 24) + n
    if final:
        tmp = movie / "raw" / f"{idx:04}.part.npy"
        out = movie / "raw" / f"{idx:04}.npy"
        np.save(tmp, frame.astype("float16"))
        tmp.replace(out)
    else:
        output(movie / "check" / f"{shot.name}_{n:03}.png", frame)
    print(
        f"{time.time():.0f} {shot.name:11} #{idx:04}  {spp} spp · {np.mean(frame):.4f} ({time.time() - t:.2f}s)",
        flush=True,
    )


if __name__ == "__main__":
    for shot in shots:
        if len(sys.argv) > 2 and shot.name not in sys.argv[2:]:
            continue
        mode = sys.argv[1]
        final = mode == "render"
        total = int((shot.end - shot.start) * 24)
        if final:
            width = 1920
            spp = shot.spp
            missing = [
                n
                for n in range(total)
                if not (movie / "raw" / f"{int(shot.start * 24) + n:04}.npy").is_file()
            ]
            if not missing:
                continue
        elif mode == "test":
            width = 1920
            spp = shot.spp
            missing = [int(total * 0.526)]
        else:
            width = 576
            spp = 3
            missing = [round(q * (total - 1)) for q in [0, 0.25, 0.5, 0.75, 1.0]]
        scene = Scene(shot.line, shot.stage, shot.tail, shot.other)
        try:
            for n in missing:
                if final and (movie / "pause.render").exists():
                    sys.exit(0)
                capture(scene, shot, n, width, spp, final)
        finally:
            scene.close()
