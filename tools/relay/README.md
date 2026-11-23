# Relay server for players behind strict firewalls

Multiplayer connects players' browsers directly to the host's browser. When both ends sit behind
strict firewalls (many school and office networks) a direct connection is impossible and the
traffic has to go through a relay (a TURN server). The game supports one but ships without one,
because a relay costs its operator bandwidth and needs an account.

## What the game expects

Set `RELAY` at the top of `src/net/link.js` to an address that answers a GET with:

    { "iceServers": [ { "urls": ["turn:…", "turns:…"], "username": "…", "credential": "…" } ] }

The game asks again every five minutes, adds the answer to its STUN servers, and falls back to
direct connections if the address does not answer. Nothing else changes: browsers still prefer a
direct path and use the relay only when they must.

The address must send `Access-Control-Allow-Origin` for the site the game is served from.

## Why a small service and not fixed credentials

Anything written into the game's files can be read by anyone. A fixed TURN username and password
would let strangers push their own traffic through your relay at your cost. The service keeps the
real key private and hands out credentials that expire after a few hours.

## One way to run it: Cloudflare

Cloudflare sells TURN as part of "Realtime" and can run the small service as a Worker. Check
their current documentation and pricing before relying on the details below.

1. In the Cloudflare dashboard create a TURN key. Note the key id and its API token.
2. Create a Worker with the two values as secrets `TURN_KEY_ID` and `TURN_KEY_TOKEN`:

       const SITES = ['https://thetechdude124.github.io']; // sites allowed to ask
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

3. Put the Worker's address in `RELAY`. Add the CrazyGames game origin to `SITES` for that edition.

Other options: a hosted TURN provider with a similar credentials endpoint, or the open-source
`coturn` on a small server of your own (it needs a public IP and open UDP ports).

## Checking it works

Open the game with `?netdebug=1`, create a room, join from another network, and look for
candidates of type `relay` in the console. To force the relay for a test, block UDP on one side.
