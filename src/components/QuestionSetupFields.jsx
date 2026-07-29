import { ALL_CATEGORIES, PACKS, getCategoriesByPack } from "../data/triviaQuestions";
import { MAX_ROUNDS_UI, MAX_QUESTIONS_PER_ROUND_UI } from "../hooks/useQuestionSetup";

const DIFFICULTIES = [
  { id: "any", label: "Any" },
  { id: "easy", label: "Easy" },
  { id: "medium", label: "Medium" },
  { id: "hard", label: "Hard" },
];

const CATEGORY_MODES = [
  { id: "random", label: "Random mix" },
  { id: "pick", label: "Pick categories" },
  { id: "perRound", label: "One per round" },
];

export default function QuestionSetupFields({ setup }) {
  const {
    questionSource,
    setQuestionSource,
    customCsv,
    setCustomCsv,
    customQuestions,
    customErrors,
    categoryMode,
    setCategoryMode,
    selectedCategoryIds,
    toggleCategory,
    numRounds,
    setNumRounds,
    perRoundCategoryIds,
    setPerRoundCategory,
    questionsPerRound,
    setQuestionsPerRound,
    difficulty,
    setDifficulty,
    shuffleQuestionOrder,
    setShuffleQuestionOrder,
    roundSummary,
  } = setup;

  return (
    <>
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
          <p className="text-secondary" style={{ marginBottom: 8 }}>
            Categories — {ALL_CATEGORIES.length} available across {PACKS.length} packs
          </p>
          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            {CATEGORY_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`neu-button ${categoryMode === m.id ? "neu-button-accent" : ""}`}
                style={{ flex: 1 }}
                onClick={() => setCategoryMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          {categoryMode === "random" && (
            <p className="text-secondary" style={{ marginBottom: 20, fontSize: 13 }}>
              Pulls a random mix of categories from all {ALL_CATEGORIES.length}, a new set every game.
            </p>
          )}

          {categoryMode === "pick" && (
            <div className="neu-card-inset" style={{ marginBottom: 20, maxHeight: 280, overflowY: "auto" }}>
              {PACKS.map((pack) => (
                <div key={pack.id} style={{ marginBottom: 14 }}>
                  <p className="text-secondary" style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>
                    {pack.label}
                  </p>
                  {getCategoriesByPack(pack.id).map((cat) => (
                    <label key={cat.id} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                      <input
                        type="checkbox"
                        checked={selectedCategoryIds.includes(cat.id)}
                        onChange={() => toggleCategory(cat.id)}
                        style={{ width: 18, height: 18 }}
                      />
                      {cat.label} <span className="text-secondary">({cat.questions.length})</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}

          {categoryMode === "perRound" && (
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: "block", marginBottom: 14 }}>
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
              {Array.from({ length: numRounds }, (_, i) => i).map((roundIndex) => (
                <label key={roundIndex} style={{ display: "block", marginBottom: 10 }}>
                  <span className="text-secondary" style={{ display: "block", marginBottom: 6 }}>
                    Round {roundIndex + 1}
                  </span>
                  <select
                    className="neu-input"
                    value={perRoundCategoryIds[roundIndex] || ""}
                    onChange={(e) => setPerRoundCategory(roundIndex, e.target.value)}
                  >
                    {PACKS.map((pack) => (
                      <optgroup key={pack.id} label={pack.label}>
                        {getCategoriesByPack(pack.id).map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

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

      <div style={{ display: "flex", gap: 14, marginBottom: 20 }}>
        {questionSource === "bank" && categoryMode === "random" && (
          <label style={{ flex: 1 }}>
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
            {Array.from({ length: MAX_QUESTIONS_PER_ROUND_UI }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-secondary" style={{ marginTop: -12, marginBottom: 20 }}>
        {roundSummary}
      </p>

      <label style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <input
          type="checkbox"
          checked={shuffleQuestionOrder}
          onChange={(e) => setShuffleQuestionOrder(e.target.checked)}
          style={{ width: 18, height: 18 }}
        />
        Shuffle questions within each round
      </label>
      <p className="text-secondary" style={{ marginTop: 0, marginBottom: 20, fontSize: 13 }}>
        {shuffleQuestionOrder
          ? "On — replaying the same category picks a different set/order of questions each time."
          : "Off — the same category will always serve the same questions in the same order."}
      </p>
    </>
  );
}
