"""Create the 30-second first look from the finished film's opening and ident."""

import argparse
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

from edit import movie, work, cuts, correct, part, fps, W, H


def make_teaser(dest):
    timeline = [(a, b) for a, b in cuts if b <= 576 or a >= 1152]
    assert sum(b - a for a, b in timeline) == 30 * fps
    for a, b in timeline:
        if not correct(a, b):
            raise FileNotFoundError(part(a, b))
    # The two climaxes are on the same beat of the door-note motif.
    # Carry the tail of the motor underneath the resolve.
    track, sr = sf.read(movie / "audio" / "master.wav", always_2d=True)
    master = track[: 30 * sr].copy()
    n = round(sr * 0.43)
    k = 24 * sr
    blend = np.linspace(0, 1, n)[:, None]
    master[k - n : k] = master[k - n : k] * np.cos(blend * np.pi * 0.5) + track[
        48 * sr - n : 48 * sr
    ] * np.sin(blend * np.pi * 0.5)
    master[k:] = track[48 * sr :]
    ambience, _ = sf.read(movie / "audio" / "rails.wav", always_2d=True)
    tail = sr // 2
    master[k : k + tail] += ambience[k : k + tail] * 0.14 * np.linspace(1, 0, tail)[:, None]
    master *= min(1, 0.823 / np.max(np.abs(master)))
    sound = work / "identity.wav"
    sf.write(sound, master, sr, subtype="PCM_24")
    streams = "concat:" + "|".join(str(part(a, b)) for a, b in timeline)
    temp = dest.with_suffix(".assembling.mp4")
    cmd = [
        "ffmpeg",
        "-y",
        "-loglevel",
        "error",
        "-nostdin",
        "-f",
        "rawvideo",
        "-video_size",
        f"{W}x{H}",
        "-pixel_format",
        "yuv420p",
        "-framerate",
        str(fps),
        "-i",
        streams,
        "-i",
        str(sound),
        "-t",
        "30",
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-c:v",
        "libx264",
        "-threads",
        "3",
        "-preset",
        "medium",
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
        "-crf",
        "16",
        "-x264-params",
        "aq-mode=3:aq-strength=0.82:deblock=-1,-1:keyint=96:min-keyint=12:scenecut=42",
        "-force_key_frames",
        ",".join(str(a / fps) for a, _ in timeline if 0 < a < 576) + ",24",
        "-movflags",
        "+faststart",
        "-metadata",
        "title=NYC Subway Simulator | First Look",
        "-metadata",
        "comment=Independent simulation. In-game map and cinematic first-person views.",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-ar",
        "48000",
        "-ac",
        "2",
        str(temp),
    ]
    subprocess.run(cmd, check=True)
    temp.replace(dest)
    print(dest, dest.stat().st_size, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=work / "MetroSim-NYC-First-Look.mp4")
    make_teaser(parser.parse_args().output)
