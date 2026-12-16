# Race engineer recordings

The engineer's voice is a set of short recordings in `assets/radio/`, one per phrase. The phrases are listed in `src/radio-lines.js`; the game strings a few together for each message ("Gap to Varga ahead," + "one point two." + "You're catching him.") and plays them through a radio effect it makes itself (`radio()` in `src/audio.js`). The recordings are clean speech.

The voice is synthetic: [Kokoro](https://github.com/thewh1teagle/kokoro-onnx) (open source, Apache 2.0), voice `bm_george`, pitched down 5% by `render.py`. Nothing is needed to play the game; this is only for changing what he says.

## Change a line

1. Edit `src/radio-lines.js`.
2. Set up the voice once (about 350 MB, kept outside the repository):

       python3.12 -m venv ~/kokoro && ~/kokoro/bin/pip install kokoro-onnx soundfile
       mkdir ~/kokoro/model && cd ~/kokoro/model
       curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
       curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

3. From the repository root (needs `ffmpeg`):

       node tools/radio/list.mjs > /tmp/clips.json
       ~/kokoro/bin/python tools/radio/render.py /tmp/clips.json ~/kokoro/model assets/radio
       node tools/radio/pack.mjs

   Only lines whose words changed are recorded again; recordings for lines that no longer exist are removed. `--voice` and `--speed` pick another voice (add `--all` to redo everything).

The last command bundles the clips into `assets/radio/pack.bin` and `assets/radio/pack.json`, which is what the game loads (one request instead of hundreds). Loose `assets/radio/*.mp3` files and `assets/radio/index.json` are gitignored; commit only `pack.bin` and `pack.json`.

The test suite fails if a phrase has no recording or is missing from the bundle.

## Names

Rival drivers are spoken by name from the list in `src/teams.js`. A name the voice reads badly gets a phonetic spelling in `READ` in `src/radio-lines.js`. Friends in an online race have no recording, so they are "the car ahead" and "car behind".
