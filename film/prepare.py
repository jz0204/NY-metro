"""Prepare a local film workspace, isolated from the application being built."""

import hashlib
import shutil
import tarfile
from common import root, game, movie

archive = root / "camera-inputs.tar.gz"
expected = "a1f71bbb5495b3a4fb05f516b034fce8ddbe16d6645dc86bd57d84028dfbd3b5"
if hashlib.sha256(archive.read_bytes()).hexdigest() != expected:
    raise ValueError("Camera archive is missing or damaged")
if movie.resolve() == game.resolve() or game.resolve().is_relative_to(movie.resolve()):
    raise ValueError("Set F to a dedicated work folder other than the repository")
if not (game / "node_modules" / "vite").is_dir():
    raise ValueError("Run npm ci in the repository first")
capture = movie / "capture"
capture.mkdir(exist_ok=True)
with tarfile.open(archive, "r:gz") as f:
    for member in f:
        if not (member.isfile() or member.isdir()):
            raise ValueError(f"Unexpected entry {member.name}")
        where = movie if member.name.split("/")[0] in {"sets", "pass5", "voice"} else capture
        f.extract(member, where, filter="data")
for name in ("corridors", "railway"):
    shutil.copyfile(root / f"camera-{name}.gz", capture / "public" / f"{name}.gz")
for file in (game / "public").rglob("*"):
    if file.is_file():
        out = capture / file.relative_to(game)
        if out.exists():
            continue
        out.parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(file, out)
deps = capture / "node_modules"
if not deps.exists():
    deps.symlink_to(game / "node_modules", target_is_directory=True)
print(f"Sets and archived feeds ready in {movie}.")
print(f"The recording build is in {capture}.")
