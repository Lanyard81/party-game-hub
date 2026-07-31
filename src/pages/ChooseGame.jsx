export default function ChooseGame({ onChoose, onExit }) {
  return (
    <div className="app-shell" style={{ justifyContent: "center", minHeight: "80vh" }}>
      <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
        <div className="eyebrow">Host a game</div>
        <h1 style={{ margin: "10px 0 20px", fontSize: 28 }}>Which game?</h1>

        <button
          className="neu-button neu-button-accent"
          style={{ width: "100%", marginBottom: 14, textAlign: "left", padding: "16px 18px" }}
          onClick={() => onChoose("trivia")}
        >
          <strong>Trivia</strong>
          <div className="text-secondary" style={{ marginTop: 4, fontSize: 13 }}>
            26 categories, pick your own mix, answer A/B/C/D against the clock.
          </div>
        </button>

        <button
          className="neu-button"
          style={{ width: "100%", marginBottom: 20, textAlign: "left", padding: "16px 18px" }}
          onClick={() => onChoose("bluff")}
        >
          <strong>Bluff It</strong>
          <div className="text-secondary" style={{ marginTop: 4, fontSize: 13 }}>
            Everyone fakes an answer to a surprising fact, then votes on which one is real.
          </div>
        </button>

        <button className="neu-button" style={{ width: "100%" }} onClick={onExit}>
          Back
        </button>
      </div>
    </div>
  );
}
