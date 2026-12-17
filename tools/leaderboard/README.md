# Kerbstone GP leaderboard

GitHub Pages and CrazyGames share the [public ChatGPT Site](https://kerbstone-gp-times.dascombe-2713.chatgpt.site) in `src/net/leaderboard.js`. The Site runs an ES module Worker with a managed D1 database. Its root redirects to the in-game leaderboard. The WebSocket room relay has no role here.

The Worker allows `https://thetechdude124.github.io` and `https://kerbstone-gp.game-files.crazygames.com`, plus localhost and 127.0.0.1 for development. If the hosting changes, check the Origin request header on the game's `/read` request before updating the exact list. The CrazyGames wrapper and SDK script have separate origins.

## Data and checks

The client posts JSON to `/v1/{track}/{class}/{dry|wet}/{read|start|lap|ghost}`. A random browser key identifies the driver. The service hashes it and never includes it in rankings or downloads. Names are public labels and need not be unique. Clearing browser storage loses access to the old identity. No email or game account is required.

* `read` returns the first 100 drivers and the caller's best time and rank. A faster lap replaces the previous row. Times are integer milliseconds. Equal times use the earlier submission, then the driver hash.
* `start` issues a single-use ticket for that driver and board. Starts are limited to five per minute per key and 40 per minute per network address when available. Network addresses are hashed with the day number. The next start deletes tickets over 30 minutes old.
* `lap` checks elapsed wall time, three sector splits, car class, setup, pace and the sampled path against the game’s circuit geometry. A fingerprint rejects copies of stored paths. Ten minutes is the maximum timed lap. A session can continue offline, but offline laps cannot be uploaded later.
* `ghost` returns only the winning recording. Samples contain elapsed milliseconds, X and Y in centimetres, heading in milliradians, and height and distance along the track in centimetres. The game downloads this data directly for playback. The file download is a separate JSON export.

The client excludes resets, flashbacks, AI, disabled limits and changeable forecasts. The server checks plausibility, not the physical inputs. A modified client capable of producing a convincing trace can still cheat.

## Local testing

Use Node 22.16 or newer. From the game root, run `node --test tests/leaderboard.test.mjs` for a quick check or `ALL_CIRCUITS=1 node --test tests/leaderboard.test.mjs` for every car on each dry and wet circuit. The tests use an in-memory SQLite database.

To try the API with the browser, use an empty scratch directory outside the game checkout. These commands create a separate local database and require no Cloudflare login. Apply the migration only once per local database.

```sh
test_dir=$(mktemp -d)
node tools/leaderboard/build.mjs "$test_dir"
cd "$test_dir"
echo '{"name":"kerbstone-local","main":"worker/index.js","compatibility_date":"2025-09-01","d1_databases":[{"binding":"DB","database_name":"local","database_id":"00000000-0000-4000-8000-000000000000"}]}' > wrangler.json
npx wrangler d1 execute DB --local --file drizzle/0000_times.sql
npx wrangler dev --local --ip 127.0.0.1 --port 8792
```

Run `python3 tools/dev/serve.py` in the game root and visit `http://127.0.0.1:8123/?boards=local&leaderboard=1`. Only localhost and 127.0.0.1 can select the test API. Without `boards=local` the local game uses the live board.

## Updating the service

Pushing the game updates GitHub Pages. Deploy backend changes separately to the existing Kerbstone GP Time Trial Site. Run `node tools/leaderboard/build.mjs /path/to/site-checkout` from the game root to refresh its Worker and migrations. The build derives the centreline and pace thresholds from the current circuits and vehicle physics. Regenerate after changing those inputs. Keep the existing D1 binding `DB` and append migrations in `drizzle/`. The Site build copies those migrations into `dist/drizzle/` alongside the Worker and hosting manifest. Publish the Site, then verify board reads from both game origins.
