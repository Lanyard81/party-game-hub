import { useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  useRoom,
  createRoomRow,
  updateRoom,
  awardScores,
  removePlayer,
  getResumableRoom,
  joinRoomAsPlayer,
  submitAnswer,
} from "../hooks/useRoom";
import { generateRoomCode, generateHostSecret, ALPHABET } from "../utils/roomCode";
import { useQuestionSetup } from "../hooks/useQuestionSetup";
import { saveHostSession, getSavedHostSession, clearHostSession } from "../utils/hostSession";
import { playTick, playDrumroll, playCorrect, playWrong } from "../utils/sound";
import ThemeSelector from "../components/ThemeSelector";
import QuestionSetupFields from "../components/QuestionSetupFields";
import Scoreboard from "../components/Scoreboard";
import ScoreboardDrawer from "../components/ScoreboardDrawer";
import QuestionCard from "../components/QuestionCard";
import ReactionToasts from "../components/ReactionToasts";

const QUESTION_SECONDS = 15;
const REVEAL_SECONDS = 5;
const CODE_LENGTH = 4;
const CODE_REGEX = new RegExp(`^[${ALPHABET}]{${CODE_LENGTH}}$`);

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
  const [gameMode, setGameMode] = useState("read"); // read | party
  const [hostPlaying, setHostPlaying] = useState(false);
  const [hostName, setHostName] = useState("Host");
  const [hostPlayerId, setHostPlayerId] = useState(() => {
    if (!resumeCode) return null;
    const saved = getSavedHostSession();
    return saved?.code === resumeCode ? saved.hostPlayerId || null : null;
  });
  const [hostSecret] = useState(generateHostSecret());
  const setup = useQuestionSetup();
  const [creating, setCreating] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [revealTimeLeft, setRevealTimeLeft] = useState(REVEAL_SECONDS);
  const [lastGains, setLastGains] = useState({});
  const [qrDataUrl, setQrDataUrl] = useState(null);

  const revealTriggeredRef = useRef(false);
  const advancingRef = useRef(false);
  const lastTickRef = useRef(null);
  const hostSoundPlayedForRef = useRef(null);

  const { room, players, answers, reactions } = useRoom(roomCode);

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
    if (!setup.isReady) {
      setCodeError(null);
      alert(
        setup.questionSource === "custom"
          ? "Fix the issues in your pasted questions before creating the room."
          : "Finish setting up your categories before creating the room."
      );
      return;
    }
    const wantsToPlay = gameMode === "read" && hostPlaying;
    if (wantsToPlay && !hostName.trim()) {
      setCodeError(null);
      alert("Enter a name to play under before creating the room.");
      return;
    }
    setCodeError(null);
    setCreating(true);
    const game = setup.buildGame();
    try {
      await createRoomRow({
        code,
        hostSecret,
        settings: {
          theme,
          questionSource: setup.questionSource,
          categoryMode: setup.categoryMode,
          difficulty: setup.difficulty,
          shuffleQuestionOrder: setup.shuffleQuestionOrder,
          gameMode,
        },
        game,
      });
      let joinedPlayerId = null;
      if (wantsToPlay) {
        const hostPlayer = await joinRoomAsPlayer({ roomCode: code, name: hostName.trim() });
        joinedPlayerId = hostPlayer.id;
        setHostPlayerId(joinedPlayerId);
      }
      saveHostSession(code, "trivia", joinedPlayerId);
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

  // If the host opted to play too, they answer right on this screen.
  const myAnswerForCurrent = useMemo(() => {
    if (!room || !hostPlayerId) return null;
    return answers.find(
      (a) =>
        a.player_id === hostPlayerId &&
        a.round_index === room.current_round &&
        a.question_index === room.current_question
    );
  }, [answers, room, hostPlayerId]);

  // Tapping an option only stages a local choice — it isn't sent until the
  // host presses Submit, so they're free to change their mind first.
  const [hostPendingIndex, setHostPendingIndex] = useState(null);
  const [hostSubmitting, setHostSubmitting] = useState(false);

  useEffect(() => {
    setHostPendingIndex(null);
  }, [room?.current_round, room?.current_question]);

  const hostDisplayedIndex =
    hostPendingIndex != null ? hostPendingIndex : myAnswerForCurrent?.option_index ?? null;
  const hostCanSubmit =
    hostPendingIndex != null && hostPendingIndex !== myAnswerForCurrent?.option_index && !hostSubmitting;

  const handleHostSelect = (optionIndex) => {
    if (!room || room.status !== "playing") return;
    setHostPendingIndex(optionIndex);
  };

  const handleHostSubmit = async () => {
    if (!room || !hostPlayerId || room.status !== "playing" || hostPendingIndex == null) return;
    setHostSubmitting(true);
    try {
      await submitAnswer({
        roomCode,
        playerId: hostPlayerId,
        roundIndex: room.current_round,
        questionIndex: room.current_question,
        optionIndex: hostPendingIndex,
      });
    } catch (e) {
      // network hiccup — safe to ignore, host can just try again
    } finally {
      setHostSubmitting(false);
    }
  };

  // Correct/wrong chime for the host's own answer, once per question.
  useEffect(() => {
    if (!room || !hostPlayerId || room.status !== "reveal" || !currentQuestion) return;
    const key = `${room.current_round}-${room.current_question}`;
    if (hostSoundPlayedForRef.current === key) return;
    hostSoundPlayedForRef.current = key;
    const correct = myAnswerForCurrent && myAnswerForCurrent.option_index === currentQuestion.correctIndex;
    if (correct) playCorrect();
    else playWrong();
  }, [room?.status, room?.current_round, room?.current_question, hostPlayerId, currentQuestion, myAnswerForCurrent]);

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

          <QuestionSetupFields setup={setup} />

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

          {gameMode === "read" && (
            <>
              <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: hostPlaying ? 12 : 20 }}>
                <input
                  type="checkbox"
                  checked={hostPlaying}
                  onChange={(e) => setHostPlaying(e.target.checked)}
                  style={{ width: 18, height: 18 }}
                />
                I want to play too
              </label>
              {hostPlaying && (
                <input
                  className="neu-input"
                  style={{ marginBottom: 20 }}
                  placeholder="Your name"
                  value={hostName}
                  onChange={(e) => setHostName(e.target.value)}
                  maxLength={20}
                />
              )}
            </>
          )}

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
          {hostPlayerId && (
            <div className="container-narrow">
              <p className="text-secondary" style={{ marginBottom: 8 }}>
                Your answer
              </p>
              <QuestionCard
                question={currentQuestion}
                round={room.current_round}
                roundTotal={room.game.length}
                questionNumber={room.current_question}
                questionTotal={room.game[room.current_round].questions.length}
                selectedIndex={hostDisplayedIndex}
                revealed={room.revealed}
                onSelect={handleHostSelect}
                disabled={room.status !== "playing"}
              />
              {room.status === "playing" && (
                <>
                  <button
                    className="neu-button neu-button-accent"
                    style={{ width: "100%" }}
                    disabled={!hostCanSubmit}
                    onClick={handleHostSubmit}
                  >
                    {hostSubmitting
                      ? "Submitting…"
                      : myAnswerForCurrent && hostPendingIndex == null
                      ? "Answer submitted ✓"
                      : "Submit answer"}
                  </button>
                  <p className="text-secondary">
                    {hostPendingIndex == null && !myAnswerForCurrent
                      ? "Pick an answer, then tap Submit."
                      : hostCanSubmit
                      ? "Tap Submit to lock in your answer."
                      : "Answer locked in — tap a different option to change it."}
                  </p>
                </>
              )}
              {!myAnswerForCurrent && room.status === "reveal" && (
                <p className="text-secondary">⏰ Time's up — you didn't answer this one.</p>
              )}
            </div>
          )}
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
