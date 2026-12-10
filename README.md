# Pen Fight

Choose **Friends → Create room** and copy the four-digit code. On the second device, open the same hosted game and choose **Friends → Join room**. Enter all four digits, choose pens, and press **Ready** on both devices.

**Play → Quick Match** queues this browser for the next available opponent. Cancel to leave the queue. **Play → Local Two-Player** opens the pen picker for a shared screen. Settings remembers sound and homepage camera drift on this device.

## Run the production build

Use Node 22 or newer. From the project root run

```sh
npm ci --include=dev
npm run build
npm start
```

Open http://localhost:3000. The Node process serves both the Vite build and the WebSocket endpoint at /play. HOST and PORT are optional environment variables. Their defaults are in .env.example. To load a local env file explicitly, run node --env-file=.env server.mjs.

## Deploy on Render

1. Push this project, including package-lock.json and render.yaml, to a Git repository you can connect to Render.
2. In Render choose **New → Blueprint**, connect the repository and deploy the included blueprint. It creates one Free Node Web Service, with the repository root as its working directory, build command `npm ci --include=dev && npm run build`, start command `npm start`, and health check `/health`. Use Render's supplied PORT. No frontend URL, secrets or backend URL are required.
3. Open the same assigned HTTPS address on both phones. The browser upgrades the site's origin to WSS and uses the path `/play`. Keep the static build and multiplayer server on this single service. No build-time backend address or localhost fallback is used.
4. Test a Friends match using the copied code, finish the match, then return Home. Choose Quick Match on both phones and confirm opposite turns. Use separate browser profiles when testing on one computer. The server uses a first-party browser cookie to keep multiple tabs from matching each other, plus a separate session credential to restore a seat on refresh.

The server keeps rooms in memory. Refresh in the same browser tab to reclaim your seat. Disconnected seats have five minutes to return. Finished rooms retain the final board for five minutes for rematches. The cleanup sweep runs every 15 seconds. A restart or redeploy keeps matches: each browser holds a signed copy of its room's last resting position and hands it back on reconnect (needs the `RESUME_SECRET` environment variable; a shot in flight during the restart is replayed from before it). Dropped connections are detected within about 8 seconds. Render Free services can sleep after 15 minutes without inbound traffic and may take about a minute to wake. [Render free hosting](https://render.com/docs/free)

## Local verification

With Chrome installed and the production server running, run `node scripts/match.mjs` for the two-session browser check and `node scripts/profile.mjs http://127.0.0.1:3000` for a 90-frame mobile viewport sample. Both accept a different base URL as their first argument.

Run `node scripts/queue.mjs` against the same server to check matchmaking and multi-tab isolation.

## 50-player capacity test

Run against a dedicated game server with an empty Quick Match queue. From a checkout with dependencies installed, this command runs 50 simulated players for at least ten minutes. Replace the example origin with the server under test.

```sh
npm run load -- https://YOUR-TEST-SERVICE.onrender.com
```

The driver obtains real browser cookies, creates 13 private rooms and 12 Quick Matches, sends shots from both seats, repeats each shot message, checks the exact turn revision and winner on both clients, and requests rematches. All 25 matches fire together at the start. Each guest drops its connection and reclaims its seat with the original cookie and seat credential. During active play, the driver checks the room identifier on every tagged snapshot. It times acknowledgements from release to the first authoritative moving snapshot for that shot. A warm one-match baseline precedes the timed run. A failed correctness check or p95 above 150 ms gives a nonzero exit status.

Run the driver in the server region for the latency acceptance check. A remote laptop measures its full internet round trip. `LOAD_SECONDS` and `LOAD_MATCHES` override the 600-second and 25-match defaults for shorter diagnostics. On a local Unix machine set `SERVER_PID` to the Node server's PID to sample its CPU percentage and resident memory every two seconds. For mobile viewport measurements run `node scripts/load-render.mjs https://YOUR-TEST-SERVICE.onrender.com` from a machine with Chrome installed while the capacity test is active.

The tested Render topology is one Free Node Web Service in Singapore (`pen-fight-sg`), with in-memory matchmaking, rooms and authoritative Rapier physics. Use `npm start` for normal hosting. On a dedicated temporary test deployment, `node scripts/host-soak.mjs` starts the same game server and runs the benchmark in a separate process over loopback. Both processes share that instance's CPU allowance. Read the benchmark and server resource summary in Render Logs. Restore `npm start` after testing. No public load-test or metrics endpoint is exposed.

## Player profiles

Players can create a profile (username + 4-digit PIN) to keep online wins, losses, streaks and
local-game counts, and appear on the leaderboard. PINs are stored as salted scrypt hashes and
logins lock for 10 minutes after 5 wrong PINs.

Profiles are stored in MongoDB when `MONGODB_URI` is set (Render → Environment). Without it the
server keeps profiles in memory, which is only suitable for local development.
`node scripts/profile-check.mjs [baseURL]` plays a signed-in online match and checks the stats.

## Local school-journey review (December 2026)

The menu now opens onto a connected 3D school exterior. Play or Friends starts a skippable ten-second spline camera journey into the existing classroom, followed by four portrait character choices, saved display names and pen selection. Local players select independently. Online players confirm their own name, portrait and pen in their room before Ready. Invite refreshes go directly to the room. Cinematics do not advance authoritative server turns.

The pen inspection bench uses the actual five existing models, including Copper Roller and Mint Fineliner; tap a model or its button and use Rotate pen. The fifth pen is retained rather than removing an existing choice. Settings save sound, volume, motion, vibration and Auto/Low/Medium/High rendering resolution. Portraits and the courtyard reference are compressed WebP assets generated with the built-in image generator; the school architecture and camera travel are real geometry, with the courtyard image used as a distant backdrop and window view.

Production preview:

```sh
npm ci
npm run build
PORT=3033 npm start
```

Open http://localhost:3033. For hot reload, keep that backend running and use:

```sh
PEN_DEV_BACKEND=http://127.0.0.1:3033 npm run dev -- --port 5173
```

`PEN_DEV_BACKEND` affects only Vite's development proxy. Production continues using same-origin secure WebSockets. Without `MONGODB_URI`, registered profiles are in-memory and disappear when the backend restarts; guest names/characters/preferences persist in browser storage.

Review evidence and limitations: [review/RESULTS.md](review/RESULTS.md). UI checks require an installed Chrome browser:

```sh
node scripts/journey-review.mjs
node scripts/experience-check.mjs
node scripts/quick-review.mjs
node scripts/touch-review.mjs
node scripts/pen-check.mjs
node scripts/phone-fps.mjs http://127.0.0.1:3033 4
```

Repeat the real-protocol capacity test only on a dedicated test server (it uses the real Quick Match queue):

```sh
LOAD_SECONDS=600 LOAD_MATCHES=25 npm run load -- http://127.0.0.1:3033
```

Optionally set `SERVER_PID` to the local Node server PID to include CPU/RSS sampling in the load report. No changes in this review were committed, pushed or deployed.

## Classroom audience models

The watching students use two rigged child avatars (in modern tees, hoodies and jeans) from the
[Microsoft Rocketbox avatar library](https://github.com/microsoft/Microsoft-Rocketbox)
(MIT licence, copy in `src/assets/students/LICENSE-Rocketbox.txt`). The original FBX files and
2048px TGA textures were converted with `node scripts/convert-rocketbox.mjs <download-dir>` into
GLB files (1024px JPEG colour + normal maps, specular maps dropped), then shrunk to ~0.9 MB each with
glTF-Transform (`weld`, `dedup`, `prune`, `quantize`, vertex colours removed). Quantized meshes load
with the stock `GLTFLoader`; no decoder is needed.

At load time `src/audience.js` recolours each model's textures once (skin tone, hair, shirt, trousers,
sleeves) into nine variants, assigned so neighbours differ,, and drives the spine, head and arm bones from a hidden procedural rig, so the existing
cheer, gasp, groan and clap reactions apply. If the models fail to load, the procedural students
remain. Background desks are instanced complete desk-and-bench units (`src/furniture.js`).
