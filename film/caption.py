"""Add optional English captions to a finished MP4, copying both media streams."""

from pathlib import Path
import argparse
import subprocess
import struct


def optional_text(file):
    # Some FFmpeg builds always mark the first track of each type as
    # enabled, even with -disposition:s:0 0. Keep the subtitles selectable
    # without covering the game HUD when playback starts.
    with file.open("r+b") as f:
        def boxes(bounds, name):
            pos, end = bounds
            while pos + 8 <= end:
                f.seek(pos)
                length, kind = struct.unpack(">I4s", f.read(8))
                if length < 8 or pos + length > end:
                    raise ValueError("Invalid MP4 box size")
                if kind == name:
                    yield pos + 8, pos + length
                pos += length

        movie = next(boxes((0, file.stat().st_size), b"moov"))
        for track in boxes(movie, b"trak"):
            media = next(boxes(track, b"mdia"))
            handler, _ = next(boxes(media, b"hdlr"))
            f.seek(handler + 8)
            if f.read(4) not in (b"sbtl", b"text", b"subt"):
                continue
            header, _ = next(boxes(track, b"tkhd"))
            f.seek(header + 3)
            last = f.read(1)[0]
            f.seek(header + 3)
            f.write(bytes([last & ~1]))
            return
    raise ValueError("Missing subtitle track")


def caption(source, destination, subtitles):
    if source.resolve() == destination.resolve():
        raise ValueError("The source and destination must be different files")
    subprocess.run(
        [
            "ffmpeg", "-nostdin", "-loglevel", "error", "-y",
            "-i", str(source), "-i", str(subtitles),
            "-map", "0:v:0", "-map", "0:a:0", "-map", "1:s:0",
            "-c", "copy", "-c:s", "mov_text",
            "-metadata:s:s:0", "language=eng",
            "-metadata:s:s:0", "handler_name=English CC",
            "-disposition:s:0", "0", "-movflags", "+faststart",
            str(destination),
        ],
        check=True,
    )
    optional_text(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    files = Path(__file__).resolve().parent.parent / "downloads"
    parser.add_argument(
        "--subtitles", type=Path, default=files / "MetroSim-NYC-Trailer.en.vtt"
    )
    args = parser.parse_args()
    caption(args.source, args.destination, args.subtitles)
