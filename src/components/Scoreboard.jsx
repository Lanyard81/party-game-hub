export default function Scoreboard({ players, highlightGains = {}, onKick }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className="neu-card container-narrow">
      <h3 style={{ marginBottom: 12 }}>Scoreboard</h3>
      {sorted.length === 0 && <p className="text-secondary">No players yet.</p>}
      {sorted.map((p, i) => (
        <div className="player-row" key={p.id}>
          <span>
            <strong>{i + 1}.</strong> {p.name}
            {p.streak > 1 ? <span title={`${p.streak} in a row`}> 🔥{p.streak}</span> : null}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center" }}>
            {p.score}
            {highlightGains[p.id] ? (
              <span className="text-secondary" style={{ marginLeft: 8 }}>
                +{highlightGains[p.id]}
              </span>
            ) : null}
            {onKick && (
              <button
                type="button"
                className="player-row-kick"
                onClick={() => onKick(p.id, p.name)}
                aria-label={`Remove ${p.name}`}
                title={`Remove ${p.name}`}
              >
                ✕
              </button>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
