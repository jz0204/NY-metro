"""Local production utilities for the NYC Subway Simulator trailer."""

from pathlib import Path
import os
import numpy as np

root = Path(__file__).resolve().parent
movie = Path(os.getenv("F", "/tmp/metrosim-film"))
game = Path(os.getenv("METROSIM_GAME", root.parent))
host = os.getenv("METROSIM_ORIGIN", "http://127.0.0.1:5271")
fps = 24
for name in ["sets", "voice", "raw", "map", "audio", "check", "master", "graphics", "cache", "snapshots"]:
    (movie / name).mkdir(exist_ok=True, parents=True)


def chromium(p):
    return p.chromium.launch(
        executable_path="/usr/bin/chromium",
        headless=True,
        args=["--no-sandbox", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    )


def newpage(b, w=1280, h=720, scale=1):
    page = b.new_page(viewport={"width": w, "height": h}, device_scale_factor=scale)
    page.on("pageerror", lambda e: print("Page", str(e), flush=True))
    page.on(
        "console", lambda msg: print("Browser", msg.text, flush=True) if msg.type == "error" else None
    )
    page.route(
        host + "/montage",
        lambda r: r.fulfill(
            status=200,
            content_type="text/html",
            body="<!doctype html><html><head><meta charset='utf-8'/></head><body style='margin:0;overflow:hidden'><canvas id='view' style='width:100vw;height:100vh'></canvas></body></html>",
        ),
    )
    page.goto(host + "/montage")
    return page
