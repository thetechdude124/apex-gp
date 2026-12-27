#!/usr/bin/env python3
"""Drive headless Chrome in REAL time over the DevTools protocol (stdlib only).

  cdp.py <url> [--size 1600,1000] [--dsf 1] [--port 9333] [--profile 30] [--seed 7] step...

--profile N samples the page's JavaScript from navigation to the last step and prints the N
functions with the most self time. --seed N replaces Math.random with a fixed sequence, so two
runs build the same grid and scenery and their screenshots can be compared.

steps:  viewport:<width,height>   wait:<seconds>   shot:<file.png>   eval:<javascript expression (may be a promise)>
        until:<js expression>  (polls until truthy, 60 s limit)   key:<KeyCode e.g. KeyC>
Console messages and exceptions are printed as they arrive.
"""
import base64, json, os, socket, struct, subprocess, sys, tempfile, time, urllib.request

CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'


class WS:
    def __init__(self, url):
        assert url.startswith('ws://')
        hostport, path = url[5:].split('/', 1)
        host, port = hostport.split(':')
        self.s = socket.create_connection((host, int(port)))
        key = base64.b64encode(os.urandom(16)).decode()
        self.s.sendall((f'GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n'
                        f'Sec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n').encode())
        buf = b''
        while b'\r\n\r\n' not in buf:
            buf += self.s.recv(4096)
        self.buf = buf.split(b'\r\n\r\n', 1)[1]

    def send(self, text):
        data = text.encode()
        mask = os.urandom(4)
        n = len(data)
        head = b'\x81' + (bytes([0x80 | n]) if n < 126 else bytes([0x80 | 126]) + struct.pack('>H', n) if n < 65536 else bytes([0x80 | 127]) + struct.pack('>Q', n))
        self.s.sendall(head + mask + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))

    def _read(self, n):
        while len(self.buf) < n:
            chunk = self.s.recv(1 << 20)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def recv(self, timeout=None):
        self.s.settimeout(timeout)
        msg = b''
        try:
            while True:
                b0, b1 = self._read(2)
                n = b1 & 0x7f
                if n == 126:
                    n = struct.unpack('>H', self._read(2))[0]
                elif n == 127:
                    n = struct.unpack('>Q', self._read(8))[0]
                payload = self._read(n)
                op = b0 & 0x0f
                if op == 9:  # ping
                    continue
                if op == 8:
                    raise EOFError
                msg += payload
                if b0 & 0x80:
                    return msg.decode('utf-8', 'replace')
        except socket.timeout:
            return None


class Page:
    def __init__(self, ws):
        self.ws, self.id = ws, 0

    def pump(self, m):
        if m is None:
            return
        d = json.loads(m)
        meth = d.get('method')
        if meth == 'Runtime.consoleAPICalled':
            text = ' '.join(str(a.get('value', a.get('description', ''))) for a in d['params']['args'])
            print(f"[console.{d['params']['type']}] {text}", flush=True)
        elif meth == 'Runtime.exceptionThrown':
            e = d['params']['exceptionDetails']
            print('[EXCEPTION]', e.get('text'), (e.get('exception') or {}).get('description', ''), e.get('url', ''), e.get('lineNumber', ''), flush=True)
        elif meth == 'Log.entryAdded':
            e = d['params']['entry']
            if e.get('level') in ('error', 'warning'):
                print(f"[log.{e['level']}] {e.get('text')} {e.get('url', '')}", flush=True)
        return d

    def call(self, method, **params):
        self.id += 1
        me = self.id
        self.ws.send(json.dumps({'id': me, 'method': method, 'params': params}))
        while True:
            d = self.pump(self.ws.recv(120))
            if d is None:
                raise TimeoutError(method)
            if d.get('id') == me:
                if 'error' in d:
                    print('[cdp error]', method, d['error'])
                return d.get('result', {})

    def wait(self, sec):
        end = time.time() + sec
        while time.time() < end:
            self.pump(self.ws.recv(max(0.01, min(0.25, end - time.time()))))

    def eval(self, js):
        r = self.call('Runtime.evaluate', expression=js, awaitPromise=True, returnByValue=True)
        if 'exceptionDetails' in r:
            return 'EXC ' + str(r['exceptionDetails'].get('exception', {}).get('description'))
        return r.get('result', {}).get('value')


def main():
    args = sys.argv[1:]
    url = args.pop(0)
    size, dsf, port, profile, seed = '1600,1000', '1', '9333', 0, None
    while args and args[0].startswith('--'):
        k = args.pop(0)
        v = args.pop(0)
        if k == '--size': size = v
        elif k == '--dsf': dsf = v
        elif k == '--port': port = v
        elif k == '--profile': profile = int(v)
        elif k == '--seed': seed = int(v)
    prof = tempfile.mkdtemp(prefix='apex-cdp-')
    proc = subprocess.Popen([CHROME, '--headless=new', '--use-angle=metal', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required', f'--window-size={size}',
                             f'--force-device-scale-factor={dsf}', f'--remote-debugging-port={port}', f'--user-data-dir={prof}',
                             '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'],
                            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    try:
        target = None
        for _ in range(100):
            try:
                tabs = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json'))
                target = next(t for t in tabs if t['type'] == 'page')
                break
            except Exception:
                time.sleep(0.1)
        page = Page(WS(target['webSocketDebuggerUrl']))
        page.call('Runtime.enable'); page.call('Log.enable'); page.call('Page.enable')
        if seed is not None:
            page.call('Page.addScriptToEvaluateOnNewDocument', source=f'(() => {{ let s = {seed} || 1; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647; }})()')
        if profile:
            page.call('Profiler.enable'); page.call('Profiler.setSamplingInterval', interval=250); page.call('Profiler.start')
        page.call('Page.navigate', url=url)
        for step in args:
            kind, _, val = step.partition(':')
            if kind == 'viewport':
                width, height = map(int, val.split(','))
                page.call('Emulation.setDeviceMetricsOverride', width=width, height=height, deviceScaleFactor=float(dsf), mobile=False)
            elif kind == 'wait':
                page.wait(float(val))
            elif kind == 'shot':
                r = page.call('Page.captureScreenshot', format='png')
                open(val, 'wb').write(base64.b64decode(r['data']))
                print('shot', val, flush=True)
            elif kind == 'eval':
                print('eval ->', page.eval(val), flush=True)
            elif kind == 'until':
                end = time.time() + 60
                while time.time() < end and not page.eval(val):
                    page.wait(0.25)
            elif kind == 'key':
                page.call('Input.dispatchKeyEvent', type='keyDown', code=val, key=val, windowsVirtualKeyCode=0)
                page.call('Input.dispatchKeyEvent', type='keyUp', code=val, key=val, windowsVirtualKeyCode=0)
        if profile:
            p = page.call('Profiler.stop')['profile']
            per = (p['endTime'] - p['startTime']) / 1000 / max(1, sum(n.get('hitCount', 0) for n in p['nodes']))
            rows = {}
            for n in p['nodes']:
                f = n['callFrame']
                key = f"{f['functionName'] or '(anonymous)'} {f['url'].split('/')[-1]}:{f['lineNumber'] + 1}"
                rows[key] = rows.get(key, 0) + n.get('hitCount', 0) * per
            for key, ms in sorted(rows.items(), key=lambda r: -r[1])[:profile]:
                print(f'{ms:8.0f} ms  {key}', flush=True)
    finally:
        proc.terminate()
        try:
            proc.wait(5)
        except Exception:
            proc.kill()
        subprocess.call(['rm', '-rf', prof])


main()
