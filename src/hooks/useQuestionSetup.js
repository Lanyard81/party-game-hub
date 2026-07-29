import { useEffect, useMemo, useState } from "react";
import {
  ALL_CATEGORIES,
  buildGameFromCategoryIds,
  buildCustomGame,
  pickRandomCategoryIds,
} from "../data/triviaQuestions";
import { parseCustomQuestions } from "../utils/csvQuestions";

export const MAX_ROUNDS_UI = 10;
export const MAX_QUESTIONS_PER_ROUND_UI = 20;

/**
 * Centralises all "what questions should this game use" state and logic,
 * shared by the Host and Solo setup screens. Three ways to pick categories:
 * "random" (a random mix across every category), "pick" (host checks off
 * specific categories, one round each), "perRound" (host assigns a category
 * to each round explicitly) — plus the existing custom-CSV question source.
 */
export function useQuestionSetup() {
  const [questionSource, setQuestionSource] = useState("bank"); // bank | custom
  const [customCsv, setCustomCsv] = useState("");
  const [categoryMode, setCategoryMode] = useState("random"); // random | pick | perRound
  const [selectedCategoryIds, setSelectedCategoryIds] = useState([]);
  const [numRounds, setNumRounds] = useState(3);
  const [perRoundCategoryIds, setPerRoundCategoryIds] = useState([]);
  const [questionsPerRound, setQuestionsPerRound] = useState(10);
  const [difficulty, setDifficulty] = useState("any");
  // Defaults to on so replaying the same category doesn't serve the same
  // questions in the same order every time — off is there for hosts who
  // deliberately want a fixed, repeatable order (e.g. a scripted quiz night).
  const [shuffleQuestionOrder, setShuffleQuestionOrder] = useState(true);

  const { questions: customQuestions, errors: customErrors } = useMemo(
    () => parseCustomQuestions(customCsv),
    [customCsv]
  );

  // Keep perRoundCategoryIds the same length as numRounds, filling any new
  // slots with a rotating default so every dropdown always has a value.
  useEffect(() => {
    if (categoryMode !== "perRound") return;
    setPerRoundCategoryIds((prev) => {
      const next = prev.slice(0, numRounds);
      while (next.length < numRounds) {
        next.push(ALL_CATEGORIES[next.length % ALL_CATEGORIES.length].id);
      }
      return next;
    });
  }, [categoryMode, numRounds]);

  const toggleCategory = (id) => {
    setSelectedCategoryIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const setPerRoundCategory = (index, id) => {
    setPerRoundCategoryIds((prev) => {
      const next = [...prev];
      next[index] = id;
      return next;
    });
  };

  // Selected categories always resolve in ALL_CATEGORIES order (grouped by
  // pack), regardless of the order they were checked in.
  const pickedCategoryIdsOrdered = useMemo(
    () => ALL_CATEGORIES.filter((c) => selectedCategoryIds.includes(c.id)).map((c) => c.id),
    [selectedCategoryIds]
  );

  const effectiveRoundCount = categoryMode === "pick" ? pickedCategoryIdsOrdered.length : numRounds;

  const roundSummary = useMemo(() => {
    if (questionSource === "custom") {
      if (customQuestions.length === 0) return "Paste your questions above to see round breakdown.";
      const rounds = Math.ceil(customQuestions.length / questionsPerRound);
      return `${rounds} round${rounds === 1 ? "" : "s"} of up to ${questionsPerRound} questions — ${customQuestions.length} questions total.`;
    }
    if (categoryMode === "pick" && effectiveRoundCount === 0) return "Select at least one category.";
    return `${effectiveRoundCount} round${effectiveRoundCount === 1 ? "" : "s"} of ${questionsPerRound} question${questionsPerRound === 1 ? "" : "s"} — ${effectiveRoundCount * questionsPerRound} questions total.`;
  }, [questionSource, customQuestions.length, questionsPerRound, categoryMode, effectiveRoundCount]);

  const isReady = useMemo(() => {
    if (questionSource === "custom") return customQuestions.length > 0 && customErrors.length === 0;
    if (categoryMode === "pick") return pickedCategoryIdsOrdered.length > 0;
    if (categoryMode === "perRound") return perRoundCategoryIds.length === numRounds && perRoundCategoryIds.every(Boolean);
    return true; // random mode is always ready
  }, [questionSource, customQuestions.length, customErrors.length, categoryMode, pickedCategoryIdsOrdered.length, perRoundCategoryIds, numRounds]);

  function buildGame() {
    if (questionSource === "custom") {
      return buildCustomGame(customQuestions, shuffleQuestionOrder, questionsPerRound);
    }
    let categoryIds;
    if (categoryMode === "random") categoryIds = pickRandomCategoryIds(numRounds);
    else if (categoryMode === "pick") categoryIds = pickedCategoryIdsOrdered;
    else categoryIds = perRoundCategoryIds;
    return buildGameFromCategoryIds(categoryIds, { questionsPerRound, difficulty, shuffleQuestionOrder });
  }

  return {
    questionSource,
    setQuestionSource,
    customCsv,
    setCustomCsv,
    customQuestions,
    customErrors,
    categoryMode,
    setCategoryMode,
    selectedCategoryIds,
    toggleCategory,
    pickedCategoryIdsOrdered,
    numRounds,
    setNumRounds,
    perRoundCategoryIds,
    setPerRoundCategory,
    questionsPerRound,
    setQuestionsPerRound,
    difficulty,
    setDifficulty,
    shuffleQuestionOrder,
    setShuffleQuestionOrder,
    roundSummary,
    isReady,
    buildGame,
  };
}
