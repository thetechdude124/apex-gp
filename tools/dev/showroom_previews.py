"""Render card art directly from the WebGL cars. Run serve.py first."""
import base64
import json
from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parents[2]
directory = root / 'showroom' / 'previews'
port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
shots = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    """import { liveries } from './src/render/designs/studies/catalog.js';
       import { lineup, versions, hasLiveries, previewName } from './showroom/catalog.js';
       const shots=[];
       for(const id of Object.keys(lineup)) for(const i of versions.keys()) {
         if(i && !lineup[id].date) continue;
         for(const livery of hasLiveries(id,i)?liveries.keys():[0])
           shots.push([id,i,livery,previewName(id,i,livery)]);
       }
       console.log(JSON.stringify(shots));""",
], cwd=root))
directory.mkdir(exist_ok=True)
steps = ['wait:1', """eval:(async()=>{
  const {Studio}=await import('./studio.js');
  const s=window.cards=new Studio(document.createElement('canvas'));
  s.size(960,390,1);
  s.yaw=-54;
  s.lift=11;
})()"""]
for car, design, livery, name in shots:
    steps.append(f"""eval:(()=>{{
          const s=window.cards;
          s.load('{car}',[{design}],false,{livery}); s.draw(true);
          return 'image:{name}:'+s.renderer.domElement.toDataURL('image/webp',.91).split(',')[1];
        }})()""")
result = subprocess.run([
    sys.executable, 'tools/dev/cdp.py', f'http://127.0.0.1:{port}/showroom/',
    '--size','940,500','--port','9347', *steps,
], cwd=root, text=True, stdout=subprocess.PIPE, check=True)
images = {}
for line in result.stdout.splitlines():
    if line.startswith('eval -> image:'):
        _, name, encoded = line.split(':', 2)
        data = base64.b64decode(encoded, validate=True)
        if data[8:12] != b'WEBP' or len(data) < 2000:
            raise ValueError('Empty or invalid preview for ' + name)
        images[name] = data
    else:
        print(line[:200])
if images.keys() != {shot[3] for shot in shots}:
    raise RuntimeError('Missing renders. Check server and WebGL.')
for name, data in images.items():
    path = directory / (name + '.webp')
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(data)
print(f'Rendered {len(images)} design and livery previews to {directory}')
