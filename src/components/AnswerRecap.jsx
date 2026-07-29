// items: [{ text, options, correctIndex, myIndex (nullable) }]
export default function AnswerRecap({ items }) {
  if (!items || items.length === 0) return null;

  return (
    <div className="neu-card container-wide" style={{ textAlign: "left" }}>
      <h3 style={{ marginBottom: 16 }}>Your answers</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, maxHeight: 420, overflowY: "auto" }}>
        {items.map((item, i) => {
          const correct = item.myIndex != null && item.myIndex === item.correctIndex;
          return (
            <div className="neu-card-inset" key={i}>
              <p style={{ margin: "0 0 8px", fontWeight: 600 }}>
                {i + 1}. {item.text}
              </p>
              <p className="text-secondary" style={{ margin: 0 }}>
                Your answer: {item.myIndex != null ? item.options[item.myIndex] : "No answer"}{" "}
                {correct ? "✅" : "❌"}
              </p>
              {!correct && (
                <p style={{ margin: "4px 0 0", color: "var(--success)" }}>
                  Correct answer: {item.options[item.correctIndex]}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
