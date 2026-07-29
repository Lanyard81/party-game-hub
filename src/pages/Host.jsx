import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { useRoom, createRoomRow, updateRoom, awardScores, removePlayer, getResumableRoom } from "../hooks/useRoom";
import { generateRoomCode, generateHostSecret, ALPHABET } from "../utils/roomCode";
import { buildTriviaGame, buildCustomGame, TRIVIA_THEMES, getTheme } from "../data/triviaQuestions";
import { parseCustomQuestions } from "../utils/csvQuestions";
import { saveHostSession, clearHostSession } from "../utils/hostSession";
import { playTick, playDrumroll } from "../utils/sound";
import ThemeSelector from "../components/ThemeSelector";
import Scoreboard from "../components/Scoreboard";
import ScoreboardDrawer from "../components/ScoreboardDrawer";
import QuestionCard from "../components/QuestionCard";
import ReactionToasts from "../components/ReactionToasts";

const QUESTION_SECONDS = 15;
const REVEAL_SECONDS = 5;
const CODE_LENGTH = 4;
const CODE_REGEX = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);
const DIFFICULTIES = [
  { id: "any", label: "Any" },
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

function sanitiseCodeInput(value) {
  return value
    .toUpperCase()
    .split("")
    .filter((ch) => ALPHABET.includes(ch))
    .slice(0, CODE_LENGTH)
    .join("");
}

export default function Host({ theme, setTheme, onExit, resumeCode }) {
  const [stage, setStage] = useState(resumeCode ? "resuming" : "setup"); // setup | resuming | live
  const [roomCode, setRoomCode] = useState(resumeCode || null);
  const [desiredCode, setDesiredCode] = useState(() => generateRoomCode(CODE_LENGTH));
  const [codeError, setCodeError] = useState(null);
  const [randomise, setRandomise] = useState(false);
  const [numRounds, setNumRounds] = useState(3);
  const [questionsPerRound, setQuestionsPerRound] = useState(10);
  const [questionSource, setQuestionSource] = useState("bank"); // bank | custom
  const [triviaTheme, setTriviaTheme] = useState(TRIVIA_THEMES[0].id);
  const [difficulty, setDifficulty] = useState("any");
  const [gameMode, setGameMode] = useState("read"); // read | party
  const [customCsv, setCustomCsv] = useState("");
  const [hostSecret] = useState(generateHostSecret());
  const [creating, setCreating] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [revealTimeLeft, setRevealTimeLeft] = useState(REVEAL_SECONDS);
  const [lastGains, setLastGains] = useState({});
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const revealTriggeredRef = useRef(false);
  const advancingRef = useRef(false);
  const lastTickRef = useRef(null);

  const { room, players, answers, reactions } = useRoom(roomCode);

  const { questions: customQuestions, errors: customErrors } = useMemo(
    () => parseCustomQuestions(customCsv),
    [customCsv]
  );

  const activeTheme = useMemo(() => getTheme(triviaTheme), [triviaTheme]);
  const maxRoundsForTheme = activeTheme.categories.length;
  const maxQuestionsForTheme = activeTheme.questionsPerCategory;

  // Clamp rounds/questions-per-round down if they exceed what the newly
  // selected theme can supply.
  useEffect(() => {
    setNumRounds((r) => Math.min(r, maxRoundsForTheme));
    setQuestionsPerRound((q) => Math.min(q, maxQuestionsForTheme));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triviaTheme]);

  // If we arrived with a resumeCode (from the "Resume hosting" button on
  // Home), confirm the room's still alive, then drop straight into it.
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
    if (questionSource === "custom" && (customQuestions.length === 0 || customErrors.length > 0)) {
      setCodeError(null);
      alert("Fix the issues in your pasted questions before creating the room.");
      return;
    }
    setCodeError(null);
    setCreating(true);
    const game =
      questionSource === "custom"
        ? buildCustomGame(customQuestions, randomise, questionsPerRound)
        : buildTriviaGame(triviaTheme, randomise, numRounds, questionsPerRound, difficulty);
    try {
      await createRoomRow({
        code,
        hostSecret,
        settings: { theme, randomise, numRounds, questionsPerRound, questionSource, triviaTheme, difficulty, gameMode },
        game,
      });
      saveHostSession(code);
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

  // Generate a QR code for the join URL once we have a room code, so players
  // can scan instead of typing the code.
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

  const currentQuestion = useMemo(() => {
    if (!room?.game) return null;
    const round = room.game[room.current_round];
    if (!round) return null;
    return round.questions[room.current_question];
  }, [room]);

  // Reset the reveal/advance guards whenever a new question starts.
  useEffect(() => {
    revealTriggeredRef.current = false;
    advancingRef.current = false;
    lastTickRef.current = null;
  }, [room?.current_round, room?.current_question]);

  const startGame = async () => {
    await updateRoom(roomCode, {
      status: "playing",
      current_round: 0,
      current_question: 0,
      question_started_at: new Date().toISOString(),
      revealed: false,
    });
  };

  const revealAnswer = async () => {
    if (!room || !currentQuestion || room.status !== "playing" || revealTriggeredRef.current) return;
    revealTriggeredRef.current = true;
    playDrumroll();
    const gains = await awardScores({
      roomCode,
      roundIndex: room.current_round,
      questionIndex: room.current_question,
      correctIndex: currentQuestion.correctIndex,
      players,
      answers,
      questionStartedAt: room.question_started_at,
    });
    const gainsMap = {};
    gains.forEach((g) => (gainsMap[g.id] = g.gained));
    setLastGains(gainsMap);
    await updateRoom(roomCode, { revealed: true, status: "reveal" });
  };

  // Auto-reveal once the answer timer runs out — players who haven't
  // submitted by then simply have no answer row, so they score 0.
  useEffect(() => {
    if (!room || room.status !== "playing" || !room.question_started_at) return;
    const tick = () => {
      const elapsed = (Date.now() - new Date(room.question_started_at).getTime()) / 1000;
      const remaining = Math.max(0, Math.round(QUESTION_SECONDS - elapsed));
      setTimeLeft(remaining);
      if (remaining !== lastTickRef.current) {
        lastTickRef.current = remaining;
        if (remaining > 0 && remaining <= 5) playTick();
      }
      if (remaining <= 0) revealAnswer();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.question_started_at, room?.status]);

  const nextQuestion = async () => {
    if (!room || room.status !== "reveal" || advancingRef.current) return;
    advancingRef.current = true;
    const round = room.game[room.current_round];
    const isLastInRound = room.current_question + 1 >= round.questions.length;
    const isLastRound = room.current_round + 1 >= room.game.length;

    setLastGains({});

    if (isLastInRound && isLastRound) {
      await updateRoom(roomCode, { status: "finished" });
      clearHostSession();
      return;
    }

    const nextRound = isLastInRound ? room.current_round + 1 : room.current_round;
    const nextQ = isLastInRound ? 0 : room.current_question + 1;

    await updateRoom(roomCode, {
      current_round: nextRound,
      current_question: nextQ,
      question_started_at: new Date().toISOString(),
      status: "playing",
      revealed: false,
    });
  };

  // Auto-advance a few seconds after the reveal, so the host doesn't have
  // to tap "Next question" every time — still overridable by the button.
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
      if (remaining <= 0) nextQuestion();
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

  const answeredCount = useMemo(() => {
    if (!room) return 0;
    return answers.filter(
      (a) => a.round_index === room.current_round && a.question_index === room.current_question
    ).length;
  }, [answers, room]);

  // Skip the wait once every joined player has answered — works the same
  // in both Read and Party mode, since it's just watching the answers table.
  useEffect(() => {
    if (!room || room.status !== "playing" || players.length === 0) return;
    if (answeredCount >= players.length) revealAnswer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answeredCount, players.length, room?.status]);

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
          <h1 style={{ margin: "8px 0 20px" }}>Set up Trivia</h1>

          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Theme
          </p>
          <ThemeSelector value={theme} onChange={setTheme} />

          <p className="text-secondary" style={{ margin: "20px 0 8px" }}>
            Question source
          </p>
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            <button
              type="button"
              className={`neu-button ${questionSource === "bank" ? "neu-button-accent" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setQuestionSource("bank")}
            >
              Trivia bank
            </button>
            <button
              type="button"
              className={`neu-button ${questionSource === "custom" ? "neu-button-accent" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setQuestionSource("custom")}
            >
              My own questions
            </button>
          </div>

          {questionSource === "bank" ? (
            <>
              <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
                {TRIVIA_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`neu-button ${triviaTheme === t.id ? "neu-button-accent" : ""}`}
                    style={{ flex: 1 }}
                    onClick={() => setTriviaTheme(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="neu-card-inset" style={{ marginBottom: 20 }}>
                <p style={{ margin: 0 }}>
                  {activeTheme.label} trivia bank — {activeTheme.categories.length} categories,{" "}
                  {activeTheme.questionsPerCategory} questions each.
                </p>
              </div>

              <p className="text-secondary" style={{ marginBottom: 8 }}>
                Difficulty
              </p>
              <div style={{ display: "flex", gap: 8, marginBottom: 20 }}>
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={`neu-button ${difficulty === d.id ? "neu-button-accent" : ""}`}
                    style={{ flex: 1, padding: "10px 8px" }}
                    onClick={() => setDifficulty(d.id)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div style={{ marginBottom: 20 }}>
              <p className="text-secondary" style={{ margin: "0 0 8px", fontSize: 13 }}>
                One question per line — copy straight from a spreadsheet with columns: Question,
                Option A, Option B, Option C, Option D, Correct (A–D). Typing by hand? Comma-separate
                the same 6 fields (avoid commas inside the question text).
              </p>
              <textarea
                className="neu-input"
                style={{ minHeight: 140, fontFamily: "monospace", fontSize: 13, resize: "vertical" }}
                placeholder={"What is the capital of Australia?,Sydney,Melbourne,Canberra,Brisbane,C"}
                value={customCsv}
                onChange={(e) => setCustomCsv(e.target.value)}
              />
              <p className="text-secondary" style={{ marginTop: 8, marginBottom: 0, fontSize: 13 }}>
                {customQuestions.length > 0 &&
                  customErrors.length === 0 &&
                  `✓ ${customQuestions.length} question${customQuestions.length === 1 ? "" : "s"} ready.`}
              </p>
              {customErrors.length > 0 && (
                <ul style={{ color: "var(--danger)", fontSize: 13, marginTop: 8, paddingLeft: 18 }}>
                  {customErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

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
          {codeError && (
            <p style={{ color: "var(--danger)", marginTop: 0, marginBottom: 20 }}>{codeError}</p>
          )}

          <div style={{ display: "flex", gap: 14, marginBottom: 20 }}>
            {questionSource === "bank" && (
              <label style={{ flex: 1 }}>
                <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
                  Rounds
                </span>
                <select
                  className="neu-input"
                  value={numRounds}
                  onChange={(e) => setNumRounds(Number(e.target.value))}
                >
                  {Array.from({ length: Math.min(10, maxRoundsForTheme) }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label style={{ flex: 1 }}>
              <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
                Questions / round
              </span>
              <select
                className="neu-input"
                value={questionsPerRound}
                onChange={(e) => setQuestionsPerRound(Number(e.target.value))}
              >
                {Array.from(
                  { length: Math.min(20, questionSource === "bank" ? maxQuestionsForTheme : 20) },
                  (_, i) => i + 1
                ).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-secondary" style={{ marginTop: -12, marginBottom: 20 }}>
            {questionSource === "bank"
              ? `${numRounds} round${numRounds === 1 ? "" : "s"} of ${questionsPerRound} question${questionsPerRound === 1 ? "" : "s"} — ${numRounds * questionsPerRound} questions total.`
              : customQuestions.length > 0
                ? `${Math.ceil(customQuestions.length / questionsPerRound)} round${Math.ceil(customQuestions.length / questionsPerRound) === 1 ? "" : "s"} of up to ${questionsPerRound} questions — ${customQuestions.length} questions total.`
                : "Paste your questions above to see round breakdown."}
          </p>

          <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <input
              type="checkbox"
              checked={randomise}
              onChange={(e) => setRandomise(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Randomise categories &amp; question order
          </label>

          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Game mode
          </p>
          <div style={{ display: "flex", gap: 10, marginBottom: 8 }}>
            <button
              type="button"
              className={`neu-button ${gameMode === "read" ? "neu-button-accent" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setGameMode("read")}
            >
              Read it yourself
            </button>
            <button
              type="button"
              className={`neu-button ${gameMode === "party" ? "neu-button-accent" : ""}`}
              style={{ flex: 1 }}
              onClick={() => setGameMode("party")}
            >
              Party mode
            </button>
          </div>
          <p className="text-secondary" style={{ marginTop: 0, marginBottom: 24, fontSize: 13 }}>
            {gameMode === "party"
              ? "Players just see A/B/C/D buttons — you read the question and choices aloud from this screen."
              : "Players see the full question and answer text on their own phone."}
          </p>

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
        <button className="neu-button neu-button-accent" onClick={startGame} disabled={players.length === 0}>
          {players.length === 0 ? "Waiting for players…" : `Start game (${players.length} joined)`}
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

  // playing / reveal
  return (
    <div className="app-shell">
      <button className="end-game-tab" onClick={handleEndGame}>
        End game
      </button>
      <div className="neu-badge">
        {answeredCount}/{players.length} answered
      </div>
      {currentQuestion && (
        <>
          {room.status === "playing" && (
            <div className="container-narrow">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(timeLeft / QUESTION_SECONDS) * 100}%` }} />
              </div>
            </div>
          )}
          <QuestionCard
            question={currentQuestion}
            category={room.game[room.current_round].category}
            round={room.current_round}
            roundTotal={room.game.length}
            questionNumber={room.current_question}
            questionTotal={room.game[room.current_round].questions.length}
            revealed={room.revealed}
            disabled
          />
        </>
      )}
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {room.status === "playing" && (
          <button className="neu-button neu-button-accent" onClick={revealAnswer}>
            Reveal answer now
          </button>
        )}
        {room.status === "reveal" && (
          <>
            <button className="neu-button neu-button-accent" onClick={nextQuestion}>
              Next question now
            </button>
            <span className="text-secondary">Auto-advancing in {revealTimeLeft}s…</span>
          </>
        )}
      </div>
      <ScoreboardDrawer players={players} highlightGains={lastGains} />
      <ReactionToasts reactions={reactions} />
    </div>
  );
}
