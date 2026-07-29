# Party Game Night Hub

A phone-controller party game hub, built weekend-project style. Host displays the game on a TV/laptop; friends join from their own phones with a room code. First game: **Trivia**.

## What's built so far

- Room create/join plumbing (Supabase Realtime) — host and player screens stay in sync live
- Trivia: 300 Australian-audience questions across 10 categories, with rounds and questions-per-round configurable at setup (plus a "Randomise categories & order" toggle)
- Live scoring with a speed bonus (faster correct answers score more)
- 4 neumorphism themes, switchable in Host setup
- Tap-out scoreboard drawer on the host screen during play, so scores don't clutter the question view

## 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free project.
2. In the SQL editor, run everything in `supabase/schema.sql`.
3. In **Project Settings → API**, copy your **Project URL** and **anon public key**.
4. In **Database → Replication**, confirm `rooms`, `players`, `answers` are enabled for Realtime (the schema script does this for you, but worth checking).

## 2. Local setup

```bash
npm install
cp .env.example .env
# paste your Supabase URL + anon key into .env
npm run dev
```

Open the printed local URL on your laptop (host) and on your phone (player) — your phone needs to reach the same dev server, so use your laptop's LAN IP (e.g. `http://192.168.1.x:5173`) rather than `localhost` when testing on a phone on the same wifi.

## 3. Deploy to GitHub Pages

This repo includes a GitHub Actions workflow (`.github/workflows/deploy.yml`) that builds and deploys automatically on every push to `main`. Setup is one-time:

1. Update `vite.config.js` `base` to match your repo name, e.g. `/party-game-hub/`.
2. Push the repo to GitHub.
3. In the repo: **Settings → Secrets and variables → Actions → New repository secret**. Add two secrets:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   (same values as your local `.env`)
4. In the repo: **Settings → Pages → Source: Deploy from a branch → Branch: `gh-pages`, folder `/ (root)`**. (The workflow creates the `gh-pages` branch the first time it runs — you may need to re-visit this setting after the first push completes.)
5. Push to `main` (or re-run the workflow manually from the **Actions** tab) and the site builds and deploys automatically. No manual `npm run deploy` needed from here on — every push to `main` redeploys.

## How a game works

1. Host taps **Host a game**, picks a theme, optionally turns on randomise, taps **Create room**.
2. Host screen shows a 4-letter room code.
3. Players go to the same URL on their phones, tap **Join a game**, enter the code + their name.
4. Host taps **Start game** once people have joined.
5. Each question: players tap an answer on their phone; host screen shows the question and a timer bar; host taps **Reveal answer** when ready, then **Next question**.
6. After 3 rounds (30 questions), final scoreboard shows.

## Known weekend-build limitations (worth knowing, not blocking)

- No auth — the room code is the only "security". Fine for friends in a room, not for a public untrusted app.
- The full question set (including correct answers) is stored on the room row players can technically read via the Supabase client — fine for a casual game, not tamper-proof against a determined player poking devtools.
- Host reconnect isn't handled specially — if the host refreshes mid-game, they'll need to re-enter via **Host a game** (this creates a *new* room rather than resuming — a nice next improvement would be "resume with room code").

## Next games to add (per our plan)

Who's Most Likely To, Fibbing/Bluff It, Drawing Telephone, Quiplash-style prompts — all can reuse the same room/player/answer plumbing here, just with a different `game` shape per room and a different question component.
