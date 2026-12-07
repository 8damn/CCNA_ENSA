const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const Engine = require("../js/quiz-engine.js");
const QUESTIONS = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "data", "questions.json"), "utf8")
);

test("dataset completeness and asset integrity", () => {
  assert.equal(QUESTIONS.length, 215);
  const byType = { single: 0, multiple: 0, matching: 0 };
  for (const q of QUESTIONS) {
    byType[q.type]++;
    assert.ok(q.prompt && q.prompt.length > 5, `Empty prompt on ${q.id}`);
    assert.ok(Array.isArray(q.segments) && q.segments.length >= 1, `Missing segments on ${q.id}`);
    for (const cb of q.codeBlocks || []) {
      assert.ok(!cb.startsWith("Copy"), `Code block on ${q.id} still starts with Copy`);
    }
    for (const imgPath of [...(q.images || []), ...(q.explanationImages || [])]) {
      const full = path.join(__dirname, "..", imgPath);
      assert.ok(fs.existsSync(full), `Missing image asset ${full}`);
    }
  }
  assert.deepEqual(byType, { single: 174, multiple: 33, matching: 8 });
});

test("timer constant is 60 minutes", () => {
  assert.equal(Engine.TIMED_EXAM_SECONDS, 3600);
  assert.equal(Engine.formatTime(3600), "60:00");
  assert.equal(Engine.formatTime(65), "01:05");
});

test("selectExamQuestions avoids duplicate baseNumber variants when count <= unique bases", () => {
  const chosen = Engine.selectExamQuestions(QUESTIONS, 211, {
    shuffleQuestions: true,
    shuffleOptions: true,
  });
  assert.equal(chosen.length, 211);
  const bases = new Set(chosen.map((q) => q.baseNumber));
  assert.equal(bases.size, 211);

  const all = Engine.selectExamQuestions(QUESTIONS, 215, {
    shuffleQuestions: true,
    shuffleOptions: true,
  });
  assert.equal(all.length, 215);
});

test("gradeQuestion handles single, multiple, slots matching (with empty slots), and buckets matching", () => {
  const qSingle = QUESTIONS.find((q) => q.id === "51");
  assert.equal(qSingle.options.length, 2);
  assert.equal(Engine.gradeQuestion(qSingle, [qSingle.correctOptionIds[0]]).isCorrect, true);
  const wrongId = qSingle.options.find((o) => !qSingle.correctOptionIds.includes(o.id)).id;
  assert.equal(Engine.gradeQuestion(qSingle, [wrongId]).isCorrect, false);

  const qMulti = QUESTIONS.find((q) => q.id === "2");
  assert.equal(qMulti.requiredCount, 2);
  // Partial answer must be wrong
  assert.equal(Engine.gradeQuestion(qMulti, [qMulti.correctOptionIds[0]]).isCorrect, false);
  // Exact set must be correct
  assert.equal(Engine.gradeQuestion(qMulti, qMulti.correctOptionIds.slice()).isCorrect, true);

  // Q37: 6 target slots, 2 must stay empty (answer: null)
  const q37 = QUESTIONS.find((q) => q.id === "37");
  const resp37Ok = {
    t2: ["CPE"],
    t3: ["local loop"],
    t5: ["DTE"],
    t6: ["DCE"],
  };
  const g37Ok = Engine.gradeQuestion(q37, resp37Ok);
  assert.equal(g37Ok.isCorrect, true);
  assert.equal(g37Ok.perTarget.t1.ok, true);
  assert.equal(g37Ok.perTarget.t4.ok, true);

  const resp37Bad = { ...resp37Ok, t1: ["CPE"], t2: [] };
  const g37Bad = Engine.gradeQuestion(q37, resp37Bad);
  assert.equal(g37Bad.isCorrect, false);
  assert.equal(g37Bad.perTarget.t1.ok, false);
  assert.equal(g37Bad.perTarget.t2.ok, false);

  // Q166: buckets matching with 2 items per bucket (order-independent) + 1 unused distractor
  const q166 = QUESTIONS.find((q) => q.id === "166");
  const resp166Ok = {
    b1: ["represents the network edge", "provides network access to the user"],
    b2: ["establishes Layer 3 routing boundaries", "implements network access policy"],
    b3: ["functions as an aggregator for all the campus blocks", "provides high-speed backbone connectivity"],
  };
  assert.equal(Engine.gradeQuestion(q166, resp166Ok).isCorrect, true);

  const resp166Wrong = {
    ...resp166Ok,
    b1: ["represents the network edge", "implements personal firewalls on the client computers"],
  };
  assert.equal(Engine.gradeQuestion(q166, resp166Wrong).isCorrect, false);
});

test("evaluateQuiz aggregates totals, pass threshold, and categories", () => {
  const sample = [
    QUESTIONS.find((q) => q.id === "1"),
    QUESTIONS.find((q) => q.id === "37"),
    QUESTIONS.find((q) => q.id === "48"),
    QUESTIONS.find((q) => q.id === "76"),
  ];
  const responses = {
    [sample[0].id]: sample[0].correctOptionIds.slice(),
    [sample[1].id]: { t2: ["CPE"], t3: ["local loop"], t5: ["DTE"], t6: ["DCE"] },
    [sample[2].id]: { t1: ["POST"], t2: ["GET"], t3: ["DELETE"], t4: ["PUT/PATCH"] }, // swapped GET/POST
    // sample[3] unanswered
  };
  const ev = Engine.evaluateQuiz(sample, responses, 125, false);
  assert.equal(ev.total, 4);
  assert.equal(ev.correct, 2);
  assert.equal(ev.wrong, 1);
  assert.equal(ev.unanswered, 1);
  assert.equal(ev.percentage, 50);
  assert.equal(ev.passed, false);
  assert.equal(ev.elapsedSeconds, 125);
});
