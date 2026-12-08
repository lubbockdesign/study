/* WGU Study Deck — flashcards, learn, test, match and term list for each course.
 * Course data lives in data/courses.json (the list) and data/courses/<id>.json (the terms).
 * Study progress (stars, mastery, best scores) is kept per browser in localStorage. */
(function () {
  "use strict";

  const app = document.getElementById("app");
  const courses = {};      // id -> course object
  let courseOrder = [];    // ids in manifest order
  let cleanup = null;      // teardown for the active view (timers, key handlers)

  /* ---------- utilities ---------- */
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (arr) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (arr, n) => shuffle(arr).slice(0, n);
  const keyOf = (t) => t.term.trim().toLowerCase();
  const fmtTime = (ms) => (ms / 1000).toFixed(1) + "s";

  function normalize(s) {
    return String(s).toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9 ]+/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
  }
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[n];
  }
  /** Accepts small typos, and either part of "Long Name (ABBR)" style terms. */
  function answerMatches(given, expected) {
    const g = normalize(given);
    if (!g) return false;
    const variants = new Set([expected]);
    const paren = expected.match(/^(.*?)\s*\((.*?)\)\s*$/);
    if (paren) { variants.add(paren[1]); variants.add(paren[2]); }
    expected.split(/\s*[\/;]\s*|\s+or\s+/i).forEach((v) => variants.add(v));
    for (const v of variants) {
      const e = normalize(v);
      if (!e) continue;
      if (g === e) return true;
      const tol = e.length <= 4 ? 0 : Math.max(1, Math.floor(e.length * 0.15));
      if (levenshtein(g, e) <= tol) return true;
    }
    return false;
  }

  /* ---------- per-browser progress ---------- */
  const STORE_KEY = "wgu-study-deck:v1";
  let store = { stars: {}, mastery: {}, best: {}, unit: {}, theme: null };
  try { Object.assign(store, JSON.parse(localStorage.getItem(STORE_KEY)) || {}); } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } };

  const isStarred = (cid, t) => !!(store.stars[cid] || {})[keyOf(t)];
  function toggleStar(cid, t) {
    store.stars[cid] = store.stars[cid] || {};
    const k = keyOf(t);
    if (store.stars[cid][k]) delete store.stars[cid][k]; else store.stars[cid][k] = 1;
    save();
    return !!store.stars[cid][k];
  }
  /** mastery: 0 = new / still learning, 1 = familiar, 2 = mastered */
  const getLevel = (cid, t) => (store.mastery[cid] || {})[keyOf(t)] || 0;
  function setLevel(cid, t, lvl) {
    store.mastery[cid] = store.mastery[cid] || {};
    store.mastery[cid][keyOf(t)] = Math.max(0, Math.min(2, lvl));
    save();
  }
  function masteredPct(c) {
    if (!c.terms.length) return 0;
    const n = c.terms.filter((t) => getLevel(c.id, t) === 2).length;
    return Math.round((n / c.terms.length) * 100);
  }
  function setBest(cid, kind, val, better) {
    store.best[cid] = store.best[cid] || {};
    const cur = store.best[cid][kind];
    if (cur == null || better(val, cur)) { store.best[cid][kind] = val; save(); return true; }
    return false;
  }

  /* ---------- theme ---------- */
  function applyTheme() { if (store.theme) document.documentElement.setAttribute("data-theme", store.theme); }
  applyTheme();
  document.getElementById("themeToggle").addEventListener("click", () => {
    const dark = store.theme ? store.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    store.theme = dark ? "light" : "dark";
    save(); applyTheme();
  });

  /* ---------- icons ---------- */
  const ICON = {
    cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="16" height="13" rx="2"/><path d="M6 6V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/></svg>',
    learn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10 12 5 2 10l10 5 10-5z"/><path d="M6 12v5c3 2 9 2 12 0v-5"/></svg>',
    test: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>',
    match: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>',
    quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    star: (on) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="${on ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/></svg>`,
    left: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    right: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
  };
  const MODES = [
    ["flashcards", "Flashcards", ICON.cards],
    ["learn", "Learn", ICON.learn],
    ["test", "Test", ICON.test],
    ["questions", "Questions", ICON.quiz],
    ["match", "Match", ICON.match],
    ["terms", "Terms", ICON.list],
  ];

  const modesFor = (c) => MODES.filter(([m]) => m !== "questions" || c.questions.length);

  /* ---------- data loading ---------- */
  async function loadData() {
    const res = await fetch("data/courses.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Could not load data/courses.json");
    const manifest = await res.json();
    const list = Array.isArray(manifest) ? manifest : manifest.courses || [];
    const loaded = await Promise.all(list.map(async (entry) => {
      const id = typeof entry === "string" ? entry : entry.id;
      try {
        const r = await fetch(`data/courses/${encodeURIComponent(id)}.json`, { cache: "no-cache" });
        if (!r.ok) throw new Error(r.status);
        const c = await r.json();
        c.id = id;
        c.terms = (c.terms || []).filter((t) => t && t.term && t.definition);
        c.questions = (c.questions || []).filter((q) => q && q.question && Array.isArray(q.choices) && q.choices.includes(q.answer));
        c.allTerms = c.terms; c.allQuestions = c.questions;
        return c;
      } catch (e) {
        console.warn("Failed to load course", id, e);
        return null;
      }
    }));
    loaded.filter(Boolean).forEach((c) => { courses[c.id] = c; courseOrder.push(c.id); });
  }

  /* ---------- router ---------- */
  function route() {
    if (cleanup) { cleanup(); cleanup = null; }
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
    window.scrollTo(0, 0);
    if (parts[0] === "course" && courses[parts[1]]) {
      applyUnit(courses[parts[1]]);
      const mode = modesFor(courses[parts[1]]).some((m) => m[0] === parts[2]) ? parts[2] : "flashcards";
      renderCourse(courses[parts[1]], mode);
    } else {
      renderHome();
    }
  }

  /* ---------- home ---------- */
  /** Units (modules) in a course, in the order they first appear. */
  function unitsOf(c) {
    const u = [];
    [...c.allTerms, ...c.allQuestions].forEach((x) => { if (x.unit && !u.includes(x.unit)) u.push(x.unit); });
    return u;
  }
  /** Narrows c.terms / c.questions to the unit chosen for this course; every study mode reads those. */
  function applyUnit(c, all) {
    store.unit = store.unit || {};
    let unit = all ? null : store.unit[c.id];
    if (unit && !unitsOf(c).includes(unit)) unit = null;
    c.unit = unit;
    c.terms = unit ? c.allTerms.filter((t) => t.unit === unit) : c.allTerms;
    c.questions = unit ? c.allQuestions.filter((q) => q.unit === unit) : c.allQuestions;
  }

  function renderHome() {
    courseOrder.forEach((id) => applyUnit(courses[id], true));
    document.title = "WGU Study Deck";
    const cards = courseOrder.map((id) => {
      const c = courses[id];
      const pct = masteredPct(c);
      const stars = Object.keys(store.stars[id] || {}).length;
      return `<a class="course-card" href="#/course/${encodeURIComponent(id)}">
        <span class="course-code">${esc(c.code || id)}</span>
        <h2>${esc(c.title || id)}</h2>
        ${c.description ? `<p class="muted small" style="margin:0">${esc(c.description)}</p>` : ""}
        <div class="meta"><span>${c.terms.length} terms</span>${c.questions.length ? `<span>${c.questions.length} questions</span>` : ""}<span>${pct}% mastered</span>${stars ? `<span>★ ${stars}</span>` : ""}</div>
        <div class="bar"><span style="width:${pct}%"></span></div>
      </a>`;
    }).join("");
    app.innerHTML = `
      <section class="hero">
        <h1>Your courses</h1>
        <p class="muted">Pick a course to review its key terms with flashcards, learn mode, practice tests and match.</p>
      </section>
      ${courseOrder.length ? `<div class="course-grid">${cards}</div>` : `<div class="panel empty"><h2>No courses yet</h2><p class="muted">Add a course file to <code>data/courses/</code> and list it in <code>data/courses.json</code>.</p></div>`}
      <section class="hero" style="margin-top:36px">
        <h1>Projects</h1>
        <p class="muted">Hands-on builds that go with my coursework.</p>
      </section>
      <div class="course-grid">
        <a class="course-card" href="autojor-crm/">
          <span class="course-code">Demo project</span>
          <h2>Autojor Onboarding CRM</h2>
          <p class="muted small" style="margin:0">Interactive employee-onboarding CRM for a fictional IT company: passwordless login, six video modules with progress tracking, a supervisor dashboard, and simulated Slack/email/push notifications.</p>
          <div class="meta"><span>Client-side only</span><span>No API keys</span></div>
        </a>
      </div>`;
  }

  /* ---------- course shell ---------- */
  function renderCourse(c, mode) {
    document.title = `${c.code || c.id} · ${MODES.find((m) => m[0] === mode)[1]} — WGU Study Deck`;
    app.innerHTML = `
      <div class="crumbs"><a href="#/">← All courses</a></div>
      <div class="course-head">
        <span class="course-code">${esc(c.code || c.id)}</span>
        <h1 style="margin-top:8px">${esc(c.title || c.id)}</h1>
        <p class="muted" style="margin:0">${c.terms.length} terms${c.questions.length ? ` · ${c.questions.length} practice questions` : ""} · ${masteredPct(c)}% mastered</p>
      </div>
      ${unitsOf(c).length > 1 ? `<div class="toolbar units"><span class="small muted" style="font-weight:600">Module:</span>
        <button class="chip ${!c.unit ? "on" : ""}" data-unit="">All (${c.allTerms.length})</button>
        ${unitsOf(c).map((u) => `<button class="chip ${c.unit === u ? "on" : ""}" data-unit="${esc(u)}">${esc(u)} (${c.allTerms.filter((t) => t.unit === u).length})</button>`).join("")}</div>` : ""}
      <nav class="modes" style="--n:${modesFor(c).length}">${modesFor(c).map(([m, label, icon]) => `<a class="mode ${m === mode ? "active" : ""}" href="#/course/${encodeURIComponent(c.id)}/${m}">${icon}<span>${label}</span></a>`).join("")}</nav>
      <section id="view"></section>`;
    app.querySelectorAll("[data-unit]").forEach((b) => (b.onclick = () => {
      store.unit[c.id] = b.dataset.unit || null; save();
      route();
    }));
    const view = document.getElementById("view");
    if (mode === "questions") return viewQuestions(c, view);
    if (!c.terms.length) { view.innerHTML = `<div class="panel empty"><p class="muted">This course has no terms yet.</p></div>`; return; }
    ({ flashcards: viewFlashcards, learn: viewLearn, test: viewTest, match: viewMatch, terms: viewTerms })[mode](c, view);
  }

  function onKeys(handler) {
    const fn = (e) => {
      if (e.target.matches && e.target.matches("input, textarea, select")) return;
      handler(e);
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }

  /** Builds the starred-only/source filter used by several modes. */
  function pool(c, starredOnly) {
    const starred = c.terms.filter((t) => isStarred(c.id, t));
    return starredOnly && starred.length ? starred : c.terms;
  }

  /* ---------- flashcards ---------- */
  function viewFlashcards(c, view) {
    const s = { order: c.terms.slice(), i: 0, flipped: false, defFirst: false, starredOnly: false, shuffled: false, known: 0, learning: 0, done: false };
    const rebuild = () => {
      let list = pool(c, s.starredOnly);
      s.order = s.shuffled ? shuffle(list) : list.slice();
      s.i = 0; s.flipped = false; s.known = 0; s.learning = 0; s.done = false;
    };
    function draw() {
      if (s.done) {
        view.innerHTML = `<div class="panel done-card">
          <h2>Round complete</h2>
          <div class="stat-row"><div><b style="color:var(--good)">${s.known}</b><span class="muted small">Know it</span></div><div><b style="color:var(--warn)">${s.learning}</b><span class="muted small">Still learning</span></div></div>
          <div class="row"><button class="btn btn-primary" data-act="restart">Study again</button><a class="btn" href="#/course/${encodeURIComponent(c.id)}/learn">Go to Learn</a></div>
        </div>`;
        view.querySelector('[data-act="restart"]').onclick = () => { rebuild(); draw(); };
        return;
      }
      const t = s.order[s.i];
      const front = s.defFirst ? t.definition : t.term;
      const back = s.defFirst ? t.term : t.definition;
      const starredCount = c.terms.filter((x) => isStarred(c.id, x)).length;
      view.innerHTML = `
        <div class="toolbar">
          <button class="chip ${s.shuffled ? "on" : ""}" data-act="shuffle">Shuffle</button>
          <button class="chip ${s.defFirst ? "on" : ""}" data-act="side">Definition first</button>
          <button class="chip ${s.starredOnly ? "on" : ""}" data-act="starred" ${starredCount ? "" : "disabled title='Star some terms first'"}>★ Starred only (${starredCount})</button>
        </div>
        <div class="flash-wrap">
          <div class="flashcard ${s.flipped ? "flipped" : ""}" id="card" tabindex="0" role="button" aria-label="Flip card">
            <div class="face front"><span class="label">${s.defFirst ? "Definition" : "Term"}</span>
              <span class="star-slot"><button class="icon-btn ${isStarred(c.id, t) ? "active" : ""}" data-act="star" aria-label="Star term">${ICON.star(isStarred(c.id, t))}</button></span>
              <div class="face-text ${front.length > 90 ? "long" : ""}">${esc(front)}</div></div>
            <div class="face back"><span class="label">${s.defFirst ? "Term" : "Definition"}</span>
              <span class="star-slot"><button class="icon-btn ${isStarred(c.id, t) ? "active" : ""}" data-act="star" aria-label="Star term">${ICON.star(isStarred(c.id, t))}</button></span>
              <div class="face-text ${back.length > 90 ? "long" : ""}">${esc(back)}</div></div>
          </div>
        </div>
        <div class="flash-nav">
          <button class="icon-btn" data-act="prev" aria-label="Previous" ${s.i === 0 ? "disabled" : ""}>${ICON.left}</button>
          <button class="btn btn-bad" data-act="learning">Still learning</button>
          <span class="counter">${s.i + 1} / ${s.order.length}</span>
          <button class="btn btn-good" data-act="know">Know it</button>
          <button class="icon-btn" data-act="next" aria-label="Next">${ICON.right}</button>
        </div>
        <p class="kbd-hint muted small"><kbd>Space</kbd> flip · <kbd>←</kbd><kbd>→</kbd> navigate · <kbd>1</kbd> still learning · <kbd>2</kbd> know it · <kbd>S</kbd> star</p>`;
    }
    const flip = () => { s.flipped = !s.flipped; view.querySelector("#card").classList.toggle("flipped", s.flipped); };
    const go = (d) => {
      const n = s.i + d;
      if (n < 0) return;
      if (n >= s.order.length) { s.done = true; draw(); return; }
      s.i = n; s.flipped = false; draw();
    };
    const grade = (knew) => {
      const t = s.order[s.i];
      if (knew) { s.known++; setLevel(c.id, t, Math.max(1, getLevel(c.id, t))); }
      else { s.learning++; setLevel(c.id, t, 0); }
      go(1);
    };
    const star = () => { toggleStar(c.id, s.order[s.i]); const f = s.flipped; draw(); if (f) view.querySelector("#card").classList.add("flipped"); };

    view.onclick = (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) { if (e.target.closest("#card")) flip(); return; }
      e.stopPropagation();
      switch (btn.dataset.act) {
        case "star": star(); break;
        case "prev": go(-1); break;
        case "next": go(1); break;
        case "know": grade(true); break;
        case "learning": grade(false); break;
        case "shuffle": s.shuffled = !s.shuffled; rebuild(); draw(); break;
        case "side": s.defFirst = !s.defFirst; s.flipped = false; draw(); break;
        case "starred": s.starredOnly = !s.starredOnly; rebuild(); draw(); break;
      }
    };
    cleanup = onKeys((e) => {
      if (s.done) return;
      if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); flip(); }
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "1") grade(false);
      else if (e.key === "2") grade(true);
      else if (e.key.toLowerCase() === "s") star();
    });
    rebuild(); draw();
  }

  /* ---------- question helpers ---------- */
  /** Terms that share a term or definition with t would make a distractor (or a "false" pairing) actually correct. */
  const same = (a, b) => normalize(a) === normalize(b);
  const clashes = (x, t) => x === t || same(x.term, t.term) || same(x.definition, t.definition);
  /** Every term whose definition is identical to t's is an acceptable typed answer. */
  const typedOk = (c, t, given) => c.terms.some((x) => same(x.definition, t.definition) && answerMatches(given, x.term));

  function mcOptions(c, t, answerField) {
    const others = c.terms.filter((x) => !clashes(x, t));
    return shuffle([t, ...sample(others, Math.min(3, others.length))]);
  }

  /* ---------- learn ---------- */
  function viewLearn(c, view) {
    const s = { started: false, starredOnly: false, answerWith: "term", items: [], queue: [], current: null, answered: false, batch: 0 };
    const BATCH = 7;

    function setup() {
      const starredCount = c.terms.filter((x) => isStarred(c.id, x)).length;
      view.innerHTML = `<div class="panel">
        <h2>Learn</h2>
        <p class="muted">Questions start as multiple choice, then switch to typed answers once you get a term right. Missed terms come back until you've mastered them.</p>
        <div class="settings-grid">
          <div><label>Answer with</label><div class="toolbar" style="margin-top:6px">
            <button class="chip ${s.answerWith === "term" ? "on" : ""}" data-aw="term">Term</button>
            <button class="chip ${s.answerWith === "definition" ? "on" : ""}" data-aw="definition">Definition</button></div></div>
          <div><label>Terms</label><div class="toolbar" style="margin-top:6px">
            <button class="chip ${!s.starredOnly ? "on" : ""}" data-so="0">All ${c.terms.length}</button>
            <button class="chip ${s.starredOnly ? "on" : ""}" data-so="1" ${starredCount ? "" : "disabled"}>★ Starred (${starredCount})</button>
            <button class="chip" data-reset="1">Reset mastery</button></div></div>
        </div>
        <div class="row" style="margin-top:18px"><button class="btn btn-primary" data-start="1">Start learning</button></div>
      </div>`;
      view.onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.aw) { s.answerWith = b.dataset.aw; setup(); }
        else if (b.dataset.so) { s.starredOnly = b.dataset.so === "1"; setup(); }
        else if (b.dataset.reset) { if (confirm("Reset mastery for every term in this course?")) { store.mastery[c.id] = {}; save(); renderCourse(c, "learn"); } }
        else if (b.dataset.start) start();
      };
    }

    function start() {
      const terms = pool(c, s.starredOnly);
      // Prioritise terms not yet mastered; each item tracks progress in this session (0 → MC, 1 → written, 2 → done).
      s.items = shuffle(terms).sort((a, b) => getLevel(c.id, a) - getLevel(c.id, b)).map((t) => ({ t, stage: getLevel(c.id, t) >= 2 ? 1 : 0, done: false }));
      s.started = true;
      nextBatch();
    }
    function nextBatch() {
      const left = s.items.filter((x) => !x.done);
      if (!left.length) return finish();
      s.queue = left.slice(0, BATCH).map((x) => x);
      s.queue = shuffle(s.queue);
      ask();
    }
    function ask() {
      if (!s.queue.length) return nextBatch();
      s.current = s.queue.shift();
      s.answered = false;
      draw();
    }
    function progressHtml() {
      const done = s.items.filter((x) => x.done).length;
      const pct = Math.round((done / s.items.length) * 100);
      return `<div class="progress-row"><span class="small muted">${done} / ${s.items.length} mastered</span><div class="bar"><span style="width:${pct}%"></span></div><button class="btn btn-ghost small" data-quit="1">End</button></div>`;
    }
    function draw() {
      const { t, stage } = s.current;
      const qField = s.answerWith === "term" ? "definition" : "term";
      const aField = s.answerWith;
      const written = stage >= 1 && s.answerWith === "term";
      let body;
      if (written) {
        body = `<form id="wform" autocomplete="off"><input class="input" id="wans" placeholder="Type the term" autocomplete="off" autocapitalize="off" spellcheck="false">
          <div class="row" style="margin-top:12px"><button class="btn btn-primary" type="submit">Answer</button><button class="btn btn-ghost" type="button" data-dunno="1">Don't know</button></div></form>`;
      } else {
        const opts = mcOptions(c, t, aField);
        s.opts = opts;
        body = `<div class="options">${opts.map((o, i) => `<button class="option" data-opt="${i}"><span class="num">${i + 1}</span><span>${esc(o[aField])}</span></button>`).join("")}</div>`;
      }
      view.innerHTML = `${progressHtml()}<div class="panel">
        <div class="q-label">${qField === "term" ? "Term" : "Definition"} · ${written ? "type the answer" : "choose the answer"}</div>
        <div class="question">${esc(t[qField])}</div>
        ${body}<div id="fb"></div></div>`;
      if (written) {
        const inp = view.querySelector("#wans"); inp.focus();
        view.querySelector("#wform").onsubmit = (e) => { e.preventDefault(); if (!s.answered) result(typedOk(c, t, inp.value), inp.value); };
      }
      view.onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.quit) return finish();
        if (b.dataset.dunno && !s.answered) return result(false, "");
        if (b.dataset.opt != null && !s.answered) pickOption(+b.dataset.opt);
        if (b.dataset.cont) ask();
        if (b.dataset.override) { overrideCorrect(); }
      };
    }
    function pickOption(i) {
      const right = s.opts[i] === s.current.t;
      view.querySelectorAll(".option").forEach((el, j) => {
        el.disabled = true;
        if (s.opts[j] === s.current.t) el.classList.add("correct");
        else if (j === i) el.classList.add("wrong");
      });
      result(right);
    }
    function result(right, typed) {
      s.answered = true;
      const item = s.current;
      const { t } = item;
      if (right) {
        item.stage++;
        const writtenNext = s.answerWith === "term";
        if (item.stage >= (writtenNext ? 2 : 1)) { item.done = true; setLevel(c.id, t, 2); }
        else { setLevel(c.id, t, Math.max(1, getLevel(c.id, t))); s.queue.push(item); }
      } else {
        item.stage = 0;
        setLevel(c.id, t, 0);
        s.queue.splice(Math.min(2, s.queue.length), 0, item); // see it again soon
      }
      const ans = s.answerWith === "term" ? t.term : t.definition;
      const fb = view.querySelector("#fb");
      fb.innerHTML = `<div class="feedback ${right ? "good" : "bad"}">
        <b>${right ? "Correct!" : typed === "" ? "Here's the answer:" : "Not quite."}</b>
        ${right && typed !== undefined && normalize(typed) === normalize(t.term) ? "" : `<div class="answer">${esc(ans)}</div>`}
        </div>
        <div class="row" style="margin-top:12px"><button class="btn btn-primary" data-cont="1">Continue</button>
        ${!right && typed ? `<button class="btn btn-ghost" data-override="1">I was right</button>` : ""}
        <span class="muted small">or press Enter</span></div>`;
      view.querySelectorAll("#wans, #wform button").forEach((el) => (el.disabled = true));
    }
    function overrideCorrect() {
      const item = s.current;
      // undo the requeue from the wrong answer and treat as correct
      s.queue = s.queue.filter((x) => x !== item);
      item.stage = 2; item.done = true; setLevel(c.id, item.t, 2);
      ask();
    }
    function finish() {
      const done = s.items.filter((x) => x.done).length;
      view.innerHTML = `<div class="panel done-card"><h2>${done === s.items.length ? "You've mastered every term 🎉" : "Session ended"}</h2>
        <p class="muted">${done} of ${s.items.length} terms mastered this session. Course total: ${masteredPct(c)}% mastered.</p>
        <div class="row"><button class="btn btn-primary" data-again="1">Learn again</button><a class="btn" href="#/course/${encodeURIComponent(c.id)}/test">Take a practice test</a></div></div>`;
      view.onclick = (e) => { if (e.target.closest("[data-again]")) { s.started = false; setup(); } };
    }
    cleanup = onKeys((e) => {
      if (!s.started || !s.current) return;
      if (e.key === "Enter" && s.answered) { e.preventDefault(); ask(); }
      else if (!s.answered && /^[1-4]$/.test(e.key) && s.opts && view.querySelector(".option")) {
        const i = +e.key - 1; if (i < s.opts.length) pickOption(i);
      }
    });
    // Enter inside the written input after answering should continue too
    view.addEventListener("keydown", (e) => { if (e.key === "Enter" && s.answered && e.target.id === "wans") { e.preventDefault(); ask(); } });
    setup();
  }

  /* ---------- test ---------- */
  function viewTest(c, view) {
    const max = c.terms.length;
    const qmax = c.questions.length;
    const s = { count: Math.min(20, max), qcount: Math.min(10, qmax), types: { mc: true, tf: true, written: false, pq: qmax > 0 }, answerWith: "term", starredOnly: false };

    function setup() {
      const best = (store.best[c.id] || {}).test;
      const starredCount = c.terms.filter((x) => isStarred(c.id, x)).length;
      view.innerHTML = `<div class="panel">
        <h2>Practice test</h2>
        <p class="muted">A graded mix of question types, like an exam. ${best != null ? `Your best: <b>${best}%</b>` : ""}</p>
        <div class="settings-grid">
          <div><label for="qcount">Term questions (max ${max})</label><input class="input" id="qcount" type="number" min="1" max="${max}" value="${s.count}" style="max-width:140px;margin-top:6px"></div>
          <div><label>Question types</label><div class="toolbar" style="margin-top:6px">
            <button class="chip ${s.types.mc ? "on" : ""}" data-type="mc">Multiple choice</button>
            <button class="chip ${s.types.tf ? "on" : ""}" data-type="tf">True / False</button>
            <button class="chip ${s.types.written ? "on" : ""}" data-type="written">Written</button>
            ${qmax ? `<button class="chip ${s.types.pq ? "on" : ""}" data-type="pq">Practice questions</button>` : ""}</div></div>
          ${qmax && s.types.pq ? `<div><label for="pqcount">Practice questions to include (max ${qmax})</label><input class="input" id="pqcount" type="number" min="1" max="${qmax}" value="${s.qcount}" style="max-width:140px;margin-top:6px"></div>` : ""}
          <div><label>Answer with</label><div class="toolbar" style="margin-top:6px">
            <button class="chip ${s.answerWith === "term" ? "on" : ""}" data-aw="term">Term</button>
            <button class="chip ${s.answerWith === "definition" ? "on" : ""}" data-aw="definition">Definition</button></div>
            <p class="muted small" style="margin:6px 0 0">Written questions always ask for the term.</p></div>
          <div><label>Terms</label><div class="toolbar" style="margin-top:6px">
            <button class="chip ${!s.starredOnly ? "on" : ""}" data-so="0">All</button>
            <button class="chip ${s.starredOnly ? "on" : ""}" data-so="1" ${starredCount ? "" : "disabled"}>★ Starred (${starredCount})</button></div></div>
        </div>
        <div class="row" style="margin-top:18px"><button class="btn btn-primary" data-start="1">Create test</button></div></div>`;
      view.querySelector("#qcount").oninput = (e) => { s.count = Math.max(s.types.pq ? 0 : 1, Math.min(max, +e.target.value || 0)); };
      const pqi = view.querySelector("#pqcount");
      if (pqi) pqi.oninput = (e) => { s.qcount = Math.max(1, Math.min(qmax, +e.target.value || 1)); };
      view.onclick = (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.type) { const k = b.dataset.type; s.types[k] = !s.types[k]; if (!Object.values(s.types).some(Boolean)) s.types[k] = true; setup(); }
        else if (b.dataset.aw) { s.answerWith = b.dataset.aw; setup(); }
        else if (b.dataset.so) { s.starredOnly = b.dataset.so === "1"; setup(); }
        else if (b.dataset.start) build();
      };
    }

    function build() {
      const terms = sample(pool(c, s.starredOnly), s.count);
      const kinds = ["mc", "tf", "written"].filter((k) => s.types[k]);
      const termQs = kinds.length ? terms : [];
      const qField = s.answerWith === "term" ? "definition" : "term";
      const aField = s.answerWith;
      const qs = termQs.map((t, i) => {
        const kind = kinds[i % kinds.length];
        if (kind === "mc" && c.terms.length < 2) return { kind: "written", t };
        if (kind === "mc") return { kind, t, opts: mcOptions(c, t, aField), qField, aField };
        if (kind === "tf") {
          const others = c.terms.filter((x) => !clashes(x, t));
          const truth = !others.length || Math.random() < 0.5;
          const shown = truth ? t : others[Math.floor(Math.random() * others.length)];
          return { kind, t, shown, truth, qField, aField };
        }
        return { kind: "written", t };
      });
      if (s.types.pq) sample(c.questions, s.qcount).forEach((pq) => qs.push({ kind: "pq", pq, opts: shuffle(pq.choices) }));
      if (!qs.length) return;
      const KORDER = ["tf", "mc", "pq", "written"];
      const order = shuffle(qs.map((_, i) => i)).sort((a, b) => KORDER.indexOf(qs[a].kind) - KORDER.indexOf(qs[b].kind));
      const ordered = order.map((i) => qs[i]);
      const answers = new Array(ordered.length).fill(null);

      view.innerHTML = `<form id="testform" autocomplete="off">${ordered.map((q, i) => {
        const head = `<div class="q-label">${i + 1} of ${ordered.length} · ${q.kind === "mc" ? "Multiple choice" : q.kind === "tf" ? "True or false" : q.kind === "pq" ? "Practice question" : "Written"}</div>`;
        if (q.kind === "pq") return `<div class="panel test-q" data-q="${i}">${head}<div class="question">${esc(q.pq.question)}</div>
          <div class="options">${q.opts.map((o, j) => `<button type="button" class="option" data-q="${i}" data-o="${j}"><span class="num">${String.fromCharCode(65 + j)}</span><span>${esc(o)}</span></button>`).join("")}</div><div class="fb"></div></div>`;
        if (q.kind === "mc") return `<div class="panel test-q" data-q="${i}">${head}<div class="question">${esc(q.t[q.qField])}</div>
          <div class="options">${q.opts.map((o, j) => `<button type="button" class="option" data-q="${i}" data-o="${j}"><span class="num">${String.fromCharCode(65 + j)}</span><span>${esc(o[q.aField])}</span></button>`).join("")}</div><div class="fb"></div></div>`;
        if (q.kind === "tf") return `<div class="panel test-q" data-q="${i}">${head}
          <div class="question" style="margin-bottom:8px">${esc(q.t[q.qField])}</div><div class="muted small" style="margin-bottom:6px">matches</div>
          <div class="question" style="font-weight:500">${esc(q.shown[q.aField])}</div>
          <div class="tf-row"><button type="button" class="option" data-q="${i}" data-tf="1">True</button><button type="button" class="option" data-q="${i}" data-tf="0">False</button></div><div class="fb"></div></div>`;
        return `<div class="panel test-q" data-q="${i}">${head}<div class="question">${esc(q.t.definition)}</div>
          <input class="input" data-q="${i}" data-w="1" placeholder="Type the term" autocomplete="off" autocapitalize="off" spellcheck="false"><div class="fb"></div></div>`;
      }).join("")}
      <div class="row" style="justify-content:center;margin-top:8px"><button class="btn btn-primary" type="submit">Submit test</button></div></form>`;

      const form = view.querySelector("#testform");
      view.onclick = (e) => {
        const b = e.target.closest("button.option"); if (!b || b.disabled) return;
        const i = +b.dataset.q;
        answers[i] = b.dataset.o != null ? +b.dataset.o : b.dataset.tf === "1";
        view.querySelectorAll(`button.option[data-q="${i}"]`).forEach((x) => x.classList.toggle("selected", x === b));
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        view.querySelectorAll("input[data-w]").forEach((inp) => { answers[+inp.dataset.q] = inp.value; });
        const unanswered = answers.filter((a) => a === null || a === "").length;
        if (unanswered && !confirm(`${unanswered} question${unanswered > 1 ? "s are" : " is"} unanswered. Submit anyway?`)) return;
        grade(ordered, answers);
      };
    }

    function grade(qs, answers) {
      let right = 0;
      qs.forEach((q, i) => {
        const card = view.querySelector(`.test-q[data-q="${i}"]`);
        let ok;
        if (q.kind === "pq") {
          ok = answers[i] != null && q.opts[answers[i]] === q.pq.answer;
          card.querySelectorAll("button.option").forEach((b, j) => { if (q.opts[j] === q.pq.answer) b.classList.add("correct"); else if (j === answers[i]) b.classList.add("wrong"); });
        } else if (q.kind === "mc") {
          ok = answers[i] != null && q.opts[answers[i]] === q.t;
          card.querySelectorAll("button.option").forEach((b, j) => { if (q.opts[j] === q.t) b.classList.add("correct"); else if (j === answers[i]) b.classList.add("wrong"); });
        } else if (q.kind === "tf") {
          ok = answers[i] === q.truth;
          card.querySelectorAll("button.option").forEach((b) => { const v = b.dataset.tf === "1"; if (v === q.truth) b.classList.add("correct"); else if (v === answers[i]) b.classList.add("wrong"); });
        } else {
          ok = typedOk(c, q.t, answers[i] || "");
        }
        card.querySelectorAll("button, input").forEach((el) => (el.disabled = true));
        card.classList.add(ok ? "graded-good" : "graded-bad");
        if (ok) right++;
        if (q.kind === "pq") {
          card.querySelector(".fb").innerHTML = pqFeedback(q.pq, ok, answers[i] == null);
        } else if (!ok) {
          setLevel(c.id, q.t, 0);
          const correct = q.kind === "tf" ? `${q.t.term} — ${q.t.definition}` : q.kind === "mc" ? q.t[q.aField] : q.t.term;
          card.querySelector(".fb").innerHTML = `<div class="feedback bad"><b>${answers[i] == null || answers[i] === "" ? "Skipped" : "Incorrect"}</b><div class="answer">${esc(correct)}</div></div>`;
        } else {
          card.querySelector(".fb").innerHTML = `<div class="feedback good"><b>Correct</b></div>`;
        }
      });
      const pct = Math.round((right / qs.length) * 100);
      const isBest = setBest(c.id, "test", pct, (a, b) => a > b);
      const summary = document.createElement("div");
      summary.className = "panel done-card";
      summary.style.marginBottom = "16px";
      summary.innerHTML = `<div class="score-big">${pct}%</div><p class="muted">${right} of ${qs.length} correct${isBest ? " · new best!" : ""}</p>
        <p class="small muted">Missed terms were reset so Learn mode will drill them.</p>
        <div class="row"><button class="btn btn-primary" data-retake="1">New test</button><a class="btn" href="#/course/${encodeURIComponent(c.id)}/learn">Drill missed terms in Learn</a></div>`;
      view.prepend(summary);
      view.querySelector("#testform button[type=submit]").remove();
      summary.querySelector("[data-retake]").onclick = () => setup();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    setup();
  }

  /* ---------- practice questions ---------- */
  function pqFeedback(q, ok, skipped) {
    const note = q.answerSource === "claude" ? `<div class="small" style="margin-top:6px;color:var(--muted)">Answer not confirmed by WGU: the original question was unanswered, so this is a best answer.</div>` : "";
    return `<div class="feedback ${ok ? "good" : "bad"}"><b>${ok ? "Correct" : skipped ? "Skipped" : "Incorrect"}</b>
      ${ok ? "" : `<div class="answer">${esc(q.answer)}</div>`}
      ${q.explanation ? `<div style="color:var(--text);margin-top:6px">${esc(q.explanation)}</div>` : ""}${note}</div>`;
  }

  function viewQuestions(c, view) {
    const s = { list: [], i: 0, right: 0, missed: [], answered: false, opts: [] };
    function start(list) {
      s.list = shuffle(list); s.i = 0; s.right = 0; s.missed = []; draw();
    }
    function draw() {
      if (s.i >= s.list.length) return finish();
      const q = s.list[s.i];
      s.opts = shuffle(q.choices); s.answered = false;
      const pct = Math.round((s.i / s.list.length) * 100);
      view.innerHTML = `<div class="progress-row"><span class="small muted">${s.i + 1} / ${s.list.length} · ${s.right} correct</span><div class="bar"><span style="width:${pct}%"></span></div></div>
        <div class="panel"><div class="q-label">Practice question</div><div class="question">${esc(q.question)}</div>
        <div class="options">${s.opts.map((o, j) => `<button class="option" data-o="${j}"><span class="num">${j + 1}</span><span>${esc(o)}</span></button>`).join("")}</div>
        <div id="fb"></div></div>`;
    }
    function pick(j) {
      if (s.answered) return;
      s.answered = true;
      const q = s.list[s.i];
      const ok = s.opts[j] === q.answer;
      if (ok) s.right++; else s.missed.push(q);
      view.querySelectorAll(".option").forEach((el, k) => {
        el.disabled = true;
        if (s.opts[k] === q.answer) el.classList.add("correct"); else if (k === j) el.classList.add("wrong");
      });
      view.querySelector("#fb").innerHTML = pqFeedback(q, ok, false) +
        `<div class="row" style="margin-top:12px"><button class="btn btn-primary" data-next="1">${s.i + 1 < s.list.length ? "Next question" : "See results"}</button><span class="muted small">or press Enter</span></div>`;
    }
    function finish() {
      const pct = Math.round((s.right / s.list.length) * 100);
      setBest(c.id, "questions", pct, (a, b) => a > b);
      view.innerHTML = `<div class="panel done-card"><div class="score-big">${pct}%</div><p class="muted">${s.right} of ${s.list.length} correct</p>
        <div class="row">${s.missed.length ? `<button class="btn btn-primary" data-retry="1">Retry ${s.missed.length} missed</button>` : ""}<button class="btn" data-all="1">Start over</button></div></div>`;
    }
    view.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.o != null) pick(+b.dataset.o);
      else if (b.dataset.next) { s.i++; draw(); }
      else if (b.dataset.retry) start(s.missed);
      else if (b.dataset.all) start(c.questions);
    };
    cleanup = onKeys((e) => {
      if (s.i >= s.list.length) return;
      if (e.key === "Enter" && s.answered) { e.preventDefault(); s.i++; draw(); }
      else if (!s.answered && /^[1-9]$/.test(e.key) && +e.key <= s.opts.length) pick(+e.key - 1);
    });
    start(c.questions);
  }

  /* ---------- match ---------- */
  function viewMatch(c, view) {
    let timer = null;
    function intro() {
      const best = (store.best[c.id] || {}).match;
      view.innerHTML = `<div class="panel done-card"><h2>Match</h2>
        <p class="muted">Match each term with its definition as fast as you can. Wrong pairs add a 1 second penalty.</p>
        ${best != null ? `<p>Best time: <b>${fmtTime(best)}</b></p>` : ""}
        <div class="row"><button class="btn btn-primary" data-go="1">Start game</button></div></div>`;
      view.onclick = (e) => { if (e.target.closest("[data-go]")) play(); };
    }
    function play() {
      const pairs = [];
      for (const t of shuffle(c.terms)) { if (pairs.length < 6 && !pairs.some((p) => clashes(p, t))) pairs.push(t); }
      const tiles = shuffle(pairs.flatMap((t, i) => [{ id: i, text: t.term }, { id: i, text: t.definition }]));
      let sel = null, left = pairs.length, penalty = 0;
      const t0 = performance.now();
      view.innerHTML = `<div class="toolbar"><span class="timer" id="timer">0.0s</span><span class="spacer"></span><button class="btn btn-ghost" data-restart="1">Restart</button></div>
        <div class="match-grid">${tiles.map((x, i) => `<button class="tile" data-i="${i}">${esc(x.text.length > 160 ? x.text.slice(0, 157) + "…" : x.text)}</button>`).join("")}</div>`;
      const timerEl = view.querySelector("#timer");
      timer = setInterval(() => { timerEl.textContent = fmtTime(performance.now() - t0 + penalty); }, 100);
      view.onclick = (e) => {
        if (e.target.closest("[data-restart]")) { clearInterval(timer); play(); return; }
        const b = e.target.closest(".tile"); if (!b || b.classList.contains("gone")) return;
        const i = +b.dataset.i;
        if (sel === null) { sel = i; b.classList.add("sel"); return; }
        if (sel === i) { sel = null; b.classList.remove("sel"); return; }
        const a = view.querySelector(`.tile[data-i="${sel}"]`);
        if (tiles[sel].id === tiles[i].id) {
          a.classList.add("gone"); b.classList.add("gone"); a.classList.remove("sel");
          left--;
          if (!left) done(performance.now() - t0 + penalty);
        } else {
          penalty += 1000;
          a.classList.remove("sel"); a.classList.add("bad"); b.classList.add("bad");
          setTimeout(() => { a.classList.remove("bad"); b.classList.remove("bad"); }, 400);
        }
        sel = null;
      };
    }
    function done(ms) {
      clearInterval(timer);
      const isBest = setBest(c.id, "match", Math.round(ms), (a, b) => a < b);
      view.innerHTML = `<div class="panel done-card"><div class="score-big">${fmtTime(ms)}</div>
        <p class="muted">${isBest ? "New best time!" : `Best: ${fmtTime(store.best[c.id].match)}`}</p>
        <div class="row"><button class="btn btn-primary" data-go="1">Play again</button></div></div>`;
      view.onclick = (e) => { if (e.target.closest("[data-go]")) play(); };
    }
    cleanup = () => clearInterval(timer);
    intro();
  }

  /* ---------- term list ---------- */
  function viewTerms(c, view) {
    const s = { q: "", starredOnly: false };
    const hasUnits = c.terms.some((t) => t.unit);
    view.innerHTML = `<div class="toolbar"><input class="input" id="search" placeholder="Search terms and definitions" style="flex:1;min-width:200px">
      <button class="chip" id="starFilter">★ Starred only</button></div>
      <p class="muted small" style="margin:0 0 10px"><span class="dot"></span>new <span class="dot l1" style="margin-left:10px"></span>familiar <span class="dot l2" style="margin-left:10px"></span>mastered</p>
      <div class="panel" style="padding:0" id="list"></div>`;
    const list = view.querySelector("#list");
    function draw() {
      const q = s.q.toLowerCase();
      const rows = c.terms.filter((t) => (!s.starredOnly || isStarred(c.id, t)) && (!q || t.term.toLowerCase().includes(q) || t.definition.toLowerCase().includes(q)));
      list.innerHTML = rows.length ? rows.map((t) => {
        const idx = c.terms.indexOf(t); const lvl = getLevel(c.id, t);
        return `<div class="term-row"><div class="t"><span class="dot ${lvl ? "l" + lvl : ""}"></span>${esc(t.term)}${hasUnits && t.unit ? `<div class="unit-tag">${esc(t.unit)}</div>` : ""}</div>
          <div class="d">${esc(t.definition)}</div>
          <button class="icon-btn ${isStarred(c.id, t) ? "active" : ""}" data-star="${idx}" aria-label="Star term">${ICON.star(isStarred(c.id, t))}</button></div>`;
      }).join("") : `<p class="muted" style="padding:20px;margin:0">No matching terms.</p>`;
    }
    view.querySelector("#search").oninput = (e) => { s.q = e.target.value; draw(); };
    view.querySelector("#starFilter").onclick = (e) => { s.starredOnly = !s.starredOnly; e.currentTarget.classList.toggle("on", s.starredOnly); draw(); };
    list.onclick = (e) => { const b = e.target.closest("[data-star]"); if (b) { toggleStar(c.id, c.terms[+b.dataset.star]); draw(); } };
    draw();
  }

  /* ---------- boot ---------- */
  window.addEventListener("hashchange", route);
  loadData().then(route).catch((err) => {
    app.innerHTML = `<div class="panel empty"><h2>Couldn't load your courses</h2>
      <p class="muted">${esc(err.message)}. If you opened <code>index.html</code> directly from disk, run a local server instead (e.g. <code>python3 -m http.server</code>) or use the GitHub Pages link.</p></div>`;
  });
})();
