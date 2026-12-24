# FlipFocus — Live Flip-Clock Pomodoro PWA

A fast, offline-ready **Progressive Web App** with a tactile 3D page-flip clock, drift-free Pomodoro timer, built-in Web Audio soothing soundscape, and real-time shared presence powered by **Cloudflare Pages + Cloudflare Workers (Durable Objects)**.

## Features
- **3D Page-Flip Digital Clock** (`HH:MM:SS`) & **Pomodoro Timer** (`MM:SS`) using GPU-accelerated CSS `rotateX` animations
- **Drift-Free Timer Engine** based on `endTimestamp` (accurate even in background tabs or after reload)
- **Built-in Offline Soothing Audio** via Web Audio API (soft filtered rain + warm breathing harmonic pad + completion chime) — zero external audio downloads
- **Zero-Login Live Presence** via Cloudflare Worker + SQLite-backed Durable Object (WebSocket Hibernation API):
  - Shows how many people are **connected** and how many have an **active Pomodoro**
  - Assigns every user a **unique friendly name** on join (e.g., `CalmFox42`)
  - Enforces capacity cap (`MAX_USERS`) and shows a graceful **"Try again later"** banner with Retry when full or unreachable — while keeping the local timer & music working seamlessly
- **Keyboard Shortcuts**: `Space` start/pause · `M` mute · `C` switch Clock / Pomodoro
- **Installable PWA**: Service worker caches the app shell for instant offline launch

---

## Local Development

```powershell
# 1. Start the Cloudflare Worker presence server (optional — frontend works offline too)
cd worker
npm.cmd install
npm.cmd run dev

# 2. In another terminal, copy .env.example to .env.local and run the PWA
cd ..
Copy-Item .env.example .env.local
npm.cmd install
npm.cmd run dev
```

---

## Free Production Deployment (Cloudflare)

### Step 1 — Deploy the Live Presence Worker (Free)
```powershell
cd worker
npx.cmd wrangler login
npx.cmd wrangler deploy
```
Copy the deployed Worker URL printed by Wrangler, e.g.:
`https://flipfocus-presence.<your-subdomain>.workers.dev`

Your WebSocket URL is:
`wss://flipfocus-presence.<your-subdomain>.workers.dev/ws`

Health check:
`https://flipfocus-presence.<your-subdomain>.workers.dev/health`

### Step 2 — Deploy the PWA to Cloudflare Pages (Free)
1. Push this repo to GitHub.
2. Open **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
3. Use these build settings:
   - **Framework preset:** `Vite`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Add an **Environment Variable**:
   - **Name:** `VITE_PRESENCE_WS_URL`
   - **Value:** `wss://flipfocus-presence.<your-subdomain>.workers.dev/ws`
5. Click **Save and Deploy**.

*(Optional security hardening)*: Once your Pages URL is live (e.g., `https://flipfocus.pages.dev`), set `ALLOWED_ORIGINS` in `worker/wrangler.toml` to restrict CORS to your domain and redeploy the worker.

---

## Note on PowerShell Script Policy
If PowerShell blocks `npm`, use `npm.cmd` and `npx.cmd` instead.
