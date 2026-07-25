export default function Scoreboard({ players, highlightGains = {} }) {
  const sorted = [...players].sort((a, b) => b.score - a.score);

  return (
    <div className="neu-card container-narrow">
      <h3 style={{ marginBottom: 12 }}>Scoreboard</h3>
      {sorted.length === 0 && <p className="text-secondary">No players yet.</p>}
      {sorted.map((p, i) => (
        <div className="player-row" key={p.id}>
          <span>
            <strong>{i + 1}.</strong> {p.name}
          </span>
          <span>
            {p.score}
            {highlightGains[p.id] ? (
              <span className="text-secondary" style={{ marginLeft: 8 }}>
                +{highlightGains[p.id]}
              </span>
            ) : null}
          </span>
        </div>
      ))}
    </div>
  );
}
