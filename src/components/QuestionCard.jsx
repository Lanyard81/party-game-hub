const LETTERS = ["A", "B", "C", "D"];

export default function QuestionCard({
  question,
  category,
  round,
  roundTotal,
  questionNumber,
  questionTotal,
  selectedIndex,
  revealed,
  onSelect,
  disabled,
  hideText = false,
}) {
  const spoiler = hideText && !revealed;
  return (
    <div className="neu-card container-narrow">
      <div className="eyebrow" style={{ marginBottom: 8 }}>
        Round {round + 1} of {roundTotal} · Question {questionNumber + 1} of {questionTotal}
        {category ? ` · ${category}` : ""}
      </div>
      {spoiler ? (
        <p className="text-secondary" style={{ marginBottom: 20 }}>
          Listen to the host read the question and choices, then pick your answer.
        </p>
      ) : (
        <h2 style={{ fontSize: 22, marginBottom: 20 }}>{question.text}</h2>
      )}
      <div className="answer-grid">
        {question.options.map((opt, i) => {
          let cls = "neu-button answer-option";
          if (revealed && i === question.correctIndex) cls += " is-correct";
          else if (revealed && i === selectedIndex && i !== question.correctIndex) cls += " is-incorrect";
          else if (!revealed && i === selectedIndex) cls += " is-selected";
          return (
            <button
              key={i}
              className={cls}
              onClick={() => onSelect && onSelect(i)}
              disabled={disabled}
            >
              {spoiler ? LETTERS[i] : opt}
            </button>
          );
        })}
      </div>
    </div>
  );
}
