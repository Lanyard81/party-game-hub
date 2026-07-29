import { useState } from "react";
import Scoreboard from "./Scoreboard";

export default function ScoreboardDrawer({ players, highlightGains = {} }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        className="scoreboard-tab"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="scoreboard-drawer-panel"
      >
        🏆 Scores
      </button>
      <div
        className={`scoreboard-backdrop ${open ? "scoreboard-backdrop-visible" : ""}`}
        onClick={() => setOpen(false)}
      />
      <div id="scoreboard-drawer-panel" className={`scoreboard-drawer ${open ? "scoreboard-drawer-open" : ""}`}>
        <Scoreboard players={players} highlightGains={highlightGains} />
      </div>
    </>
  );
}
