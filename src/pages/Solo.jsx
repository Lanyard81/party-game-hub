import { useEffect, useMemo, useRef, useState } from "react";
import { buildTriviaGame, buildCustomGame, TRIVIA_THEMES, getTheme } from "../data/triviaQuestions";
import { parseCustomQuestions } from "../utils/csvQuestions";
import { playTick, playDrumroll, playCorrect, playWrong } from "../utils/sound";
import ThemeSelector from "../components/ThemeSelector";
import QuestionCard from "../components/QuestionCard";
import AnswerRecap from "../components/AnswerRecap";

const QUESTION_SECONDS = 15;
const REVEAL_SECONDS = 4;
const DIFFICULTIES = [
  { id: "any", label: "Any" },
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];
const MAX_STREAK_BONUS_LEVELS = 5;
const STREAK_BONUS_PER_LEVEL = 50;

export default function Solo({ theme, setTheme, onExit }) {
  const [stage, setStage] = useState("setup"); // setup | playing | reveal | finished
  const [triviaTheme, setTriviaTheme] = useState(TRIVIA_THEMES[0].id);
  const [difficulty, setDifficulty] = useState("any");
  const [questionSource, setQuestionSource] = useState("bank");
  const [customCsv, setCustomCsv] = useState("");
  const [randomise, setRandomise] = useState(false);
  const [numRounds, setNumRounds] = useState(3);
  const [questionsPerRound, setQuestionsPerRound] = useState(10);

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

  const { questions: customQuestions, errors: customErrors } = useMemo(
    () => parseCustomQuestions(customCsv),
    [customCsv]
  );

  const activeTheme = useMemo(() => getTheme(triviaTheme), [triviaTheme]);
  const maxRoundsForTheme = activeTheme.categories.length;
  const maxQuestionsForTheme = activeTheme.questionsPerCategory;

  useEffect(() => {
    setNumRounds((r) => Math.min(r, maxRoundsForTheme));
    setQuestionsPerRound((q) => Math.min(q, maxQuestionsForTheme));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triviaTheme]);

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
    if (questionSource === "custom" && (customQuestions.length === 0 || customErrors.length > 0)) {
      alert("Fix the issues in your pasted questions before starting.");
      return;
    }
    const g =
      questionSource === "custom"
        ? buildCustomGame(customQuestions, randomise, questionsPerRound)
        : buildTriviaGame(triviaTheme, randomise, numRounds, questionsPerRound, difficulty);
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
                Option A, Option B, Option C, Option D, Correct (A–D).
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

          <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 24 }}>
            <input
              type="checkbox"
              checked={randomise}
              onChange={(e) => setRandomise(e.target.checked)}
              style={{ width: 18, height: 18 }}
            />
            Randomise categories &amp; question order
          </label>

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
