#!/usr/bin/env bash
set -euo pipefail

# Only the hosted build needs the downloads. Keep them out of the game bundle.
cp downloads/MetroSim-NYC-Trailer.mp4 dist/site/trailer.mp4
cp downloads/MetroSim-NYC-First-Look.mp4 dist/site/first-look.mp4

# The high-bitrate master exceeds GitHub's 100 MiB single-file limit.
cat downloads/high-bitrate/trailer.mp4.part-{01,02} > dist/site/trailer-hq.mp4
