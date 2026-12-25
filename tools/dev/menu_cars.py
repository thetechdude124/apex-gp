"""Render every race car in every team's livery for the main menu. Run serve.py first.

  python3 tools/dev/menu_cars.py [port]     writes assets/menu/cars/<vehicle>-<team>.webp
"""
import base64
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
out = root / 'assets' / 'menu' / 'cars'
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8756
cars = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    "import { VEHICLES } from './src/sim/vehicles.js'; console.log(JSON.stringify(Object.keys(VEHICLES)))"], cwd=root))
teams = 10
setup = """eval:(async()=>{
  const [{Studio},{TEAMS},{CARD}]=await Promise.all([import('./studio.js'),import('../src/teams.js'),import('../src/carCard.js')]);
  const s=window.cards=new Studio(document.createElement('canvas'));
  window.teams=TEAMS; s.size(CARD.width,CARD.height,1); s.yaw=CARD.yaw; s.lift=CARD.lift;
})()"""


def render(job):
    lane, batch = job
    steps = ['wait:1', setup]
    for car in batch:
        for i in range(teams):
            steps.append(f"""eval:(()=>{{
              const s=window.cards, team=window.teams[{i}];
              s.load('{car}',false,undefined,{{team,number:team.drivers[1][2]}}); s.draw(true);
              return 'image:{car}-{i}:'+s.renderer.domElement.toDataURL('image/webp',.74).split(',')[1];
            }})()""")
    result = subprocess.run([sys.executable, 'tools/dev/cdp.py', f'http://127.0.0.1:{port}/showroom/',
        '--size', '940,500', '--port', str(9350 + lane), *steps], cwd=root, text=True, stdout=subprocess.PIPE, check=True)
    images = {}
    for line in result.stdout.splitlines():
        if line.startswith('eval -> image:'):
            _, name, encoded = line.split(':', 2)
            images[name] = base64.b64decode(encoded, validate=True)
        elif 'EXC' in line or 'EXCEPTION' in line:
            print(line[:300])
    return images


lanes = 3
images = {}
with ThreadPoolExecutor(lanes) as pool:
    for part in pool.map(render, enumerate(cars[i::lanes] for i in range(lanes))):
        images.update(part)
missing = {f'{c}-{i}' for c in cars for i in range(teams)} - images.keys()
if missing or any(d[8:12] != b'WEBP' or len(d) < 4000 for d in images.values()):
    raise SystemExit(f'Missing or empty renders: {sorted(missing)}')
out.mkdir(parents=True, exist_ok=True)
for name, data in images.items():
    (out / (name + '.webp')).write_bytes(data)
print(f'{len(images)} renders, {sum(map(len, images.values())) // 1024} KB')
