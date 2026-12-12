"""Read the actual Three instancing buffers and signage from the game for offline rendering."""

from common import *
import io, json, base64, sys
from playwright.sync_api import sync_playwright

productions = {
    "7": ["723", "725", "726", "721", "720", "719", "718", "716", "715", "714", "712", "706", "702"],
    "1": ["127"],
    "A": ["A31"],
    "D": ["D16"],
    "Q": ["R16"],
    "4": ["631"],
    "G": ["G30"],
}
if "tube" in sys.argv:
    productions = {"7": ["723"]}
with sync_playwright() as pw:
    browser = chromium(pw)
    page = newpage(browser)

    def save(name, raw):
        name = Path(name)
        assert not name.is_absolute() and ".." not in name.parts
        dest = movie / "sets" / name
        dest.parent.mkdir(exist_ok=True, parents=True)
        dest.write_bytes(base64.b64decode(raw))

    page.expose_function("upload", save)
    page.evaluate((root / "export.js").read_text())
    for line, ids in productions.items():
        print("Route", line, flush=True)
        data = page.evaluate("arg=>window.buildSet(...arg)", [line, ids])
        (movie / "sets" / line / "info.json").write_text(json.dumps(data, indent=1))
        print(
            " / ".join(
                [
                    f"{id} {s['name']} {round(s['d'])}m"
                    for id, s in data["stations"].items()
                    if line == "7" or id in ids
                ]
            ),
            flush=True,
        )
    browser.close()
