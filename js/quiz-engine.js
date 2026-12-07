(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.QuizEngine = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const TIMED_EXAM_SECONDS = 60 * 60; // 60 minutes
  const PASS_PERCENTAGE = 70;

  function shuffleArray(items, rng = Math.random) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cloneQuestionForSession(question, shuffleOptions, rng = Math.random) {
    const q = JSON.parse(JSON.stringify(question));
    if (shuffleOptions) {
      if (q.type === "single" || q.type === "multiple") {
        q.options = shuffleArray(q.options, rng);
      } else if (q.type === "matching") {
        q.terms = shuffleArray(q.terms, rng);
      }
    }
    return q;
  }

  function getCategories(bank) {
    const counts = new Map();
    for (const q of bank) {
      counts.set(q.category, (counts.get(q.category) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  function filterQuestions(bank, { typeFilter = "all", category = "all", wrongIds = [] } = {}) {
    const wrongSet = new Set(wrongIds);
    return bank.filter((q) => {
      if (category !== "all" && q.category !== category) return false;
      if (typeFilter === "images" && (!q.images || q.images.length === 0)) return false;
      if (typeFilter === "matching" && q.type !== "matching") return false;
      if (typeFilter === "multiple" && q.type !== "multiple") return false;
      if (typeFilter === "wrong" && !wrongSet.has(q.id)) return false;
      return true;
    });
  }

  function selectExamQuestions(pool, requestedCount, { shuffleQuestions = true, shuffleOptions = true, rng = Math.random } = {}) {
    if (!pool.length) return [];
    const targetCount = Math.max(1, Math.min(requestedCount, pool.length));

    let ordered;
    if (shuffleQuestions) {
      // Pick at most one variant per baseNumber first so a subset doesn't repeat Case 1 & Case 2
      const shuffledPool = shuffleArray(pool, rng);
      const primary = [];
      const secondary = [];
      const seenBase = new Set();
      for (const q of shuffledPool) {
        if (!seenBase.has(q.baseNumber)) {
          seenBase.add(q.baseNumber);
          primary.push(q);
        } else {
          secondary.push(q);
        }
      }
      ordered = primary.concat(secondary).slice(0, targetCount);
    } else {
      ordered = pool.slice(0, targetCount);
    }

    return ordered.map((q) => cloneQuestionForSession(q, shuffleOptions, rng));
  }

  function isQuestionAnswered(question, response) {
    if (!response) return false;
    if (question.type === "single" || question.type === "multiple") {
      return Array.isArray(response) && response.length > 0;
    }
    if (question.type === "matching") {
      if (typeof response !== "object") return false;
      return Object.values(response).some((arr) => Array.isArray(arr) && arr.length > 0);
    }
    return false;
  }

  function gradeQuestion(question, response) {
    const answered = isQuestionAnswered(question, response);

    if (question.type === "single" || question.type === "multiple") {
      const selected = Array.isArray(response) ? response : [];
      const expectedSet = new Set(question.correctOptionIds);
      const selectedSet = new Set(selected);
      const isCorrect =
        answered &&
        selectedSet.size === expectedSet.size &&
        Array.from(expectedSet).every((id) => selectedSet.has(id));

      return {
        status: !answered ? "unanswered" : isCorrect ? "correct" : "wrong",
        isCorrect,
        selectedIds: selected,
        correctIds: question.correctOptionIds.slice(),
      };
    }

    if (question.type === "matching") {
      const respMap = response && typeof response === "object" ? response : {};
      const perTarget = {};
      let allMatch = true;

      for (const target of question.targets) {
        const userList = Array.isArray(respMap[target.id]) ? respMap[target.id] : [];
        if (question.matchingMode === "buckets") {
          const expectedSet = new Set(target.answers);
          const userSet = new Set(userList);
          const ok =
            userList.length === expectedSet.size &&
            userSet.size === expectedSet.size &&
            Array.from(expectedSet).every((val) => userSet.has(val));
          perTarget[target.id] = { ok, userItems: userList.slice(), expectedItems: target.answers.slice() };
          if (!ok) allMatch = false;
        } else {
          const userVal = userList.length > 0 ? userList[0] : null;
          const ok = userVal === target.answer;
          perTarget[target.id] = {
            ok,
            userItems: userVal ? [userVal] : [],
            expectedItems: target.answer ? [target.answer] : [],
          };
          if (!ok) allMatch = false;
        }
      }

      const isCorrect = answered && allMatch;
      return {
        status: !answered ? "unanswered" : isCorrect ? "correct" : "wrong",
        isCorrect,
        perTarget,
      };
    }

    return { status: "unanswered", isCorrect: false };
  }

  function evaluateQuiz(questions, responses, elapsedSeconds, timedOut = false) {
    let correct = 0;
    let wrong = 0;
    let unanswered = 0;
    const categoryStats = new Map();
    const items = [];

    for (const q of questions) {
      const resp = responses[q.id];
      const grade = gradeQuestion(q, resp);
      if (grade.status === "correct") correct++;
      else if (grade.status === "wrong") wrong++;
      else unanswered++;

      if (!categoryStats.has(q.category)) {
        categoryStats.set(q.category, { category: q.category, total: 0, correct: 0 });
      }
      const cs = categoryStats.get(q.category);
      cs.total++;
      if (grade.isCorrect) cs.correct++;

      items.push({ question: q, response: resp, grade });
    }

    const total = questions.length;
    const percentage = total > 0 ? Math.round((correct / total) * 100) : 0;
    const categories = Array.from(categoryStats.values())
      .map((c) => ({ ...c, percentage: c.total ? Math.round((c.correct / c.total) * 100) : 0 }))
      .sort((a, b) => a.percentage - b.percentage || a.category.localeCompare(b.category));

    return {
      total,
      correct,
      wrong,
      unanswered,
      percentage,
      passed: percentage >= PASS_PERCENTAGE,
      elapsedSeconds: Math.max(0, Math.floor(elapsedSeconds || 0)),
      timedOut: Boolean(timedOut),
      categories,
      items,
    };
  }

  function formatTime(totalSeconds) {
    const safe = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return {
    TIMED_EXAM_SECONDS,
    PASS_PERCENTAGE,
    shuffleArray,
    getCategories,
    filterQuestions,
    selectExamQuestions,
    isQuestionAnswered,
    gradeQuestion,
    evaluateQuiz,
    formatTime,
  };
});
