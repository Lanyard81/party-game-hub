import { useEffect, useMemo, useRef, useState } from "react";
import { useRoom, joinRoomAsPlayer, submitAnswer } from "../hooks/useRoom";
import { playCorrect, playWrong } from "../utils/sound";
import QuestionCard from "../components/QuestionCard";
import Scoreboard from "../components/Scoreboard";
import AnswerRecap from "../components/AnswerRecap";
import ReactionToasts from "../components/ReactionToasts";
import BluffPlay from "./BluffPlay";

const REACTION_EMOJIS = ["👍", "❤️", "😂", "🎉", "😮"];

export default function Play({ onExit, initialCode = "" }) {
  const [stage, setStage] = useState("join"); // join | in-room
  const [codeInput, setCodeInput] = useState(initialCode);
  const [nameInput, setNameInput] = useState("");
  const [roomCode, setRoomCode] = useState(null);
  const [player, setPlayer] = useState(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState(null);

  const [pendingIndex, setPendingIndex] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const soundPlayedForRef = useRef(null);
  const everSeenSelfRef = useRef(false);

  const { room, players, answers, reactions, sendReaction } = useRoom(roomCode);

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!codeInput.trim() || !nameInput.trim()) return;
    setJoining(true);
    setError(null);
    const code = codeInput.trim().toUpperCase();
    try {
      const newPlayer = await joinRoomAsPlayer({ roomCode: code, name: nameInput.trim() });
      setPlayer(newPlayer);
      setRoomCode(code);
      setStage("in-room");
    } catch (e) {
      setError("Couldn't join — check the room code and try again.");
    } finally {
      setJoining(false);
    }
  };

  const currentQuestion = useMemo(() => {
    if (!room?.game) return null;
    const round = room.game[room.current_round];
    if (!round) return null;
    return round.questions[room.current_question];
  }, [room]);

  const myAnswerForCurrent = useMemo(() => {
    if (!room) return null;
    return answers.find(
      (a) =>
        a.player_id === player?.id &&
        a.round_index === room.current_round &&
        a.question_index === room.current_question
    );
  }, [answers, room, player]);

  // Tapping an option only stages a local choice — it isn't sent until the
  // player presses Submit, so they're free to change their mind first.
  useEffect(() => {
    setPendingIndex(null);
  }, [room?.current_round, room?.current_question]);

  const displayedIndex = pendingIndex != null ? pendingIndex : myAnswerForCurrent?.option_index ?? null;
  const canSubmit = pendingIndex != null && pendingIndex !== myAnswerForCurrent?.option_index && !submitting;

  const handleSelect = (optionIndex) => {
    if (!room || room.status !== "playing") return;
    setPendingIndex(optionIndex);
  };

  const handleSubmit = async () => {
    if (!room || room.status !== "playing" || pendingIndex == null) return;
    setSubmitting(true);
    try {
      await submitAnswer({
        roomCode,
        playerId: player.id,
        roundIndex: room.current_round,
        questionIndex: room.current_question,
        optionIndex: pendingIndex,
      });
    } catch (e) {
      // network hiccup — safe to ignore, player can just try again
    } finally {
      setSubmitting(false);
    }
  };

  // Play a correct/wrong chime once per question, right when it's revealed.
  useEffect(() => {
    if (!room || room.status !== "reveal" || !currentQuestion) return;
    const key = `${room.current_round}-${room.current_question}`;
    if (soundPlayedForRef.current === key) return;
    soundPlayedForRef.current = key;
    const correct = myAnswerForCurrent && myAnswerForCurrent.option_index === currentQuestion.correctIndex;
    if (correct) playCorrect();
    else playWrong();
  }, [room?.status, room?.current_round, room?.current_question, currentQuestion, myAnswerForCurrent]);

  const myRecap = useMemo(() => {
    if (!room?.game) return [];
    const myAnswers = answers.filter((a) => a.player_id === player?.id);
    return room.game.flatMap((round, ri) =>
      round.questions.map((q, qi) => {
        const mine = myAnswers.find((a) => a.round_index === ri && a.question_index === qi);
        return {
          text: q.text,
          options: q.options,
          correctIndex: q.correctIndex,
          myIndex: mine ? mine.option_index : null,
        };
      })
    );
  }, [room, answers, player]);

  const amInPlayerList = !!player && players.some((p) => p.id === player.id);
  if (amInPlayerList) everSeenSelfRef.current = true;
  const wasKicked =
    stage === "in-room" && room && room.status !== "finished" && everSeenSelfRef.current && !amInPlayerList;

  if (stage === "join") {
    return (
      <div className="app-shell">
        <form className="neu-card container-narrow" onSubmit={handleJoin}>
          <div className="eyebrow">Join a game</div>
          <h1 style={{ margin: "8px 0 20px" }}>Enter room code</h1>
          <input
            className="neu-input"
            style={{ marginBottom: 14, textTransform: "uppercase" }}
            placeholder="e.g. FQTX"
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value)}
            maxLength={6}
          />
          <input
            className="neu-input"
            style={{ marginBottom: 14 }}
            placeholder="Your name"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={20}
          />
          {error && <p style={{ color: "var(--danger)" }}>{error}</p>}
          <button className="neu-button neu-button-accent" style={{ width: "100%" }} disabled={joining}>
            {joining ? "Joining…" : "Join room"}
          </button>
          <button type="button" className="neu-button" style={{ width: "100%", marginTop: 12 }} onClick={onExit}>
            Back
          </button>
        </form>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="app-shell">
        <p>Connecting…</p>
      </div>
    );
  }

  if (room.game_type === "bluff") {
    return <BluffPlay roomCode={roomCode} player={player} onExit={onExit} />;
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
            <button
              key={emoji}
              type="button"
              className="neu-button"
              onClick={() => sendReaction(emoji, player.name)}
            >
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
        <AnswerRecap items={myRecap} />
        <button className="neu-button neu-button-accent" onClick={onExit}>
          Done
        </button>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {currentQuestion && (
        <QuestionCard
          question={currentQuestion}
          category={room.game[room.current_round].category}
          round={room.current_round}
          roundTotal={room.game.length}
          questionNumber={room.current_question}
          questionTotal={room.game[room.current_round].questions.length}
          selectedIndex={displayedIndex}
          revealed={room.revealed}
          onSelect={handleSelect}
          disabled={room.status !== "playing"}
          hideText={room.settings?.gameMode === "party"}
        />
      )}
      {room.status === "playing" && (
        <>
          <button
            className="neu-button neu-button-accent"
            style={{ width: "100%" }}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {submitting
              ? "Submitting…"
              : myAnswerForCurrent && pendingIndex == null
              ? "Answer submitted ✓"
              : "Submit answer"}
          </button>
          <p className="text-secondary">
            {pendingIndex == null && !myAnswerForCurrent
              ? "Pick an answer, then tap Submit."
              : canSubmit
              ? "Tap Submit to lock in your answer."
              : "Answer locked in — tap a different option to change it."}
          </p>
        </>
      )}
      {!myAnswerForCurrent && room.status === "reveal" && (
        <p className="text-secondary">⏰ Time's up — you didn't answer this one.</p>
      )}
    </div>
  );
}
