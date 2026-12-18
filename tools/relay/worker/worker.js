// The relay as a Cloudflare Worker. Every room code is its own Durable Object, so a room lives in
// one place and its players all talk to it. The hibernation API lets an idle room sleep without
// dropping its connections (no charge while asleep). See ../README.md for deploying it.
import * as hub from './hub.js';

// Sites whose pages may connect (the browser sends its page's origin; anything else is refused).
// Add the CrazyGames origin here for that edition. http://localhost and 127.0.0.1 are for testing.
const SITES = ['https://thetechdude124.github.io', 'https://kerbstone-gp.game-files.crazygames.com'];
const allowed = (origin) => SITES.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/' || url.pathname === '/health') return new Response('apex-gp relay ok\n');
    const m = url.pathname.match(/^\/r\/([A-Z0-9]{5})$/);
    if (!m) return new Response('not found', { status: 404 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected a WebSocket', { status: 426 });
    if (!allowed(request.headers.get('Origin') || '')) return new Response('forbidden', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(request);
  },
};

export class Room {
  constructor(state) {
    this.state = state;
    // ping/pong without waking the room
    state.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.cache = new Map();
    this.room = {
      sockets: () => state.getWebSockets(),
      meta: (ws) => ws.deserializeAttachment(),
      setMeta: (ws, m) => ws.serializeAttachment(m),
      get: async (k) => { if (!this.cache.has(k)) this.cache.set(k, (await state.storage.get(k)) ?? null); return this.cache.get(k); },
      put: async (k, v) => { this.cache.set(k, v); await state.storage.put(k, v); },
      setAlarm: (at) => state.storage.setAlarm(at),
      now: () => Date.now(),
    };
  }
  async fetch(request) {
    const url = new URL(request.url), pair = new WebSocketPair(), [client, server] = Object.values(pair);
    this.state.acceptWebSocket(server);
    server.serializeAttachment(null);
    await hub.open(this.room, server, Object.fromEntries(url.searchParams));
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws, data) { hub.message(this.room, ws, data); }
  async webSocketClose(ws) { await hub.close(this.room, ws); }
  async webSocketError(ws) { await hub.close(this.room, ws); }
  async alarm() { await hub.alarm(this.room); }
}
