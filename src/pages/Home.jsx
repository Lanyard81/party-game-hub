import { useEffect, useState } from "react";
import { getSavedHostSession, clearHostSession } from "../utils/hostSession";
import { getResumableRoom } from "../hooks/useRoom";

export default function Home({ onHost, onJoin, onSolo, onResumeHost }) {
  const [resumable, setResumable] = useState(null);

  useEffect(() => {
    const saved = getSavedHostSession();
    if (!saved) return;
    getResumableRoom(saved.code).then((found) => {
      if (found) setResumable({ code: saved.code, gameType: found.game_type || saved.gameType || "trivia" });
      else clearHostSession();
    });
  }, []);

  return (
    <div className="app-shell" style={{ justifyContent: "center", minHeight: "80vh" }}>
      <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
        <div className="eyebrow">Party Game Night</div>
        <h1 style={{ margin: "10px 0 6px", fontSize: 30 }}>Let's play</h1>
        <p className="text-secondary" style={{ marginBottom: 28 }}>
          Host a game on the big screen, join with a room code on your phone, or play solo.
        </p>
        {resumable && (
          <button
            className="neu-button neu-button-accent"
            style={{ width: "100%", marginBottom: 14 }}
            onClick={() => onResumeHost(resumable.code, resumable.gameType)}
          >
            Resume hosting ({resumable.code})
          </button>
        )}
        <button className="neu-button neu-button-accent" style={{ width: "100%", marginBottom: 14 }} onClick={onHost}>
          Host a game
        </button>
        <button className="neu-button" style={{ width: "100%", marginBottom: 14 }} onClick={onJoin}>
          Join a game
        </button>
        <button className="neu-button" style={{ width: "100%" }} onClick={onSolo}>
          Play solo
        </button>
      </div>
    </div>
  );
}
