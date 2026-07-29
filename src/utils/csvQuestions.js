// Parses host-supplied trivia questions pasted as CSV or copied straight
// from a spreadsheet (which pastes as tab-separated text into a textarea).
// Expected columns: Question, Option A, Option B, Option C, Option D, Correct (A-D)

const LETTER_TO_INDEX = { A: 0, B: 1, C: 2, D: 3 };

function splitRow(line) {
  const tabParts = line.split("\t");
  if (tabParts.length >= 6) return tabParts.map((p) => p.trim());
  return line.split(",").map((p) => p.trim());
}

export function parseCustomQuestions(raw) {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const questions = [];
  const errors = [];

  lines.forEach((line, i) => {
    const lineNum = i + 1;
    const fields = splitRow(line);

    // Allow an optional header row, e.g. "Question,Option A,Option B,..."
    if (lineNum === 1 && fields[0]?.toLowerCase() === "question") return;

    if (fields.length < 6) {
      errors.push(
        `Line ${lineNum}: expected 6 columns (question, 4 options, correct letter) — found ${fields.length}.`
      );
      return;
    }

    const [text, a, b, c, d, correctRaw] = fields;
    if (!text || !a || !b || !c || !d) {
      errors.push(`Line ${lineNum}: question text and all 4 options are required.`);
      return;
    }

    const correct = (correctRaw || "").trim().toUpperCase();
    if (!(correct in LETTER_TO_INDEX)) {
      errors.push(`Line ${lineNum}: correct answer must be A, B, C, or D — got "${correctRaw}".`);
      return;
    }

    questions.push({
      text,
      options: [a, b, c, d],
      correctIndex: LETTER_TO_INDEX[correct],
    });
  });

  return { questions, errors };
}
