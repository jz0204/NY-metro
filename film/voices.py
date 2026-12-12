"""Produce original, blended synthetic voices for the PA. No audio recordings used."""

from common import *
from kokoro_onnx import Kokoro
import onnxruntime as rt
import soundfile as sf

rt.disable_telemetry_events()
so = rt.SessionOptions()
so.intra_op_num_threads = 3
so.inter_op_num_threads = 1
voice = movie / "voice"
sess = rt.InferenceSession(str(voice / "kokoro-v1.0.fp16.onnx"), so, providers=["CPUExecutionProvider"])
k = Kokoro.from_session(sess, str(voice / "voices-v1.0.bin"))


def blend(a, b, t):
    return k.voices[a] * t + k.voices[b] * (1 - t)


def say(name, text, v, speed=0.97):
    y, sr = k.create(text, voice=v, speed=speed, lang="en-us")
    sf.write(voice / (name + ".wav"), y, sr)
    print(name, "%.2f" % (len(y) / sr), flush=True)


F = blend("af_kore", "af_sarah", 0.5)
M = blend("am_michael", "am_fenrir", 0.58)
say("station", "This is Grand Central, Forty Second Street.", F, 0.955)
say("station2", "This is, Grand Central. Forty Second Street.", F, 0.985)
say("route", "This is a Flushing, Main Street bound seven local train.", F, 0.98)
say("route2", "This is a Queens-bound, seven local train.", F, 1.015)
say("next", "The next stop is, Queensboro Plaza.", F, 1.0)
say("platform", "The next train to arrive is, a Flushing-bound seven local train.", F, 1.015)
say("stand", "Stand clear of the closing doors, please.", M, 0.921)
say("stand2", "Stand clear of the closing doors please!", M, 0.89)
say("stand3", "Stand clear of the closing doors, please.", blend("am_eric", "am_michael", 0.63), 0.98)
say("stand4", "Stand clear of the closing doors, please.", F, 0.975)
