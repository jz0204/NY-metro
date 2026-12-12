# NYC Subway Simulator trailer production

[![Download the full 54-second film](poster.jpg)](../downloads/MetroSim-NYC-Trailer.mp4?raw=true)

The trailer follows a Flushing-bound 7 from Grand Central. An original synth score, field of rail sounds, mechanical cues and two synthetic public-address voices accompany the journey. The cut runs for 54 seconds at 24 fps. The delivery format is H.264 High, 1920 × 1080, Rec. 709, with stereo AAC at 48 kHz.

The [full trailer](../downloads/MetroSim-NYC-Trailer.mp4?raw=true) has a selectable English caption track. The [WebVTT captions](../downloads/MetroSim-NYC-Trailer.en.vtt) are also available for browser players.

## What is on screen

The [30-second first look](../downloads/MetroSim-NYC-First-Look.mp4) uses the opening 24 seconds of the trailer and a new audio transition into its closing logo. It includes the map and the cinematic boarding sequence.

- The map sequence and both first-person sequences with the HUD are captured in Chromium. They run the game against a single snapshot of the eight MTA feeds from December 11, 2026. The frame clock and controls are scripted in the capture process. The video is a recording and its traffic does not update on playback.
- The cinematic shots use meshes, materials, signage and track alignments exported from an earlier build of this game. A separate offline ray tracer adds lighting, motion blur, reflections, staging and lens effects. The first-person browser simulation has its own real-time renderer. Some station architecture and controls have changed since the shoot.
- The film has 780 rendered frames, 324 browser frames and 192 frames of full-screen motion graphics. The typography and color pass also run on the footage. The shot list and transitions are in `shots.py` and `edit.py`.

## Source archive

`camera-inputs.tar.gz` freezes the scene buffers, two spoken samples, archived MTA traffic and the source version used for browser recording. The railway and city geometry at the time of filming are in `camera-railway.gz` and `camera-corridors.gz`. The recording uses the repository's textures, fonts, timetable, basemap and dependencies. Run `prepare.py` to verify the archive checksum and unpack it into a dedicated work directory. It is separate from all web builds. See [map data and license information](../public/map-data.md) and [source credits](../README.md#data-sources).

`voices.py` and `announce.py` are optional voice production tools. Both use Kokoro-82M through `kokoro-onnx`, `onnxruntime`, `num2words` and `soundfile`. They expect the separately distributed `kokoro-v1.0.fp16.onnx` and `voices-v1.0.bin` in the working directory's `voice` folder. Rebuilding speech is unnecessary for the film. The game has a prebuilt announcement pack. Running `announce.py` replaces that pack.

## Rebuilding on Linux

The production scripts use Python 3.12, Node 24, Chromium in `/usr/bin/chromium`, FFmpeg with libx264, a C++20 compiler with OpenMP, GLM headers, and Embree 4 headers and libraries. Allow at least 18 GB of scratch space for the raw frames and intermediates. Rendering at full resolution takes several CPU hours. Previews are much quicker.

From the repository root, in a Python virtual environment, run

```sh
npm ci
cd film
export F="$PWD/.work"
python3 -m pip install -r requirements.txt
python3 prepare.py
bash compile.sh
python3 film.py preview seven
python3 score.py master
```

`CXX`, `CXXFLAGS` and `EMBREE_LIBS` can specify an alternate compiler, include path and linker settings. The preview puts five images in `$F/check`. `score.py master` builds music, rail sounds, voices, mixing stems and the loudness-normalized WAV file. The score is synthesized locally.

Start the recording build in the prepared workspace and leave this command running during capture

```sh
cd "$F/capture"
node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5271 --strictPort
```

In a second terminal inside `film/`, use the same virtual environment and working directory

```sh
export F="$PWD/.work"
python3 capture.py
python3 gameplay.py
python3 film.py render
python3 edit.py
python3 edit.py --assemble --output "$F/master/film.mp4"
python3 caption.py "$F/master/film.mp4" ../downloads/MetroSim-NYC-Trailer.mp4
python3 poster.py
python3 teaser.py --output ../downloads/MetroSim-NYC-First-Look.mp4
```

Stop the recording server after `gameplay.py`. Use `METROSIM_ORIGIN` to select a different recording server. `capture.py preview` and `gameplay.py --scout` sample the browser shots. The diagnostics are injected by Playwright into the recording session only. `export.py` and `export.js` are the optional original mesh exporter. Use a separate work directory for new exports to preserve the production camera inputs.

Rendering can resume after interruption. `film.py render` skips complete frames, and `edit.py --ready` grades all currently complete shots. Use `edit.py --replace` to rebuild the color pass after changing an input. The encoder enables fast start, uses a two-pass encode if needed to fit GitHub's file size limit, and retains the higher-rate file as `$F/master/high-rate.mp4` in that case. Small differences between processors, fonts and library versions can affect the result.
