/*
 * app.js — koppelt de vragen, de planning (scheduler.js) en de opslag (storage.js) aan de pagina.
 */
(function () {
  "use strict";

  const { topics, questions } = window.QUIZ_DATA;
  const S = window.Scheduler;
  const store = window.QuizStorage;

  const questionById = new Map(questions.map((q) => [q.id, q]));
  const topicById = new Map(topics.map((t) => [t.id, t]));

  let data = store.load();
  let session = null;

  const $ = (id) => document.getElementById(id);

  // ---------- hulpfuncties ----------

  function selectedTopics() {
    const chosen = data.settings.topics;
    if (!Array.isArray(chosen)) return topics.map((t) => t.id);
    return chosen.filter((id) => topicById.has(id));
  }

  function persist() {
    if (!store.save(data)) $("storageWarning").hidden = false;
  }

  function showView(name) {
    ["overview", "study", "done"].forEach((view) => {
      $(view).hidden = view !== name;
    });
    window.scrollTo(0, 0);
  }

  function whenText(due, now) {
    return "over " + S.formatDuration(due - now);
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  // ---------- overzicht ----------

  function renderOverview() {
    const now = Date.now();
    const chosen = selectedTopics();
    const pool = questions.filter((q) => chosen.includes(q.topic));
    const sum = S.summarize(pool, data.cards, now);

    $("statDue").textContent = sum.dueNow;
    $("statNew").textContent = sum.fresh;
    $("statLearning").textContent = sum.learning;
    $("statMastered").textContent = sum.mastered;

    const queue = S.buildQueue(questions, data.cards, {
      now,
      mode: "review",
      topics: chosen,
      newLimit: data.settings.newPerSession,
    });
    $("startReview").textContent = queue.length ? `Start herhaling (${queue.length})` : "Niets te herhalen";
    $("startReview").disabled = queue.length === 0;
    $("startPractice").textContent = `Alles oefenen (${pool.length})`;
    $("startPractice").disabled = pool.length === 0;

    if (!chosen.length) {
      $("nextDueInfo").textContent = "Kies minstens één onderwerp.";
    } else if (sum.nextDue !== null && sum.dueNow === 0) {
      $("nextDueInfo").textContent = `Volgende herhaling ${whenText(sum.nextDue, now)}. Binnen 24 uur: ${plural(sum.dueSoon, "vraag", "vragen")}.`;
    } else if (sum.dueSoon > 0) {
      $("nextDueInfo").textContent = `Daarna binnen 24 uur nog ${plural(sum.dueSoon, "vraag", "vragen")}.`;
    } else {
      $("nextDueInfo").textContent = "";
    }

    $("newPerSession").value = data.settings.newPerSession;
    renderTopics(chosen, now);
  }

  function renderTopics(chosen, now) {
    const list = $("topicList");
    list.textContent = "";
    topics.forEach((topic) => {
      const pool = questions.filter((q) => q.topic === topic.id);
      const sum = S.summarize(pool, data.cards, now);
      const masteredPct = Math.round((sum.mastered / sum.total) * 100);
      const seenPct = Math.round(((sum.total - sum.fresh) / sum.total) * 100);

      const li = document.createElement("li");
      li.className = "topic";

      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = chosen.includes(topic.id);
      box.addEventListener("change", () => toggleTopic(topic.id, box.checked));
      const name = document.createElement("span");
      name.className = "topic-name";
      name.textContent = topic.name;
      label.append(box, name);

      const meta = document.createElement("span");
      meta.className = "topic-meta";
      const parts = [`${sum.mastered}/${sum.total} beheerst`];
      if (sum.dueNow) parts.push(`${sum.dueNow} te herhalen`);
      if (sum.fresh) parts.push(`${sum.fresh} nieuw`);
      meta.textContent = parts.join(" · ");

      const bar = document.createElement("div");
      bar.className = "topic-bar";
      bar.setAttribute("aria-hidden", "true");
      const seen = document.createElement("span");
      seen.className = "topic-bar-seen";
      seen.style.width = seenPct + "%";
      const mastered = document.createElement("span");
      mastered.className = "topic-bar-mastered";
      mastered.style.width = masteredPct + "%";
      bar.append(seen, mastered);

      li.append(label, meta, bar);
      list.append(li);
    });
  }

  function toggleTopic(id, on) {
    const set = new Set(selectedTopics());
    if (on) set.add(id);
    else set.delete(id);
    data.settings.topics = topics.map((t) => t.id).filter((t) => set.has(t));
    persist();
    renderOverview();
  }

  function setAllTopics(on) {
    data.settings.topics = on ? topics.map((t) => t.id) : [];
    persist();
    renderOverview();
  }

  // ---------- sessie ----------

  function startSession(mode) {
    const queue = S.buildQueue(questions, data.cards, {
      now: Date.now(),
      mode,
      topics: selectedTopics(),
      newLimit: data.settings.newPerSession,
    });
    if (!queue.length) return;
    session = { mode, queue, current: null, answered: 0, counts: { fout: 0, twijfel: 0, goed: 0 } };
    showView("study");
    nextCard();
  }

  function nextCard() {
    if (!session.queue.length) {
      finishSession();
      return;
    }
    session.current = session.queue.shift();
    const q = questionById.get(session.current);
    const state = data.cards[q.id];
    const total = session.answered + session.queue.length + 1;

    $("studyTopic").textContent = topicById.get(q.topic).name;
    $("studyCounter").textContent = `${session.answered + 1} / ${total}`;
    $("studyBar").style.width = Math.round((session.answered / total) * 100) + "%";
    $("cardMeta").textContent = S.isNew(state)
      ? "Nieuwe vraag"
      : `Doos ${state.box} van ${S.MAX_BOX} · ${state.correct}× goed, ${state.doubt}× twijfel, ${state.wrong}× fout`;
    $("questionText").textContent = q.question;

    const answer = $("answerBox");
    answer.hidden = true;
    answer.innerHTML = "";
    $("showAnswer").hidden = false;
    $("gradeButtons").hidden = true;
    $("showAnswer").focus();
  }

  function revealAnswer() {
    if (!session || !$("answerBox").hidden) return;
    const q = questionById.get(session.current);
    const answer = $("answerBox");
    // De antwoorden komen uit onze eigen js/questions.js en bevatten bewust eenvoudige HTML.
    answer.innerHTML = q.answer;
    answer.hidden = false;
    $("showAnswer").hidden = true;

    const preview = S.previewIntervals(data.cards[q.id], Date.now(), { practice: session.mode === "practice" });
    document.querySelectorAll("[data-hint]").forEach((el) => {
      el.textContent = S.formatDuration(preview[el.dataset.hint]);
    });
    $("gradeButtons").hidden = false;
    answer.focus({ preventScroll: true });
  }

  function gradeCurrent(result) {
    if (!session || $("gradeButtons").hidden) return;
    const id = session.current;
    data.cards[id] = S.grade(data.cards[id], result, Date.now(), { practice: session.mode === "practice" });
    persist();
    session.answered++;
    session.counts[result]++;
    if (result === "fout") session.queue = S.requeue(session.queue, id, S.REQUEUE_GAP);
    nextCard();
  }

  function finishSession() {
    const c = session.counts;
    $("doneSummary").textContent =
      `Je beantwoordde ${plural(session.answered, "vraag", "vragen")}: ${c.goed} goed, ${c.twijfel} twijfel, ${c.fout} fout.`;
    const now = Date.now();
    const pool = questions.filter((q) => selectedTopics().includes(q.topic));
    const sum = S.summarize(pool, data.cards, now);
    $("doneNext").textContent =
      sum.nextDue !== null
        ? `Volgende herhaling ${whenText(sum.nextDue, now)}. ${sum.mastered} van de ${sum.total} vragen zijn beheerst.`
        : "";
    session = null;
    showView("done");
    $("backToOverview").focus();
  }

  function stopSession() {
    session = null;
    renderOverview();
    showView("overview");
  }

  // ---------- instellingen en voortgang ----------

  function message(text) {
    $("settingsMessage").textContent = text;
  }

  function exportProgress() {
    const blob = new Blob([store.toExport(data)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `smd-quiz-voortgang-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message("Voortgang geëxporteerd.");
  }

  function importProgress(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = store.parseImport(String(reader.result));
        const count = Object.keys(imported.cards).length;
        if (!window.confirm(`Je huidige voortgang vervangen door die uit het bestand (${plural(count, "vraag", "vragen")})?`)) return;
        data = imported;
        persist();
        renderOverview();
        message("Voortgang geïmporteerd.");
      } catch (e) {
        message(e.message);
      }
    };
    reader.onerror = () => message("Het bestand kon niet gelezen worden.");
    reader.readAsText(file);
  }

  function resetProgress() {
    if (!window.confirm("Alle voortgang wissen? Dit kan niet ongedaan gemaakt worden.")) return;
    data = store.reset();
    persist();
    renderOverview();
    message("Voortgang gewist.");
  }

  // ---------- events ----------

  $("startReview").addEventListener("click", () => startSession("review"));
  $("startPractice").addEventListener("click", () => startSession("practice"));
  $("selectAll").addEventListener("click", () => setAllTopics(true));
  $("selectNone").addEventListener("click", () => setAllTopics(false));
  $("showAnswer").addEventListener("click", revealAnswer);
  $("stopStudy").addEventListener("click", stopSession);
  $("backToOverview").addEventListener("click", stopSession);
  document.querySelectorAll("[data-result]").forEach((btn) => {
    btn.addEventListener("click", () => gradeCurrent(btn.dataset.result));
  });

  $("newPerSession").addEventListener("change", (e) => {
    data.settings.newPerSession = store.clampNewPerSession(e.target.value);
    persist();
    renderOverview();
  });
  $("exportBtn").addEventListener("click", exportProgress);
  $("importBtn").addEventListener("click", () => $("importFile").click());
  $("importFile").addEventListener("change", (e) => {
    if (e.target.files[0]) importProgress(e.target.files[0]);
    e.target.value = "";
  });
  $("resetBtn").addEventListener("click", resetProgress);

  document.addEventListener("keydown", (e) => {
    if ($("study").hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target instanceof HTMLInputElement) return;
    // Enter/spatie op een andere knop (bv. "Stoppen") moet die knop gewoon laten werken.
    if (e.target instanceof HTMLButtonElement && e.target.id !== "showAnswer") return;
    if ((e.key === " " || e.key === "Enter") && !$("showAnswer").hidden) {
      e.preventDefault();
      revealAnswer();
      return;
    }
    const result = { 1: "fout", 2: "twijfel", 3: "goed" }[e.key];
    if (result && !$("gradeButtons").hidden) {
      e.preventDefault();
      gradeCurrent(result);
    }
  });

  if (!store.isAvailable()) $("storageWarning").hidden = false;
  renderOverview();
})();
