import { useEffect, useMemo, useState } from "react";
import { useRoom, createRoomRow, updateRoom, awardScores } from "../hooks/useRoom";
import { generateRoomCode, generateHostSecret } from "../utils/roomCode";
import { buildTriviaGame, CATEGORIES, MAX_QUESTIONS_PER_CATEGORY } from "../data/triviaQuestions";
import ThemeSelector from "../components/ThemeSelector";
import Scoreboard from "../components/Scoreboard";
import ScoreboardDrawer from "../components/ScoreboardDrawer";
import QuestionCard from "../components/QuestionCard";

const QUESTION_SECONDS = 15;
const MAX_ROUNDS = CATEGORIES.length;

export default function Host({ theme, setTheme, onExit }) {
  const [stage, setStage] = useState("setup"); // setup | live
  const [roomCode, setRoomCode] = useState(null);
  const [randomise, setRandomise] = useState(false);
  const [numRounds, setNumRounds] = useState(3);
  const [questionsPerRound, setQuestionsPerRound] = useState(10);
  const [hostSecret] = useState(generateHostSecret());
  const [creating, setCreating] = useState(false);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [lastGains, setLastGains] = useState({});

  const { room, players, answers } = useRoom(roomCode);

  const handleCreate = async () => {
    setCreating(true);
    const code = generateRoomCode();
    const game = buildTriviaGame(randomise, numRounds, questionsPerRound);
    try {
      await createRoomRow({
        code,
        hostSecret,
        settings: { theme, randomise, numRounds, questionsPerRound },
        game,
      });
      setRoomCode(code);
      setStage("live");
    } catch (e) {
      alert(`Couldn't create room: ${e.message}`);
    } finally {
      setCreating(false);
    }
  };

  const currentQuestion = useMemo(() => {
    if (!room?.game) return null;
    const round = room.game[room.current_round];
    if (!round) return null;
    return round.questions[room.current_question];
  }, [room]);

  // Host-driven countdown display (visual only, doesn't gate submissions)
  useEffect(() => {
    if (!room || room.status !== "playing" || !room.question_started_at) return;
    const tick = () => {
      const elapsed = (Date.now() - new Date(room.question_started_at).getTime()) / 1000;
      setTimeLeft(Math.max(0, Math.round(QUESTION_SECONDS - elapsed)));
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [room?.question_started_at, room?.status]);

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
    if (!room || !currentQuestion) return;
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

  const nextQuestion = async () => {
    if (!room) return;
    const round = room.game[room.current_round];
    const isLastInRound = room.current_question + 1 >= round.questions.length;
    const isLastRound = room.current_round + 1 >= room.game.length;

    setLastGains({});

    if (isLastInRound && isLastRound) {
      await updateRoom(roomCode, { status: "finished" });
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

  const answeredCount = useMemo(() => {
    if (!room) return 0;
    return answers.filter(
      (a) => a.round_index === room.current_round && a.question_index === room.current_question
    ).length;
  }, [answers, room]);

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
          <div className="neu-card-inset" style={{ marginBottom: 20 }}>
            <p style={{ margin: 0 }}>
              Australian trivia bank — {CATEGORIES.length} categories, {MAX_QUESTIONS_PER_CATEGORY} questions each.
            </p>
          </div>

          <div style={{ display: "flex", gap: 14, marginBottom: 20 }}>
            <label style={{ flex: 1 }}>
              <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
                Rounds
              </span>
              <input
                className="neu-input"
                type="number"
                min={1}
                max={MAX_ROUNDS}
                value={numRounds}
                onChange={(e) =>
                  setNumRounds(Math.min(MAX_ROUNDS, Math.max(1, Number(e.target.value) || 1)))
                }
              />
            </label>
            <label style={{ flex: 1 }}>
              <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
                Questions / round
              </span>
              <input
                className="neu-input"
                type="number"
                min={1}
                max={MAX_QUESTIONS_PER_CATEGORY}
                value={questionsPerRound}
                onChange={(e) =>
                  setQuestionsPerRound(
                    Math.min(MAX_QUESTIONS_PER_CATEGORY, Math.max(1, Number(e.target.value) || 1))
                  )
                }
              />
            </label>
          </div>
          <p className="text-secondary" style={{ marginTop: -12, marginBottom: 20 }}>
            {numRounds} round{numRounds === 1 ? "" : "s"} of {questionsPerRound} question
            {questionsPerRound === 1 ? "" : "s"} — {numRounds * questionsPerRound} questions total.
          </p>

          <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
            <input
              type="checkbox"
              checked={randomise}
              onChange={(e) => setRandomise(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Randomise categories &amp; question order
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
        <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
          <div className="eyebrow">Room code</div>
          <div className="room-code">{roomCode}</div>
          <p className="text-secondary">Players open the app and enter this code to join.</p>
        </div>
        <Scoreboard players={players} />
        <button className="neu-button neu-button-accent" onClick={startGame} disabled={players.length === 0}>
          {players.length === 0 ? "Waiting for players…" : `Start game (${players.length} joined)`}
        </button>
      </div>
    );
  }

  if (room.status === "finished") {
    return (
      <div className="app-shell">
        <h1>Final scores</h1>
        <Scoreboard players={players} />
        <button className="neu-button neu-button-accent" onClick={onExit}>
          Done
        </button>
      </div>
    );
  }

  // playing / reveal
  return (
    <div className="app-shell">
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
            round={room.current_round}
            roundTotal={room.game.length}
            questionNumber={room.current_question}
            questionTotal={room.game[room.current_round].questions.length}
            revealed={room.revealed}
            disabled
          />
        </>
      )}
      <div style={{ display: "flex", gap: 12 }}>
        {room.status === "playing" && (
          <button className="neu-button neu-button-accent" onClick={revealAnswer}>
            Reveal answer
          </button>
        )}
        {room.status === "reveal" && (
          <button className="neu-button neu-button-accent" onClick={nextQuestion}>
            Next question
          </button>
        )}
      </div>
      <ScoreboardDrawer players={players} highlightGains={lastGains} />
    </div>
  );
}
