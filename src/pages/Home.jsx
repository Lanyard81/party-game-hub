export default function Home({ onHost, onJoin }) {
  return (
    <div className="app-shell" style={{ justifyContent: "center", minHeight: "80vh" }}>
      <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
        <div className="eyebrow">Party Game Night</div>
        <h1 style={{ margin: "10px 0 6px", fontSize: 30 }}>Let's play</h1>
        <p className="text-secondary" style={{ marginBottom: 28 }}>
          Host a game on the big screen, or join with a room code on your phone.
        </p>
        <button className="neu-button neu-button-accent" style={{ width: "100%", marginBottom: 14 }} onClick={onHost}>
          Host a game
        </button>
        <button className="neu-button" style={{ width: "100%" }} onClick={onJoin}>
          Join a game
        </button>
      </div>
    </div>
  );
}
