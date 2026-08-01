# Party Game Night Hub

A phone-controller party game hub, built weekend-project style. Host displays the game on a TV/laptop; friends join from their own phones with a room code. Two games so far: **Trivia** and **Bluff It**.

## What's built so far

- Room create/join plumbing (Supabase Realtime) — host and player screens stay in sync live
- **Bluff It** (a Fibbage-style bluffing game): the host shows a surprising true fact with the answer blanked out, everyone secretly submits a fake answer, then the group votes on which answer (the truth or someone's bluff) they think is real. Score points for finding the truth *and* for fooling others with your bluff. 100+ built-in prompts, 1–10 rounds, reuses the same room/lobby/kick/reactions/QR-join plumbing as Trivia
- Trivia: 26 categories across 4 packs (1,650 questions total) — Australian (10 general categories plus a dedicated Kylie Minogue category), World/General (8), Extra Topics (Music, Technology, Literature & Language, Animals & Nature), and Pop & Taylor Swift (Pop, Taylor Swift, and RuPaul's Drag Race). Every category from every pack is selectable together, three ways: **Random mix** (a random set across all 26), **Pick categories** (check off exactly which ones you want), or **One per round** (assign a specific category to each round). Plus difficulty (Any/Easy/Medium/Hard), rounds, and questions-per-round at setup
- The question's category is shown on-screen during play (host and players)
- Two game modes: **Read it yourself** (players read the question and options on their phone) or **Party mode** (host reads the question and A/B/C/D choices aloud; phones just show four unlabelled buttons until reveal)
- In Read it yourself mode, the host can opt to play too — a compact answer panel appears right on the host screen, the host's picks and score behave exactly like any other player's
- Live scoring with a speed bonus (faster correct answers score more)
- 8 neumorphism colour themes, switchable in Host setup
- Tap-out scoreboard drawer on the host screen during play, so scores don't clutter the question view
- Custom questions: paste your own CSV/spreadsheet rows as host instead of the built-in bank
- Host can set the 4-letter room code instead of a random one
- Auto-timed questions — players can change their pick until it locks; auto-reveals when time's up (or the instant everyone's answered), no answer = 0 points, then auto-advances
- "End game" control so the host can end the game for everyone at any time
- End-of-game recap: every player gets a list of each question, their answer, and the correct answer
- **Play solo**: a local single-player mode from the home screen — no room, no other players needed
- Streak bonus: consecutive correct answers earn extra points on top of the speed bonus, shown as a 🔥 next to the player's name
- QR code on the host's lobby screen — players can scan to join instead of typing the room code
- Host reconnect: refreshing or closing the host tab mid-game offers a "Resume hosting" button back on the home screen
- Host can kick a player from the lobby (✕ next to their name)
- Lobby emoji reactions — players tap an emoji that pops up briefly on the host screen
- Lightweight sound effects (countdown tick, reveal drumroll, correct/wrong chime) — synthesized, no audio files
- Installable as a home-screen web app on iOS/Android (`Share → Add to Home Screen`), with its own icon and a layout that stays clear of the iPhone notch/Dynamic Island and home indicator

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

## How a Trivia game works

1. Host taps **Host a game** → **Trivia**, picks a theme, how categories are chosen (random mix / pick specific ones / one per round), a room code (or keeps the suggested one), rounds/questions, then taps **Create room**. Questions are shuffled within each round by default, so replaying the same category doesn't repeat the same questions in the same order — there's a toggle to turn that off if you want a fixed, repeatable order.
2. Host screen shows the room code.
3. Players go to the same URL on their phones, tap **Join a game**, enter the code + their name.
4. Host taps **Start game** once people have joined.
5. Each question: players tap an answer on their phone — they can tap a different option to change their mind anytime before it locks. It locks and auto-reveals the instant either the 15-second timer runs out or everyone's answered (whichever comes first); anyone who didn't answer scores 0 for that question. It then auto-advances after 5 seconds (or immediately if the host taps **Next question now**).
6. After the last question, the final scoreboard shows, and each player also gets a recap of every question with their answer vs. the correct one. The host can also tap **End game** at any point to end it early for everyone.

## How a Bluff It game works

1. Host taps **Host a game** → **Bluff It**, picks a theme, room code, and number of rounds, then taps **Create room**.
2. Players join the same way as Trivia (room code + name). Bluff It needs at least 2 players to start.
3. Each round: the host screen shows a fact with a blank (e.g. "Octopuses have ___ hearts."). Players have 45 seconds to type a believable fake answer on their phone — they can change it right up until the round locks.
4. Once everyone's submitted (or time's up), the real answer and every distinct submitted bluff are shuffled together and shown as options. Players vote for which one they think is real — they can't vote for their own bluff, and can change their vote until the round locks (20 seconds, or once everyone's voted).
5. Reveal: the true answer is highlighted along with vote counts and who wrote each bluff. Voting for the truth earns 500 points; each vote your bluff fooled earns you 250 points.
6. After the last round, final scores show. The host can tap **End game** at any point to end it early.

## Importing your own questions

In Host setup, switch **Question source** to **My own questions** and paste rows in this shape, one question per line:

```
Question, Option A, Option B, Option C, Option D, Correct letter (A-D)
```

Easiest way: type them into a spreadsheet (Question / A / B / C / D / Correct columns) and copy-paste the cells straight into the box — spreadsheet copies paste as tab-separated, which is handled automatically. Typing by hand works too with commas, just avoid commas inside the question text itself. Bad rows are flagged with a line number before you can create the room.

## Updating an existing Supabase project

`supabase/schema.sql` picked up a `game_type` and `bluff_options` column on `rooms`, two new tables (`bluffs`, `votes`) for the Bluff It game, and a few RLS policies along the way. It's safe to re-run the whole file any time — re-open the SQL editor for your project and paste it in again; it only creates what's missing and drops/recreates policies so changes take effect.

## Known weekend-build limitations (worth knowing, not blocking)

- No auth — the room code is the only "security". Fine for friends in a room, not for a public untrusted app.
- The full question set (including correct answers) is stored on the room row players can technically read via the Supabase client — fine for a casual game, not tamper-proof against a determined player poking devtools.
- Difficulty tags aren't hand-graded — each category's question order is split into rough thirds (easy/medium/hard) rather than judged question-by-question, so treat it as a rough dial, not a precise rating.

## Next games to add (per our plan)

Who's Most Likely To, Drawing Telephone, Quiplash-style prompts — all can reuse the same room/player plumbing here, just with a different `game` shape per room and a different question component (Bluff It, above, is the first example of this pattern in action).
