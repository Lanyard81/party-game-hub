import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";

/**
 * Subscribes to a room's row, its players, and its answers via Supabase
 * Realtime. Works for both the host screen and player screens — pass the
 * same roomCode and both will stay in sync.
 */
export function useRoom(roomCode) {
  const [room, setRoom] = useState(null);
  const [players, setPlayers] = useState([]);
  const [answers, setAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef(null);

  const fetchAll = useCallback(async () => {
    if (!roomCode) return;
    const [roomRes, playersRes, answersRes] = await Promise.all([
      supabase.from("rooms").select("*").eq("code", roomCode).single(),
      supabase.from("players").select("*").eq("room_code", roomCode).order("joined_at"),
      supabase.from("answers").select("*").eq("room_code", roomCode),
    ]);
    if (roomRes.data) setRoom(roomRes.data);
    if (playersRes.data) setPlayers(playersRes.data);
    if (answersRes.data) setAnswers(answersRes.data);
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
          else setRoom(payload.new);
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
      .subscribe();

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
    };
  }, [roomCode, fetchAll]);

  return { room, players, answers, loading, refresh: fetchAll };
}

export async function createRoomRow({ code, hostSecret, settings, game }) {
  const { data, error } = await supabase
    .from("rooms")
    .insert({ code, host_secret: hostSecret, settings, game, status: "lobby" })
    .select()
    .single();
  if (error) throw error;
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

export async function awardScores({ roomCode, roundIndex, questionIndex, correctIndex, players, answers, questionStartedAt }) {
  const relevant = answers.filter((a) => a.round_index === roundIndex && a.question_index === questionIndex);
  const startMs = new Date(questionStartedAt).getTime();

  const updates = relevant
    .filter((a) => a.option_index === correctIndex)
    .map((a) => {
      const answeredMs = new Date(a.answered_at).getTime();
      const elapsed = Math.max(0, (answeredMs - startMs) / 1000); // seconds
      const bonus = Math.max(0, 1 - elapsed / 15); // full bonus if instant, none by 15s
      const points = Math.round(500 + 500 * bonus);
      const player = players.find((p) => p.id === a.player_id);
      return player ? { id: player.id, score: player.score + points, gained: points } : null;
    })
    .filter(Boolean);

  await Promise.all(
    updates.map((u) => supabase.from("players").update({ score: u.score }).eq("id", u.id))
  );

  return updates;
}
