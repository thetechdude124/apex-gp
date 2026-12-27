// One D1 database for all boards. build.mjs appends the circuit rules and default export.
const game = 'https://thetechdude124.github.io/apex-gp/';
// Trust the document running Kerbstone GP, including its own CrazyGames iframe.
const gameOrigins = new Set([new URL(game).origin, 'https://kerbstone-gp.game-files.crazygames.com']);
const allowed = origin => typeof origin === 'string' &&
  (gameOrigins.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
const digest = async value => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
};
const integer = Number.isSafeInteger;
const cleanName = name => typeof name === 'string' && Array.from(name.normalize('NFC')
  .replace(/[<>&\p{C}]/gu, '').trim().replace(/\s+/gu, ' ')).slice(0, 24).join('');

// Samples are [milliseconds, x cm, y cm, yaw milliradians, height cm, station cm].
// Verify the geometry and pace independently of the client's track-limits flag.
export function validLap(lap, circuit, car, minimum) {
  const { ms, sectors, trace } = lap;
  if (!integer(ms) || ms > 600000 || !Array.isArray(sectors) || sectors.length !== 3 ||
      !sectors.every((s, i) => integer(s) && s >= minimum[i]) ||
      Math.abs(sectors[0] + sectors[1] + sectors[2] - ms) > 1) return false;
  if (!Array.isArray(trace) || trace.length < 2 || trace.length > 6100 ||
      trace[0]?.[0] > 60 || trace.at(-1)?.[0] < ms - 165 ||
      trace[0]?.[5] > 750 || trace.at(-1)?.[5] < circuit.length - 2100) return false;
  const { line, length } = circuit, count = line.length / 4 - 1;
  let sector = 0, prev, speed;
  for (const sample of trace) {
    if (!Array.isArray(sample) || sample.length !== 6 || !sample.every(integer)) return false;
    const [t, x, y, yaw, h, s] = sample;
    if (t < 0 || t > ms || s < 0 || s > length || Math.abs(yaw) > 3142) return false;
    const u = count * s / length, i = Math.min(count - 1, Math.floor(u)), f = u - i, j = i * 4;
    const dx = line[j + 4] - line[j], dy = line[j + 5] - line[j + 1];
    const ax = x - line[j] - f * dx, ay = y - line[j + 1] - f * dy;
    const span = Math.hypot(dx, dy);
    let height = line[j + 2] + f * (line[j + 6] - line[j + 2]);
    if (circuit.bank) {
      const d = (ay * dx - ax * dy) / span;
      const slope = circuit.bank[i] + f * (circuit.bank[i + 1] - circuit.bank[i]);
      height += Math.min(d, line[j + 3]) * slope / 1000;
    }
    // Allow kerbs, banking and interpolation through tight bends.
    if (Math.hypot(ax, ay) > line[j + 3] + 360 || Math.abs(ax * dx + ay * dy) > 300 * span ||
        Math.abs(h - height) > 350) return false;
    if (prev) {
      const dt = t - prev[0], ds = s - prev[5];
      if (dt < 90 || dt > 165 || Math.abs(ds) > dt * car.speed * .18 + 150) return false;
      const vx = x - prev[1], vy = y - prev[2], v = 10 * Math.hypot(vx, vy) / dt;
      if (v > car.speed || (speed != null && v - speed > 6)) return false;
      if (v > 30 && vx * Math.cos(yaw / 1000) + vy * Math.sin(yaw / 1000) < .6 * Math.hypot(vx, vy)) return false;
      speed = v;
      if (sector < 2 && s >= circuit.sectors[sector]) {
        const split = sectors[0] + (sector ? sectors[1] : 0);
        if (split < prev[0] - 10 || split > t + 10) return false;
        sector++;
      }
    } else if (s > t * car.speed * .1 + 50) return false;
    prev = sample;
  }
  return sector === 2 && length - prev[5] <= (ms - prev[0]) * car.speed * .1 + 50;
}

const order = 'ms, posted, driver';
const top = 'SELECT name, vehicle, downforce, ms FROM times WHERE board=? ORDER BY ' + order + ' LIMIT 100';
const personal = `SELECT ms, (SELECT COUNT(*) + 1 FROM times t WHERE t.board=p.board
  AND (t.ms,t.posted,t.driver) < (p.ms,p.posted,p.driver)) AS rank FROM times p WHERE board=? AND driver=?`;

async function readBody(request, max) {
  if (+request.headers.get('content-length') > max || !request.body) return null;
  let size = 0, text = '';
  const reader = request.body.getReader(), decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return JSON.parse(text + decoder.decode());
    if ((size += value.length) > max) { await reader.cancel(); return null; }
    text += decoder.decode(value, { stream: true });
  }
}

export function createWorker({ circuits, cars, wings }) {
  const ghostHits = new Map();
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (url.pathname === '/') return Response.redirect(game + '?leaderboard=1', 302);
      const origin = request.headers.get('Origin');
      if (!allowed(origin)) return new Response('Forbidden', { status: 403 });
      const headers = { 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store', Vary: 'Origin' };
      const reply = (body, status = 200) => Response.json(body, { status, headers });
      const fail = (error, status = 400) => reply({ error }, status);
      const route = /^\/v1\/(\w+)\/(\w+)\/(dry|wet)\/(read|ghost|start|lap)$/.exec(url.pathname);
      if (!route || !Object.hasOwn(circuits, route[1])) return fail('board', 404);
      const [, track, cls, weather, action] = route, board = [track, cls, weather].join('/');
      const circuit = circuits[track], minimum = circuit.minimum[cls + '/' + weather];
      if (!minimum) return fail('board', 404);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
        ...headers, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
      if (request.method !== 'POST') return fail('method', 405);
      const db = env.DB, sql = (q, ...args) => db.prepare(q).bind(...args);
      if (action === 'ghost') {
        const now = Date.now(), ipKey = request.headers.get('CF-Connecting-IP') || 'unknown';
        const hit = ghostHits.get(ipKey) || { n: 0, t: now };
        if (now - hit.t > 60000) { hit.n = 0; hit.t = now; }
        if (++hit.n > 60) return fail('rate', 429);
        if (ghostHits.size > 1024) { for (const [k, v] of ghostHits) if (now - v.t > 60000) ghostHits.delete(k); }
        ghostHits.set(ipKey, hit);
        const row = await sql('SELECT name, vehicle, downforce, ms, ghost FROM times WHERE board=? AND ghost IS NOT NULL', board).first();
        if (!row) return fail('empty', 404);
        const { ghost, ...info } = row;
        return reply({ ...info, board, trace: JSON.parse(ghost) });
      }
      let body;
      try { body = await readBody(request, action === 'lap' ? 300000 : 512); } catch { return fail('body'); }
      if (typeof body?.key !== 'string' || !/^[a-f0-9]{64}$/.test(body.key)) return fail('driver');
      const driver = await digest(body.key);
      if (action === 'read') {
        const [leaders, mine] = await db.batch([sql(top, board), sql(personal, board, driver)]);
        return reply({ rows: leaders.results, me: mine.results[0] ?? null });
      }
      const now = Date.now(), expiry = now - 1800000;
      if (action === 'start') {
        const ticket = crypto.randomUUID();
        const ip = request.headers.get('CF-Connecting-IP') || 'no-ip';
        const network = await digest(ip + '/' + Math.floor(now / 86400000));
        const [, started] = await db.batch([
          sql('DELETE FROM starts WHERE started < ?', expiry),
          sql(`INSERT INTO starts(ticket,board,driver,network,started) SELECT ?,?,?,?,?
            WHERE (SELECT COUNT(*) FROM starts WHERE driver=? AND started>?) < 5
            AND (SELECT COUNT(*) FROM starts WHERE network=? AND started>?) < 40`,
          ticket, board, driver, network, now, driver, now - 60000, network, now - 60000)
        ]);
        return started.meta.changes ? reply({ ticket }) : fail('rate', 429);
      }

      const { ticket, vehicle, downforce, ms, trace } = body, name = cleanName(body.name);
      if (!name || typeof ticket !== 'string' || ticket.length !== 36 || typeof vehicle !== 'string' ||
          !Object.hasOwn(cars, vehicle) || cars[vehicle].classId !== cls || !wings.includes(downforce) || !integer(ms) || ms < 1 || ms > 600000) return fail('lap');
      // Consume a matching start exactly once, allowing a little network jitter.
      const used = await sql(`UPDATE starts SET used=1 WHERE ticket=? AND driver=? AND board=? AND used=0
        AND started BETWEEN ? AND ?`, ticket, driver, board, expiry, now - ms + 2500).run();
      if (!used.meta.changes) return fail('start', 409);
      if (!validLap(body, circuit, cars[vehicle], minimum)) return fail('lap', 422);
      const ghost = JSON.stringify(trace);
      const fingerprint = await digest(JSON.stringify(trace.map(p => [p[1], p[2]])));
      // A batch serializes simultaneous finishes. Only the winning ghost is retained.
      const [saved, , mine] = await db.batch([
        sql(`INSERT OR IGNORE INTO times(board,driver,name,vehicle,downforce,ms,posted,fingerprint,ghost)
          VALUES (?,?,?,?,?,?,?,?,?) ON CONFLICT(board,driver) DO UPDATE SET
          name=excluded.name, vehicle=excluded.vehicle, downforce=excluded.downforce, ms=excluded.ms,
          posted=excluded.posted, fingerprint=excluded.fingerprint, ghost=excluded.ghost
          WHERE excluded.ms < times.ms AND NOT EXISTS(SELECT 1 FROM times WHERE fingerprint=excluded.fingerprint)`,
        board, driver, name, vehicle, downforce, ms, now, fingerprint, ghost),
        sql(`UPDATE times SET ghost=NULL WHERE board=? AND ghost IS NOT NULL
          AND driver<>(SELECT driver FROM times WHERE board=? ORDER BY ${order} LIMIT 1)`, board, board),
        sql(personal, board, driver)
      ]);
      const me = mine.results[0];
      if (!me || me.ms > ms) return fail('duplicate', 409);
      return reply({ improved: !!saved.meta.changes, me });
    }
  };
}
