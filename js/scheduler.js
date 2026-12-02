/*
 * scheduler.js — slimme herhaling volgens het Leitner-systeem.
 *
 * Elke vraag zit in een "doos". Een goed antwoord schuift de vraag een doos op,
 * waardoor ze pas na een langer interval terugkomt. Een fout antwoord zet ze terug
 * in doos 1 en laat ze nog in dezelfde sessie terugkomen.
 *
 * Alle functies zijn puur: ze krijgen het huidige tijdstip (`now`, in ms) mee en
 * wijzigen niets buiten wat ze teruggeven. Zo zijn ze los van de browser te testen.
 */
(function (root) {
  "use strict";

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  /** Interval per doos (index = doosnummer). Doos 0 = nog nooit beantwoord. */
  const BOX_INTERVALS = [0, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 60 * DAY];
  const MAX_BOX = BOX_INTERVALS.length - 1;
  /** Vanaf deze doos telt een vraag als "beheerst". */
  const MASTERED_BOX = 5;
  /** Fout: de vraag is na zo'n korte tijd opnieuw aan de beurt. */
  const RELEARN_DELAY = 1 * MINUTE;
  /** Twijfel: nooit sneller terug dan dit. */
  const MIN_DOUBT_DELAY = 10 * MINUTE;
  /** Fout: na zoveel andere vragen komt de vraag terug in de lopende sessie. */
  const REQUEUE_GAP = 3;

  const RESULTS = ["fout", "twijfel", "goed"];

  function newCardState() {
    return {
      box: 0,
      due: 0,
      seen: 0,
      correct: 0,
      doubt: 0,
      wrong: 0,
      relearning: false,
      lastResult: null,
      lastSeen: null,
    };
  }

  function isNew(state) {
    return !state || !state.seen;
  }

  function isDue(state, now) {
    return !isNew(state) && state.due <= now;
  }

  function isMastered(state) {
    return !isNew(state) && state.box >= MASTERED_BOX;
  }

  /**
   * Berekent de nieuwe doos, het nieuwe tijdstip en of de vraag nog "opnieuw geleerd" wordt.
   * - fout:    terug naar doos 1, binnen een minuut opnieuw.
   * - twijfel: doos blijft (minstens 1), terug na de helft van het interval (min. 10 min).
   * - goed:    een doos verder. Na een fout eerst één keer goed: dan blijft hij in doos 1 (morgen terug).
   */
  function nextSchedule(state, result, now) {
    const current = Object.assign(newCardState(), state || {});
    if (result === "fout") {
      return { box: 1, due: now + RELEARN_DELAY, relearning: true };
    }
    if (result === "twijfel") {
      const box = Math.max(1, current.box);
      return { box, due: now + Math.max(MIN_DOUBT_DELAY, BOX_INTERVALS[box] / 2), relearning: false };
    }
    if (result === "goed") {
      const box = current.relearning ? 1 : Math.min(MAX_BOX, current.box + 1);
      return { box, due: now + BOX_INTERVALS[box], relearning: false };
    }
    throw new Error("Onbekend resultaat: " + result);
  }

  /**
   * Verwerkt een antwoord en geeft de nieuwe toestand van de vraag terug.
   * In oefenmodus ("alles oefenen") verschuift een goed of twijfelachtig antwoord op een
   * vraag die nog niet aan de beurt was het schema niet: anders blaast vooruit oefenen
   * de intervallen op. Een fout antwoord telt wel altijd.
   */
  function grade(state, result, now, options) {
    if (!RESULTS.includes(result)) {
      throw new Error("Onbekend resultaat: " + result);
    }
    const current = Object.assign(newCardState(), state || {});
    const practice = Boolean(options && options.practice);
    let schedule = nextSchedule(current, result, now);
    if (practice && result !== "fout" && !isNew(current) && current.due > now) {
      schedule = { box: current.box, due: current.due, relearning: current.relearning };
    }
    return Object.assign(current, schedule, {
      seen: current.seen + 1,
      correct: current.correct + (result === "goed" ? 1 : 0),
      doubt: current.doubt + (result === "twijfel" ? 1 : 0),
      wrong: current.wrong + (result === "fout" ? 1 : 0),
      lastResult: result,
      lastSeen: now,
    });
  }

  /** Hoe lang het per antwoord duurt voor de vraag terugkomt (voor de knoppen). */
  function previewIntervals(state, now, options) {
    const out = {};
    RESULTS.forEach((result) => {
      out[result] = grade(state, result, now, options).due - now;
    });
    return out;
  }

  function formatDuration(ms) {
    if (ms < HOUR) {
      return Math.max(1, Math.round(ms / MINUTE)) + " min";
    }
    if (Math.round(ms / HOUR) < 24) {
      return Math.round(ms / HOUR) + " u";
    }
    const days = Math.max(1, Math.round(ms / DAY));
    return days + (days === 1 ? " dag" : " dagen");
  }

  function shuffle(list, random) {
    const out = list.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /**
   * Stelt de vragen voor een sessie samen (lijst van ids).
   * - review:   eerst de vragen die aan de beurt zijn (langst overtijd eerst),
   *             daarna maximaal `newLimit` nieuwe vragen in cursusvolgorde.
   * - practice: alle vragen van de gekozen onderwerpen, zwakste dozen eerst, binnen een doos willekeurig.
   */
  function buildQueue(questions, cards, options) {
    const opts = Object.assign({ mode: "review", topics: null, newLimit: 20, random: Math.random }, options);
    const pool = questions.filter((q) => !opts.topics || opts.topics.includes(q.topic));

    if (opts.mode === "practice") {
      const byBox = new Map();
      pool.forEach((q) => {
        const state = cards[q.id];
        const box = isNew(state) ? 0 : state.box;
        if (!byBox.has(box)) byBox.set(box, []);
        byBox.get(box).push(q.id);
      });
      return [...byBox.keys()]
        .sort((a, b) => a - b)
        .flatMap((box) => shuffle(byBox.get(box), opts.random));
    }

    const due = pool
      .filter((q) => isDue(cards[q.id], opts.now))
      .sort((a, b) => cards[a.id].due - cards[b.id].due || cards[a.id].box - cards[b.id].box)
      .map((q) => q.id);
    const fresh = pool
      .filter((q) => isNew(cards[q.id]))
      .slice(0, Math.max(0, opts.newLimit))
      .map((q) => q.id);
    return due.concat(fresh);
  }

  /** Zet een fout beantwoorde vraag terug in de wachtrij, na `gap` andere vragen. */
  function requeue(queue, id, gap) {
    const at = Math.min(gap === undefined ? REQUEUE_GAP : gap, queue.length);
    return queue.slice(0, at).concat([id], queue.slice(at));
  }

  /** Tellingen voor het overzicht. */
  function summarize(questions, cards, now) {
    const sum = { total: questions.length, fresh: 0, learning: 0, mastered: 0, dueNow: 0, dueSoon: 0, nextDue: null };
    questions.forEach((q) => {
      const state = cards[q.id];
      if (isNew(state)) {
        sum.fresh++;
        return;
      }
      if (isMastered(state)) sum.mastered++;
      else sum.learning++;
      if (state.due <= now) {
        sum.dueNow++;
      } else {
        if (state.due <= now + DAY) sum.dueSoon++;
        if (sum.nextDue === null || state.due < sum.nextDue) sum.nextDue = state.due;
      }
    });
    return sum;
  }

  const Scheduler = {
    MINUTE,
    HOUR,
    DAY,
    BOX_INTERVALS,
    MAX_BOX,
    MASTERED_BOX,
    REQUEUE_GAP,
    RESULTS,
    newCardState,
    isNew,
    isDue,
    isMastered,
    nextSchedule,
    grade,
    previewIntervals,
    formatDuration,
    buildQueue,
    requeue,
    summarize,
  };

  if (typeof module === "object" && module.exports) {
    module.exports = Scheduler;
  } else {
    root.Scheduler = Scheduler;
  }
})(typeof window !== "undefined" ? window : globalThis);
