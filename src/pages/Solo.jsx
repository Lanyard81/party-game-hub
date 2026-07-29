import { useEffect, useMemo, useRef, useState } from "react";
import { useQuestionSetup } from "../hooks/useQuestionSetup";
import { playTick, playDrumroll, playCorrect, playWrong } from "../utils/sound";
import ThemeSelector from "../components/ThemeSelector";
import QuestionSetupFields from "../components/QuestionSetupFields";
import QuestionCard from "../components/QuestionCard";
import AnswerRecap from "../components/AnswerRecap";

const QUESTION_SECONDS = 15;
const REVEAL_SECONDS = 4;
const MAX_STREAK_BONUS_LEVELS = 5;
const STREAK_BONUS_PER_LEVEL = 50;

export default function Solo({ theme, setTheme, onExit }) {
  const [stage, setStage] = useState("setup"); // setup | playing | reveal | finished
  const setup = useQuestionSetup();

  const [game, setGame] = useState(null);
  const [currentRound, setCurrentRound] = useState(0);
  const [currentQuestion, setCurrentQuestion] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [lastGain, setLastGain] = useState(0);
  const [log, setLog] = useState([]);
  const [timeLeft, setTimeLeft] = useState(QUESTION_SECONDS);
  const [revealTimeLeft, setRevealTimeLeft] = useState(REVEAL_SECONDS);
  const [questionStartedAt, setQuestionStartedAt] = useState(null);

  const revealTriggeredRef = useRef(false);
  const advancingRef = useRef(false);
  const lastTickRef = useRef(null);

  const currentQ = useMemo(() => {
    if (!game) return null;
    const round = game[currentRound];
    if (!round) return null;
    return round.questions[currentQuestion];
  }, [game, currentRound, currentQuestion]);

  useEffect(() => {
    revealTriggeredRef.current = false;
    advancingRef.current = false;
    lastTickRef.current = null;
  }, [currentRound, currentQuestion]);

  const handleStart = () => {
    if (!setup.isReady) {
      alert(
        setup.questionSource === "custom"
          ? "Fix the issues in your pasted questions before starting."
          : "Finish setting up your categories before starting."
      );
      return;
    }
    const g = setup.buildGame();
    setGame(g);
    setCurrentRound(0);
    setCurrentQuestion(0);
    setScore(0);
    setStreak(0);
    setLog([]);
    setSelectedIndex(null);
    setQuestionStartedAt(Date.now());
    setStage("playing");
  };

  const handleReveal = () => {
    if (stage !== "playing" || !currentQ || revealTriggeredRef.current) return;
    revealTriggeredRef.current = true;
    playDrumroll();
    const elapsed = Math.max(0, (Date.now() - questionStartedAt) / 1000);
    const bonus = Math.max(0, 1 - elapsed / QUESTION_SECONDS);
    const correct = selectedIndex === currentQ.correctIndex;
    let gained = 0;
    if (correct && selectedIndex != null) {
      const speedPoints = Math.round(500 + 500 * bonus);
      const newStreak = streak + 1;
      const streakBonus = Math.min(newStreak - 1, MAX_STREAK_BONUS_LEVELS) * STREAK_BONUS_PER_LEVEL;
      gained = speedPoints + streakBonus;
      setStreak(newStreak);
      playCorrect();
    } else {
      setStreak(0);
      playWrong();
    }
    setScore((s) => s + gained);
    setLastGain(gained);
    setLog((l) => [
      ...l,
      { text: currentQ.text, options: currentQ.options, correctIndex: currentQ.correctIndex, myIndex: selectedIndex },
    ]);
    setStage("reveal");
  };

  useEffect(() => {
    if (stage !== "playing" || !questionStartedAt) return;
    const tick = () => {
      const elapsed = (Date.now() - questionStartedAt) / 1000;
      const remaining = Math.max(0, Math.round(QUESTION_SECONDS - elapsed));
      setTimeLeft(remaining);
      if (remaining !== lastTickRef.current) {
        lastTickRef.current = remaining;
        if (remaining > 0 && remaining <= 5) playTick();
      }
      if (remaining <= 0) handleReveal();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, questionStartedAt]);

  const handleNext = () => {
    if (stage !== "reveal" || advancingRef.current) return;
    advancingRef.current = true;
    const round = game[currentRound];
    const isLastInRound = currentQuestion + 1 >= round.questions.length;
    const isLastRound = currentRound + 1 >= game.length;

    if (isLastInRound && isLastRound) {
      setStage("finished");
      return;
    }

    setCurrentRound(isLastInRound ? currentRound + 1 : currentRound);
    setCurrentQuestion(isLastInRound ? 0 : currentQuestion + 1);
    setSelectedIndex(null);
    setQuestionStartedAt(Date.now());
    setStage("playing");
  };

  useEffect(() => {
    if (stage !== "reveal") {
      setRevealTimeLeft(REVEAL_SECONDS);
      return;
    }
    const startedAt = Date.now();
    const tick = () => {
      const elapsed = (Date.now() - startedAt) / 1000;
      const remaining = Math.max(0, Math.ceil(REVEAL_SECONDS - elapsed));
      setRevealTimeLeft(remaining);
      if (remaining <= 0) handleNext();
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  if (stage === "setup") {
    return (
      <div className="app-shell">
        <div className="neu-card container-narrow">
          <div className="eyebrow">Play solo</div>
          <h1 style={{ margin: "8px 0 20px" }}>Set up Trivia</h1>

          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Theme
          </p>
          <ThemeSelector value={theme} onChange={setTheme} />

          <QuestionSetupFields setup={setup} />

          <button className="neu-button neu-button-accent" style={{ width: "100%" }} onClick={handleStart}>
            Start
          </button>
          <button className="neu-button" style={{ width: "100%", marginTop: 12 }} onClick={onExit}>
            Back
          </button>
        </div>
      </div>
    );
  }

  if (stage === "finished") {
    return (
      <div className="app-shell">
        <h1>Final score: {score}</h1>
        <AnswerRecap items={log} />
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
        Score: {score}
        {streak > 1 ? ` · 🔥${streak}` : ""}
      </div>
      {currentQ && (
        <>
          {stage === "playing" && (
            <div className="container-narrow">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${(timeLeft / QUESTION_SECONDS) * 100}%` }} />
              </div>
            </div>
          )}
          <QuestionCard
            question={currentQ}
            category={game[currentRound].category}
            round={currentRound}
            roundTotal={game.length}
            questionNumber={currentQuestion}
            questionTotal={game[currentRound].questions.length}
            selectedIndex={selectedIndex}
            revealed={stage === "reveal"}
            onSelect={(i) => stage === "playing" && setSelectedIndex(i)}
            disabled={stage !== "playing"}
          />
        </>
      )}
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {stage === "playing" && (
          <button className="neu-button neu-button-accent" onClick={handleReveal}>
            Reveal answer now
          </button>
        )}
        {stage === "reveal" && (
          <>
            <button className="neu-button neu-button-accent" onClick={handleNext}>
              Next question now
            </button>
            <span className="text-secondary">
              {lastGain > 0 ? `+${lastGain} · ` : ""}Auto-advancing in {revealTimeLeft}s…
            </span>
          </>
        )}
      </div>
    </div>
  );
}
