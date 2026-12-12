"""Fetch a historical snapshot of NYC's 2015 street tree census via Open Data."""

from pathlib import Path
from urllib.parse import urlencode, quote
import subprocess, csv

cache = Path(".cache")
cache.mkdir(exist_ok=True)


def census():
    offset = 0
    while True:
        path = cache / f"trees-{offset}.csv"
        if not path.exists():
            query = urlencode(
                {
                    "$select": "latitude,longitude,tree_dbh",
                    "$where": "status='Alive'",
                    "$order": "tree_id",
                    "$limit": 50000,
                    "$offset": offset,
                },
                safe="$",
                quote_via=quote,
            )
            url = "https://data.cityofnewyork.us/resource/uvpi-gqnh.csv?" + query
            temp = path.with_suffix(".temp")
            subprocess.run(
                ["curl", "--max-time", "160", "--retry", "4", "-fsSL", url, "-o", temp], check=True
            )
            temp.replace(path)
        with path.open() as f:
            rows = list(csv.DictReader(f))
        if not rows and not offset:
            raise ValueError("No street tree records")
        print("Street trees through", offset + len(rows), flush=True)
        yield rows
        if len(rows) < 50000:
            break
        offset += len(rows)


if __name__ == "__main__":
    for rows in census():
        pass
