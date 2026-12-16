# Relay server for online rooms

Online play first tries to connect each player's browser **directly** to the host's browser
(WebRTC). On many networks (school, office, some mobile and hotel networks) that is impossible,
and before this server existed those players simply could not join. The relay server is a small
program that sits on the internet on port 443 (the same port as any web page, so no network blocks
it): host and players each open one WebSocket to it and it passes the game's messages between them.

How the game uses it (see `src/net/link.js`):

1. With `RELAY_WS` set, the host and every player connect to the relay at once, so a room works
   within about a second on any network that can load a web page.
2. In the background each player then tries a direct connection, set up through the relay. If it
   opens, the game moves to it (quicker, and the relay carries almost nothing more). If it drops,
   the game moves back to the relay without losing a message.
3. If the relay cannot be reached at all, the game falls back to what it did before: the public
   meeting servers find the host, a direct connection is tried, and if that fails the public
   servers carry the game themselves (slower, and their ports are blocked on some networks).

The lobby shows each player's route: **DIRECT**, **VIA SERVER** (this relay) or **VIA PUBLIC SERVERS**.

## Files

- `worker/hub.js`: the room rules (claim a code, join, pass messages, grace time for a dropped
  connection, size and rate limits). Shared by both servers below.
- `worker/worker.js` and `worker/wrangler.toml`: the relay as a Cloudflare Worker with one Durable
  Object per room code.
- `local.mjs`: the same relay on your own machine with nothing to install, for tests and for
  playing on a home network. `node tools/relay/local.mjs 8790` listens on that machine only
  (`?relay=ws://127.0.0.1:8790`); add `--lan` to let the home network in, then open the game with
  `?relay=ws://<that machine's address>:8790`. The invite link passes the address on. Because a
  link can be made by anybody, a player's game asks before it connects to a relay named in a link
  (any address other than its own machine), and says so under the invite link. Only pages of the
  game may connect to it: the game's site, a copy on the same machine and, with `--lan`, a copy
  served from an address on the home network.

## Deploying it on Cloudflare (free plan)

You need a Cloudflare account. The Workers Free plan includes Durable Objects of the SQLite
kind, which is what `wrangler.toml` asks for. Check Cloudflare's current limits and pricing
before relying on this.

1. Create a free account at https://dash.cloudflare.com/sign-up and, under **Workers & Pages**,
   pick a `workers.dev` subdomain when it asks.
2. From this repository:

       cd tools/relay/worker
       npx wrangler login        # downloads wrangler, opens the browser to authorise it
       npx wrangler deploy

   It prints the address, e.g. `https://apex-gp-relay.<your-subdomain>.workers.dev`.
3. Check it answers: `curl https://apex-gp-relay.<your-subdomain>.workers.dev/health` prints
   `apex-gp relay ok`.
4. In `src/net/link.js` set

       const RELAY_WS = 'wss://apex-gp-relay.<your-subdomain>.workers.dev';

   raise `BUILD` there and the number in `version.json` together, and publish the game.
5. Test from two different networks (a laptop on Wi-Fi and a phone hotspot is enough): create a
   room, join it, and look at the route shown next to each player. `?netdebug=1` logs every step
   in the browser console. `?nortc=1` switches direct connections off to force the relay;
   `?relay=off` ignores the relay to rehearse an outage.

Only pages from the sites in `SITES` at the top of `worker.js` may connect (plus `localhost`
for testing). Add the CrazyGames origin there for that edition and deploy again.

### What it costs

Messages only pass through the relay for players who cannot connect directly. As a rough
estimate, a 10-minute race with four players all on the relay is about 120,000 WebSocket
messages, which Cloudflare bills as about 6,000 requests (20 messages count as one), and the room
is awake for those 10 minutes. That fits many races a day inside the free allowances at the time
of writing (100,000 requests a day). An idle room sleeps and costs nothing.

### Limits built in

- one host per room code; a second host gets "taken" and the game picks a new code
- at most 12 in a room (`MAX_PLAYERS`, equal to the game's)
- frames up to 16 KB; about 150 messages a second for a player and 600 for a host, with bursts
- players only reach the host, never each other or other rooms
- a dropped connection keeps its place for 20 s; after that the others are told it left

## TURN (an alternative that is not needed with the relay)

A TURN server relays WebRTC itself. The game can still use one: set `TURN` at the top of
`src/net/link.js` to an address that answers a GET with

    { "iceServers": [ { "urls": ["turn:…", "turns:…"], "username": "…", "credential": "…" } ] }

It asks again every five minutes and falls back to direct connections if the address does not
answer. The address must send `Access-Control-Allow-Origin` for the game's site. A fixed TURN
username and password written into the game would let strangers use your relay at your cost, so
the address should be a small service that keeps the real key private and hands out short-lived
credentials, for example a Worker in front of Cloudflare's TURN service:

    const SITES = ['https://thetechdude124.github.io'];
    export default {
      async fetch(request, env) {
        const origin = request.headers.get('Origin') || '';
        if (!SITES.includes(origin)) return new Response('forbidden', { status: 403 });
        const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${env.TURN_KEY_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ttl: 6 * 3600 }),
        });
        return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': origin, 'Cache-Control': 'no-store' } });
      },
    };

The WebSocket relay above is preferred: it also works where UDP is blocked entirely, and it
gives a room the moment both sides connect instead of after a failed direct attempt.

## Tests

With Node 22.16 or newer, from the repository root:

    node --test tests/net-relay.test.mjs tests/net-mesh.test.mjs tests/net-worker.test.mjs
    node tools/dev/netoutage.mjs
    tools/dev/netpair.sh relay relay=ws://127.0.0.1:8790 relay=ws://127.0.0.1:8790   # two real browsers
