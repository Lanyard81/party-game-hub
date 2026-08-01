# Handoff — Party Game Night Hub

**Date:** 2026-08-01
**Repo:** `Lanyard81/party-game-hub` (GitHub Pages, deploys from `main` via Actions)
**Live URL:** `https://Lanyard81.github.io/party-game-hub/`
**Working tree at handoff:** clean, `main` up to date with `origin/main`, last commit `0aadc5f`

This document is a snapshot for whoever (human or AI) picks this project up next. It covers what exists, what changed in the most recent working session, what's unverified, what was tried and abandoned, and what to do next.

---

## 1. What this project is

A phone-controller party game hub. One person hosts on a shared screen (laptop/TV); friends join from their own phones using a 4-letter room code. Built as a weekend project on React + Vite + Supabase (Realtime Postgres), deployed as a static site on GitHub Pages.

Two games exist today:
- **Trivia** — multiple choice, categories/packs, timed rounds, scoring with speed + streak bonuses.
- **Bluff It** — a Fibbage-style bluffing game (submit a fake answer, vote on which is real).

Plus a **Solo mode** (local single-player, no room/Supabase needed) for Trivia.

---

## 2. Architecture at a glance

- **Frontend:** React 18 + Vite 5, no router — `App.jsx` is a hand-rolled screen-state switch (`home | chooseGame | host | bluffHost | join | solo`).
- **Backend:** Supabase Postgres + Realtime. No custom server. `src/supabaseClient.js` reads `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from `.env`.
- **Realtime sync pattern:** `src/hooks/useRoom.js` is the single hook every screen uses. It fetches + subscribes to `rooms`, `players`, `answers`, `bluffs`, `votes` (all filtered by `room_code`), plus an ephemeral Realtime **broadcast** channel for emoji reactions (not persisted to a table). Every screen that needs live room state calls `useRoom(roomCode)` — note this means multiple components on the same page can each open their own realtime subscription to the same room (e.g. `Play.jsx` and the `BluffPlay` it renders both call `useRoom` independently). This is intentional-but-wasteful; see §6.
- **Schema:** `supabase/schema.sql` is designed to be **safely re-runnable** — table/column creation is guarded (`if not exists`), RLS policies are dropped and recreated, and the realtime-publication `ALTER PUBLICATION ... ADD TABLE` statements are wrapped in existence checks (this was a real bug fixed this session — see §5).
- **Styling:** Custom CSS ("neumorphism" soft-UI look), no framework. Theme system is CSS custom properties (`src/styles/themes.css`) swapped via a `data-theme` attribute on `<html>`, set from `App.jsx` and persisted to `localStorage`.
- **No auth.** The room code is the only access control. This is a known, accepted limitation for a casual friends app (documented in the README).

### Key files
| File | Purpose |
|---|---|
| `src/App.jsx` | Top-level screen switch, theme persistence, `?code=` URL param handling |
| `src/hooks/useRoom.js` | All Supabase reads/writes/subscriptions + scoring functions for both games |
| `src/hooks/useQuestionSetup.js` | All Trivia question-selection state/logic, shared by Host and Solo setup screens |
| `src/data/triviaQuestions.js` | The entire trivia question bank + category registry + game-builder functions |
| `src/data/bluffQuestions.js` | Bluff It's fact bank |
| `src/pages/Host.jsx` | Trivia host (setup + live moderation + optional host-as-player) |
| `src/pages/BluffHost.jsx` | Bluff It host |
| `src/pages/Play.jsx` | Player join flow; delegates to `BluffPlay.jsx` if the joined room's `game_type` is `"bluff"` |
| `src/pages/Solo.jsx` | Local single-player Trivia (no Supabase) |
| `src/components/QuestionSetupFields.jsx` | Shared category-picker UI (random / pick / per-round) used by Host and Solo |
| `src/utils/sound.js` | Synthesized Web Audio sound effects (no audio files) |
| `src/utils/hostSession.js` | `localStorage`-backed "resume hosting after refresh" state |

---

## 3. What's been completed (most recent session, chronological)

This was one long continuous session. In order:

1. **Mobile/PWA polish** — Fixed the Dynamic Island/notch layout issue (added `env(safe-area-inset-*)` padding to the app shell and every fixed-position element: end-game button, scoreboard tab/drawer, reaction toasts). Added proper "Add to Home Screen" meta tags + `manifest.webmanifest`. Generated a new app icon (purple gradient badge with a "?" and confetti — source SVG at `assets/icon-source.svg`, rasterized to `public/icons/*.png` via a local `sharp` script, not a project dependency).
2. **Trivia category redesign** — Replaced the old "pick one locked theme pack" model with a flat pool of every category across every pack, selectable three ways: **Random mix**, **Pick categories** (checkboxes), **One per round** (explicit per-round assignment). This lives in `useQuestionSetup.js` + `QuestionSetupFields.jsx`, shared by Host and Solo.
3. **New trivia content** — Added Pop (150 Q), Taylor Swift (100 Q), Kylie Minogue (150 Q, under the Australian pack), RuPaul's Drag Race (150 Q, under a new "Pop & Taylor Swift" pack). Bank is now **26 categories / 1,650 questions** total across 4 packs (Australian, World/General, Extra Topics, Pop & Taylor Swift).
4. **Question shuffling default flipped to ON** — Bug reported by user: replaying the same category served identical questions in the same order every time, because "shuffle questions" defaulted to unchecked. Now defaults to checked; still toggleable off for hosts who want a fixed/repeatable order.
5. **Bluff It — the second game** — Full Fibbage-style bluffing game built from scratch: prompt phase (submit fake answer, 45s) → voting phase (vote on shuffled real+fake answers, 20s, can't vote your own) → reveal (500 pts for finding truth, 250 pts per vote your bluff fooled) → next round. Reuses the existing room/player/lobby/kick/QR/reactions/reconnect plumbing rather than duplicating it. New `ChooseGame.jsx` screen lets the host pick Trivia vs Bluff It. 102 built-in prompts in `src/data/bluffQuestions.js`.
6. **4 more colour themes** — Sunset, Forest, Ocean, Neon Night, on top of the original 4 (Playful, Sleek, Pop, Smart). 8 total.
7. **Host-can-play-too (Trivia only, Read-it-yourself mode)** — Host setup gets an "I want to play too" checkbox + name field. If enabled, the host joins their own room as a real player at creation time and gets a compact "Your answer" panel on the host screen itself, using the exact same scoring/answer machinery as any other player.

Earlier in the project's life (prior sessions, for context — not this session's work): initial 300-question Australian bank, World/General pack, Extra Topics pack (Music/Tech/Literature/Animals), custom CSV question import, Solo mode, Party mode, reconnect/kick/reactions/streaks/QR/sounds/difficulty filter, and the original 4 themes. Full detail is in the git log (`git log --oneline`) and README.

---

## 4. Outstanding / needs verification

These are real gaps, not just paranoia — flagging them explicitly so nobody assumes they're done:

1. **Bluff It has never been played through live with real Supabase network traffic.** The scoring/dedup algorithm was verified correct via a standalone Node script (copy of the pure logic, fed synthetic votes/bluffs), and every screen was visually confirmed to render correctly in-browser — but the actual realtime multiplayer loop (two+ real devices, real Supabase round-trips, the prompt→voting→reveal→next-round state machine under real network timing) has **not** been exercised end-to-end. This is the single highest-value thing to test next.
2. **User reported "the new themes don't appear" on their iPhone.** Diagnosed as a client-side cache issue (confirmed the deployed GitHub Pages bundle *does* contain all 8 themes by inspecting the shipped CSS directly) — likely stale Safari/home-screen-PWA cache, not a code bug. Gave the user steps to clear it (delete home-screen icon → clear Safari site data for the domain → reload → confirm → re-add to home screen). **Not yet confirmed fixed by the user** — worth checking in on this.
3. **Every Supabase schema change from this session needs to be applied to the user's live project.** `supabase/schema.sql` now includes: `game_type` + `bluff_options` columns on `rooms`, two new tables (`bluffs`, `votes`) with RLS + realtime, and (from an earlier session) `streak` on `players` plus delete/update policies. The file is safe to re-run wholesale, but **it's unclear whether the user has actually re-run it since the Bluff It changes landed** — if not, Bluff It will fail at runtime (missing tables) even though the frontend deploys fine.
4. **Host-can-play-too has a couple of known minor UX rough edges, not fixed (low priority, by design deferral):**
   - The host's own player row can be kicked via the same ✕ button as any other player (no special-casing to prevent self-kick).
   - On the lobby screen, "Start game" enables as soon as `players.length > 0` — if the host has joined themselves as a player, the button can read "Start game (1 joined)" before any real friends have joined, which could mislead a host who forgot they'd ticked "I want to play too". Not fixed; documented here so it doesn't come as a surprise.
5. **`npm audit` reports 2 vulnerabilities (1 moderate, 1 high)** in dev dependencies, surfaced incidentally during `npm install` calls this session. Never investigated — worth a `npm audit` pass at some point, low urgency since these are dev-time-only packages for a static site with no server-side attack surface.
6. **Bundle size warning on every build**: the main JS chunk is ~660KB (200KB gzipped), past Vite's 500KB warning threshold — almost entirely the trivia+bluff question content (1,650+ questions of text). Not a functional problem (users don't seem to have noticed load times as an issue), but if it ever needs addressing, code-splitting the question banks behind dynamic `import()` per-pack would be the fix (not attempted this session).

---

## 5. Failed approaches / things that turned out to be non-issues

Worth knowing so nobody re-treads this ground:

- **Realtime publication statements weren't idempotent.** Original `schema.sql` had bare `alter publication supabase_realtime add table X` statements, which **error if the table is already a publication member** — meaning the file's own claim of being "safe to re-run" was false for anyone who'd already run it once. Fixed by wrapping each in a `do $$ ... if not exists (select from pg_publication_tables) ... $$` guard. If you ever add another realtime table, follow that same pattern, not the bare `ALTER PUBLICATION` form.
- **Chased a phantom CSS bug that turned out to be a browser-tool artifact, not app code.** While spot-checking the new colour themes, `document.body`'s computed `background-color` appeared stuck on the old theme's colour no matter what `data-theme` was set to — even after a hard reload. Investigated at length (checked for conflicting CSS rules via `document.styleSheets`, tested a freshly-created `<div>` with the same `background: var(--bg)` rule, which resolved *correctly* per-theme). Conclusion: the automated browser pane used for testing in this environment explicitly reported "not compositing frames" (confirmed by a failed screenshot call and a `requestAnimationFrame` that never fired), and Chromium is known to defer certain style/paint work for backgrounded/non-visible tabs — `document.body`'s canvas-background-propagation special case seems to be one of the things that gets stuck stale in that state. The CSS itself is correct (proven by the isolated `<div>` test); this was a tooling limitation, not a real bug. **If a future session sees similarly "stuck" computed styles in this same browser tool, don't assume it's an app bug — verify with an isolated test element first.**
- **The dev server (`npm run dev` via the preview tool) repeatedly did silent full-page reloads mid-testing throughout the entire session** (Vite HMR "server connection lost, polling for restart" messages), resetting in-progress UI state (e.g. dropdown selections, screen navigation) without any actual code change or command from either side. This happened often enough that several verification steps had to be redone after landing back on the Home screen unexpectedly. Root cause not investigated (likely something about this sandboxed environment's dev-server process management, not the app). **If testing in this environment again, re-check `read_page` output for a plausible screen state before trusting it** — it can reflect a page that silently reloaded a moment earlier.
- **Manually manipulating a React-controlled `<input>`'s DOM `checked` property via the native property setter, then dispatching synthetic events, desynced it from React's internal state.** Trying to shortcut testing a checkbox via raw JS (`Object.getOwnPropertyDescriptor(...).set.call(...)` + manual event dispatch) put the DOM `checked` value out of sync with the `hostPlaying` React state, so the conditionally-rendered name field never appeared even though the checkbox visually looked checked. Switched to the plain `.click()` method (or, more reliably, the browser tool's own `computer` click action, which simulates a real trusted user gesture) and it worked immediately. **Don't hand-roll React input state via raw property setters in this codebase's controlled inputs — use real click/change simulation.**

---

## 6. Architectural notes / things to be aware of (not bugs, just context)

- **Difficulty tags are heuristic, not hand-graded.** Every category's question array is split into rough thirds (easy/medium/hard) by index position, not by anyone actually judging each question's difficulty. This is disclosed in the README. If "real" difficulty grading is ever wanted, it'd mean re-authoring the `difficulty` field per-question (the data structure already supports an explicit per-question override — `withHeuristicDifficultyList()` in `triviaQuestions.js` only fills in the heuristic guess when a question doesn't already have one set).
- **`useRoom` is called multiple times per page in some flows** (e.g. `Play.jsx` calls it, then conditionally renders `BluffPlay.jsx` which *also* calls it independently for the same `roomCode`). This means two separate realtime channel subscriptions to the same room from the same browser tab. It works, but it's not maximally efficient — a future refactor could lift `useRoom`'s result up and pass it down as props instead. Not worth doing unless it becomes an actual performance problem.
- **The room's full question set (including correct answers) is readable by any player who opens devtools**, since it's stored directly on the `rooms.game` jsonb column and RLS allows any client to `select` from `rooms`. This is a known, accepted, documented tradeoff for a casual friends game — not something to "fix" without a much bigger architecture change (e.g. a server-side function to redact answers before sending to non-host clients), which wasn't in scope for this weekend project.
- **Host session / reconnect state lives in `localStorage`, not the database.** If a host switches devices mid-game, "Resume hosting" won't offer to reconnect them (their new device has no `localStorage` entry) — they'd need the room code and there's currently no UI path to "claim" an existing room as host from a fresh device. Not a bug, just a scope boundary worth knowing.

---

## 7. Recommended next steps, roughly in priority order

1. **Do a real live playtest of Bluff It** with at least 2-3 real devices/phones, end to end, including the auto-advance timers and the "everyone's answered early" skip-ahead logic. This is the biggest unverified surface area.
2. **Confirm with the user** that (a) the new themes now show up after clearing their Safari cache, and (b) they've re-run `supabase/schema.sql` on their live Supabase project since the Bluff It schema changes landed (check for the `bluffs`/`votes` tables and `rooms.game_type` column existing).
3. If those check out, the app is in a genuinely solid, deployed, working state — good time to circle back to the README's **"Next games to add"** list (Who's Most Likely To, Drawing Telephone, Quiplash-style prompts) if the user wants to keep expanding, following the same pattern Bluff It established (new `game_type`, reuse `useRoom`, new Host/Play page pair, don't touch the existing games' code).
4. Low-priority cleanup whenever convenient: `npm audit fix` review, and deciding whether the bundle-size warning is worth addressing via code-splitting.

---

## 8. Quick reference

**Local dev:**
```bash
npm install
cp .env.example .env   # paste real Supabase URL + anon key
npm run dev
```

**Build/deploy:** Push to `main` → GitHub Actions builds and deploys to `gh-pages` automatically. No manual `npm run deploy` needed.

**Re-running the Supabase schema:** Paste the entire contents of `supabase/schema.sql` into the Supabase SQL editor any time — it's designed to be safely re-run repeatedly.

**Full feature list, setup instructions, and how each game works:** see `README.md` — it's kept up to date and is more detailed than this document on day-to-day usage; this document is specifically about *session state and handoff*, not user-facing docs.
