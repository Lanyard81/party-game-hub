import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  useRoom,
  createRoomRow,
  updateRoom,
  removePlayer,
  getResumableRoom,
  buildBluffOptions,
  awardBluffScores,
} from "../hooks/useRoom";
import { generateRoomCode, generateHostSecret, ALPHABET } from "../utils/roomCode";
import { BLUFF_QUESTIONS } from "../data/bluffQuestions";
import { saveHostSession, clearHostSession } from "../utils/hostSession";
import { playTick, playDrumroll } from "../utils/sound";
import ThemeSelector from "../components/ThemeSelector";
import Scoreboard from "../components/Scoreboard";
import ScoreboardDrawer from "../components/ScoreboardDrawer";
import ReactionToasts from "../components/ReactionToasts";

const PROMPT_SECONDS = 45;
const VOTE_SECONDS = 20;
const REVEAL_SECONDS = 7;
const CODE_LENGTH = 4;
const CODE_REGEX = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);
const MAX_ROUNDS_UI = Math.min(10, BLUFF_QUESTIONS.length);

function sanitiseCodeInput(value) {
  return value
    .toUpperCase()
    .split("")
    .filter((ch) => ALPHABET.includes(ch))
    .slice(0, CODE_LENGTH)
    .join("");
}

function getShuffled(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function BluffHost({ theme, setTheme, onExit, resumeCode }) {
  const [stage, setStage] = useState(resumeCode ? "resuming" : "setup"); // setup | resuming | live
  const [roomCode, setRoomCode] = useState(resumeCode || null);
  const [desiredCode, setDesiredCode] = useState(() => generateRoomCode(CODE_LENGTH));
  const [codeError, setCodeError] = useState(null);
  const [numRounds, setNumRounds] = useState(Math.min(5, MAX_ROUNDS_UI));
  const [hostSecret] = useState(generateHostSecret());
  const [creating, setCreating] = useState(false);
  const [timeLeft, setTimeLeft] = useState(PROMPT_SECONDS);
  const [revealTimeLeft, setRevealTimeLeft] = useState(REVEAL_SECONDS);
  const [lastGains, setLastGains] = useState({});
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const advancingRef = useRef(false); // guards prompt -> voting
  const revealTriggeredRef = useRef(false); // guards voting -> reveal
  const nextRoundRef = useRef(false); // guards reveal -> next round
  const lastTickRef = useRef(null);

  const { room, players, bluffs, votes, reactions } = useRoom(roomCode);

  useEffect(() => {
    if (!resumeCode) return;
    let cancelled = false;
    getResumableRoom(resumeCode).then((found) => {
      if (cancelled) return;
      if (found) {
        setStage("live");
      } else {
        clearHostSession();
        setRoomCode(null);
        setStage("setup");
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeCode]);

  const handleCreate = async () => {
    const code = desiredCode;
    if (!CODE_REGEX.test(code)) {
      setCodeError(`Room code must be exactly ${CODE_LENGTH} letters (A-Z, no I or O).`);
      return;
    }
    setCodeError(null);
    setCreating(true);
    const game = getShuffled(BLUFF_QUESTIONS).slice(0, numRounds);
    try {
      await createRoomRow({
        code,
        hostSecret,
        settings: { theme, numRounds },
        game,
        gameType: "bluff",
      });
      saveHostSession(code, "bluff");
      setRoomCode(code);
      setStage("live");
    } catch (e) {
      if (e.code === "23505" || /duplicate key/i.test(e.message || "")) {
        setCodeError("That code is already in use by another live room — try a different one.");
      } else {
        alert(`Couldn't create room: ${e.message}`);
      }
    } finally {
      setCreating(false);
    }
  };

  useEffect(() => {
    if (!roomCode) {
      setQrDataUrl(null);
      return;
    }
    const url = `${window.location.origin}${window.location.pathname}?code=${roomCode}`;
    QRCode.toDataURL(url, { width: 220, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(null));
  }, [roomCode]);

  const currentPrompt = useMemo(() => {
    if (!room?.game) return null;
    return room.game[room.current_round] || null;
  }, [room]);

  useEffect(() => {
    advancingRef.current = false;
    revealTriggeredRef.current = false;
    nextRoundRef.current = false;
    lastTickRef.current = null;
  }, [room?.current_round]);

  const startGame = async () => {
    await updateRoom(roomCode, {
      status: "prompt",
      current_round: 0,
      question_started_at: new Date().toISOString(),
      revealed: false,
      bluff_options: null,
    });
  };

  const bluffCount = useMemo(() => {
    if (!room) return 0;
    return bluffs.filter((b) => b.round_index === room.current_round).length;
  }, [bluffs, room]);

  const voteCount = useMemo(() => {
    if (!room) return 0;
    return votes.filter((v) => v.round_index === room.current_round).length;
  }, [votes, room]);

  // prompt -> voting: build the shuffled option list from the real answer +
  // whatever bluffs came in, then lock the round.
  const moveToVoting = async () => {
    if (!room || room.status !== "prompt" || !currentPrompt || advancingRef.current) return;
    advancingRef.current = true;
    playDrumroll();
    const roundBluffs = bluffs.filter((b) => b.round_index === room.current_round);
    const options = buildBluffOptions(currentPrompt.answer, roundBluffs);
    await updateRoom(roomCode, {
      bluff_options: options,
      status: "voting",
      question_started_at: new Date().toISOString(),
    });
  };

  // Auto-advance to voting once time's up or everyone's submitted a bluff.
  useEffect(() => {
    if (!room || room.status !== "prompt" || !room.question_started_at) return;
    const tick = () => {
      const elapsed = (Date.now() - new Date(room.question_started_at).getTime()) / 1000;
      const remaining = Math.max(0, Math.round(PROMPT_SECONDS - elapsed));
      setTimeLeft(remaining);
      if (remaining !== lastTickRef.current) {
        lastTickRef.current = remaining;
        if (remaining > 0 && remaining <= 5) playTick();
      }
      if (remaining <= 0) moveToVoting();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.question_started_at, room?.status]);

  useEffect(() => {
    if (!room || room.status !== "prompt" || players.length === 0) return;
    if (bluffCount >= players.length) moveToVoting();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bluffCount, players.length, room?.status]);

  // voting -> reveal: score the round.
  const revealRound = async () => {
    if (!room || room.status !== "voting" || !room.bluff_options || revealTriggeredRef.current) return;
    revealTriggeredRef.current = true;
    playDrumroll();
    const gains = await awardBluffScores({
      roundIndex: room.current_round,
      players,
      votes,
      bluffOptions: room.bluff_options,
    });
    const gainsMap = {};
    gains.forEach((g) => (gainsMap[g.id] = g.gained));
    setLastGains(gainsMap);
    await updateRoom(roomCode, { revealed: true, status: "reveal" });
  };

  useEffect(() => {
    if (!room || room.status !== "voting" || !room.question_started_at) return;
    const tick = () => {
      const elapsed = (Date.now() - new Date(room.question_started_at).getTime()) / 1000;
      const remaining = Math.max(0, Math.round(VOTE_SECONDS - elapsed));
      setTimeLeft(remaining);
      if (remaining !== lastTickRef.current) {
        lastTickRef.current = remaining;
        if (remaining > 0 && remaining <= 5) playTick();
      }
      if (remaining <= 0) revealRound();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.question_started_at, room?.status]);

  useEffect(() => {
    if (!room || room.status !== "voting" || players.length === 0) return;
    // Nobody can vote for their own bluff, but everyone can vote — so the
    // "everyone's in" threshold is still the full player count.
    if (voteCount >= players.length) revealRound();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voteCount, players.length, room?.status]);

  // reveal -> next round / finished.
  const nextRound = async () => {
    if (!room || room.status !== "reveal" || nextRoundRef.current) return;
    nextRoundRef.current = true;
    setLastGains({});
    const isLastRound = room.current_round + 1 >= room.game.length;
    if (isLastRound) {
      await updateRoom(roomCode, { status: "finished" });
      clearHostSession();
      return;
    }
    await updateRoom(roomCode, {
      current_round: room.current_round + 1,
      status: "prompt",
      question_started_at: new Date().toISOString(),
      revealed: false,
      bluff_options: null,
    });
  };

  useEffect(() => {
    if (!room || room.status !== "reveal") {
      setRevealTimeLeft(REVEAL_SECONDS);
      return;
    }
    const startedAt = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const remaining = Math.max(0, Math.ceil(REVEAL_SECONDS - elapsed));
      setRevealTimeLeft(remaining);
      if (remaining <= 0) nextRound();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.status]);

  const handleEndGame = async () => {
    if (!window.confirm("End the game for everyone? This can't be undone.")) return;
    await updateRoom(roomCode, { status: "finished" });
    clearHostSession();
  };

  const handleDone = () => {
    clearHostSession();
    onExit();
  };

  const handleKick = async (playerId, name) => {
    if (!window.confirm(`Remove ${name} from the game?`)) return;
    try {
      await removePlayer(playerId);
    } catch (e) {
      alert(`Couldn't remove player: ${e.message}`);
    }
  };

  const voteTallies = useMemo(() => {
    if (!room?.bluff_options) return [];
    const roundVotes = votes.filter((v) => v.round_index === room.current_round);
    return room.bluff_options.map((opt, idx) => ({
      ...opt,
      votes: roundVotes.filter((v) => v.option_index === idx).length,
      authorName: opt.authorId ? players.find((p) => p.id === opt.authorId)?.name : null,
    }));
  }, [room, votes, players]);

  if (stage === "resuming") {
    return (
      <div className="app-shell">
        <p>Reconnecting to your game…</p>
      </div>
    );
  }

  if (stage === "setup") {
    return (
      <div className="app-shell">
        <div className="neu-card container-narrow">
          <div className="eyebrow">Host a game</div>
          <h1 style={{ margin: "8px 0 20px" }}>Set up Bluff It</h1>

          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Theme
          </p>
          <ThemeSelector value={theme} onChange={setTheme} />

          <div className="neu-card-inset" style={{ margin: "20px 0" }}>
            <p style={{ margin: 0 }}>
              Everyone bluffs a fake answer to a surprising true fact, then votes on which answer
              they think is real. Score points for finding the truth — and for fooling others.
            </p>
          </div>

          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Room code
          </p>
          <div style={{ display: "flex", gap: 10, marginBottom: codeError ? 8 : 20 }}>
            <input
              className="neu-input"
              style={{ textTransform: "uppercase", letterSpacing: "0.15em", fontWeight: 700, textAlign: "center" }}
              value={desiredCode}
              maxLength={CODE_LENGTH}
              onChange={(e) => {
                setCodeError(null);
                setDesiredCode(sanitiseCodeInput(e.target.value));
              }}
            />
            <button
              type="button"
              className="neu-button"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => {
                setCodeError(null);
                setDesiredCode(generateRoomCode(CODE_LENGTH));
              }}
            >
              🔀 New code
            </button>
          </div>
          {codeError && <p style={{ color: "var(--danger)", marginTop: 0, marginBottom: 20 }}>{codeError}</p>}

          <label style={{ display: "block", marginBottom: 24 }}>
            <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
              Rounds
            </span>
            <select className="neu-input" value={numRounds} onChange={(e) => setNumRounds(Number(e.target.value))}>
              {Array.from({ length: MAX_ROUNDS_UI }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>

          <button className="neu-button neu-button-accent" style={{ width: "100%" }} onClick={handleCreate} disabled={creating}>
            {creating ? "Creating room…" : "Create room"}
          </button>
          <button className="neu-button" style={{ width: "100%", marginTop: 12 }} onClick={onExit}>
            Back
          </button>
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="app-shell">
        <p>Loading room…</p>
      </div>
    );
  }

  if (room.status === "lobby") {
    return (
      <div className="app-shell">
        <button className="end-game-tab" onClick={handleEndGame}>
          End game
        </button>
        <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
          <div className="eyebrow">Room code</div>
          <div className="room-code">{roomCode}</div>
          <p className="text-secondary">Players open the app and enter this code to join.</p>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR code to join room ${roomCode}`}
              style={{ width: 160, height: 160, marginTop: 12, borderRadius: 12 }}
            />
          )}
        </div>
        <Scoreboard players={players} onKick={handleKick} />
        <button className="neu-button neu-button-accent" onClick={startGame} disabled={players.length < 2}>
          {players.length < 2 ? "Waiting for at least 2 players…" : `Start game (${players.length} joined)`}
        </button>
        <ReactionToasts reactions={reactions} />
      </div>
    );
  }

  if (room.status === "finished") {
    return (
      <div className="app-shell">
        <h1>Final scores</h1>
        <Scoreboard players={players} />
        <button className="neu-button neu-button-accent" onClick={handleDone}>
          Done
        </button>
      </div>
    );
  }

  // prompt / voting / reveal
  return (
    <div className="app-shell">
      <button className="end-game-tab" onClick={handleEndGame}>
        End game
      </button>
      <div className="eyebrow">
        Round {room.current_round + 1} of {room.game.length}
      </div>

      {room.status === "prompt" && currentPrompt && (
        <>
          <div className="neu-badge">
            {bluffCount}/{players.length} bluffs in
          </div>
          <div className="container-narrow">
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${(timeLeft / PROMPT_SECONDS) * 100}%` }} />
            </div>
          </div>
          <div className="neu-card container-narrow">
            <h2 style={{ fontSize: 22, marginBottom: 0 }}>{currentPrompt.prompt}</h2>
          </div>
          <p className="text-secondary">Players are writing their fake answers on their phones…</p>
        </>
      )}

      {room.status === "voting" && currentPrompt && (
        <>
          <div className="neu-badge">
            {voteCount}/{players.length} votes in
          </div>
          <div className="container-narrow">
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${(timeLeft / VOTE_SECONDS) * 100}%` }} />
            </div>
          </div>
          <div className="neu-card container-narrow">
            <h2 style={{ fontSize: 22, marginBottom: 16 }}>{currentPrompt.prompt}</h2>
            <div className="answer-grid">
              {(room.bluff_options || []).map((opt, i) => (
                <div key={i} className="neu-button answer-option" style={{ cursor: "default" }}>
                  {opt.text}
                </div>
              ))}
            </div>
          </div>
          <p className="text-secondary">Players are voting on their phones for which answer is true…</p>
        </>
      )}

      {room.status === "reveal" && currentPrompt && (
        <>
          <div className="neu-card container-narrow">
            <h2 style={{ fontSize: 22, marginBottom: 16 }}>{currentPrompt.prompt}</h2>
            <div className="answer-grid">
              {voteTallies.map((opt, i) => {
                let cls = "neu-button answer-option";
                if (opt.isTrue) cls += " is-correct";
                return (
                  <div key={i} className={cls} style={{ cursor: "default" }}>
                    {opt.text}
                    {opt.isTrue ? " ✅ (the truth!)" : opt.authorName ? ` — ${opt.authorName}'s bluff` : ""}
                    {" · "}
                    {opt.votes} vote{opt.votes === 1 ? "" : "s"}
                  </div>
                );
              })}
            </div>
          </div>
          <span className="text-secondary">Next round in {revealTimeLeft}s…</span>
        </>
      )}

      <ScoreboardDrawer players={players} highlightGains={lastGains} />
      <ReactionToasts reactions={reactions} />
    </div>
  );
}
