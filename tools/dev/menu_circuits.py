"""Photograph the game in Bird's Eye view. Run tools/dev/serve.py first.

    python3 tools/dev/menu_circuits.py [port] [circuit ids...]

The full-size photo and compact second view (-2) come from the same
paused grid. No HUD, external imagery or colour filters are composited.
"""
import base64
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
out = root / 'assets' / 'menu'
# Time of day, main shot, optional alternate framing for the small card.
# Camera and target are each (lap metres, left offset, height). The last
# three numbers set vertical field of view, front car station and gap.
views = {
    'monaco': ('midday', [2610,-25,34, 2530,15,11, 42,2570,17], [1247,-23,18, 1246,5,2, 47,1286,14]),
    'indianapolis': ('morning', [-103,-8,18, -3,19,19, 39,38,17]),
    'daytona': ('morning', [160,4,16, 0,-7,11, 26,107,22]),
    'hallberg': ('midday', [2798,-29,20, 2796,7,7, 53,2843,15]),
    'monza': ('midday', [702,-12,25, 635,3,1, 39,680,16]),
    'suzuka': ('midday', [-490,-22,14, -389,21,16, 45,-323,17]),
    'aerodrome': ('midday', [3410,-12,37, 3670,0,7, 21,3740,42], [3990,-10,47, 3710,0,2, 22,3895,46]),
    'ardennes': ('midday', [805,-7,8, 963,1,12, 17,1060,29], [885,7,4, 998,0,9, 21,1060,32]),
    'santerno': ('afternoon', [3320,5,10, 3374,2,1, 31,3406,15], [836,-5,15, 724,1,2, 20,790,23]),
    'valles': ('midday', [660,3,18, 771,0,7, 29,800,25]),
    'styria': ('morning', [1320,-14,22, 1266,3,3, 42,1310,16]),
    'dunes': ('night', [-171,8,10, 0,-11,11, 23,25,30]),
    'vallmar': ('sunset', [2418,-6,12, 2510,0,4, 24,2570,24]),
    'meadow': ('midday', [1020,8,8, 1099,0,3, 33,1150,23]),
}

capture = """(async shots => {
  const { BirdsEye } = await import('./src/birdseye.js');
  const { race, camera, renderer } = __apex, T = race.T;
  const frames = async n => { while (n-- > 0) await new Promise(requestAnimationFrame); };
  const index = s => Math.round((s + T.length) % T.length / T.ds) % T.N;
  function point(s, d, h) {
    const i = index(s);
    return [T.x[i] + T.nx[i]*d, T.h[i] + h, -T.y[i] - T.ny[i]*d];
  }
  // Read the active fly camera in this dev tab only.
  let fly;
  const update = BirdsEye.prototype.update;
  BirdsEye.prototype.update = function(...args) {
    fly = this.fly;
    return update.apply(this, args);
  };
  const full = renderer.domElement;
  const small = document.createElement('canvas');
  small.width = 384; small.height = 216;
  const ctx = small.getContext('2d');
  const frame = new OffscreenCanvas(1920, 1080).getContext('2d', {willReadFrequently: true});
  const encode = (canvas, quality) => canvas.toDataURL('image/webp', quality).split(',')[1];
  let photo;
  for (const [s,d,h, at,x,y, fov,lead,gap] of shots) {
    // Stage eight cars on the actual racing line, then re-enter flight
    // to sync suspension, wheels and shadows without advancing the race.
    race.entries.forEach((entry,k) => {
      const m = lead - gap * (k + [0,.03,-.19,.15,.37,.2,.28,.62][k]);
      race.place(entry, m, T.rl.alpha[index(m)] * .87);
    });
    document.getElementById('flightExit').click();
    document.getElementById('pInspect').click();
    await frames(2);
    fly.inspectWorld({eye:point(s,d,h), target:point(at,x,y)});
    camera.fov = fov;
    camera.updateProjectionMatrix();
    await frames(5);
    if (full.width !== 1920 || full.height !== 1080) throw Error('Unexpected game resolution');
    photo ??= encode(full, .9);
    frame.drawImage(full, 0, 0);
  }
  // WebGL canvas downscaling can pick a single pixel from each 5x5
  // block. Average all 25 samples to keep fences and kerbs smooth.
  const pixels = frame.getImageData(0, 0, full.width, full.height).data;
  const thumb = ctx.createImageData(small.width, small.height);
  for (let y = 0; y < small.height; y++) for (let x = 0; x < small.width; x++) {
    const sums = [0, 0, 0];
    for (let dy = 0; dy < 5; dy++) for (let dx = 0; dx < 5; dx++) {
      const i = ((5*y + dy) * full.width + 5*x + dx) * 4;
      for (let c = 0; c < 3; c++) sums[c] += pixels[i+c];
    }
    thumb.data.set([...sums.map(s => s / 25), 255], (y * small.width + x) * 4);
  }
  ctx.putImageData(thumb, 0, 0);
  return 'photos:' + photo + ':' + encode(small, .9);
})"""


def shoot(track, port):
    time, *shots = views[track]
    url = (f'http://127.0.0.1:{port}/?auto={track}&time={time}&mode=race&vehicle=formA'
           '&grid=pole&team=2&opps=7&q=high&rs=1.25&inspect=overview')
    result = subprocess.run([sys.executable, 'tools/dev/cdp.py', url, '--seed', '72', '--port', '9554',
                             'viewport:1920,1080', 'until:document.querySelector("#view.flying")!=null',
                             f'eval:{capture}({json.dumps(shots)})'], cwd=root, text=True,
                            stdout=subprocess.PIPE, check=True)
    for line in result.stdout.splitlines():
        if line.startswith('eval -> photos:'):
            photos = [base64.b64decode(v, validate=True) for v in line.split(':')[1:]]
            if len(photos) != 2 or any(p[8:12] != b'WEBP' or len(p) < 4000 for p in photos):
                raise ValueError(f'Incomplete capture of {track}')
            for suffix, photo in zip(['', '-2'], photos):
                (out / f'{track}{suffix}.webp').write_bytes(photo)
            print(track, *(len(p) // 1024 for p in photos), 'KB', flush=True)
            return
    raise RuntimeError(result.stdout[-1500:])


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
    for track in sys.argv[2:] or views:
        shoot(track, port)
