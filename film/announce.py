"""Build a compact speech pack of synthetic stop names for the simulator."""

from common import *
import hashlib, subprocess, struct, json, gzip, re, io
import soundfile as sf
from num2words import num2words
from kokoro_onnx import Kokoro
import onnxruntime as rt

rt.disable_telemetry_events()
so = rt.SessionOptions()
so.intra_op_num_threads = 2
so.inter_op_num_threads = 1
voice = movie / "voice"
folder = voice / "stations"
folder.mkdir(exist_ok=True)
sess = rt.InferenceSession(str(voice / "kokoro-v1.0.fp16.onnx"), so, providers=["CPUExecutionProvider"])
k = Kokoro.from_session(sess, str(voice / "voices-v1.0.bin"))


def blend(a, b, t):
    return k.voices[a] * t + k.voices[b] * (1 - t)


female = blend("af_kore", "af_sarah", 0.5)
male = blend("am_michael", "am_fenrir", 0.58)


def read_station(s):
    prefixes = {
        "St Mary's": "Saint Mary's",
        "St George": "Saint George",
        "St Lawrence": "Saint Lawrence",
        "St Nicholas": "Saint Nicholas",
        "Van Wyck": "Van Wick",
        "DeKalb": "duh Kalb",
        "Houston St": "Howston St",
        "Cortlandt": "Courtland",
        "Kosciuszko": "Koss you skoh",
        "Delancey": "Duh Lancey",
        "Bleecker": "Bleeker",
        "Hoyt": "Hoit",
        "Staten": "Statten",
        "Utrecht": "You treckt",
        "Throop": "Troop",
    }
    expand = {
        "Ctr": "Center",
        "Hts": "Heights",
        "Tpke": "Turnpike",
        "Sq": "Square",
        "Avs": "Avenues",
        "Av": "Avenue",
        "Pkwy": "Parkway",
        "Blvd": "Boulevard",
        "St": "Street",
        "Sts": "Streets",
        "Pl": "Place",
        "Hwy": "Highway",
        "Rd": "Road",
        "N": "North",
        "W": "West",
        "E": "East",
        "JFK": "J F K",
        "NY": "New York",
        "NYU": "N Y U",
        "WTC": "World Trade Center",
        "Boro": "Borough",
        "Dr": "Drive",
        "Ln": "Lane",
        "Mt": "Mount",
        "Wash": "Washington",
        "Pk": "Park",
        "Ft": "Fort",
    }
    for key, v in prefixes.items():
        s = s.replace(key, v)
    s = re.sub(
        r"\b\d+\b",
        lambda m: num2words(int(m[0]), to="ordinal").replace(" and ", " "),
        s.replace("-", ", ").replace("/", ", "),
    )
    if s != "Avenue N":
        s = re.sub(r"\b[A-Za-z]+\b", lambda m: expand.get(m[0], m[0]), s)
    return s


def say(label, phrase, voice=female, speed=0.984):
    name = hashlib.sha1((phrase + str(speed)).encode()).hexdigest()
    dest = folder / (name + ".mp3")
    if not dest.exists():
        y, sr = k.create(phrase, voice=voice, speed=speed, lang="en-us")
        dur = len(y) / sr
        if dur < 0.64 or dur > 8:
            print("check duration", label, phrase, dur)
        y = y / max(0.05, np.amax(np.abs(y))) * 0.905
        p = subprocess.run(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-f",
                "f32le",
                "-ar",
                str(sr),
                "-ac",
                "1",
                "-i",
                "pipe:0",
                "-af",
                "highpass=f=187,lowpass=f=5880,acompressor=threshold=0.123:ratio=2.2:attack=9:release=71:makeup=1.32",
                "-codec:a",
                "libmp3lame",
                "-b:a",
                "40k",
                "-map_metadata",
                "-1",
                "-f",
                "mp3",
                "pipe:1",
            ],
            input=y.astype("f").tobytes(),
            capture_output=True,
            check=True,
        )
        dest.write_bytes(p.stdout)
    return name


stops = json.load(gzip.open(game / "public/network.gz"))["stops"]
keys = {
    "stand": say("stand", "Stand clear of the closing doors, please.", male, 0.927),
    "last": say("last", "This is the last stop on this train."),
    "next": say("next", "The next stop is."),
}
for i, (id, stop) in enumerate(sorted(stops.items())):
    name = read_station(stop[0])
    keys[id] = say(id, name + ".")
    if i % 20 == 0:
        print(i, id, name, flush=True)
import itertools

network = json.load(gzip.open(game / "public/network.gz"))
keys["here"] = say("here", "This is,")
for p in network["patterns"]:
    dest = p["stops"][-1]
    line = p["line"]
    ref = line + "-" + dest
    if ref in keys:
        continue
    name = read_station(stops[dest][0])
    spoken = {
        "1": "one",
        "2": "two",
        "3": "three",
        "4": "four",
        "5": "five",
        "6": "six",
        "6X": "six express",
        "7": "seven",
        "7X": "seven express",
        "A": "A",
        "B": "B",
        "C": "C",
        "D": "D",
        "E": "E",
        "F": "F",
        "FX": "F express",
        "G": "G",
        "J": "J",
        "L": "L",
        "M": "M",
        "N": "N",
        "Q": "Q",
        "R": "R",
        "W": "W",
        "Z": "Zee",
        "FS": "shuttle",
        "GS": "shuttle",
        "H": "shuttle",
        "SI": "Staten Island Railway",
    }[line]
    article = "an" if name.lower().split()[0].startswith(("a", "e", "i", "o", "u")) else "a"
    phrase = f"This is {article} {name} bound, {spoken} train."
    keys[ref] = say(ref, phrase, speed=1.0)
files = bytearray()
addresses = {}
for name in sorted(set(keys.values())):
    chunk = (folder / (name + ".mp3")).read_bytes()
    assert len(chunk) > 900
    addresses[name] = [len(files), len(chunk)]
    files.extend(chunk)
index = json.dumps({id: addresses[key] for id, key in keys.items()}, separators=(",", ":")).encode()
dest = game / "public/announcements.bin"
dest.write_bytes(struct.pack("<I", len(index)) + index + files)
print("Wrote", len(addresses), "clips in", dest.stat().st_size, "bytes")
