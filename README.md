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

The server keeps rooms in memory. Refresh in the same browser tab to reclaim your seat. Empty rooms expire after five minutes. Restarting or redeploying clears rooms. Render Free services can sleep after 15 minutes without inbound traffic and may take about a minute to wake. [Render free hosting](https://render.com/docs/free)

## Local verification

With Chrome installed and the production server running, run `node scripts/match.mjs` for the two-session browser check and `node scripts/profile.mjs http://127.0.0.1:3000` for a 90-frame mobile viewport sample. Both accept a different base URL as their first argument.

Run `node scripts/queue.mjs` against the same server to check matchmaking and multi-tab isolation.
