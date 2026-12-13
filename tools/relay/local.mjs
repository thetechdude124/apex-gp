// The relay on this machine, for tests and for playing on a home network without the Cloudflare
// one: the same room rules (worker/hub.js), with a small WebSocket server written out here so it
// needs nothing installed.
//   node tools/relay/local.mjs [port]          (default 8790)
// then open the game with ?relay=ws://localhost:8790 (or ws://<this machine's address>:8790).
// Can also be imported: startRelay(port) -> { port, close() }.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import * as hub from './worker/hub.js';

class Sock {
  constructor(socket, onmsg, onclose) {
    this.socket = socket; this.buf = Buffer.alloc(0); this.parts = []; this.closed = false;
    socket.setNoDelay(true);
    socket.on('data', (d) => { this.buf = Buffer.concat([this.buf, d]); this._read(onmsg); });
    const end = () => { if (this.closed) return; this.closed = true; onclose(); };
    socket.on('close', end); socket.on('error', end);
  }
  _read(onmsg) {
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 128, op = b[0] & 15, masked = b[1] & 128;
      let len = b[1] & 127, o = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); o = 4; }
      else if (len === 127) { if (b.length < 10) return; len = Number(b.readBigUInt64BE(2)); o = 10; }
      if (len > 1 << 20) { this.socket.destroy(); return; }
      const mo = o; if (masked) o += 4;
      if (b.length < o + len) return;
      const data = Buffer.from(b.subarray(o, o + len));
      if (masked) for (let i = 0; i < len; i++) data[i] ^= b[mo + (i & 3)];
      this.buf = b.subarray(o + len);
      if (op === 8) { if (!this.ending) this._frame(8, Buffer.alloc(0)); this.ending = true; this.socket.end(); this.buf = Buffer.alloc(0); return; }
      if (op === 9) { this._frame(10, data); continue; }
      if (op === 10) continue;
      if (op !== 0) this.op = op;
      this.parts.push(data);
      if (!fin) continue;
      const all = Buffer.concat(this.parts); this.parts = [];
      onmsg(this.op === 1 ? all.toString('utf8') : all.buffer.slice(all.byteOffset, all.byteOffset + all.length));
    }
  }
  _frame(op, data) {
    if (this.closed || this.socket.destroyed || this.socket.writableEnded || (this.ending && op !== 8)) return;
    const n = data.length, head = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : null;
    if (!head) { const h = Buffer.alloc(10); h[0] = 128 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); this.socket.write(Buffer.concat([h, data])); return; }
    this.socket.write(Buffer.concat([head, data]));
  }
  send(d) { if (typeof d === 'string') this._frame(1, Buffer.from(d, 'utf8')); else this._frame(2, Buffer.from(d instanceof ArrayBuffer ? new Uint8Array(d) : d)); }
  close(code = 1000) { if (this.ending) return; const b = Buffer.alloc(2); b.writeUInt16BE(code); this._frame(8, b); this.ending = true; setTimeout(() => this.socket.destroy(), 100); }
}

export function startRelay(port = 8790, { quiet = true, grace } = {}) {
  const rooms = new Map();
  const roomOf = (code) => {
    if (rooms.has(code)) return rooms.get(code);
    const socks = new Set(), metas = new Map(), store = new Map();
    let timer = null;
    const room = {
      socks,
      sockets: () => [...socks],
      meta: (s) => metas.get(s) ?? null,
      setMeta: (s, m) => metas.set(s, m),
      get: async (k) => store.get(k) ?? null,
      put: async (k, v) => { store.set(k, v); },
      setAlarm: async (at) => { clearTimeout(timer); timer = setTimeout(() => hub.alarm(room), Math.max(0, at - Date.now())); },
      now: () => Date.now(),
      grace,
    };
    rooms.set(code, room);
    return room;
  };
  const server = createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain', 'Access-Control-Allow-Origin': '*' }); res.end('apex-gp relay ok\n'); });
  server.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://x'), m = url.pathname.match(/^\/r\/([A-Z0-9]{5})$/), key = req.headers['sec-websocket-key'];
    if (!m || !key) { socket.end('HTTP/1.1 404 Not Found\r\n\r\n'); return; }
    const accept = createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    const room = roomOf(m[1]);
    let s = null; const early = [];
    s = new Sock(socket, (d) => { if (!s.ready) early.push(d); else hub.message(room, s, d); }, () => { room.socks.delete(s); hub.close(room, s); });
    room.socks.add(s);
    if (!quiet) console.log('relay: connection', m[1], url.searchParams.get('role'));
    hub.open(room, s, Object.fromEntries(url.searchParams)).then(() => { s.ready = true; for (const d of early.splice(0)) hub.message(room, s, d); });
  });
  // kill(code, role): cut a browser's connection without a goodbye (tests: a network drop)
  const kill = (code, role) => { for (const s of rooms.get(code)?.socks || []) if (rooms.get(code).meta(s)?.role === role) s.socket.destroy(); };
  return new Promise((ok) => server.listen(port, () => ok({ port: server.address().port, kill, rooms, close: () => { for (const r of rooms.values()) for (const s of r.socks) s.socket.destroy(); server.close(); } })));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await startRelay(+process.argv[2] || 8790, { quiet: false });
  console.log(`relay listening on ws://localhost:${r.port} (open the game with ?relay=ws://localhost:${r.port})`);
}
