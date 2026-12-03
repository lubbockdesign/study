/* Autojor Onboarding CRM: client-side demo. All state lives in localStorage; nothing leaves the browser. */
(() => {
  "use strict";
  const KEY = "autojor-crm-v1";
  const SUP = { name: "Alex Miller", email: "alex.miller@Autojoritcompany.com", title: "Supervisor" };
  const N = MODS.length;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lc = (s) => String(s || "").trim().toLowerCase();
  const initials = (n) => n.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

  /* ---------- seed + state ---------- */
  const blank = (i) => ({ watch: 0, checks: MODS[i].checks.map(() => false), ack: false, done: false });
  const full = (i) => ({ watch: 100, checks: MODS[i].checks.map(() => true), ack: true, done: true });
  const mods = (done, partial) => MODS.map((_, i) => (i < done ? full(i) : i === done && partial ? { ...blank(i), ...partial } : blank(i)));

  function seed() {
    const now = Date.now();
    const st = {
      session: null, role: "hire", activeHire: "james", view: "modules", activeModule: null,
      provider: "Zoho Mail", pushOn: false,
      hires: [
        { id: "james", name: "James Paquette", email: "james.paquette@Autojoritcompany.com", title: "Service Desk Analyst", start: "Dec 1, 2026", mode: "training", modules: mods(4, { watch: 45, checks: [true, true, false, false] }) },
        { id: "priya", name: "Priya Shah", email: "priya.shah@Autojoritcompany.com", title: "Systems Administrator", start: "Nov 16, 2026", mode: "full", modules: mods(6) },
        { id: "marcus", name: "Marcus Lee", email: "marcus.lee@Autojoritcompany.com", title: "Help Desk Technician", start: "Dec 2, 2026", mode: "training", modules: mods(2, { watch: 60, checks: [true, true, false, false] }) },
      ],
      triggers: Object.fromEntries(TRIGGERS.map((t) => [t.key, { enabled: true, ...t.ch }])),
      outbox: [],
      selected: null,
    };
    const j = st.hires[0];
    pushOut(st, now - 3 * 3600e3, "welcome", j, "email", { to: j.email, from: "onboarding@Autojoritcompany.com", subject: "Welcome to Autojor IT Company, James!", body: "Your onboarding account is ready. Sign in with your company email to receive a one-time code." });
    pushOut(st, now - 3 * 3600e3, "welcome", j, "slack", slackBody(j, ":wave: *James Paquette* was whitelisted and invited to onboarding.", "welcome", "blue"));
    pushOut(st, now - 50 * 60e3, "module_complete", j, "slack", slackBody(j, ":white_check_mark: *James Paquette* completed *Module 4: Workplace Conduct, Attendance & Timekeeping*.", "module_complete", "green"));
    return st;
  }

  let state;
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.hires) return s; } catch (e) {}
    return seed();
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  /* ---------- selectors ---------- */
  const hire = (id = state.activeHire) => state.hires.find((h) => h.id === id) || state.hires[0];
  const doneCt = (h) => h.modules.filter((m) => m.done).length;
  const pctOf = (h) => Math.round((doneCt(h) / N) * 100);
  const nextIdx = (h) => { const i = h.modules.findIndex((m) => !m.done); return i < 0 ? N - 1 : i; };
  const unlocked = (h, i) => i === 0 || h.modules[i - 1].done;
  const canFinish = (m) => m.watch >= 100 && m.checks.every(Boolean) && m.ack;
  const gaps = (h, i) => {
    const m = h.modules[i], g = [];
    if (m.watch < 100) g.push(`Video ${Math.floor(m.watch)}% watched`);
    const open = m.checks.filter((c) => !c).length;
    if (open) g.push(`${open} of ${m.checks.length} checklist items open`);
    if (!m.ack) g.push("Acknowledgment pending");
    return g;
  };
  const modeLabel = (h) => (h.mode === "full" ? "Full System Access" : "Training-Only Mode");

  /* ---------- notifications ---------- */
  function slackBody(h, text, event, color) {
    const d = doneCt(h), left = h.modules.map((m, i) => (m.done ? null : `Module ${i + 1}`)).filter(Boolean);
    return {
      channel: "#team-onboarding", username: "Autojor Onboarding CRM", icon_emoji: ":rocket:", text,
      attachments: [{ color: color === "green" ? "#22c55e" : color === "amber" ? "#f59e0b" : "#3b82f6", fields: [
        { title: "Hire", value: h.name, short: true },
        { title: "Progress", value: `${pctOf(h)}% (${d}/${N} modules)`, short: true },
        { title: "Access", value: modeLabel(h), short: true },
        { title: "Incomplete", value: left.length ? left.join(", ") : "None", short: true },
      ] }],
      crm_payload: { event, hire_id: h.id, hire_email: h.email, progress_pct: pctOf(h), modules_complete: d, modules_total: N, incomplete_steps: left, access_mode: h.mode, supervisor: SUP.email, sent_at: new Date().toISOString() },
    };
  }
  function pushOut(st, ts, trig, h, ch, payload) {
    st.outbox.push({ id: Math.random().toString(36).slice(2), ts, trig, hire: h.id, ch, payload, provider: ch === "email" ? st.provider : ch === "push" ? "Web Push" : "Slack" });
  }

  /* emit: fan an event out to enabled channels. `force` bypasses the trigger switch (manual supervisor actions). */
  function emit(key, h, o = {}) {
    const t = state.triggers[key], def = TRIGGERS.find((x) => x.key === key);
    if (!t || (!t.enabled && !o.force)) return;
    const chans = [], now = Date.now(), to = def.aud === "sup" ? SUP.email : h.email;
    if (t.email) { pushOut(state, now, key, h, "email", { to, from: "onboarding@Autojoritcompany.com", subject: o.subject, body: o.body }); chans.push("Email"); }
    if (t.push) {
      pushOut(state, now, key, h, "push", { to, title: o.subject, body: o.body }); chans.push("Push");
      if (state.pushOn && "Notification" in window && Notification.permission === "granted") { try { new Notification(o.subject, { body: o.body }); } catch (e) {} }
    }
    if (t.slack) { pushOut(state, now, key, h, "slack", slackBody(h, o.slack, key, o.color || "blue")); chans.push("Slack"); }
    if (chans.length) toast(`<b>Notification sent</b> → ${chans.join(" · ")}<br><span style="opacity:.8">${esc(o.subject)}</span>`, "good");
    save();
  }

  /* ---------- toasts / modal ---------- */
  function toast(html, kind = "", ms = 5200) {
    const el = document.createElement("div"); el.className = "toast " + kind; el.innerHTML = html;
    $("#toasts").appendChild(el); setTimeout(() => el.remove(), ms);
  }
  const closeModal = () => { $("#modal").innerHTML = ""; };

  /* ---------- login ---------- */
  const DEFAULT_LOGIN = { step: "email", email: "james.paquette@Autojoritcompany.com", code: "", error: "" };
  let login = { ...DEFAULT_LOGIN };
  const knownEmail = (e) => lc(e) === lc(SUP.email) || state.hires.some((h) => lc(h.email) === lc(e));

  function loginView() {
    const body = login.step === "email" ? `
      <h2>Sign in to onboarding</h2>
      <p class="muted">Passwordless: enter your company email and we'll send a one-time code.</p>
      <label class="small muted" for="em">Company email</label>
      <input id="em" type="email" value="${esc(login.email)}" autocomplete="off">
      ${login.error ? `<div class="err">${esc(login.error)}</div>` : ""}
      <p style="margin:14px 0"><button class="btn primary" style="width:100%;padding:11px" data-act="send-code">Send verification code</button></p>
      <p class="small muted">Demo tip: the pre-filled email is the New Hire. Use <code>${esc(SUP.email)}</code> to sign in as the Supervisor, or switch roles from the top bar once signed in.</p>`
    : `
      <h2>Enter your 6-digit code</h2>
      <p class="muted">We sent a code to <b>${esc(login.email)}</b>.</p>
      <div class="inbox">
        <div class="small muted">📬 Simulated inbox: demo only, no email is sent</div>
        <div class="code">${login.code.slice(0, 3)} ${login.code.slice(3)}</div>
        <button class="btn sm" data-act="fill-code">Autofill code</button>
      </div>
      <div class="otp">${[0, 1, 2, 3, 4, 5].map((i) => `<input inputmode="numeric" maxlength="1" data-otp="${i}" aria-label="Digit ${i + 1}">`).join("")}</div>
      ${login.error ? `<div class="err">${esc(login.error)}</div>` : ""}
      <p><button class="btn primary" style="width:100%;padding:11px" data-act="verify">Verify &amp; sign in</button></p>
      <p class="small"><a href="#" data-act="resend">Resend code</a> · <a href="#" data-act="back-email">Use a different email</a></p>`;
    return `<div class="login">
      <section class="hero">
        <div style="display:flex;gap:10px;align-items:center;font-weight:800;font-size:1.2rem"><span class="logo-mark">A</span> Autojor IT Company</div>
        <h1>Onboarding CRM</h1>
        <p style="color:#cbd5e1;max-width:440px;font-size:1.05rem">Six short modules to get you set up, secure and ready for your first week.</p>
        <ul><li>Passwordless sign-in with passkeys and 2FA</li><li>Track your progress module by module</li><li>Full system access unlocks when onboarding is complete</li></ul>
        <p class="small" style="color:#94a3b8">Fictional company · interactive demo · <a href="../" style="color:#93c5fd">← back to Study Deck</a></p>
      </section>
      <section class="form"><div class="box card pad" style="padding:26px">${body}</div></section></div>`;
  }

  function newCode() {
    login.code = String(Math.floor(100000 + Math.random() * 900000)); login.error = "";
    toast(`🔐 Your Autojor verification code is <b style="font-size:1.1rem;letter-spacing:.15em">${login.code.slice(0, 3)} ${login.code.slice(3)}</b><br><span style="opacity:.75">Demo only. Valid for 10 minutes.</span>`, "code", 14000);
  }
  function bindLogin() {
    const otp = [...document.querySelectorAll("[data-otp]")];
    otp.forEach((el, i) => {
      el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, "").slice(0, 1); if (el.value && otp[i + 1]) otp[i + 1].focus(); if (otp.every((o) => o.value)) verify(); });
      el.addEventListener("keydown", (e) => { if (e.key === "Backspace" && !el.value && otp[i - 1]) otp[i - 1].focus(); if (e.key === "Enter") verify(); });
      el.addEventListener("paste", (e) => { const d = (e.clipboardData.getData("text") || "").replace(/\D/g, "").slice(0, 6); if (!d) return; e.preventDefault(); otp.forEach((o, k) => (o.value = d[k] || "")); if (d.length === 6) verify(); });
    });
    if (otp[0]) otp[0].focus();
    const em = $("#em"); if (em) em.addEventListener("keydown", (e) => { if (e.key === "Enter") sendCode(); });
  }
  function sendCode() {
    login.email = (($("#em") || {}).value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(login.email)) { login.error = "Enter a valid email address."; return render(); }
    if (!knownEmail(login.email)) { login.error = "That email isn't whitelisted. Ask your supervisor to whitelist it."; return render(); }
    login.step = "code"; newCode(); render();
  }
  function verify() {
    const entered = [...document.querySelectorAll("[data-otp]")].map((o) => o.value).join("");
    if (entered !== login.code) { login.error = "That code doesn't match. Try again."; render(); return; }
    const isSup = lc(login.email) === lc(SUP.email);
    const h = state.hires.find((x) => lc(x.email) === lc(login.email));
    state.session = { email: login.email };
    state.role = isSup ? "admin" : "hire"; state.activeHire = h ? h.id : "james";
    state.view = isSup ? "dashboard" : "modules"; state.activeModule = null;
    login = { ...DEFAULT_LOGIN };
    save(); render();
    toast(`✅ Signed in as <b>${isSup ? SUP.name + " (Supervisor)" : esc(h.name)}</b>`, "good");
  }

  /* ---------- shell ---------- */
  function navView() {
    const h = hire(), admin = state.role === "admin";
    const tabs = admin
      ? `<button class="tab ${state.view !== "integrations" ? "on" : ""}" data-act="view" data-v="dashboard">Dashboard</button><button class="tab ${state.view === "integrations" ? "on" : ""}" data-act="view" data-v="integrations">Integrations &amp; Notifications</button>`
      : `<button class="tab on">My Onboarding</button>`;
    return `<nav class="nav">
      <div><div class="logo"><span class="logo-mark">A</span> Autojor Onboarding CRM</div><a class="back" href="../">← Study Deck</a></div>
      <div class="tabs">${tabs}</div><div class="spacer"></div>
      <div class="seg" role="group" aria-label="Switch role">
        <button class="${!admin ? "on" : ""}" data-act="role" data-r="hire">New Hire · ${esc(h.name.split(" ")[0])}</button>
        <button class="${admin ? "on" : ""}" data-act="role" data-r="admin">Supervisor · Alex</button>
      </div>
      <button class="ghost" data-act="reset" title="Restore the original demo data">Reset demo</button>
      <button class="ghost" data-act="logout">Sign out</button></nav>`;
  }

  function render() {
    stopVideo();
    const app = $("#app");
    if (!state.session) { app.innerHTML = loginView(); bindLogin(); return; }
    app.innerHTML = navView() + `<div class="wrap">${state.role === "admin" ? (state.view === "integrations" ? integrationsView() : dashboardView()) : hireView()}</div>`;
    if (state.role === "hire") refresh(state.activeModule);
  }

  /* ---------- new hire view ---------- */
  function bannerView(h) {
    const d = doneCt(h);
    if (h.mode === "full") return `<div class="banner full"><div class="ic">🔓</div><div><h3>Full System Access granted</h3><div>${d === N ? "Onboarding complete. " : ""}Company software and shared drives (Drive X, Drive Y) are available to you.</div></div></div>`;
    return `<div class="banner"><div class="ic">🔒</div><div><h3>Training Mode Active</h3>
      <div>Full company software and shared drives remain locked until all onboarding modules are completed. <b>${d} of ${N}</b> done.</div>
      <div class="locks"><span class="lock">🔒 Drive X (project files)</span><span class="lock">🔒 Drive Y (department resources)</span><span class="lock">🔒 Role-specific software</span></div></div></div>`;
  }

  function hireView() {
    const h = hire();
    if (state.activeModule == null || !unlocked(h, state.activeModule)) state.activeModule = nextIdx(h);
    const i = state.activeModule;
    const list = MODS.map((m, k) => {
      const s = h.modules[k], lock = !unlocked(h, k), prog = !s.done && (s.watch > 0 || s.ack || s.checks.some(Boolean));
      return `<button class="mi ${k === i ? "on" : ""}" ${lock ? "disabled" : ""} data-act="open" data-i="${k}">
        <span class="mn ${s.done ? "done" : prog ? "prog" : ""}">${s.done ? "✓" : lock ? "🔒" : k + 1}</span>
        <span><b>${esc(m.short)}</b><small id="sl${k}">${s.done ? "Complete" : lock ? "Locked: finish Module " + k : prog ? Math.floor(s.watch) + "% watched" : "Not started"}</small></span></button>`;
    }).join("");
    return `${bannerView(h)}<div class="grid">
      <aside class="side card"><div class="pad"><div class="row between"><b>My progress</b><span class="chip ${pctOf(h) === 100 ? "green" : "blue"}">${pctOf(h)}%</span></div>
        <div class="bar" style="margin:10px 0 4px"><span style="width:${pctOf(h)}%"></span></div><div class="small muted">${doneCt(h)} of ${N} modules complete</div></div>${list}</aside>
      <section>${moduleView(h, i)}</section></div>`;
  }

  function moduleView(h, i) {
    const M = MODS[i], s = h.modules[i];
    const dir = M.directory ? `<div class="card" style="overflow:auto"><table><thead><tr><th>Role</th><th>Contact</th><th>Email</th><th>Phone</th></tr></thead><tbody>${DIRECTORY.map((c) => `<tr><td><span class="chip blue">${esc(c.role)}</span></td><td><b>${esc(c.name)}</b><div class="small muted">${esc(c.for)}</div></td><td><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></td><td>${esc(c.phone)}</td></tr>`).join("")}</tbody></table></div>` : "";
    const secs = M.sections.map((x) => `<div class="card pad sec"><h3>${esc(x.h)}</h3><ul>${x.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul></div>`).join("");
    return `<div class="row between" style="margin-bottom:12px"><div><div class="small muted">MODULE ${i + 1} OF ${N}</div><h1 style="font-size:1.5rem">${esc(M.title)}</h1><p class="muted" style="margin:4px 0 0">${esc(M.intro)}</p></div>${s.done ? '<span class="chip green">✓ Completed</span>' : ""}</div>
      <div class="player"><div class="screen"><span class="tag">Video placeholder · ${M.dur}</span><div><button class="bigplay" data-act="play" data-i="${i}" id="bigplay" aria-label="Play">▶</button><h3>${esc(M.video)}</h3></div></div>
        <div class="ctl"><button data-act="play" data-i="${i}" id="playbtn">▶ Play</button><div class="bar"><span id="vbar" style="width:${s.watch}%"></span></div><span class="tm" id="vtime"></span>
          <span class="demo-lbl">Demo</span><button data-act="speed" data-s="1" class="spd on">1×</button><button data-act="speed" data-s="3" class="spd">3×</button><button data-act="speed" data-s="8" class="spd">8×</button>
          <button data-act="skip" data-i="${i}">+25%</button><button data-act="finish-video" data-i="${i}">Skip to end</button></div></div>
      <div class="card pad" style="margin:14px 0"><div class="row between"><b>Watch progress</b><span id="wpct" class="chip blue">${Math.floor(s.watch)}%</span></div><div class="bar" style="margin-top:8px"><span id="wbar" style="width:${s.watch}%"></span></div></div>
      <div style="display:grid;gap:14px">${dir}${M.note ? `<div class="note">${esc(M.note)}</div>` : ""}${M.replaces ? `<div class="note warn"><b>What changed:</b> ${esc(M.replaces)}</div>` : ""}<div class="two">${secs}</div></div>
      <div class="card pad" style="margin-top:14px"><h3 style="margin-bottom:6px">Checklist</h3>
        ${M.checks.map((c, k) => `<label class="chk"><input type="checkbox" data-act="check" data-i="${i}" data-k="${k}" ${s.checks[k] ? "checked" : ""}><span>${esc(c)}</span></label>`).join("")}
        <h3 style="margin:14px 0 6px">Acknowledgment checkpoint</h3>
        <label class="chk ack"><input type="checkbox" data-act="ack" data-i="${i}" ${s.ack ? "checked" : ""}><span>${esc(M.ack)}</span></label>
        <div class="row between" style="margin-top:14px"><div class="req" id="req"></div><div id="cta"></div></div></div>`;
  }

  /* in-place updates so the video keeps playing while boxes are ticked */
  function refresh(i) {
    if (state.role !== "hire" || i == null) return;
    const h = hire(), s = h.modules[i], M = MODS[i];
    const set = (id, fn) => { const el = document.getElementById(id); if (el) fn(el); };
    set("vbar", (e) => (e.style.width = s.watch + "%")); set("wbar", (e) => (e.style.width = s.watch + "%"));
    set("wpct", (e) => (e.textContent = Math.floor(s.watch) + "%"));
    const [mm, ss] = M.dur.split(":").map(Number), tot = mm * 60 + ss, cur = Math.round((tot * s.watch) / 100), f = (x) => `${Math.floor(x / 60)}:${String(x % 60).padStart(2, "0")}`;
    set("vtime", (e) => (e.textContent = `${f(cur)} / ${M.dur}`));
    const pl = playing === i;
    set("playbtn", (e) => (e.textContent = s.watch >= 100 ? "✓ Watched" : pl ? "⏸ Pause" : s.watch > 0 ? "▶ Resume" : "▶ Play"));
    set("bigplay", (e) => (e.textContent = pl ? "⏸" : "▶"));
    const t = (b, l) => `<span class="${b ? "ok" : ""}">${b ? "✓" : "○"} ${l}</span>`;
    set("req", (e) => (e.innerHTML = t(s.watch >= 100, "Video watched") + t(s.checks.every(Boolean), `Checklist ${s.checks.filter(Boolean).length}/${s.checks.length}`) + t(s.ack, "Acknowledged")));
    set("cta", (e) => {
      if (s.done) e.innerHTML = i < N - 1 ? `<button class="btn primary" data-act="open" data-i="${i + 1}">Next module →</button>` : `<span class="chip green">All modules complete 🎉</span>`;
      else e.innerHTML = `<button class="btn primary" data-act="complete" data-i="${i}" ${canFinish(s) ? "" : "disabled"}>Complete module ${i + 1}</button>`;
    });
    set("sl" + i, (e) => (e.textContent = s.done ? "Complete" : s.watch > 0 || s.ack || s.checks.some(Boolean) ? Math.floor(s.watch) + "% watched" : "Not started"));
    document.querySelectorAll(".spd").forEach((b) => b.classList.toggle("on", +b.dataset.s === speed));
  }

  /* ---------- video simulation ---------- */
  let playing = null, timer = null, speed = 1;
  function stopVideo() { clearInterval(timer); timer = null; playing = null; }
  function setWatch(i, v) { const s = hire().modules[i]; s.watch = Math.max(s.watch, Math.min(100, Math.round(v * 10) / 10)); save(); refresh(i); }
  function togglePlay(i) {
    const s = hire().modules[i];
    if (playing === i) { stopVideo(); return refresh(i); }
    if (s.watch >= 100) return toast("You've already watched this video.");
    stopVideo(); playing = i; refresh(i);
    const [mm, ss] = MODS[i].dur.split(":").map(Number), perTick = (100 / (mm * 60 + ss)) * 0.25 * 20 * speed; // 1× ≈ 20× real time so a demo video takes ~15s
    timer = setInterval(() => {
      setWatch(i, s.watch + perTick);
      if (s.watch >= 100) { stopVideo(); refresh(i); toast("🎬 Video finished. Tick the checklist to complete the module.", "good"); }
    }, 250);
  }

  function completeModule(i) {
    const h = hire(), s = h.modules[i];
    if (!canFinish(s) || s.done) return;
    s.done = true; save();
    const m = MODS[i], last = doneCt(h) === N;
    toast(`✅ <b>Module ${i + 1} complete</b>: ${esc(m.short)}`, "good");
    emit("module_complete", h, { subject: `Module ${i + 1} complete: ${m.short}`, body: `${h.name} is now ${pctOf(h)}% through onboarding (${doneCt(h)}/${N}).`, slack: `:white_check_mark: *${h.name}* completed *Module ${i + 1}: ${m.title}*.`, color: "green" });
    if (last) {
      h.mode = "full"; save();
      emit("all_done", h, { subject: `${h.name} finished onboarding`, body: "All six modules complete. Full System Access has been released.", slack: `:tada: *${h.name}* completed all ${N} onboarding modules. Full System Access released.`, color: "green" });
      toast("🔓 <b>Onboarding complete!</b> Full System Access granted.", "good", 7000);
    }
    state.activeModule = last ? i : i + 1; save(); render();
  }

  /* ---------- supervisor dashboard ---------- */
  function dashboardView() {
    const hs = state.hires, avg = Math.round(hs.reduce((a, h) => a + pctOf(h), 0) / hs.length);
    const open = hs.reduce((a, h) => a + (N - doneCt(h)), 0), training = hs.filter((h) => h.mode === "training").length;
    const rows = hs.map((h) => {
      const left = N - doneCt(h), p = pctOf(h);
      return `<tr class="${left ? "warnrow" : ""}"><td><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(h.name)}</span><div><b>${esc(h.name)}</b><div class="small muted">${esc(h.title)} · started ${esc(h.start)}</div></div></div></td>
        <td style="min-width:170px"><div class="row between small"><b>${p}%</b><span class="muted">${doneCt(h)} of ${N} modules</span></div><div class="bar ${left ? "amber" : "green"}" style="margin-top:5px"><span style="width:${p}%"></span></div></td>
        <td>${left ? `<span class="chip amber">⚠ ${left} incomplete step${left > 1 ? "s" : ""}</span>` : '<span class="chip green">✓ All steps done</span>'}</td>
        <td><span class="chip ${h.mode === "full" ? "green" : "blue"}">${h.mode === "full" ? "🔓 Full System Access" : "🔒 Training-Only"}</span></td>
        <td style="white-space:nowrap"><button class="btn sm ${left ? "amber" : ""}" data-act="inspect" data-id="${h.id}">Inspect steps</button> <button class="btn sm" data-act="toggle-mode" data-id="${h.id}">${h.mode === "full" ? "Set Training-Only" : "Grant Full Access"}</button></td></tr>`;
    }).join("");
    return `<div class="row between" style="margin-bottom:14px"><div><h1 style="font-size:1.5rem">Onboarding dashboard</h1><div class="muted">Welcome back, ${SUP.name}. ${SUP.title}, Autojor IT Company.</div></div>
        <button class="btn" data-act="simulate" title="Advance Marcus Lee by one step to show live updates">⚡ Simulate peer activity</button></div>
      <div class="stats"><div class="card stat"><b>${hs.length}</b><span>New hires onboarding</span></div><div class="card stat"><b>${avg}%</b><span>Average completion</span></div>
        <div class="card stat ${open ? "amber" : ""}"><b>${open}</b><span>Incomplete steps across roster</span></div><div class="card stat"><b>${training}</b><span>In Training-Only Mode</span></div></div>
      <div class="card" style="margin-bottom:18px"><div class="pad row between"><div><b>Whitelist a new hire</b><div class="small muted">Only whitelisted company emails can sign in. A welcome email is triggered automatically.</div></div>
        <form class="row" id="wl" style="flex-wrap:nowrap;flex:1;max-width:520px;min-width:260px"><input type="email" id="wlem" placeholder="first.last@${DOMAIN}" required><button class="btn primary" type="submit" style="white-space:nowrap">Whitelist</button></form></div></div>
      <div class="card" style="overflow:auto"><div class="pad"><b>New hire roster</b></div><table><thead><tr><th>New hire</th><th>Progress</th><th>Status</th><th>System access</th><th>Actions</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function inspectModal(id) {
    const h = hire(id), rows = h.modules.map((m, i) => {
      const g = gaps(h, i), prog = !m.done && (m.watch > 0 || m.ack || m.checks.some(Boolean));
      return `<div class="row" style="flex-wrap:nowrap;align-items:flex-start;padding:11px 12px;border:1px solid ${m.done ? "var(--line)" : "var(--amber-line)"};background:${m.done ? "#fff" : "var(--amber-soft)"};border-radius:10px;margin-bottom:8px">
        <span class="mn ${m.done ? "done" : "prog"}">${m.done ? "✓" : i + 1}</span><div style="flex:1"><b>Module ${i + 1}: ${esc(MODS[i].short)}</b>
        <div class="small ${m.done ? "muted" : ""}" style="${m.done ? "" : "color:#7c3d00"}">${m.done ? "Completed" : (prog ? "In progress" : !unlocked(h, i) ? "Not started (waiting on earlier module)" : "Not started") + ": " + esc(g.join(" · "))}</div></div></div>`;
    }).join("");
    const left = N - doneCt(h);
    $("#modal").innerHTML = `<div class="scrim" data-act="close"><div class="modal" role="dialog" aria-modal="true"><header><div class="row" style="flex-wrap:nowrap"><span class="avatar">${initials(h.name)}</span><div><b>${esc(h.name)}</b><div class="small muted">${pctOf(h)}% · ${doneCt(h)} of ${N} modules · ${modeLabel(h)}</div></div></div><button class="x" data-act="close" aria-label="Close">×</button></header>
      <div class="pad">${left ? `<div class="note warn" style="margin-bottom:12px">${left} incomplete step${left > 1 ? "s" : ""} highlighted below.</div>` : '<div class="note" style="margin-bottom:12px">Everything is complete for this hire.</div>'}${rows}
      <div class="row" style="margin-top:10px">${left ? `<button class="btn amber" data-act="remind" data-id="${h.id}">✉ Send reminder</button>` : ""}<button class="btn" data-act="toggle-mode" data-id="${h.id}" data-keep="1">${h.mode === "full" ? "Set Training-Only" : "Grant Full Access"}</button><button class="btn" data-act="close">Close</button></div></div></div></div>`;
  }

  /* ---------- integrations ---------- */
  const mdBold = (t) => esc(t).replace(/\*([^*]+)\*/g, "<b>$1</b>").replace(/:white_check_mark:/g, "✅").replace(/:tada:/g, "🎉").replace(/:wave:/g, "👋").replace(/:warning:/g, "⚠️").replace(/:bell:/g, "🔔").replace(/:rocket:/g, "🚀");

  function integrationsView() {
    const slack = state.outbox.filter((o) => o.ch === "slack");
    const picked = state.outbox.find((o) => o.id === state.selected) || slack[slack.length - 1];
    const trig = TRIGGERS.map((t) => { const c = state.triggers[t.key];
      return `<div class="trig"><label class="switch"><input type="checkbox" data-act="trig" data-k="${t.key}" ${c.enabled ? "checked" : ""}><i></i></label><div class="grow"><b>${esc(t.label)}</b><div class="small muted">${esc(t.desc)}</div>
        <div class="chs">${[["email", "✉ " + state.provider], ["push", "🔔 Web push"], ["slack", "# Slack"]].map(([k, l]) => `<button class="chbtn ${c[k] ? "on" : ""}" data-act="trig-ch" data-k="${t.key}" data-c="${k}">${l}</button>`).join("")}</div></div></div>`; }).join("");
    const msgs = slack.map((o) => { const p = o.payload, f = p.attachments[0].fields, col = p.attachments[0].color;
      return `<div class="sm ${picked && picked.id === o.id ? "on" : ""}" data-act="sel" data-id="${o.id}"><div class="ba">A</div><div class="tx"><b>Autojor Onboarding CRM</b><span class="app">APP</span><time>${clock(o.ts)}</time><div>${mdBold(p.text)}</div>
        <div class="fl ${col === "#22c55e" ? "gr" : col === "#f59e0b" ? "am" : ""}">${f.map((x) => `<div><span>${esc(x.title)}</span>${esc(x.value)}</div>`).join("")}</div></div></div>`; }).join("") || '<div class="muted small" style="padding:14px">No messages yet.</div>';
    const mail = state.outbox.filter((o) => o.ch !== "slack").slice().reverse().slice(0, 8).map((o) => { const p = o.payload;
      return `<div class="ob" data-act="sel" data-id="${o.id}"><span class="chip ${o.ch === "email" ? "blue" : "amber"}">${o.ch === "email" ? "✉ " + esc(o.provider) : "🔔 Push"}</span><div style="flex:1"><b>${esc(p.subject || p.title)}</b><div class="small muted">To ${esc(p.to)} · ${clock(o.ts)}</div></div></div>`; }).join("") || '<div class="pad muted small">Nothing sent yet.</div>';
    let req = "";
    if (picked) {
      const body = JSON.stringify(picked.payload, null, 2);
      if (picked.ch === "slack") req = `POST https://slack.com/api/chat.postMessage\nAuthorization: Bearer xoxb-••••-demo-token\nContent-Type: application/json; charset=utf-8\n\n${body}`;
      else if (picked.ch === "email" && picked.provider === "Resend") req = `POST https://api.resend.com/emails\nAuthorization: Bearer re_••••demo\n\n${body}`;
      else if (picked.ch === "email") req = `SMTP smtp.zoho.com:465 (TLS) · user: onboarding@${DOMAIN}\n\n${body}`;
      else req = `Web Push (VAPID) → subscription for ${picked.payload.to}\n\n${body}`;
    }
    const perm = "Notification" in window ? Notification.permission : "unsupported";
    return `<div class="row between" style="margin-bottom:14px"><div><h1 style="font-size:1.5rem">Integrations &amp; Notifications</h1><div class="muted">Simulated delivery. Nothing is sent over the network and no API keys are needed.</div></div>
        <div class="row"><button class="btn" data-act="test-slack">Send test Slack alert</button><button class="btn amber" data-act="test-stall">Simulate 48h stall alert</button></div></div>
      <div class="int"><div style="display:grid;gap:18px">
        <div class="card"><div class="pad"><b>Automated triggers</b><div class="small muted">Master switch plus per-channel delivery.</div></div>${trig}</div>
        <div class="card pad"><b>Providers</b>
          <div class="row" style="margin-top:10px"><span class="small muted" style="width:90px">Email via</span>${["Zoho Mail", "Resend"].map((p) => `<button class="chbtn ${state.provider === p ? "on" : ""}" data-act="provider" data-p="${p}">${p}</button>`).join("")}<span class="chip green">● Connected (simulated)</span></div>
          <div class="row" style="margin-top:10px"><span class="small muted" style="width:90px">Push</span><button class="btn sm" data-act="push-perm">${state.pushOn && perm === "granted" ? "✓ Browser notifications on" : "Enable browser notifications"}</button><span class="small muted">Permission: ${esc(perm)}</span></div>
          <div class="row" style="margin-top:10px"><span class="small muted" style="width:90px">Slack</span><span class="chip green">● #team-onboarding</span><span class="small muted">chat.postMessage · bot token xoxb-••••</span></div></div>
        <div class="card"><div class="pad"><b>Email &amp; push outbox</b></div>${mail}</div></div>
        <div style="display:grid;gap:18px;position:sticky;top:76px"><div class="slack"><div class="sh"><span># team-onboarding</span><span style="font-weight:400;color:#8d9096">Live preview</span></div><div class="msgs" id="slackmsgs">${msgs}</div></div>
        <div class="card pad"><div class="row between" style="margin-bottom:8px"><b>Request preview</b><span class="small muted">Click any message or outbox item</span></div><pre class="json">${esc(req || "Trigger an event to see the payload.")}</pre></div></div></div>`;
  }

  /* ---------- actions ---------- */
  const actions = {
    "send-code": sendCode, verify,
    "fill-code"() { document.querySelectorAll("[data-otp]").forEach((o, k) => (o.value = login.code[k])); verify(); },
    resend() { newCode(); render(); },
    "back-email"() { login.step = "email"; login.error = ""; render(); },
    logout() { state.session = null; state.activeModule = null; save(); render(); },
    reset() { if (confirm("Reset all demo data to the starting state?")) { const s = state.session, r = state.role; state = seed(); state.session = s; state.role = r; state.view = r === "admin" ? "dashboard" : "modules"; save(); render(); toast("Demo data reset."); } },
    view(d) { state.view = d.v; save(); render(); },
    role(d) { state.role = d.r; state.view = d.r === "admin" ? (state.view === "integrations" ? "integrations" : "dashboard") : "modules"; state.activeModule = null; save(); render(); toast(d.r === "admin" ? "Switched to <b>Supervisor</b> view (Alex Miller)" : `Switched to <b>New Hire</b> view (${esc(hire().name)})`); },
    open(d) { state.activeModule = +d.i; save(); render(); window.scrollTo({ top: 0 }); },
    play(d) { togglePlay(+d.i); },
    speed(d) { speed = +d.s; const was = playing; if (was != null) { stopVideo(); togglePlay(was); } else refresh(state.activeModule); },
    skip(d) { const i = +d.i; setWatch(i, hire().modules[i].watch + 25); },
    "finish-video"(d) { stopVideo(); setWatch(+d.i, 100); },
    complete(d) { completeModule(+d.i); },
    inspect(d) { inspectModal(d.id); },
    close() { closeModal(); },
    "toggle-mode"(d) {
      const h = hire(d.id); h.mode = h.mode === "full" ? "training" : "full"; save();
      emit("access", h, { subject: h.mode === "full" ? "Full System Access granted" : "Training-Only Mode enabled", body: h.mode === "full" ? "Drive X, Drive Y and company software are now available." : "Shared drives and company software are locked until onboarding is complete.", slack: `:bell: Access for *${h.name}* set to *${modeLabel(h)}* by ${SUP.name}.`, color: h.mode === "full" ? "green" : "amber" });
      render(); if (d.keep) inspectModal(d.id);
    },
    remind(d) {
      const h = hire(d.id), i = h.modules.findIndex((m) => !m.done);
      emit("stall", h, { force: true, subject: `Reminder: finish Module ${i + 1}`, body: `Hi ${h.name.split(" ")[0]}, you have ${N - doneCt(h)} onboarding step(s) left. Next up: ${MODS[i].short}.`, slack: `:warning: Reminder sent to *${h.name}*: ${N - doneCt(h)} step(s) left, next *Module ${i + 1}*.`, color: "amber" });
      closeModal();
    },
    simulate() {
      const h = hire("marcus"), i = h.modules.findIndex((m) => !m.done);
      if (i < 0) return toast("Marcus has already finished.");
      const m = h.modules[i];
      if (m.watch < 100) { m.watch = 100; toast(`⚡ Marcus finished the Module ${i + 1} video.`); }
      else { m.checks = m.checks.map(() => true); m.ack = true; m.done = true; }
      save();
      if (m.done) emit("module_complete", h, { subject: `Module ${i + 1} complete: ${MODS[i].short}`, body: `${h.name} is now ${pctOf(h)}% through onboarding.`, slack: `:white_check_mark: *${h.name}* completed *Module ${i + 1}: ${MODS[i].title}*.`, color: "green" });
      render();
    },
    check(d, el) { hire().modules[+d.i].checks[+d.k] = el.checked; save(); refresh(+d.i); },
    ack(d, el) { hire().modules[+d.i].ack = el.checked; save(); refresh(+d.i); },
    trig(d, el) { state.triggers[d.k].enabled = el.checked; save(); render(); },
    "trig-ch"(d) { const t = state.triggers[d.k]; t[d.c] = !t[d.c]; save(); render(); },
    provider(d) { state.provider = d.p; save(); render(); },
    sel(d) { state.selected = d.id; save(); render(); },
    "push-perm"() {
      if (!("Notification" in window)) return toast("This browser doesn't support notifications.", "warn");
      Notification.requestPermission().then((p) => { state.pushOn = p === "granted"; save(); render(); toast(p === "granted" ? "🔔 Browser notifications enabled for this demo." : "Notifications were not allowed.", p === "granted" ? "good" : "warn"); });
    },
    "test-slack"() { const h = hire("james"); emit("module_complete", h, { force: true, subject: "Test alert", body: "Slack connection test from Autojor Onboarding CRM.", slack: `:rocket: Test alert: *${h.name}* is at ${pctOf(h)}% (${doneCt(h)}/${N}). Slack integration is connected.`, color: "blue" }); render(); },
    "test-stall"() { const h = hire("james"), i = h.modules.findIndex((m) => !m.done); if (i < 0) return toast("James has no incomplete steps."); emit("stall", h, { force: true, subject: `No progress in 48h: Module ${i + 1}`, body: `${h.name} hasn't made progress in 48 hours. Open step: ${MODS[i].short}.`, slack: `:warning: *${h.name}* has not progressed in 48h. ${N - doneCt(h)} step(s) incomplete; stuck on *Module ${i + 1}*.`, color: "amber" }); render(); },
  };

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]"); if (!el || el.tagName === "INPUT") return;
    if (el.classList.contains("scrim") && e.target !== el) return; // clicks inside the dialog don't dismiss it
    if (el.tagName === "A") e.preventDefault();
    const f = actions[el.dataset.act]; if (f) f(el.dataset, el);
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("input[data-act]"); if (!el) return;
    const f = actions[el.dataset.act]; if (f) f(el.dataset, el);
  });
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "wl") return; e.preventDefault();
    const email = $("#wlem").value.trim();
    if (!lc(email).endsWith("@" + lc(DOMAIN))) return toast(`Use a company address ending in <b>@${DOMAIN}</b>.`, "warn");
    if (knownEmail(email)) return toast("That email is already whitelisted.", "warn");
    const name = email.split("@")[0].split(/[._-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
    const h = { id: "h" + Date.now(), name, email, title: "New Hire", start: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }), mode: "training", modules: mods(0) };
    state.hires.push(h); save();
    toast(`✅ <b>${esc(email)}</b> whitelisted. They can now sign in.`, "good");
    emit("welcome", h, { subject: `Welcome to Autojor IT Company, ${name.split(" ")[0]}!`, body: "Your onboarding account is ready. Sign in with your company email to receive a one-time code.", slack: `:wave: *${name}* was whitelisted and invited to onboarding.`, color: "blue" });
    render();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

  state = load();
  render();
})();
