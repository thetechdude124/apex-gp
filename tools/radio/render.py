#!/usr/bin/env python3
"""Records the race engineer's lines with the Kokoro voice model (see README.md).

  node --experimental-default-type=module tools/radio/list.mjs > clips.json
  python tools/radio/render.py clips.json <model dir> assets/radio [--voice bm_george] [--speed 1.1] [--pitch 0.95] [--only id,id]

Each clip is trimmed of silence, set to the same loudness and written as a small mono mp3.
A clip whose words have not changed (kept in <out>/index.json) is not recorded again.
"""
import json, os, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

args = sys.argv[1:]
opt = lambda k, d: args[args.index(k) + 1] if k in args else d
clips = json.load(open(args[0])); model, out = args[1], args[2]
voice, speed, only = opt('--voice', 'bm_george'), float(opt('--speed', '1.1')), opt('--only', '')
pitch = float(opt('--pitch', '0.95'))  # lowers the voice: spoken faster, then played back slower by the same amount
os.makedirs(out, exist_ok=True)
index_path = os.path.join(out, 'index.json')
index = json.load(open(index_path)) if os.path.exists(index_path) and '--all' not in args else {}
tts = Kokoro(os.path.join(model, 'kokoro-v1.0.onnx'), os.path.join(model, 'voices-v1.0.bin'))
done = 0
for c in clips:
    key = f"{voice}|{speed}|{pitch}|{c['say']}"
    if only and c['id'] not in only.split(','): continue
    if not only and index.get(c['id']) == key and os.path.exists(os.path.join(out, c['id'] + '.mp3')): continue
    x, sr = tts.create(c['say'], voice=voice, speed=speed / pitch, lang='en-gb')
    sr = int(round(sr * pitch))
    x = np.asarray(x, dtype=np.float32)
    loud = np.flatnonzero(np.abs(x) > 0.012)
    if len(loud): x = x[max(0, loud[0] - int(0.01 * sr)): loud[-1] + int(0.05 * sr)]
    rms = float(np.sqrt(np.mean(x ** 2))) or 1.0
    x = x * (0.11 / rms); x = x / max(1.0, float(np.max(np.abs(x))) / 0.97)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f: tmp = f.name
    sf.write(tmp, x, sr)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-ac', '1', '-ar', '24000', '-b:a', '48k', os.path.join(out, c['id'] + '.mp3')], check=True)
    os.unlink(tmp)
    index[c['id']] = key; done += 1
    if done % 40 == 0: print(done, flush=True)
if not only:
    keep = {c['id'] for c in clips}
    for f in os.listdir(out):
        if f.endswith('.mp3') and f[:-4] not in keep: os.unlink(os.path.join(out, f))
    index = {k: v for k, v in index.items() if k in keep}
json.dump(index, open(index_path, 'w'), indent=0, sort_keys=True)
print('recorded', done, 'of', len(clips))
