// Floating emoji reactions broadcast from players — ephemeral, auto-expiring
// (see useRoom's reactions state), rendered bottom-of-screen so they don't
// block anything underneath.
export default function ReactionToasts({ reactions }) {
  if (!reactions || reactions.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: "max(16px, env(safe-area-inset-bottom))",
        left: 0,
        right: 0,
        display: "flex",
        flexWrap: "wrap",
        justifyContent: "center",
        gap: 8,
        pointerEvents: "none",
        zIndex: 50,
      }}
    >
      {reactions.map((r) => (
        <div
          key={r.id}
          className="neu-badge"
          style={{ fontSize: 15, animation: "reaction-pop 0.2s ease" }}
        >
          <span style={{ fontSize: 18 }}>{r.emoji}</span>
          {r.name ? <span className="text-secondary">{r.name}</span> : null}
        </div>
      ))}
    </div>
  );
}
