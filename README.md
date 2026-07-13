# Hamii

A private, real-time chat website for you and your friends — text messages, rooms, and image/file sharing.

## How it stays private

- No public sign-up page listing — anyone can *see* the site, but creating an account requires an **invite code** you set yourself.
- Only share the invite code with the friends you want in.
- All chat history is stored in a local SQLite database file (`chat.db`).

## 1. Run it locally first (recommended)

You'll need [Node.js](https://nodejs.org) (v18+) installed.

```bash
cd hamii
npm install
cp .env.example .env
```

Open `.env` and set:
- `INVITE_CODE` — a secret word/phrase your friends need to sign up
- `SESSION_SECRET` — any long random string

Then run:

```bash
node server.js
```

(On Mac/Linux, load the `.env` vars first: `export $(cat .env | xargs) && node server.js`, or use a tool like `dotenv-cli` / `nodemon` if you prefer.)

Visit `http://localhost:3000`, sign up with your invite code, and try it out.

## 2. Deploy online so friends can access it anywhere

The easiest free/cheap options that support persistent storage (needed for the SQLite file + uploaded images):

### Option A: Render.com
1. Push this folder to a GitHub repo.
2. On Render, create a **New Web Service**, connect the repo.
3. Build command: `npm install`. Start command: `node server.js`.
4. Add a **Persistent Disk** (Render dashboard → your service → Disks) mounted at `/opt/render/project/src` (or wherever your repo lives) so `chat.db` and `public/uploads` survive restarts/deploys.
5. Set environment variables `INVITE_CODE` and `SESSION_SECRET` in the Render dashboard.
6. Deploy — Render gives you a public URL like `https://your-app.onrender.com`.

### Option B: Railway.app
1. Push to GitHub, then "New Project" → "Deploy from GitHub repo" on Railway.
2. Railway auto-detects Node and runs `npm install` + `npm start`.
3. Add a **Volume** mounted at `/app` (or your project root) for persistent SQLite/uploads storage.
4. Add the same environment variables under Railway's "Variables" tab.

### Option C: A cheap VPS (DigitalOcean, Hetzner, etc.)
1. SSH in, install Node.js.
2. Copy this folder up (`scp` or `git clone`).
3. `npm install`, set env vars, then run persistently with `pm2 start server.js --name chat` (`npm install -g pm2` first) so it survives reboots.
4. Point a domain at it and put it behind [Caddy](https://caddyserver.com) or Nginx for free automatic HTTPS.

Any of these work — Render/Railway are simplest to start with since there's nothing to manage.

## 3. Growing beyond a small group

This uses SQLite and in-memory sessions, which comfortably handles a group of friends and beyond. If it ever grows into the hundreds of concurrent users, the two upgrades to consider are:
- Swap SQLite for Postgres (e.g. free tier on Supabase or Neon) — the `db.js` file is the only place that would need rewriting.
- Swap the in-memory session store for `connect-pg-simple` or Redis so sessions survive server restarts and scale across multiple instances.

## Features included
- Login / signup with invite-code gate
- Multiple chat rooms (create new ones with the **+** button)
- Real-time messaging (Socket.io)
- Image and file sharing (drag-free, just click the 📎 button)
- Chat history persisted per room

## Project structure
```
hamii/
  server.js       — Express + Socket.io backend
  db.js           — SQLite schema & connection
  public/
    index.html    — login/signup page
    chat.html     — main chat UI
    app.js        — client-side chat logic
    styles.css    — styling
    uploads/      — uploaded images/files stored here
```
