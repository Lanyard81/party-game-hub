import { useEffect, useMemo, useRef, useState } from "react";
import { useRoom, submitBluff, submitVote } from "../hooks/useRoom";
import { playCorrect, playWrong } from "../utils/sound";
import Scoreboard from "../components/Scoreboard";
import ReactionToasts from "../components/ReactionToasts";

const REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "😮"];

// Player-side view for the "Bluff It" game. Rendered by Play.jsx once a
// joined room turns out to have game_type "bluff" — reuses the same join
// flow and the same useRoom realtime plumbing (bluffs/votes included).
export default function BluffPlay({ roomCode, player, onExit }) {
  const [bluffText, setBluffText] = useState("");
  const soundPlayedForRef = useRef(null);
  const everSeenSelfRef = useRef(false);

  const { room, players, bluffs, votes, reactions, sendReaction } = useRoom(roomCode);

  const currentPrompt = useMemo(() => {
    if (!room?.game) return null;
    return room.game[room.current_round] || null;
  }, [room]);

  const myBluff = useMemo(() => {
    if (!room) return null;
    return bluffs.find((b) => b.player_id === player.id && b.round_index === room.current_round);
  }, [bluffs, room, player]);

  const myVote = useMemo(() => {
    if (!room) return null;
    return votes.find((v) => v.player_id === player.id && v.round_index === room.current_round);
  }, [votes, room, player]);

  // Keep the text box in sync with whatever's saved, but don't clobber
  // active typing once a round starts fresh.
  useEffect(() => {
    setBluffText(myBluff?.text || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.current_round]);

  const handleSubmitBluff = async () => {
    if (!room || room.status !== "prompt" || !bluffText.trim()) return;
    try {
      await submitBluff({ roomCode, playerId: player.id, roundIndex: room.current_round, text: bluffText.trim() });
    } catch (e) {
      // network hiccup — safe to ignore, player can just try again
    }
  };

  const handleVote = async (optionIndex) => {
    if (!room || room.status !== "voting") return;
    try {
      await submitVote({ roomCode, playerId: player.id, roundIndex: room.current_round, optionIndex });
    } catch (e) {
      // network hiccup — safe to ignore, player can just try again
    }
  };

  // Correct/wrong chime once per round, right when it's revealed.
  useEffect(() => {
    if (!room || room.status !== "reveal" || !room.bluff_options) return;
    const key = room.current_round;
    if (soundPlayedForRef.current === key) return;
    soundPlayedForRef.current = key;
    const votedOption = myVote ? room.bluff_options[myVote.option_index] : null;
    if (votedOption?.isTrue) playCorrect();
    else playWrong();
  }, [room, myVote]);

  const amInPlayerList = !!player && players.some((p) => p.id === player.id);
  if (amInPlayerList) everSeenSelfRef.current = true;
  const wasKicked = !!room && room.status !== "finished" && everSeenSelfRef.current && !amInPlayerList;

  if (!room) {
    return (
      <div className="app-shell">
        <p>Connecting…</p>
      </div>
    );
  }

  if (wasKicked) {
    return (
      <div className="app-shell">
        <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
          <div className="eyebrow">You've left the game</div>
          <p className="text-secondary">The host removed you from this room.</p>
        </div>
        <button className="neu-button neu-button-accent" onClick={onExit}>
          Done
        </button>
      </div>
    );
  }

  if (room.status === "lobby") {
    return (
      <div className="app-shell">
        <div className="neu-card container-narrow" style={{ textAlign: "center" }}>
          <div className="eyebrow">You're in!</div>
          <h2 style={{ margin: "8px 0" }}>{player.name}</h2>
          <p className="text-secondary">Waiting for the host to start the game…</p>
        </div>
        <div className="reaction-picker">
          {REACTION_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" className="neu-button" onClick={() => sendReaction(emoji, player.name)}>
              {emoji}
            </button>
          ))}
        </div>
        <ReactionToasts reactions={reactions} />
      </div>
    );
  }

  if (room.status === "finished") {
    return (
      <div className="app-shell">
        <h1>Final scores</h1>
        <Scoreboard players={players} />
        <button className="neu-button neu-button-accent" onClick={onExit}>
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="eyebrow">
        Round {room.current_round + 1} of {room.game.length}
      </div>

      {room.status === "prompt" && currentPrompt && (
        <div className="neu-card container-narrow">
          <h2 style={{ fontSize: 20, marginBottom: 16 }}>{currentPrompt.prompt}</h2>
          {myBluff ? (
            <>
              <p className="text-secondary">Your bluff: "{myBluff.text}"</p>
              <p className="text-secondary" style={{ fontSize: 13 }}>
                Waiting for everyone else — you can still change your answer below.
              </p>
            </>
          ) : (
            <p className="text-secondary">Make up a believable fake answer to fool everyone else.</p>
          )}
          <input
            className="neu-input"
            style={{ marginTop: 12, marginBottom: 12 }}
            placeholder="Your fake answer…"
            value={bluffText}
            onChange={(e) => setBluffText(e.target.value)}
            maxLength={60}
          />
          <button className="neu-button neu-button-accent" style={{ width: "100%" }} onClick={handleSubmitBluff} disabled={!bluffText.trim()}>
            {myBluff ? "Update my bluff" : "Submit bluff"}
          </button>
        </div>
      )}

      {room.status === "voting" && currentPrompt && (
        <div className="neu-card container-narrow">
          <h2 style={{ fontSize: 20, marginBottom: 16 }}>{currentPrompt.prompt}</h2>
          <div className="answer-grid">
            {(room.bluff_options || []).map((opt, i) => {
              const isMine = opt.authorId === player.id;
              let cls = "neu-button answer-option";
              if (!isMine && i === myVote?.option_index) cls += " is-selected";
              return (
                <button
                  key={i}
                  className={cls}
                  onClick={() => !isMine && handleVote(i)}
                  disabled={isMine}
                  title={isMine ? "That's your own bluff — you can't vote for it" : undefined}
                >
                  {opt.text}
                  {isMine ? " (yours)" : ""}
                </button>
              );
            })}
          </div>
          {myVote && <p className="text-secondary">Vote saved — tap a different option to change it.</p>}
        </div>
      )}

      {room.status === "reveal" && currentPrompt && (
        <div className="neu-card container-narrow">
          <h2 style={{ fontSize: 20, marginBottom: 16 }}>{currentPrompt.prompt}</h2>
          <div className="answer-grid">
            {(room.bluff_options || []).map((opt, i) => {
              let cls = "neu-button answer-option";
              if (opt.isTrue) cls += " is-correct";
              else if (i === myVote?.option_index) cls += " is-incorrect";
              return (
                <div key={i} className={cls}>
                  {opt.text}
                  {opt.isTrue ? " ✅" : ""}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <ScoreboardStrip players={players} />
      <ReactionToasts reactions={reactions} />
    </div>
  );
}

function ScoreboardStrip({ players }) {
  const top = [...players].sort((a, b) => b.score - a.score).slice(0, 3);
  if (top.length === 0) return null;
  return (
    <p className="text-secondary" style={{ fontSize: 13 }}>
      {top.map((p, i) => `${i + 1}. ${p.name} (${p.score})`).join("  ·  ")}
    </p>
  );
}
