(function () {
  "use strict";

  const BANK = Array.isArray(window.CCNA3_QUESTIONS) ? window.CCNA3_QUESTIONS : [];
  const Engine = window.QuizEngine;
  const STORAGE_KEY = "ccna3_ensa_trainer_v1";

  const state = {
    theme: "dark",
    setup: {
      mode: "timed", // "timed" | "practice"
      typeFilter: "all",
      category: "all",
      count: 60,
      shuffleQuestions: true,
      shuffleOptions: true,
      instantExplain: true,
    },
    history: {
      attempts: 0,
      bestPct: null,
      wrongIds: [],
    },
    session: null,
    results: null,
    reviewFilter: "all",
  };

  let timerHandle = null;

  const $ = (id) => document.getElementById(id);

  const els = {
    setupScreen: $("setup-screen"),
    quizScreen: $("quiz-screen"),
    resultsScreen: $("results-screen"),
    brandHome: $("brand-home"),
    themeToggleBtn: $("theme-toggle-btn"),
    themeIcon: $("theme-icon"),
    quizHudPills: $("quiz-hud-pills"),
    hudModeBadge: $("hud-mode-badge"),
    hudProgressPill: $("hud-progress-pill"),
    hudTimerPill: $("hud-timer-pill"),
    progressBarWrap: $("quiz-progress-bar-wrap"),
    progressBar: $("quiz-progress-bar"),

    // Setup
    bankTotalCount: $("bank-total-count"),
    historyStats: $("history-stats"),
    modeCardTimed: $("mode-card-timed"),
    modeCardPractice: $("mode-card-practice"),
    countPresets: $("count-presets"),
    presetAllBtn: $("preset-all-btn"),
    presetAllNum: $("preset-all-num"),
    questionCountRange: $("question-count-range"),
    questionCountInput: $("question-count-input"),
    filteredAvailabilityNote: $("filtered-availability-note"),
    typeFilterPills: $("type-filter-pills"),
    filterWrongPill: $("filter-wrong-pill"),
    wrongCountBadge: $("wrong-count-badge"),
    categorySelect: $("category-select"),
    optShuffleQuestions: $("opt-shuffle-questions"),
    optShuffleOptions: $("opt-shuffle-options"),
    optPracticeInstant: $("opt-practice-instant"),
    practiceAutoexplainRow: $("practice-autoexplain-row"),
    startQuizBtn: $("start-quiz-btn"),

    // Quiz
    qNumberBadge: $("q-number-badge"),
    qSourceBadge: $("q-source-badge"),
    qTopicBadge: $("q-topic-badge"),
    qTypeBadge: $("q-type-badge"),
    flagBtn: $("flag-btn"),
    flagBtnLabel: $("flag-btn-label"),
    questionSegments: $("question-segments"),
    answerArea: $("answer-area"),
    practiceActionBar: $("practice-action-bar"),
    checkAnswerBtn: $("check-answer-btn"),
    revealAnswerBtn: $("reveal-answer-btn"),
    resetQuestionBtn: $("reset-question-btn"),
    practiceStatusBadge: $("practice-status-badge"),
    explanationBox: $("explanation-box"),
    explanationTopicTag: $("explanation-topic-tag"),
    explanationContent: $("explanation-content"),
    explanationImages: $("explanation-images"),
    prevBtn: $("prev-btn"),
    nextBtn: $("next-btn"),
    navigatorPanel: $("navigator-panel"),
    mobileNavToggle: $("mobile-nav-toggle"),
    mobileNavClose: $("mobile-nav-close"),
    statAnswered: $("stat-answered"),
    statFlagged: $("stat-flagged"),
    statRemaining: $("stat-remaining"),
    navGrid: $("nav-grid"),
    finishQuizBtn: $("finish-quiz-btn"),

    // Results
    scoreRing: $("score-ring"),
    resPct: $("res-pct"),
    resFraction: $("res-fraction"),
    resStatusPill: $("res-status-pill"),
    resHeadline: $("res-headline"),
    resSubtitle: $("res-subtitle"),
    resCorrect: $("res-correct"),
    resWrong: $("res-wrong"),
    resUnanswered: $("res-unanswered"),
    resTime: $("res-time"),
    retryWrongBtn: $("retry-wrong-btn"),
    retakeSameBtn: $("retake-same-btn"),
    backToSetupBtn: $("back-to-setup-btn"),
    categoryBreakdown: $("category-breakdown"),
    reviewFilterPills: $("review-filter-pills"),
    reviewList: $("review-list"),

    // Modals
    confirmModal: $("confirm-modal"),
    confirmModalBody: $("confirm-modal-body"),
    confirmCancelBtn: $("confirm-cancel-btn"),
    confirmSubmitBtn: $("confirm-submit-btn"),
    lightboxModal: $("lightbox-modal"),
    lightboxCloseBtn: $("lightbox-close-btn"),
    lightboxImg: $("lightbox-img"),
  };

  function loadStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed.theme === "light" || parsed.theme === "dark") {
        state.theme = parsed.theme;
      }
      if (parsed.history) {
        state.history.attempts = Number(parsed.history.attempts) || 0;
        state.history.bestPct = typeof parsed.history.bestPct === "number" ? parsed.history.bestPct : null;
        state.history.wrongIds = Array.isArray(parsed.history.wrongIds) ? parsed.history.wrongIds : [];
      }
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }
  }

  function saveStorage() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          theme: state.theme,
          history: state.history,
        })
      );
    } catch (_) {
      // Ignore
    }
  }

  function applyTheme() {
    document.documentElement.setAttribute("data-theme", state.theme);
    els.themeIcon.textContent = state.theme === "dark" ? "☀️" : "🌙";
  }

  function initSetup() {
    els.bankTotalCount.textContent = String(BANK.length);

    // Populate categories dropdown
    const categories = Engine.getCategories(BANK);
    for (const cat of categories) {
      const opt = document.createElement("option");
      opt.value = cat.name;
      opt.textContent = `${cat.name} (${cat.count})`;
      els.categorySelect.appendChild(opt);
    }

    refreshSetupUI();
  }

  function getFilteredPool() {
    return Engine.filterQuestions(BANK, {
      typeFilter: state.setup.typeFilter,
      category: state.setup.category,
      wrongIds: state.history.wrongIds,
    });
  }

  function refreshSetupUI() {
    // History chips
    if (state.history.attempts > 0) {
      els.historyStats.classList.remove("hidden");
      els.historyStats.innerHTML = `
        <div class="stat-chip"><strong>${state.history.attempts}</strong><span>Dokončeno</span></div>
        <div class="stat-chip"><strong>${state.history.bestPct ?? 0}%</strong><span>Nejlepší skóre</span></div>
        <div class="stat-chip"><strong>${state.history.wrongIds.length}</strong><span>K procvičení</span></div>
      `;
    } else {
      els.historyStats.classList.add("hidden");
    }

    // Wrong filter pill visibility
    if (state.history.wrongIds.length > 0) {
      els.filterWrongPill.classList.remove("hidden");
      els.wrongCountBadge.textContent = String(state.history.wrongIds.length);
    } else {
      els.filterWrongPill.classList.add("hidden");
      if (state.setup.typeFilter === "wrong") {
        state.setup.typeFilter = "all";
      }
    }

    // Mode cards
    els.modeCardTimed.classList.toggle("selected", state.setup.mode === "timed");
    els.modeCardPractice.classList.toggle("selected", state.setup.mode === "practice");
    els.practiceAutoexplainRow.classList.toggle("hidden", state.setup.mode !== "practice");

    // Type filter pills
    els.typeFilterPills.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filter === state.setup.typeFilter);
    });

    // Available pool & clamping count
    const pool = getFilteredPool();
    const maxAvail = pool.length;
    els.presetAllNum.textContent = String(maxAvail);

    if (maxAvail === 0) {
      state.setup.count = 0;
      els.questionCountRange.min = "0";
      els.questionCountRange.max = "0";
      els.questionCountRange.value = "0";
      els.questionCountInput.min = "0";
      els.questionCountInput.max = "0";
      els.questionCountInput.value = "0";
      els.startQuizBtn.disabled = true;
      els.filteredAvailabilityNote.textContent = "Pro zvolený filtr nejsou k dispozici žádné otázky.";
    } else {
      if (state.setup.count < 1 || state.setup.count > maxAvail) {
        state.setup.count = Math.min(60, maxAvail);
      }
      els.questionCountRange.min = "1";
      els.questionCountRange.max = String(maxAvail);
      els.questionCountRange.value = String(state.setup.count);
      els.questionCountInput.min = "1";
      els.questionCountInput.max = String(maxAvail);
      els.questionCountInput.value = String(state.setup.count);
      els.startQuizBtn.disabled = false;
      els.filteredAvailabilityNote.textContent =
        maxAvail === BANK.length
          ? `Dostupných je všech ${maxAvail} otázek z oficiální CCNA 3 banky.`
          : `Zvolenému filtru odpovídá ${maxAvail} otázek.`;
    }

    // Presets state
    els.countPresets.querySelectorAll(".preset-btn").forEach((btn) => {
      const val = btn.dataset.count;
      if (val === "all") {
        btn.disabled = maxAvail === 0;
        btn.classList.toggle("active", maxAvail > 0 && state.setup.count === maxAvail);
      } else {
        const num = Number(val);
        btn.disabled = num > maxAvail;
        btn.classList.toggle("active", state.setup.count === num);
      }
    });

    const modeLabel = state.setup.mode === "timed" ? "Časovaný test" : "Practice mód";
    const timeLabel = state.setup.mode === "timed" ? "60:00" : "∞";
    els.startQuizBtn.textContent = `Spustit ${modeLabel} • ${state.setup.count} otázek • ${timeLabel}`;
  }

  function showScreen(name) {
    els.setupScreen.classList.toggle("hidden", name !== "setup");
    els.quizScreen.classList.toggle("hidden", name !== "quiz");
    els.resultsScreen.classList.toggle("hidden", name !== "results");
    els.quizHudPills.classList.toggle("hidden", name !== "quiz");
    els.progressBarWrap.classList.toggle("hidden", name !== "quiz");
    if (name !== "quiz") {
      els.navigatorPanel.classList.remove("open");
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function stopTimer() {
    if (timerHandle) {
      clearInterval(timerHandle);
      timerHandle = null;
    }
  }

  function startSessionWithQuestions(questions, mode) {
    stopTimer();
    state.session = {
      mode,
      questions,
      currentIndex: 0,
      responses: {}, // q.id -> array of optionIds OR { targetId: [term] }
      checked: {}, // q.id -> boolean (practice mode)
      revealed: {}, // q.id -> boolean (practice mode)
      flagged: {}, // q.id -> boolean
      pickedTerm: null, // click-to-assign helper for matching
      startedAtMs: Date.now(),
      elapsedSeconds: 0,
      remainingSeconds: mode === "timed" ? Engine.TIMED_EXAM_SECONDS : null,
      instantExplain: state.setup.instantExplain,
    };

    document.body.classList.toggle("is-practice-mode", mode === "practice");
    document.querySelectorAll(".practice-only-legend").forEach((el) => {
      el.classList.toggle("hidden", mode !== "practice");
    });

    showScreen("quiz");
    renderQuizHUD();
    renderNavigator();
    renderCurrentQuestion();
    startTimer();
  }

  function startQuizFromSetup() {
    const pool = getFilteredPool();
    const chosen = Engine.selectExamQuestions(pool, state.setup.count, {
      shuffleQuestions: state.setup.shuffleQuestions,
      shuffleOptions: state.setup.shuffleOptions,
    });
    if (!chosen.length) return;
    startSessionWithQuestions(chosen, state.setup.mode);
  }

  function startTimer() {
    stopTimer();
    timerHandle = setInterval(() => {
      if (!state.session) return;
      const elapsed = Math.floor((Date.now() - state.session.startedAtMs) / 1000);
      state.session.elapsedSeconds = elapsed;

      if (state.session.mode === "timed") {
        const rem = Math.max(0, Engine.TIMED_EXAM_SECONDS - elapsed);
        state.session.remainingSeconds = rem;
        updateTimerPill();
        if (rem <= 0) {
          stopTimer();
          finishQuiz(true);
        }
      } else {
        updateTimerPill();
      }
    }, 500);
  }

  function updateTimerPill() {
    const s = state.session;
    if (!s) return;
    els.hudTimerPill.classList.remove("timer-warn", "timer-danger");
    if (s.mode === "timed") {
      els.hudTimerPill.textContent = `⏱️ ${Engine.formatTime(s.remainingSeconds)}`;
      if (s.remainingSeconds <= 120) {
        els.hudTimerPill.classList.add("timer-danger");
      } else if (s.remainingSeconds <= 600) {
        els.hudTimerPill.classList.add("timer-warn");
      }
    } else {
      els.hudTimerPill.textContent = `♾️ Bez limitu (${Engine.formatTime(s.elapsedSeconds)})`;
    }
  }

  function renderQuizHUD() {
    const s = state.session;
    if (!s) return;
    els.hudModeBadge.textContent = s.mode === "timed" ? "Časovaný test (60 min)" : "Practice mód";
    const total = s.questions.length;
    const answeredCount = s.questions.filter((q) => Engine.isQuestionAnswered(q, s.responses[q.id])).length;
    els.hudProgressPill.textContent = `Zodpovězeno ${answeredCount} / ${total}`;
    const pct = total ? Math.round((answeredCount / total) * 100) : 0;
    els.progressBar.style.width = `${pct}%`;
    updateTimerPill();
  }

  function renderQuestionSegments(container, question) {
    container.innerHTML = "";
    const segs = question.segments && question.segments.length ? question.segments : [{ kind: "text", value: question.prompt }];
    for (const seg of segs) {
      if (seg.kind === "text") {
        const p = document.createElement("p");
        p.className = "q-text";
        p.textContent = seg.value;
        container.appendChild(p);
      } else if (seg.kind === "code") {
        const pre = document.createElement("pre");
        pre.className = "q-code";
        pre.textContent = seg.value;
        container.appendChild(pre);
      } else if (seg.kind === "image") {
        const wrap = document.createElement("div");
        wrap.className = "exhibit-wrap";
        wrap.title = "Kliknutím zvětšíte obrázek";
        const img = document.createElement("img");
        img.src = seg.value;
        img.alt = `Diagram k otázce ${question.baseNumber}`;
        const cap = document.createElement("span");
        cap.className = "exhibit-caption";
        cap.textContent = "Klikněte pro zvětšení";
        wrap.appendChild(img);
        wrap.appendChild(cap);
        wrap.addEventListener("click", () => openLightbox(seg.value));
        container.appendChild(wrap);
      }
    }
  }

  function getTypeBadgeInfo(q) {
    if (q.type === "matching") {
      return { text: "Párování (Drag & Drop)", cls: "q-type-pill type-match" };
    }
    if (q.type === "multiple") {
      return { text: `Vyber ${q.requiredCount}`, cls: "q-type-pill type-multi" };
    }
    return { text: "Jedna odpověď", cls: "q-type-pill" };
  }

  function renderCurrentQuestion() {
    const s = state.session;
    const q = s.questions[s.currentIndex];
    s.pickedTerm = null;

    els.qNumberBadge.textContent = `Otázka ${s.currentIndex + 1} / ${s.questions.length}`;
    els.qSourceBadge.textContent = q.variant ? `#${q.baseNumber} (${q.variant})` : `#${q.baseNumber}`;
    els.qTopicBadge.textContent = q.topic ? `Topic ${q.topic} • ${q.category}` : q.category;

    const badge = getTypeBadgeInfo(q);
    els.qTypeBadge.textContent = badge.text;
    els.qTypeBadge.className = badge.cls;

    const isFlagged = Boolean(s.flagged[q.id]);
    els.flagBtn.classList.toggle("flagged", isFlagged);
    els.flagBtnLabel.textContent = isFlagged ? "Označeno" : "Označit";

    renderQuestionSegments(els.questionSegments, q);

    const isChecked = s.mode === "practice" && (s.checked[q.id] || s.revealed[q.id]);
    const grade = isChecked ? Engine.gradeQuestion(q, s.responses[q.id]) : null;

    if (q.type === "single" || q.type === "multiple") {
      renderChoiceOptions(q, s.responses[q.id] || [], isChecked, grade);
    } else {
      renderMatchingBoard(q, s.responses[q.id] || {}, isChecked, grade);
    }

    // Practice action bar & explanation
    if (s.mode === "practice") {
      els.practiceActionBar.classList.remove("hidden");
      const answered = Engine.isQuestionAnswered(q, s.responses[q.id]);
      els.checkAnswerBtn.disabled = !answered || isChecked;
      els.revealAnswerBtn.disabled = isChecked;
      els.resetQuestionBtn.classList.toggle("hidden", !isChecked);

      if (isChecked && grade) {
        els.practiceStatusBadge.classList.remove("hidden", "is-correct", "is-wrong");
        if (s.revealed[q.id] && !s.checked[q.id]) {
          els.practiceStatusBadge.textContent = "Řešení zobrazeno";
          els.practiceStatusBadge.classList.add("is-wrong");
        } else if (grade.isCorrect) {
          els.practiceStatusBadge.textContent = "✓ Správně";
          els.practiceStatusBadge.classList.add("is-correct");
        } else {
          els.practiceStatusBadge.textContent = "✕ Chybně";
          els.practiceStatusBadge.classList.add("is-wrong");
        }
      } else {
        els.practiceStatusBadge.classList.add("hidden");
      }

      if (isChecked && (s.instantExplain || s.revealed[q.id])) {
        renderExplanation(q);
      } else {
        els.explanationBox.classList.add("hidden");
      }
    } else {
      els.practiceActionBar.classList.add("hidden");
      els.explanationBox.classList.add("hidden");
    }

    // Footer buttons
    els.prevBtn.disabled = s.currentIndex === 0;
    const isLast = s.currentIndex === s.questions.length - 1;
    els.nextBtn.textContent = isLast ? "Odevzdat test →" : "Další →";

    renderQuizHUD();
    renderNavigator();
  }

  function renderChoiceOptions(q, selectedIds, isLocked, grade) {
    els.answerArea.innerHTML = "";
    const selectedSet = new Set(selectedIds);
    const correctSet = new Set(q.correctOptionIds);

    if (q.type === "multiple") {
      const hint = document.createElement("div");
      hint.className = "selection-hint";
      hint.textContent = `Vyberte ${q.requiredCount} odpovědi (vybráno ${selectedIds.length} z ${q.requiredCount})`;
      els.answerArea.appendChild(hint);
    }

    const list = document.createElement("div");
    list.className = "options-list";

    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    q.options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "option-btn" + (q.type === "multiple" ? " multi" : "");
      const isSelected = selectedSet.has(opt.id);
      if (isSelected) btn.classList.add("selected");

      if (isLocked && grade) {
        btn.disabled = true;
        const isCorrectOpt = correctSet.has(opt.id);
        if (isCorrectOpt && isSelected) {
          btn.classList.add("opt-correct");
        } else if (!isCorrectOpt && isSelected) {
          btn.classList.add("opt-wrong");
        } else if (isCorrectOpt && !isSelected) {
          btn.classList.add("opt-missed");
        }
      }

      const marker = document.createElement("span");
      marker.className = "option-marker";
      marker.textContent = letters[idx] || String(idx + 1);

      const txt = document.createElement("span");
      txt.className = "option-text";
      txt.textContent = opt.text;

      btn.appendChild(marker);
      btn.appendChild(txt);

      if (!isLocked) {
        btn.addEventListener("click", () => toggleChoiceOption(q, opt.id));
      }
      list.appendChild(btn);
    });

    els.answerArea.appendChild(list);
  }

  function toggleChoiceOption(q, optionId) {
    const s = state.session;
    const prev = Array.isArray(s.responses[q.id]) ? s.responses[q.id].slice() : [];
    if (q.type === "single") {
      s.responses[q.id] = [optionId];
    } else {
      const idx = prev.indexOf(optionId);
      if (idx >= 0) {
        prev.splice(idx, 1);
      } else {
        prev.push(optionId);
      }
      s.responses[q.id] = prev;
    }
    renderCurrentQuestion();
  }

  function getPlacedTermsSet(respMap) {
    const placed = new Set();
    for (const arr of Object.values(respMap || {})) {
      if (Array.isArray(arr)) {
        for (const item of arr) placed.add(item);
      }
    }
    return placed;
  }

  function assignTermToTarget(q, term, targetId) {
    const s = state.session;
    const map = s.responses[q.id] ? JSON.parse(JSON.stringify(s.responses[q.id])) : {};

    // Remove term from wherever it currently is
    for (const key of Object.keys(map)) {
      if (Array.isArray(map[key])) {
        map[key] = map[key].filter((t) => t !== term);
      }
    }

    const targetObj = q.targets.find((t) => t.id === targetId);
    if (!targetObj) return;

    if (!Array.isArray(map[targetId])) map[targetId] = [];

    if (q.matchingMode === "buckets") {
      const cap = targetObj.capacity || 2;
      if (map[targetId].length >= cap) {
        // Replace oldest in bucket if full
        map[targetId].shift();
      }
      map[targetId].push(term);
    } else {
      // Single slot replaces existing item back into bank
      map[targetId] = [term];
    }

    s.responses[q.id] = map;
    s.pickedTerm = null;
    renderCurrentQuestion();
  }

  function removeTermFromTarget(q, term, targetId) {
    const s = state.session;
    const map = s.responses[q.id] ? JSON.parse(JSON.stringify(s.responses[q.id])) : {};
    if (Array.isArray(map[targetId])) {
      map[targetId] = map[targetId].filter((t) => t !== term);
    }
    s.responses[q.id] = map;
    s.pickedTerm = null;
    renderCurrentQuestion();
  }

  function createTermChip(term, isPlaced, isLocked, q, currentTargetId) {
    const chip = document.createElement("div");
    chip.className = "term-chip" + (isPlaced ? " placed" : "");
    if (!isLocked && state.session.pickedTerm === term) {
      chip.classList.add("active-pick");
    }
    chip.draggable = !isLocked;

    const label = document.createElement("span");
    label.textContent = term;
    chip.appendChild(label);

    if (!isLocked) {
      chip.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", term);
        e.dataTransfer.effectAllowed = "move";
        state.session.pickedTerm = term;
      });

      chip.addEventListener("click", (e) => {
        e.stopPropagation();
        if (isPlaced && state.session.pickedTerm === null) {
          removeTermFromTarget(q, term, currentTargetId);
          return;
        }
        state.session.pickedTerm = state.session.pickedTerm === term ? null : term;
        renderCurrentQuestion();
      });

      if (isPlaced) {
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "chip-remove";
        rm.title = "Vrátit zpět do nabídky";
        rm.textContent = "×";
        rm.addEventListener("click", (e) => {
          e.stopPropagation();
          removeTermFromTarget(q, term, currentTargetId);
        });
        chip.appendChild(rm);
      }
    }

    return chip;
  }

  function renderMatchingBoard(q, respMap, isLocked, grade) {
    els.answerArea.innerHTML = "";
    const wrap = document.createElement("div");
    wrap.className = "matching-wrapper";

    // Banner with instruction + reset
    const banner = document.createElement("div");
    banner.className = "matching-banner";
    const noteText = document.createElement("span");
    noteText.textContent = `${q.matchingNote || "Přiřaďte pojmy k odpovídajícím popisům."} (Přetáhněte myší nebo klikněte na pojem a poté na cílové pole.)`;
    banner.appendChild(noteText);

    if (!isLocked && Engine.isQuestionAnswered(q, respMap)) {
      const clearBtn = document.createElement("button");
      clearBtn.type = "button";
      clearBtn.className = "btn btn-ghost";
      clearBtn.style.padding = "5px 10px";
      clearBtn.style.fontSize = "0.8rem";
      clearBtn.textContent = "Vymazat vše";
      clearBtn.addEventListener("click", () => {
        state.session.responses[q.id] = {};
        state.session.pickedTerm = null;
        renderCurrentQuestion();
      });
      banner.appendChild(clearBtn);
    }
    wrap.appendChild(banner);

    const board = document.createElement("div");
    board.className = "matching-board";

    // Left Column: Bank
    const bankCol = document.createElement("div");
    bankCol.className = "bank-column";
    const bankTitle = document.createElement("div");
    bankTitle.className = "matching-col-title";
    bankTitle.textContent = "Dostupné pojmy";
    bankCol.appendChild(bankTitle);

    const bankBox = document.createElement("div");
    bankBox.className = "term-bank";
    const placedSet = getPlacedTermsSet(respMap);
    const availableTerms = q.terms.filter((t) => !placedSet.has(t));

    if (availableTerms.length === 0) {
      const empty = document.createElement("div");
      empty.className = "drop-placeholder";
      empty.textContent = "Všechny pojmy jsou umístěny";
      bankBox.appendChild(empty);
    } else {
      for (const term of availableTerms) {
        bankBox.appendChild(createTermChip(term, false, isLocked, q, null));
      }
    }

    if (!isLocked) {
      bankBox.addEventListener("dragover", (e) => {
        e.preventDefault();
        bankBox.classList.add("drag-over");
      });
      bankBox.addEventListener("dragleave", () => bankBox.classList.remove("drag-over"));
      bankBox.addEventListener("drop", (e) => {
        e.preventDefault();
        bankBox.classList.remove("drag-over");
        const term = e.dataTransfer.getData("text/plain") || state.session.pickedTerm;
        if (!term) return;
        const map = state.session.responses[q.id] ? JSON.parse(JSON.stringify(state.session.responses[q.id])) : {};
        for (const k of Object.keys(map)) {
          if (Array.isArray(map[k])) map[k] = map[k].filter((x) => x !== term);
        }
        state.session.responses[q.id] = map;
        state.session.pickedTerm = null;
        renderCurrentQuestion();
      });
    }

    bankCol.appendChild(bankBox);

    // Right Column: Targets
    const targetsCol = document.createElement("div");
    targetsCol.className = "targets-column";
    const targetsTitle = document.createElement("div");
    targetsTitle.className = "matching-col-title";
    targetsTitle.textContent = q.matchingMode === "buckets" ? "Vrstvy (každá přijímá 2 funkce)" : "Cílové popisy";
    targetsCol.appendChild(targetsTitle);

    for (const target of q.targets) {
      const card = document.createElement("div");
      card.className = "target-card";

      const targetResult = isLocked && grade && grade.perTarget ? grade.perTarget[target.id] : null;
      if (targetResult) {
        card.classList.add(targetResult.ok ? "target-correct" : "target-wrong");
      }

      const promptDiv = document.createElement("div");
      promptDiv.className = "target-prompt";
      const promptTxt = document.createElement("span");
      promptTxt.textContent = target.prompt;
      promptDiv.appendChild(promptTxt);

      const currentItems = Array.isArray(respMap[target.id]) ? respMap[target.id] : [];
      if (q.matchingMode === "buckets") {
        const capBadge = document.createElement("span");
        capBadge.className = "q-topic-pill";
        capBadge.textContent = `${currentItems.length} / ${target.capacity || 2}`;
        promptDiv.appendChild(capBadge);
      }
      card.appendChild(promptDiv);

      const zone = document.createElement("div");
      zone.className = "drop-zone";
      if (!isLocked) {
        zone.classList.add("clickable");
        if (state.session.pickedTerm) {
          zone.classList.add("ready-target");
        }
      }

      if (currentItems.length === 0) {
        const ph = document.createElement("div");
        ph.className = "drop-placeholder";
        ph.textContent = isLocked ? "(Prázdné)" : state.session.pickedTerm ? "Klikněte pro vložení vybraného pojmu" : "Přetáhněte pojem sem";
        zone.appendChild(ph);
      } else {
        for (const item of currentItems) {
          zone.appendChild(createTermChip(item, true, isLocked, q, target.id));
        }
      }

      if (!isLocked) {
        zone.addEventListener("dragover", (e) => {
          e.preventDefault();
          zone.classList.add("drag-over");
        });
        zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
        zone.addEventListener("drop", (e) => {
          e.preventDefault();
          zone.classList.remove("drag-over");
          const term = e.dataTransfer.getData("text/plain") || state.session.pickedTerm;
          if (term) assignTermToTarget(q, term, target.id);
        });
        zone.addEventListener("click", () => {
          if (state.session.pickedTerm) {
            assignTermToTarget(q, state.session.pickedTerm, target.id);
          }
        });
      }

      card.appendChild(zone);

      if (targetResult && !targetResult.ok) {
        const exp = document.createElement("div");
        exp.className = "target-expected";
        exp.textContent =
          targetResult.expectedItems.length > 0
            ? `Správně: ${targetResult.expectedItems.join(" • ")}`
            : "Správně: (ponechat prázdné)";
        card.appendChild(exp);
      }

      targetsCol.appendChild(card);
    }

    board.appendChild(bankCol);
    board.appendChild(targetsCol);
    wrap.appendChild(board);
    els.answerArea.appendChild(wrap);
  }

  function renderExplanation(q) {
    const hasText = Boolean(q.explanation && q.explanation.trim());
    const hasImgs = Boolean(q.explanationImages && q.explanationImages.length);
    if (!hasText && !hasImgs && q.type !== "matching") {
      els.explanationBox.classList.add("hidden");
      return;
    }

    els.explanationBox.classList.remove("hidden");
    els.explanationTopicTag.textContent = q.topic ? `Topic ${q.topic}` : q.category;

    if (hasText) {
      els.explanationContent.textContent = q.explanation;
    } else if (q.type === "matching") {
      const lines = q.targets.map((t) => {
        const ans = q.matchingMode === "buckets" ? t.answers.join(", ") : t.answer || "(neobsazeno)";
        return `• ${t.prompt} → ${ans}`;
      });
      els.explanationContent.textContent = lines.join("\n");
    } else {
      els.explanationContent.textContent = "";
    }

    els.explanationImages.innerHTML = "";
    if (hasImgs) {
      for (const src of q.explanationImages) {
        const wrap = document.createElement("div");
        wrap.className = "exhibit-wrap";
        const img = document.createElement("img");
        img.src = src;
        img.alt = "Ilustrace k vysvětlení";
        wrap.appendChild(img);
        wrap.addEventListener("click", () => openLightbox(src));
        els.explanationImages.appendChild(wrap);
      }
    }
  }

  function renderNavigator() {
    const s = state.session;
    if (!s) return;

    let answered = 0;
    let flagged = 0;
    els.navGrid.innerHTML = "";

    s.questions.forEach((q, idx) => {
      const isAns = Engine.isQuestionAnswered(q, s.responses[q.id]);
      const isFlag = Boolean(s.flagged[q.id]);
      if (isAns) answered++;
      if (isFlag) flagged++;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-num";
      btn.textContent = String(idx + 1);

      if (idx === s.currentIndex) btn.classList.add("current");
      if (isFlag) btn.classList.add("flagged");

      if (s.mode === "practice" && (s.checked[q.id] || s.revealed[q.id])) {
        const g = Engine.gradeQuestion(q, s.responses[q.id]);
        btn.classList.add(g.isCorrect ? "checked-correct" : "checked-wrong");
      } else if (isAns) {
        btn.classList.add("answered");
      }

      btn.addEventListener("click", () => {
        s.currentIndex = idx;
        els.navigatorPanel.classList.remove("open");
        renderCurrentQuestion();
      });

      els.navGrid.appendChild(btn);
    });

    els.statAnswered.textContent = String(answered);
    els.statFlagged.textContent = String(flagged);
    els.statRemaining.textContent = String(s.questions.length - answered);
  }

  function requestFinishQuiz() {
    const s = state.session;
    if (!s) return;
    const answered = s.questions.filter((q) => Engine.isQuestionAnswered(q, s.responses[q.id])).length;
    const unans = s.questions.length - answered;
    const flagged = s.questions.filter((q) => s.flagged[q.id]).length;

    if (unans > 0 || flagged > 0) {
      const parts = [];
      if (unans > 0) parts.push(`nezodpovězených otázek: ${unans}`);
      if (flagged > 0) parts.push(`označených k revizi: ${flagged}`);
      els.confirmModalBody.textContent = `Zbývá ${parts.join(" a ")}. Chcete test přesto ukončit a vyhodnotit?`;
      els.confirmModal.classList.remove("hidden");
    } else {
      finishQuiz(false);
    }
  }

  function finishQuiz(timedOut) {
    stopTimer();
    els.confirmModal.classList.add("hidden");
    const s = state.session;
    if (!s) return;

    const elapsed = Math.floor((Date.now() - s.startedAtMs) / 1000);
    const finalElapsed = s.mode === "timed" ? Math.min(Engine.TIMED_EXAM_SECONDS, elapsed) : elapsed;
    const evalRes = Engine.evaluateQuiz(s.questions, s.responses, finalElapsed, timedOut);

    // Update persistent history
    state.history.attempts += 1;
    if (state.history.bestPct === null || evalRes.percentage > state.history.bestPct) {
      state.history.bestPct = evalRes.percentage;
    }
    const wrongSet = new Set(state.history.wrongIds);
    for (const item of evalRes.items) {
      if (item.grade.isCorrect) {
        wrongSet.delete(item.question.id);
      } else {
        wrongSet.add(item.question.id);
      }
    }
    state.history.wrongIds = Array.from(wrongSet);
    saveStorage();

    state.results = {
      eval: evalRes,
      sessionQuestions: s.questions,
      flagged: { ...s.flagged },
      mode: s.mode,
    };
    state.reviewFilter = "all";

    renderResultsScreen();
    showScreen("results");
  }

  function renderResultsScreen() {
    const r = state.results;
    if (!r) return;
    const ev = r.eval;

    els.scoreRing.style.setProperty("--pct", String(ev.percentage));
    els.resPct.textContent = `${ev.percentage}%`;
    els.resFraction.textContent = `${ev.correct} / ${ev.total}`;

    els.resStatusPill.className = "result-status-pill " + (ev.passed ? "pass" : "fail");
    els.resStatusPill.textContent = ev.passed ? "Úspěšně složeno (≥ 70 %)" : "Pod hranicí 70 %";

    els.resHeadline.textContent = ev.timedOut
      ? "Čas vypršel — test byl automaticky vyhodnocen"
      : ev.passed
      ? "Skvělá práce! Test dokončen"
      : "Test dokončen — doporučujeme procvičit chyby";

    els.resSubtitle.textContent = `Režim: ${r.mode === "timed" ? "Časovaný test (60 min)" : "Practice mód (bez limitu)"}`;
    els.resCorrect.textContent = String(ev.correct);
    els.resWrong.textContent = String(ev.wrong);
    els.resUnanswered.textContent = String(ev.unanswered);
    els.resTime.textContent = Engine.formatTime(ev.elapsedSeconds);

    const wrongItems = ev.items.filter((it) => !it.grade.isCorrect);
    if (wrongItems.length > 0) {
      els.retryWrongBtn.classList.remove("hidden");
      els.retryWrongBtn.textContent = `Procvičit chybné otázky (${wrongItems.length})`;
    } else {
      els.retryWrongBtn.classList.add("hidden");
    }

    // Category breakdown
    els.categoryBreakdown.innerHTML = "";
    for (const cat of ev.categories) {
      const item = document.createElement("div");
      item.className = "breakdown-item";
      item.innerHTML = `
        <div class="breakdown-top">
          <span>${escapeHtml(cat.category)}</span>
          <span>${cat.correct}/${cat.total} (${cat.percentage}%)</span>
        </div>
        <div class="breakdown-bar"><div class="breakdown-fill" style="width:${cat.percentage}%"></div></div>
      `;
      els.categoryBreakdown.appendChild(item);
    }

    renderReviewList();
  }

  function renderReviewList() {
    const r = state.results;
    if (!r) return;

    els.reviewFilterPills.querySelectorAll(".filter-pill").forEach((b) => {
      b.classList.toggle("active", b.dataset.rfilter === state.reviewFilter);
    });

    const filtered = r.eval.items.filter((it) => {
      if (state.reviewFilter === "wrong") return !it.grade.isCorrect;
      if (state.reviewFilter === "correct") return it.grade.isCorrect;
      if (state.reviewFilter === "flagged") return Boolean(r.flagged[it.question.id]);
      return true;
    });

    els.reviewList.innerHTML = "";
    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "panel";
      empty.textContent = "Pro vybraný filtr nejsou žádné otázky.";
      els.reviewList.appendChild(empty);
      return;
    }

    filtered.forEach((it) => {
      const q = it.question;
      const g = it.grade;
      const origIndex = r.eval.items.indexOf(it) + 1;

      const card = document.createElement("article");
      card.className = `review-card ${g.isCorrect ? "rev-correct" : "rev-wrong"}`;

      const meta = document.createElement("div");
      meta.className = "question-meta";
      const statusTxt =
        g.status === "correct" ? "✓ Správně" : g.status === "wrong" ? "✕ Chybně" : "○ Nezodpovězeno";
      const statusCls = g.isCorrect ? "tag-ok" : "tag-bad";
      const varTxt = q.variant ? ` (${q.variant})` : "";
      meta.innerHTML = `
        <div class="meta-left">
          <span class="q-badge">Otázka ${origIndex}</span>
          <span class="q-source-id">#${q.baseNumber}${escapeHtml(varTxt)}</span>
          <span class="q-topic-pill">${q.topic ? `Topic ${escapeHtml(q.topic)} • ` : ""}${escapeHtml(q.category)}</span>
        </div>
        <div class="meta-right">
          ${r.flagged[q.id] ? '<span class="q-topic-pill">⚑ Označeno</span>' : ""}
          <span class="${statusCls}">${statusTxt}</span>
        </div>
      `;
      card.appendChild(meta);

      const body = document.createElement("div");
      body.className = "question-body";
      renderQuestionSegments(body, q);
      card.appendChild(body);

      if (q.type === "single" || q.type === "multiple") {
        const list = document.createElement("div");
        list.className = "options-list";
        const selectedSet = new Set(g.selectedIds || []);
        const correctSet = new Set(q.correctOptionIds);
        const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

        q.options.forEach((opt, idx) => {
          const row = document.createElement("div");
          row.className = "option-btn" + (q.type === "multiple" ? " multi" : "");
          row.style.cursor = "default";
          const isSel = selectedSet.has(opt.id);
          const isCor = correctSet.has(opt.id);
          if (isCor && isSel) row.classList.add("opt-correct");
          else if (!isCor && isSel) row.classList.add("opt-wrong");
          else if (isCor && !isSel) row.classList.add("opt-missed");

          const marker = document.createElement("span");
          marker.className = "option-marker";
          marker.textContent = letters[idx] || String(idx + 1);
          const txt = document.createElement("span");
          txt.className = "option-text";
          txt.textContent = opt.text;
          row.appendChild(marker);
          row.appendChild(txt);
          list.appendChild(row);
        });
        card.appendChild(list);
      } else {
        const table = document.createElement("table");
        table.className = "review-match-table";
        table.innerHTML = `<thead><tr><th>Popis / Cíl</th><th>Vaše odpověď</th><th>Správná odpověď</th></tr></thead>`;
        const tbody = document.createElement("tbody");
        for (const t of q.targets) {
          const tr = document.createElement("tr");
          const pt = g.perTarget[t.id];
          const userStr = pt.userItems.length ? pt.userItems.join(", ") : "(prázdné)";
          const expStr = pt.expectedItems.length ? pt.expectedItems.join(", ") : "(ponechat prázdné)";
          tr.innerHTML = `
            <td>${escapeHtml(t.prompt)}</td>
            <td class="${pt.ok ? "tag-ok" : "tag-bad"}">${escapeHtml(userStr)}</td>
            <td class="tag-ok">${escapeHtml(expStr)}</td>
          `;
          tbody.appendChild(tr);
        }
        table.appendChild(tbody);
        card.appendChild(table);
      }

      if (q.explanation || (q.explanationImages && q.explanationImages.length)) {
        const expBox = document.createElement("div");
        expBox.className = "explanation-box";
        expBox.innerHTML = `
          <div class="explanation-header">
            <strong>Vysvětlení</strong>
            <span class="explanation-topic">${q.topic ? `Topic ${escapeHtml(q.topic)}` : ""}</span>
          </div>
          <div class="explanation-content">${escapeHtml(q.explanation || "")}</div>
        `;
        if (q.explanationImages && q.explanationImages.length) {
          const imgWrap = document.createElement("div");
          imgWrap.className = "explanation-images";
          for (const src of q.explanationImages) {
            const w = document.createElement("div");
            w.className = "exhibit-wrap";
            const img = document.createElement("img");
            img.src = src;
            img.alt = "Ilustrace k vysvětlení";
            w.appendChild(img);
            w.addEventListener("click", () => openLightbox(src));
            imgWrap.appendChild(w);
          }
          expBox.appendChild(imgWrap);
        }
        card.appendChild(expBox);
      }

      els.reviewList.appendChild(card);
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function openLightbox(src) {
    els.lightboxImg.src = src;
    els.lightboxModal.classList.remove("hidden");
  }

  function closeLightbox() {
    els.lightboxModal.classList.add("hidden");
    els.lightboxImg.src = "";
  }

  function wireEvents() {
    els.themeToggleBtn.addEventListener("click", () => {
      state.theme = state.theme === "dark" ? "light" : "dark";
      applyTheme();
      saveStorage();
    });

    els.brandHome.addEventListener("click", () => {
      if (state.session && !els.quizScreen.classList.contains("hidden")) {
        if (!confirm("Opustit rozdělaný test a vrátit se na nastavení?")) return;
      }
      stopTimer();
      state.session = null;
      refreshSetupUI();
      showScreen("setup");
    });

    // Mode selection
    [els.modeCardTimed, els.modeCardPractice].forEach((card) => {
      card.addEventListener("click", () => {
        state.setup.mode = card.dataset.mode;
        refreshSetupUI();
      });
    });

    // Presets
    els.countPresets.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const poolLen = getFilteredPool().length;
        state.setup.count = btn.dataset.count === "all" ? poolLen : Number(btn.dataset.count);
        refreshSetupUI();
      });
    });

    // Range & numeric input
    els.questionCountRange.addEventListener("input", (e) => {
      state.setup.count = Number(e.target.value);
      refreshSetupUI();
    });
    els.questionCountInput.addEventListener("change", (e) => {
      const maxAvail = getFilteredPool().length;
      const val = Math.max(1, Math.min(maxAvail || 1, Number(e.target.value) || 1));
      state.setup.count = val;
      refreshSetupUI();
    });

    // Filters
    els.typeFilterPills.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.setup.typeFilter = btn.dataset.filter;
        refreshSetupUI();
      });
    });
    els.categorySelect.addEventListener("change", (e) => {
      state.setup.category = e.target.value;
      refreshSetupUI();
    });

    els.optShuffleQuestions.addEventListener("change", (e) => {
      state.setup.shuffleQuestions = e.target.checked;
    });
    els.optShuffleOptions.addEventListener("change", (e) => {
      state.setup.shuffleOptions = e.target.checked;
    });
    els.optPracticeInstant.addEventListener("change", (e) => {
      state.setup.instantExplain = e.target.checked;
    });

    els.startQuizBtn.addEventListener("click", startQuizFromSetup);

    // Quiz actions
    els.flagBtn.addEventListener("click", () => {
      const s = state.session;
      if (!s) return;
      const q = s.questions[s.currentIndex];
      s.flagged[q.id] = !s.flagged[q.id];
      renderCurrentQuestion();
    });

    els.checkAnswerBtn.addEventListener("click", () => {
      const s = state.session;
      if (!s || s.mode !== "practice") return;
      const q = s.questions[s.currentIndex];
      s.checked[q.id] = true;
      renderCurrentQuestion();
    });

    els.revealAnswerBtn.addEventListener("click", () => {
      const s = state.session;
      if (!s || s.mode !== "practice") return;
      const q = s.questions[s.currentIndex];
      s.revealed[q.id] = true;
      renderCurrentQuestion();
    });

    els.resetQuestionBtn.addEventListener("click", () => {
      const s = state.session;
      if (!s || s.mode !== "practice") return;
      const q = s.questions[s.currentIndex];
      delete s.checked[q.id];
      delete s.revealed[q.id];
      delete s.responses[q.id];
      renderCurrentQuestion();
    });

    els.prevBtn.addEventListener("click", () => {
      if (state.session && state.session.currentIndex > 0) {
        state.session.currentIndex -= 1;
        renderCurrentQuestion();
      }
    });

    els.nextBtn.addEventListener("click", () => {
      const s = state.session;
      if (!s) return;
      if (s.currentIndex < s.questions.length - 1) {
        s.currentIndex += 1;
        renderCurrentQuestion();
      } else {
        requestFinishQuiz();
      }
    });

    els.finishQuizBtn.addEventListener("click", requestFinishQuiz);
    els.mobileNavToggle.addEventListener("click", () => els.navigatorPanel.classList.add("open"));
    els.mobileNavClose.addEventListener("click", () => els.navigatorPanel.classList.remove("open"));

    // Confirm modal
    els.confirmCancelBtn.addEventListener("click", () => els.confirmModal.classList.add("hidden"));
    els.confirmSubmitBtn.addEventListener("click", () => finishQuiz(false));

    // Lightbox modal
    els.lightboxCloseBtn.addEventListener("click", closeLightbox);
    els.lightboxModal.addEventListener("click", (e) => {
      if (e.target === els.lightboxModal) closeLightbox();
    });

    // Results actions
    els.retryWrongBtn.addEventListener("click", () => {
      const r = state.results;
      if (!r) return;
      const wrongQs = r.eval.items
        .filter((it) => !it.grade.isCorrect)
        .map((it) => BANK.find((b) => b.id === it.question.id))
        .filter(Boolean);
      const prepared = Engine.selectExamQuestions(wrongQs, wrongQs.length, {
        shuffleQuestions: state.setup.shuffleQuestions,
        shuffleOptions: state.setup.shuffleOptions,
      });
      startSessionWithQuestions(prepared, "practice");
    });

    els.retakeSameBtn.addEventListener("click", () => {
      const r = state.results;
      if (!r) return;
      const sameQs = r.sessionQuestions
        .map((sq) => BANK.find((b) => b.id === sq.id))
        .filter(Boolean);
      const prepared = Engine.selectExamQuestions(sameQs, sameQs.length, {
        shuffleQuestions: false,
        shuffleOptions: state.setup.shuffleOptions,
      });
      startSessionWithQuestions(prepared, r.mode);
    });

    els.backToSetupBtn.addEventListener("click", () => {
      state.session = null;
      refreshSetupUI();
      showScreen("setup");
    });

    els.reviewFilterPills.querySelectorAll(".filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.reviewFilter = btn.dataset.rfilter;
        renderReviewList();
      });
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!els.lightboxModal.classList.contains("hidden")) {
          closeLightbox();
          return;
        }
        if (!els.confirmModal.classList.contains("hidden")) {
          els.confirmModal.classList.add("hidden");
          return;
        }
        els.navigatorPanel.classList.remove("open");
        return;
      }

      if (els.quizScreen.classList.contains("hidden") || !state.session) return;
      if (!els.confirmModal.classList.contains("hidden") || !els.lightboxModal.classList.contains("hidden")) return;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;

      const s = state.session;
      const q = s.questions[s.currentIndex];
      const isLocked = s.mode === "practice" && (s.checked[q.id] || s.revealed[q.id]);

      if (e.key === "ArrowLeft" && s.currentIndex > 0) {
        e.preventDefault();
        s.currentIndex -= 1;
        renderCurrentQuestion();
      } else if (e.key === "ArrowRight" && s.currentIndex < s.questions.length - 1) {
        e.preventDefault();
        s.currentIndex += 1;
        renderCurrentQuestion();
      } else if (!isLocked && (q.type === "single" || q.type === "multiple") && /^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (idx < q.options.length) {
          e.preventDefault();
          toggleChoiceOption(q, q.options[idx].id);
        }
      }
    });
  }

  loadStorage();
  applyTheme();
  initSetup();
  wireEvents();
})();
