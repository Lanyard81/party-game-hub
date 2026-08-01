import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

/**
 * Subscribes to a room's row, its players, and its trivia answers / bluff
 * submissions / votes via Supabase Realtime. Works for both the host screen
 * and player screens — pass the same roomCode and both will stay in sync.
 * Also exposes a `sendReaction` / `reactions` pair backed by Realtime
 * broadcast (ephemeral — not stored).
 */
export function useRoom(roomCode) {
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [bluffs, setBluffs] = useState([]);
  const [votes, setVotes] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef(null);

  const fetchAll = useCallback(async () => {
    if (!roomCode) return;
    const [roomRes, playersRes, answersRes, bluffsRes, votesRes] = await Promise.all([
      supabase.from("rooms").select("*").eq("code", roomCode).single(),
      supabase.from("players").select("*").eq("room_code", roomCode).order("joined_at"),
      supabase.from("answers").select("*").eq("room_code", roomCode),
      supabase.from("bluffs").select("*").eq("room_code", roomCode),
      supabase.from("votes").select("*").eq("room_code", roomCode),
    ]);
    if (roomRes.data) setRoom(roomRes.data);
    if (playersRes.data) setPlayers(playersRes.data);
    if (answersRes.data) setAnswers(answersRes.data);
    if (bluffsRes.data) setBluffs(bluffsRes.data);
    if (votesRes.data) setVotes(votesRes.data);
    setLoading(false);
  }, [roomCode]);

  useEffect(() => {
    if (!roomCode) return;
    fetchAll();

    const channel = supabase
      .channel(`room-${roomCode}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rooms", filter: `code=eq.${roomCode}` },
        (payload) => {
          if (payload.eventType === "DELETE") setRoom(null);
          // Merge rather than replace: Postgres omits unchanged large
          // (TOASTed) jsonb columns like `game` from the change payload, so
          // replacing the whole object would wipe it out on every update
          // that doesn't touch it (e.g. starting the game touches status/
          // current_round but not game).
          else setRoom((prev) => (prev ? { ...prev, ...payload.new } : payload.new));
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "players", filter: `room_code=eq.${roomCode}` },
        () => fetchAll()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "answers", filter: `room_code=eq.${roomCode}` },
        () => fetchAll()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bluffs", filter: `room_code=eq.${roomCode}` },
        () => fetchAll()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "votes", filter: `room_code=eq.${roomCode}` },
        () => fetchAll()
      )
      .on("broadcast", { event: "reaction" }, ({ payload }) => {
        const entry = { id: `${Date.now()}-${Math.random()}`, ...payload };
        setReactions((r) => [...r, entry]);
        setTimeout(() => {
          setReactions((r) => r.filter((x) => x.id !== entry.id));
        }, 3000);
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomCode, fetchAll]);

  const sendReaction = useCallback((emoji, name) => {
    channelRef.current?.send({
      type: "broadcast",
      event: "reaction",
      payload: { emoji, name },
    });
  }, []);

  return { room, players, answers, bluffs, votes, reactions, sendReaction, loading, refresh: fetchAll };
}

export async function createRoomRow({ code, hostSecret, settings, game, gameType = "trivia" }) {
  const { data, error } = await supabase
    .from("rooms")
    .insert({ code, host_secret: hostSecret, settings, game, game_type: gameType, status: "lobby" })
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Looks up whether a room a host previously created still exists and hasn't
// finished, for the "resume hosting" flow after an accidental refresh.
export async function getResumableRoom(code) {
  if (!code) return null;
  const { data } = await supabase.from("rooms").select("code, status, game_type").eq("code", code).single();
  if (!data || data.status === "finished") return null;
  return data;
}

export async function joinRoomAsPlayer({ roomCode, name }) {
  const { data, error } = await supabase
    .from("players")
    .insert({ room_code: roomCode, name })
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function removePlayer(playerId) {
  const { error } = await supabase.from("players").delete().eq("id", playerId);
  if (error) throw error;
}

export async function updateRoom(code, patch) {
  const { error } = await supabase.from("rooms").update(patch).eq("code", code);
  if (error) throw error;
}

// Upsert (not insert) so a player can change their pick — retapping a
// different option updates the existing row instead of erroring on the
// (player_id, round_index, question_index) unique constraint. answered_at
// is bumped to the latest tap so the speed bonus reflects their final choice.
export async function submitAnswer({ roomCode, playerId, roundIndex, questionIndex, optionIndex }) {
  const { error } = await supabase.from("answers").upsert(
    {
      room_code: roomCode,
      player_id: playerId,
      round_index: roundIndex,
      question_index: questionIndex,
      option_index: optionIndex,
      answered_at: new Date().toISOString(),
    },
    { onConflict: "player_id,round_index,question_index" }
  );
  if (error) throw error;
}

const MAX_STREAK_BONUS_LEVELS = 5;
const STREAK_BONUS_PER_LEVEL = 50;

export async function awardScores({ roomCode, roundIndex, questionIndex, correctIndex, players, answers, questionStartedAt }) {
  const relevant = answers.filter((a) => a.round_index === roundIndex && a.question_index === questionIndex);
  const startMs = new Date(questionStartedAt).getTime();
  const answeredPlayerIds = new Set(relevant.map((a) => a.player_id));

  const updates = players
    .map((player) => {
      const a = relevant.find((r) => r.player_id === player.id);
      const correct = a && a.option_index === correctIndex;

      if (!correct) {
        // Wrong or no answer — reset streak, no score change.
        if (!answeredPlayerIds.has(player.id) && player.streak === 0) return null;
        return { id: player.id, score: player.score, streak: 0, gained: 0 };
      }

      const answeredMs = new Date(a.answered_at).getTime();
      const elapsed = Math.max(0, (answeredMs - startMs) / 1000); // seconds
      const bonus = Math.max(0, 1 - elapsed / 15); // full speed bonus if instant, none by 15s
      const speedPoints = Math.round(500 + 500 * bonus);
      const newStreak = (player.streak || 0) + 1;
      const streakBonus = Math.min(newStreak - 1, MAX_STREAK_BONUS_LEVELS) * STREAK_BONUS_PER_LEVEL;
      const points = speedPoints + streakBonus;

      return { id: player.id, score: player.score + points, streak: newStreak, gained: points };
    })
    .filter(Boolean);

  await Promise.all(
    updates.map((u) => supabase.from("players").update({ score: u.score, streak: u.streak }).eq("id", u.id))
  );

  return updates;
}

// --- Bluff It ---

// Upsert so a player can change their submitted bluff before the round locks.
export async function submitBluff({ roomCode, playerId, roundIndex, text }) {
  const { error } = await supabase.from("bluffs").upsert(
    {
      room_code: roomCode,
      player_id: playerId,
      round_index: roundIndex,
      text,
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "player_id,round_index" }
  );
  if (error) throw error;
}

// Upsert so a player can change their vote before the round locks.
export async function submitVote({ roomCode, playerId, roundIndex, optionIndex }) {
  const { error } = await supabase.from("votes").upsert(
    {
      room_code: roomCode,
      player_id: playerId,
      round_index: roundIndex,
      option_index: optionIndex,
      voted_at: new Date().toISOString(),
    },
    { onConflict: "player_id,round_index" }
  );
  if (error) throw error;
}

// Builds this round's shuffled option list: the real answer plus every
// distinct submitted bluff (deduped case-insensitively so an accidental
// bluff that matches the truth doesn't create a giveaway duplicate option).
export function buildBluffOptions(trueAnswer, roundBluffs) {
  const seen = new Set([trueAnswer.trim().toLowerCase()]);
  const options = [{ text: trueAnswer, isTrue: true, authorId: null }];
  roundBluffs.forEach((b) => {
    const norm = b.text.trim().toLowerCase();
    if (!norm || seen.has(norm)) return;
    seen.add(norm);
    options.push({ text: b.text.trim(), isTrue: false, authorId: b.player_id });
  });
  for (let i = options.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  return options;
}

const BLUFF_TRUTH_POINTS = 500;
const FOOL_POINTS_PER_VOTE = 250;

// Scores a Bluff It round: voters who found the truth get points, and
// authors of bluffs get points for each vote their bluff fooled.
export async function awardBluffScores({ roundIndex, players, votes, bluffOptions }) {
  const roundVotes = votes.filter((v) => v.round_index === roundIndex);
  const gains = {};

  roundVotes.forEach((v) => {
    const opt = bluffOptions[v.option_index];
    if (opt?.isTrue) {
      gains[v.player_id] = (gains[v.player_id] || 0) + BLUFF_TRUTH_POINTS;
    }
  });

  bluffOptions.forEach((opt, idx) => {
    if (opt.isTrue || !opt.authorId) return;
    const foolCount = roundVotes.filter((v) => v.option_index === idx).length;
    if (foolCount > 0) {
      gains[opt.authorId] = (gains[opt.authorId] || 0) + foolCount * FOOL_POINTS_PER_VOTE;
    }
  });

  const updates = Object.entries(gains)
    .map(([playerId, gained]) => {
      const player = players.find((p) => p.id === playerId);
      return player ? { id: playerId, score: player.score + gained, gained } : null;
    })
    .filter(Boolean);

  await Promise.all(updates.map((u) => supabase.from("players").update({ score: u.score }).eq("id", u.id)));

  return updates;
}
