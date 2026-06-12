/* ============================================================
   app.js — UI + behaviour
   ============================================================ */

import * as store from "./store.js";
import * as ai from "./ai.js";

/* ---------- tiny DOM helpers ---------- */
const $ = (sel) => document.querySelector(sel);
const el = (id) => document.getElementById(id);

/* ---------- app state ---------- */
let view = "today"; // today | all | done | routines
let detailId = null; // task open in detail sheet
let sortable = null;
let laterOpen = false; // "Later" section disclosure on Today
let focusOverrideId = null; // user swapped their "one thing" (session only)

/* ============================================================
   INIT
   ============================================================ */
async function start() {
  applyTheme(store.getSettings().theme || systemTheme());
  setGreeting();
  bindStaticEvents();

  store.subscribe(render);
  const status = await store.init();
  reflectStatus(status);
  registerServiceWorker();

  // Routine reminders: check now, periodically, and whenever the app
  // returns to the foreground (a routine may have come due meanwhile).
  maybeNotifyRoutines();
  setInterval(maybeNotifyRoutines, NOTIFY_CHECK_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) maybeNotifyRoutines();
  });
}

function reflectStatus(status) {
  const sync = el("sync-status");
  if (store.getMode() === "synced") {
    sync.textContent = "● Synced";
    sync.classList.add("on");
  } else {
    sync.textContent = "● Local only";
    sync.classList.remove("on");
  }
  const aiStat = el("ai-status");
  if (ai.aiConfigured()) {
    aiStat.textContent = "✦ AI on";
    aiStat.classList.add("on");
  } else {
    aiStat.textContent = "AI off";
    aiStat.classList.remove("on");
  }
  if (status && status.error) toast(status.error);
}

/* ============================================================
   RENDER
   ============================================================ */
function isRoutine(t) {
  return Boolean(t && t.recurrence);
}

function openTasks() {
  return store
    .getTasks()
    .filter((t) => t.status !== "done" && !isRoutine(t))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function routines() {
  return store
    .getTasks()
    .filter(isRoutine)
    .sort((a, b) => (a.nextDue || "9999-12-31").localeCompare(b.nextDue || "9999-12-31"));
}

function render() {
  const open = openTasks();
  const done = store
    .getTasks()
    .filter((t) => t.status === "done" && !isRoutine(t))
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));

  const list = el("task-list");
  const empty = el("empty-state");
  list.innerHTML = "";

  // Routines bar shows only on the Routines tab.
  el("routines-bar").classList.toggle("hidden", view !== "routines");

  const focusTask = view === "today" ? pickFocus(open) : null;

  let listTasks;
  if (view === "routines") {
    listTasks = routines();
    listTasks.forEach((t) => list.appendChild(renderRoutine(t)));
  } else if (view === "today") {
    // Progressive disclosure: the focus card holds "now"; the list shows only
    // the next two. Everything else parks behind "Later" so the list never
    // becomes an intimidating wall.
    const rest = open.filter((t) => !focusTask || t.id !== focusTask.id);
    const upNext = rest.slice(0, 2);
    const later = rest.slice(2);
    upNext.forEach((t) => list.appendChild(renderTask(t)));
    if (later.length) {
      list.appendChild(renderLaterToggle(later.length));
      if (laterOpen) later.forEach((t) => list.appendChild(renderTask(t)));
    }
    listTasks = rest;
  } else {
    if (view === "done") listTasks = done;
    else listTasks = [...open, ...done];
    listTasks.forEach((t) => list.appendChild(renderTask(t)));
  }

  // empty state (on Today, the focus card alone still counts as content)
  const showEmpty = listTasks.length === 0 && !(view === "today" && focusTask);
  empty.classList.toggle("hidden", !showEmpty);
  if (showEmpty) {
    el("empty-text").textContent =
      view === "routines"
        ? "No routines yet. Add repeating chores like laundry or vacuuming — they'll surface only when they're due. 🔁"
        : view === "done"
        ? "Your wins will gather here. The first one can be tiny."
        : view === "today"
        ? "All clear. Capture one small thing — or rest. Both count. 🌿"
        : "Nothing here yet.";
  }

  renderToolbar(focusTask, open);
  renderDoneStrip(done);
  renderFocus(focusTask);
  renderEnergy(open);
  renderProgress(open, done);
  renderStreak();
  initSortable();
}

/* ── "Later" disclosure ─────────────────────────────────── */
function renderLaterToggle(count) {
  const li = document.createElement("li");
  li.className = "list-section";
  const btn = document.createElement("button");
  btn.className = "later-toggle";
  btn.setAttribute("aria-expanded", String(laterOpen));
  btn.innerHTML =
    `<span class="caret">${laterOpen ? "▾" : "▸"}</span> Later · ${count}` +
    (laterOpen ? "" : ` <span class="later-hint">parked, not forgotten</span>`);
  btn.addEventListener("click", () => {
    laterOpen = !laterOpen;
    render();
  });
  li.appendChild(btn);
  return li;
}

/* ── List toolbar (title + time budget + smart sort) ───── */
function renderToolbar(focusTask, open) {
  const titles = { today: "Up next", all: "Everything", done: "Your wins", routines: "Routines" };
  el("list-title").textContent = titles[view] || "";

  // A rough time budget for what's in view fights time-blindness:
  // the visible plan should feel finite.
  const budget = el("list-budget");
  if (view === "today" && focusTask) {
    const rest = open.filter((t) => t.id !== focusTask.id).slice(0, 2);
    const mins = [focusTask, ...rest].reduce((a, t) => a + (t.estimateMinutes || 0), 0);
    budget.textContent = mins ? `≈ ${fmtEstimate(mins)} in view` : "";
    budget.classList.toggle("hidden", !mins);
  } else {
    budget.classList.add("hidden");
  }

  el("btn-ai-sort").classList.toggle("hidden", view === "done" || view === "routines");
}

/* ── Done-today strip (visible wins without clutter) ───── */
function renderDoneStrip(done) {
  const strip = el("done-strip");
  if (view !== "today") {
    strip.classList.add("hidden");
    return;
  }
  const todayWins = done.filter((t) => isToday(t.completedAt));
  strip.classList.toggle("hidden", todayWins.length === 0);
  el("done-strip-summary").textContent = `🎉 Done today · ${todayWins.length}`;
  const ul = el("done-strip-list");
  ul.innerHTML = "";
  todayWins.forEach((t) => {
    const li = document.createElement("li");
    li.className = "done-item";
    li.textContent = t.title;
    ul.appendChild(li);
  });
}

/* ── Energy check-in (procrastination is mood management) ─ */
function energyToday() {
  const s = store.getSettings();
  return s.energyDay === dayKey(Date.now()) ? s.energyLevel || null : null;
}

function setEnergy(level) {
  const next = energyToday() === level ? null : level; // tap again to clear
  store.saveSettings({ energyLevel: next, energyDay: dayKey(Date.now()) });
  focusOverrideId = null; // let the pick adapt to the new energy
  render();
  if (next === "low") toast("Low is okay. Let's keep it tiny today. 🌱");
  else if (next === "high") toast("Let's use it — big thing first. ⚡");
  else if (next === "ok") toast("Steady does it. One thing at a time.");
}

function renderEnergy(open) {
  const row = el("energy-row");
  row.classList.toggle("hidden", view !== "today" || open.length === 0);
  const cur = energyToday();
  document.querySelectorAll(".energy-chip").forEach((b) => {
    const active = b.dataset.energy === cur;
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
}

/* ── Picking "your one thing" ───────────────────────────── */
function pickFocus(open) {
  if (!open.length) return null;
  if (focusOverrideId) {
    const t = open.find((x) => x.id === focusOverrideId);
    if (t) return t;
    focusOverrideId = null;
  }
  const e = energyToday();
  if (e === "low") {
    // Meet the user where they are: a tiny or easy task keeps the chain alive.
    const easy = open.find((t) => t.energy === "low" || (t.estimateMinutes && t.estimateMinutes <= 10));
    if (easy) return easy;
  } else if (e === "high") {
    const big = open.find((t) => t.energy === "high");
    if (big) return big;
  }
  return open[0];
}

function swapFocus() {
  const open = openTasks();
  if (open.length < 2) {
    toast("Only one thing on the list — this is it. 🙂");
    return;
  }
  const cur = el("focus-card").dataset.id;
  const others = open.filter((t) => t.id !== cur);
  focusOverrideId = others[(Math.random() * others.length) | 0].id;
  render();
  toast("Okay — how about this one?");
}

function renderTask(t) {
  const li = document.createElement("li");
  li.className = "task" + (t.status === "done" ? " done" : "");
  li.dataset.id = t.id;

  const due = deadlineInfo(t.deadline);
  if (due && due.cls === "over" && t.status !== "done") li.classList.add("is-overdue");

  // drag handle (only meaningful for open tasks in manual order)
  const handle = document.createElement("div");
  handle.className = "drag-handle";
  handle.textContent = "⋮⋮";
  handle.title = "Drag to reorder";

  // checkbox
  const cb = document.createElement("button");
  cb.className = "checkbox" + (t.status === "done" ? " checked" : "");
  cb.innerHTML = t.status === "done" ? "✓" : "";
  cb.setAttribute("aria-label", t.status === "done" ? "Mark not done" : "Mark done");
  cb.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleDone(t.id, li);
  });

  // body
  const body = document.createElement("div");
  body.className = "task-body";
  const title = document.createElement("div");
  title.className = "task-title";
  title.textContent = t.title;
  body.appendChild(title);

  const tags = document.createElement("div");
  tags.className = "task-tags";
  const subOpen = (t.subtasks || []).filter((s) => !s.done).length;
  const subTotal = (t.subtasks || []).length;
  if (subTotal) tags.appendChild(chip(`✓ ${subTotal - subOpen}/${subTotal}`, "sub"));
  if (t.estimateMinutes) {
    if (t.estimateMinutes <= 2) tags.appendChild(chip("⚡ 2-min — just do it", "two-min"));
    else tags.appendChild(chip(fmtEstimate(t.estimateMinutes), "est"));
  }
  if (due && t.status !== "done") {
    const overdue = due.cls === "over";
    const c = chip(due.label + (overdue ? " · tap for a fresh start" : ""), "due " + due.cls);
    if (overdue) {
      // Self-compassion shortcut: one tap turns "overdue" into a fresh start
      // instead of a standing reminder of failure.
      c.classList.add("tappable");
      c.title = "Tap to move the deadline to today — fresh start";
      c.addEventListener("click", (e) => {
        e.stopPropagation();
        const task = store.getTask(t.id);
        if (!task) return;
        task.deadline = isoDate(todayDate());
        store.upsert(task);
        toast("Moved to today. Fresh start — no guilt. 🌅");
      });
    }
    tags.appendChild(c);
  }
  if (tags.children.length) body.appendChild(tags);

  const more = document.createElement("button");
  more.className = "task-more";
  more.innerHTML = "›";
  more.setAttribute("aria-label", "Open task");
  more.addEventListener("click", (e) => {
    e.stopPropagation();
    openDetail(t.id);
  });

  body.addEventListener("click", () => openDetail(t.id));

  if (t.status !== "done") li.appendChild(handle);
  li.appendChild(cb);
  li.appendChild(body);
  li.appendChild(more);
  return li;
}

function chip(text, cls = "") {
  const s = document.createElement("span");
  s.className = "chip " + cls;
  s.textContent = text;
  return s;
}

/* ============================================================
   ROUTINES (recurring chores, kept separate from tasks)
   ============================================================ */
function renderRoutine(t) {
  const li = document.createElement("li");
  const info = routineDueInfo(t);
  li.className = "task routine " + (info.due ? "is-due" : "upcoming");
  li.dataset.id = t.id;

  const cb = document.createElement("button");
  cb.className = "checkbox";
  cb.setAttribute("aria-label", "Done for now — reschedule to next time");
  cb.addEventListener("click", (e) => {
    e.stopPropagation();
    completeRoutine(t.id, li);
  });

  const body = document.createElement("div");
  body.className = "task-body";
  const title = document.createElement("div");
  title.className = "task-title";
  title.textContent = t.title;
  body.appendChild(title);

  const tags = document.createElement("div");
  tags.className = "task-tags";
  tags.appendChild(chip("🔁 " + cadenceLabel(t.recurrence), "cadence"));
  tags.appendChild(chip(info.label, "due " + info.cls));
  body.appendChild(tags);
  body.addEventListener("click", () => openDetail(t.id));

  const more = document.createElement("button");
  more.className = "task-more";
  more.innerHTML = "›";
  more.setAttribute("aria-label", "Open routine");
  more.addEventListener("click", (e) => {
    e.stopPropagation();
    openDetail(t.id);
  });

  li.appendChild(cb);
  li.appendChild(body);
  li.appendChild(more);
  return li;
}

function completeRoutine(id, liEl) {
  const t = store.getTask(id);
  if (!t || !isRoutine(t)) return;
  advanceRoutine(t);
  bumpStreak();
  celebrate();
  toast(encouragement());
  if (liEl) {
    liEl.classList.add("routine-checked");
    setTimeout(() => store.upsert(t), 240);
  } else {
    store.upsert(t);
  }
}

function newRoutine() {
  const t = store.upsert({
    title: "New routine",
    notes: "",
    status: "todo",
    recurrence: { interval: 1, unit: "week", resetMode: "schedule" },
    nextDue: isoDate(todayDate()),
    estimateMinutes: null,
    deadline: null,
    energy: null,
    subtasks: [],
    createdAt: Date.now(),
  });
  openDetail(t.id);
}

/* ---------- recurrence helpers ---------- */
function todayDate() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
function isoDate(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
function addPeriod(date, unit, interval) {
  const d = new Date(date);
  if (unit === "month") d.setMonth(d.getMonth() + interval);
  else if (unit === "week") d.setDate(d.getDate() + interval * 7);
  else d.setDate(d.getDate() + interval);
  return d;
}
function advanceRoutine(t) {
  const r = t.recurrence;
  const today = todayDate();
  if (r.resetMode === "completion") {
    // Count the next occurrence forward from when it was actually finished.
    t.nextDue = isoDate(addPeriod(today, r.unit, r.interval));
  } else {
    // Keep the fixed cadence: advance from the anchored date to the next slot
    // that lands strictly in the future.
    let next = new Date((t.nextDue || isoDate(today)) + "T00:00:00");
    do {
      next = addPeriod(next, r.unit, r.interval);
    } while (next <= today);
    t.nextDue = isoDate(next);
  }
  t.lastDone = Date.now();
}
function cadenceLabel(r) {
  if (!r) return "";
  if (r.interval === 1) return r.unit === "day" ? "Daily" : r.unit === "week" ? "Weekly" : "Monthly";
  return `Every ${r.interval} ${r.unit}s`;
}
function routineDueInfo(t) {
  if (!t.nextDue) return { label: "Not scheduled", cls: "", due: false };
  const today = todayDate();
  const d = new Date(t.nextDue + "T00:00:00");
  const days = Math.round((d - today) / 86400000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, cls: "over", due: true };
  if (days === 0) return { label: "Due today", cls: "soon", due: true };
  if (days === 1) return { label: "Tomorrow", cls: "", due: false };
  if (days <= 6) return { label: `In ${days}d`, cls: "", due: false };
  return { label: "Next " + d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), cls: "", due: false };
}

function renderFocus(t) {
  const card = el("focus-card");
  if (view !== "today" || !t) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");
  card.dataset.id = t.id;
  const gentle =
    energyToday() === "low" && (t.energy === "low" || (t.estimateMinutes && t.estimateMinutes <= 10));
  el("focus-label").textContent = gentle ? "A GENTLE FIRST WIN" : "YOUR ONE THING";
  el("focus-title").textContent = t.title;
  const bits = [];
  const due = deadlineInfo(t.deadline);
  if (due) bits.push(due.label);
  if (t.estimateMinutes) bits.push(fmtEstimate(t.estimateMinutes));
  const subs = t.subtasks || [];
  if (subs.length) bits.push(`✓ ${subs.filter((s) => s.done).length}/${subs.length} steps`);
  el("focus-meta").textContent = bits.length ? bits.join(" · ") : "Just five minutes counts. You can stop any time.";
  renderFocusSubtasks(t);
}

/* The focus task lives only on the card, so its small steps must be
   workable right here — visible, checkable, removable, addable. */
function renderFocusSubtasks(t) {
  const ul = el("focus-subtasks");
  ul.innerHTML = "";
  const subs = t.subtasks || [];
  ul.classList.toggle("hidden", subs.length === 0);
  subs.forEach((s, idx) => {
    const li = document.createElement("li");
    li.className = "subtask" + (s.done ? " done" : "");
    const cb = document.createElement("button");
    cb.className = "checkbox" + (s.done ? " checked" : "");
    cb.innerHTML = s.done ? "✓" : "";
    cb.setAttribute("aria-label", s.done ? "Mark step not done" : "Mark step done");
    cb.addEventListener("click", () => {
      const task = store.getTask(t.id);
      if (!task || !task.subtasks || !task.subtasks[idx]) return;
      task.subtasks[idx].done = !task.subtasks[idx].done;
      store.upsert(task); // subscriber re-renders the card
      if (task.subtasks[idx].done) toast("Step done — that's momentum. ✨");
    });
    const span = document.createElement("span");
    span.textContent = s.title;
    const rm = document.createElement("button");
    rm.className = "rm";
    rm.textContent = "✕";
    rm.setAttribute("aria-label", "Remove step");
    rm.addEventListener("click", () => {
      const task = store.getTask(t.id);
      if (!task || !task.subtasks) return;
      task.subtasks.splice(idx, 1);
      store.upsert(task);
    });
    li.appendChild(cb);
    li.appendChild(span);
    li.appendChild(rm);
    ul.appendChild(li);
  });
}

function renderProgress(open, done) {
  const doneToday = done.filter((t) => isToday(t.completedAt)).length;
  const total = doneToday + open.length;
  const ring = el("ring-fg");
  const C = 2 * Math.PI * 19;
  const pct = total ? doneToday / total : 0;
  ring.style.strokeDasharray = C.toFixed(1);
  ring.style.strokeDashoffset = (C * (1 - pct)).toFixed(1);
  el("ring-label").textContent = `${doneToday}/${total}`;

  const txt = el("progress-text");
  if (total === 0) txt.textContent = "Add your first task below — even a tiny one counts.";
  else if (open.length === 0) txt.textContent = "Everything done. That's a real win — rest well. 🎉";
  else if (doneToday === 0) txt.textContent = `${open.length} open. Just finishing one thing changes the whole day.`;
  else txt.textContent = `${doneToday} done today, ${open.length} to go. You're moving. Keep the streak alive.`;
}

/* ============================================================
   DRAG & DROP
   ============================================================ */
function initSortable() {
  if (view !== "today" && view !== "all") return;
  if (typeof window.Sortable === "undefined") {
    window.addEventListener("load", initSortable, { once: true });
    return;
  }
  if (sortable) {
    try { sortable.destroy(); } catch {}
  }
  sortable = window.Sortable.create(el("task-list"), {
    handle: ".drag-handle",
    animation: 160,
    ghostClass: "sortable-ghost",
    chosenClass: "sortable-chosen",
    onEnd: persistOrder,
  });
}

function persistOrder() {
  const ids = [...el("task-list").children].map((li) => li.dataset.id).filter(Boolean);
  const updates = [];
  let i = 0;
  // On Today the focus task isn't in the list — pin it to the top of the
  // order so dragging the visible tasks stays consistent with the card.
  if (view === "today") {
    const focusId = el("focus-card").dataset.id;
    const f = focusId ? store.getTask(focusId) : null;
    if (f && f.status !== "done") {
      if (f.order !== 0) {
        f.order = 0;
        updates.push(f);
      }
      i = 1;
    }
  }
  ids.forEach((id) => {
    const t = store.getTask(id);
    if (t && t.status !== "done" && !isRoutine(t)) {
      if (t.order !== i) {
        t.order = i;
        updates.push(t);
      }
      i++;
    }
  });
  if (updates.length) store.bulkUpsert(updates);
}

/* ============================================================
   TASK ACTIONS
   ============================================================ */
function addTask(title) {
  title = title.trim();
  if (!title) return;
  const orders = openTasks().map((t) => t.order ?? 0);
  const maxOrder = orders.length ? Math.max(...orders) : -1;
  store.upsert({
    title,
    notes: "",
    status: "todo",
    order: maxOrder + 1,
    estimateMinutes: null,
    deadline: null,
    energy: null,
    subtasks: [],
    createdAt: Date.now(),
  });
}

function toggleDone(id, liEl) {
  const t = store.getTask(id);
  if (!t) return;
  if (t.status === "done") {
    t.status = "todo";
    t.completedAt = null;
    store.upsert(t);
    return;
  }
  // completing — animate then commit
  t.status = "done";
  t.completedAt = Date.now();
  if (focusOverrideId === id) focusOverrideId = null;
  bumpStreak();
  if (liEl) {
    liEl.classList.add("completing");
    celebrate();
    toast(encouragement());
    setTimeout(() => store.upsert(t), 260);
  } else {
    store.upsert(t);
    celebrate();
    toast(encouragement());
  }
}

/* ============================================================
   DETAIL SHEET
   ============================================================ */
function openDetail(id) {
  const t = store.getTask(id);
  if (!t) return;
  detailId = id;
  el("detail-title").value = t.title;
  el("detail-notes").value = t.notes || "";
  el("detail-estimate").value = t.estimateMinutes || "";
  el("detail-energy").value = t.energy || "";

  // Repeat / routine fields. For a routine the date field holds its next-due date.
  const r = t.recurrence;
  if (r) {
    const simple = r.interval === 1 && ["day", "week", "month"].includes(r.unit);
    el("detail-repeat").value = simple ? r.unit : "custom";
    el("detail-repeat-interval").value = r.interval || 1;
    el("detail-repeat-unit").value = r.unit || "week";
    el("detail-reset").value = r.resetMode || "schedule";
    el("detail-deadline").value = t.nextDue || "";
  } else {
    el("detail-repeat").value = "off";
    el("detail-repeat-interval").value = 1;
    el("detail-repeat-unit").value = "week";
    el("detail-reset").value = "schedule";
    el("detail-deadline").value = t.deadline || "";
  }
  syncRepeatUI();

  renderSubtasks(t);
  showModal("detail-overlay");
}

function syncRepeatUI() {
  const v = el("detail-repeat").value;
  const on = v !== "off";
  el("detail-repeat-custom").classList.toggle("hidden", v !== "custom");
  el("detail-reset-wrap").classList.toggle("hidden", !on);
  el("detail-deadline-label").textContent = on ? "Next due" : "Deadline";
  if (on && v !== "custom") {
    el("detail-repeat-unit").value = v;
    el("detail-repeat-interval").value = 1;
  }
  if (on && !el("detail-deadline").value) el("detail-deadline").value = isoDate(todayDate());
}

function renderSubtasks(t) {
  const ul = el("subtask-list");
  ul.innerHTML = "";
  (t.subtasks || []).forEach((s, idx) => {
    const li = document.createElement("li");
    li.className = "subtask" + (s.done ? " done" : "");
    const cb = document.createElement("button");
    cb.className = "checkbox" + (s.done ? " checked" : "");
    cb.innerHTML = s.done ? "✓" : "";
    cb.addEventListener("click", () => {
      const task = store.getTask(detailId);
      task.subtasks[idx].done = !task.subtasks[idx].done;
      store.upsert(task);
      renderSubtasks(task);
    });
    const span = document.createElement("span");
    span.textContent = s.title;
    const rm = document.createElement("button");
    rm.className = "rm";
    rm.textContent = "✕";
    rm.addEventListener("click", () => {
      const task = store.getTask(detailId);
      task.subtasks.splice(idx, 1);
      store.upsert(task);
      renderSubtasks(task);
    });
    li.appendChild(cb);
    li.appendChild(span);
    li.appendChild(rm);
    ul.appendChild(li);
  });
}

function saveDetail() {
  const t = store.getTask(detailId);
  if (!t) return;
  t.title = el("detail-title").value.trim() || t.title;
  t.notes = el("detail-notes").value.trim();
  t.estimateMinutes = el("detail-estimate").value ? Number(el("detail-estimate").value) : null;
  t.energy = el("detail-energy").value || null;

  const repeat = el("detail-repeat").value;
  if (repeat === "off") {
    t.recurrence = null;
    t.nextDue = null;
    t.deadline = el("detail-deadline").value || null;
  } else {
    const unit = repeat === "custom" ? el("detail-repeat-unit").value : repeat;
    const interval = repeat === "custom" ? Math.max(1, parseInt(el("detail-repeat-interval").value, 10) || 1) : 1;
    t.recurrence = { interval, unit, resetMode: el("detail-reset").value || "schedule" };
    t.nextDue = el("detail-deadline").value || isoDate(todayDate());
    t.deadline = null;
  }

  store.upsert(t);
  hideModal("detail-overlay");
  // A task that just became a routine lives on the Routines tab — take the user there.
  if (isRoutine(t) && view !== "routines") {
    view = "routines";
    syncTabs();
  }
  toast("Saved");
}

/* ============================================================
   AI ACTIONS
   ============================================================ */
async function runBreakdown() {
  if (!requireAI()) return;
  const t = store.getTask(detailId);
  if (!t) return;
  const btn = el("btn-breakdown");
  btn.classList.add("loading");
  try {
    const subs = await ai.breakdownTask(t);
    t.subtasks = (t.subtasks || []).concat(
      subs.map((s) => ({ id: store.makeId(), title: s.title, done: false, estimateMinutes: s.estimateMinutes }))
    );
    // adopt the total estimate if none set
    if (!t.estimateMinutes) {
      const sum = subs.reduce((a, s) => a + (s.estimateMinutes || 0), 0);
      if (sum) t.estimateMinutes = sum;
    }
    store.upsert(t);
    renderSubtasks(t);
    el("detail-estimate").value = t.estimateMinutes || "";
    toast(`Split into ${subs.length} small steps ✦`);
  } catch (e) {
    toast(e.message);
  } finally {
    btn.classList.remove("loading");
  }
}

async function runSmartSort() {
  if (!requireAI()) return;
  const open = openTasks();
  if (open.length < 2) {
    toast("Add a couple more tasks to sort.");
    return;
  }
  const btn = el("btn-ai-sort");
  btn.classList.add("loading");
  try {
    const order = await ai.smartSort(open);
    const updates = [];
    order.forEach((o, i) => {
      const t = store.getTask(o.id);
      if (t) {
        t.order = i;
        updates.push(t);
      }
    });
    if (updates.length) store.bulkUpsert(updates);
    view = "today";
    syncTabs();
    toast("Re-ordered by what'll move you forward ✦");
  } catch (e) {
    toast(e.message);
  } finally {
    btn.classList.remove("loading");
  }
}

async function runSmallestStep(id) {
  if (!requireAI()) return;
  const t = store.getTask(id);
  if (!t) return;
  const btn = el("btn-focus-step");
  btn.classList.add("loading");
  try {
    const step = await ai.smallestStep(t);
    if (step) {
      el("focus-meta").textContent = "✦ First move: " + step;
      toast("Tiny first step ready ✦");
    }
  } catch (e) {
    toast(e.message);
  } finally {
    btn.classList.remove("loading");
  }
}

function requireAI() {
  if (!ai.aiConfigured()) {
    toast("Add an Anthropic API key in Settings to use AI ✦");
    openSettings();
    return false;
  }
  return true;
}

/* ============================================================
   FOCUS TIMER (Pomodoro)
   ============================================================ */
const timer = { total: 25 * 60, left: 25 * 60, running: false, intId: null, taskId: null };

function openTimer(taskId, mins = 25) {
  timer.taskId = taskId || (openTasks()[0] && openTasks()[0].id) || null;
  const t = timer.taskId ? store.getTask(timer.taskId) : null;
  el("timer-task").textContent = t ? t.title : "Focus session";
  document.querySelectorAll(".timer-presets button").forEach((b) => {
    b.classList.toggle("active", Number(b.dataset.min) === mins);
  });
  setTimer(mins * 60);
  startTimer();
  showModal("timer-overlay");
}

function setTimer(secs) {
  timer.total = secs;
  timer.left = secs;
  paintTimer();
}
function paintTimer() {
  const m = Math.floor(timer.left / 60);
  const s = timer.left % 60;
  el("timer-clock").textContent = `${m}:${String(s).padStart(2, "0")}`;
}
function startTimer() {
  timer.running = true;
  el("timer-toggle").textContent = "Pause";
  clearInterval(timer.intId);
  timer.intId = setInterval(tick, 1000);
}
function pauseTimer() {
  timer.running = false;
  el("timer-toggle").textContent = "Resume";
  clearInterval(timer.intId);
}
function tick() {
  timer.left--;
  paintTimer();
  if (timer.left <= 0) {
    clearInterval(timer.intId);
    timer.running = false;
    celebrate();
    toast("Block complete — proud of you. Take a breath. 🌿");
    el("timer-sub").textContent = "Done! Mark it complete, or start another block.";
    try { navigator.vibrate && navigator.vibrate([90, 50, 90]); } catch {}
  }
}
function closeTimer() {
  clearInterval(timer.intId);
  timer.running = false;
  hideModal("timer-overlay");
}

/* ============================================================
   ROUTINE NOTIFICATIONS
   Local notifications fired while the app is open or in the
   background. (True push with the app fully closed would need a
   push server — out of scope for a no-account, local-first app.)
   ============================================================ */
const NOTIFY_CHECK_MS = 30 * 60 * 1000; // re-check every 30 min while running

function notificationsSupported() {
  return "Notification" in window;
}

async function ensureNotifyPermission() {
  if (!notificationsSupported()) return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  try {
    return (await Notification.requestPermission()) === "granted";
  } catch {
    return false;
  }
}

function maybeNotifyRoutines() {
  const s = store.getSettings();
  if (!s.notifyRoutines || !notificationsSupported() || Notification.permission !== "granted") return;
  const today = dayKey(Date.now());
  const notified = { ...(s.notifiedRoutines || {}) };
  let changed = false;
  // Drop stale entries so overdue routines nudge again each new day.
  Object.keys(notified).forEach((k) => {
    if (notified[k] !== today) {
      delete notified[k];
      changed = true;
    }
  });
  routines()
    .filter((t) => routineDueInfo(t).due && notified[t.id] !== today)
    .forEach((t) => {
      const info = routineDueInfo(t);
      showNotification(
        "🔁 " + t.title,
        info.cls === "over" ? "Slipped past its day — a quick tick resets it. No guilt." : "Due today — a quick tick keeps it off your mind."
      );
      notified[t.id] = today;
      changed = true;
    });
  if (changed) store.saveSettings({ notifiedRoutines: notified });
}

async function showNotification(title, body) {
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (reg && reg.showNotification) {
      await reg.showNotification(title, { body, icon: "assets/icon.svg", badge: "assets/icon.svg" });
      return;
    }
    new Notification(title, { body, icon: "assets/icon.svg" });
  } catch {
    /* notifications are best-effort */
  }
}

/* ============================================================
   SETTINGS
   ============================================================ */
function openSettings() {
  const s = store.getSettings();
  el("set-apikey").value = s.apiKey || "";
  el("set-model").value = s.model || "claude-opus-4-8";
  el("set-firebase").value = s.firebaseConfig || "";
  el("set-spacekey").value = s.spaceKey || "";
  el("set-notify").checked = Boolean(s.notifyRoutines) && notificationsSupported() && Notification.permission === "granted";
  el("settings-msg").textContent = "";
  showModal("settings-overlay");
}

async function saveSettingsForm() {
  const prev = store.getSettings();
  const fb = el("set-firebase").value.trim();
  const space = el("set-spacekey").value.trim();

  if (fb) {
    try {
      JSON.parse(fb);
    } catch {
      el("settings-msg").textContent = "Firebase config isn't valid JSON.";
      return;
    }
  }

  // Routine notifications: enabling needs browser permission first.
  let notify = el("set-notify").checked;
  let notifyBlocked = false;
  if (notify && !(await ensureNotifyPermission())) {
    notify = false;
    notifyBlocked = true;
    el("set-notify").checked = false;
  }

  store.saveSettings({
    apiKey: el("set-apikey").value.trim(),
    model: el("set-model").value,
    firebaseConfig: fb,
    spaceKey: space,
    notifyRoutines: notify,
  });
  if (notify) maybeNotifyRoutines(); // instant feedback if something is already due
  if (notifyBlocked) {
    // everything else saved — keep the sheet open so the message is seen
    el("settings-msg").textContent = notificationsSupported()
      ? "Saved, but notifications are blocked for this site — allow them in your browser settings, then try again."
      : "Saved, but notifications aren't supported here. On iPhone, add Momentum to your Home Screen first.";
    reflectStatus({ mode: store.getMode() });
    return;
  }

  // If sync settings changed, re-init the store.
  const syncChanged = fb !== (prev.firebaseConfig || "") || space !== (prev.spaceKey || "");
  if (syncChanged) {
    const status = await store.init();
    reflectStatus(status);
  } else {
    reflectStatus({ mode: store.getMode() });
  }
  hideModal("settings-overlay");
  toast("Settings saved");
}

/* ============================================================
   STREAK
   ============================================================ */
function bumpStreak() {
  const s = store.getSettings();
  const today = dayKey(Date.now());
  if (s.lastDoneDay === today) return; // already counted a completion today
  let streak = s.streak || 0;
  if (s.lastDoneDay === dayKey(Date.now() - 86400000)) streak += 1;
  else streak = 1;
  store.saveSettings({ streak, lastDoneDay: today });
}

function renderStreak() {
  const s = store.getSettings();
  const node = el("streak");
  const count = el("streak-count");
  const today = dayKey(Date.now());
  const yest = dayKey(Date.now() - 86400000);
  let streak = s.streak || 0;
  if (s.lastDoneDay !== today && s.lastDoneDay !== yest) streak = 0; // streak lapsed
  count.textContent = streak;
  node.classList.toggle("cold", streak === 0);
}

/* ============================================================
   CONFETTI
   ============================================================ */
function celebrate() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = el("confetti");
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.scale(dpr, dpr);

  const colors = ["#6d8bff", "#9b6dff", "#43c59e", "#ffb454", "#ff6b6b"];
  const N = 90;
  const parts = Array.from({ length: N }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 120,
    y: innerHeight / 3,
    vx: (Math.random() - 0.5) * 9,
    vy: Math.random() * -11 - 4,
    g: 0.32 + Math.random() * 0.15,
    s: 4 + Math.random() * 5,
    c: colors[(Math.random() * colors.length) | 0],
    rot: Math.random() * Math.PI,
    vr: (Math.random() - 0.5) * 0.3,
    life: 0,
  }));

  let raf;
  function frame() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = false;
    for (const p of parts) {
      p.vy += p.g;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.life++;
      if (p.y < innerHeight + 30) alive = true;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.max(0, 1 - p.life / 110);
      ctx.fillStyle = p.c;
      ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
      ctx.restore();
    }
    if (alive) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
  cancelAnimationFrame(raf);
  frame();
}

const CHEERS = [
  "Done. That's momentum. ✨",
  "One less thing. Nice.",
  "Progress over perfection. 💪",
  "You did the hard part: starting.",
  "That counts. Keep going.",
  "Future-you says thanks. 🙌",
  "Small win, real win.",
];
function encouragement() {
  return CHEERS[(Math.random() * CHEERS.length) | 0];
}

/* ============================================================
   MODALS / TOAST / THEME / MISC
   ============================================================ */
function showModal(id) {
  el(id).classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
function hideModal(id) {
  el(id).classList.add("hidden");
  document.body.style.overflow = "";
}

let toastTimer = null;
function toast(msg) {
  const t = el("toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  requestAnimationFrame(() => t.classList.add("show"));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove("show");
    setTimeout(() => t.classList.add("hidden"), 280);
  }, 2600);
}

function systemTheme() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f6f7fb" : "#0f1115");
}
function toggleTheme() {
  const cur = document.documentElement.getAttribute("data-theme") || "dark";
  const next = cur === "dark" ? "light" : "dark";
  applyTheme(next);
  store.saveSettings({ theme: next });
}

function setGreeting() {
  const h = new Date().getHours();
  const part = h < 5 ? "Late night" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  el("greeting").innerHTML = `${part}. <span class="accent">Let's make one move.</span>`;
}

function syncTabs() {
  document.querySelectorAll(".nav-item[data-view]").forEach((b) => {
    b.classList.toggle("active", b.dataset.view === view);
  });
  render();
}

/* ---------- date helpers ---------- */
function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function isToday(ts) {
  return ts && dayKey(ts) === dayKey(Date.now());
}
function deadlineInfo(iso) {
  if (!iso) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(iso + "T00:00:00");
  const days = Math.round((d - today) / 86400000);
  if (days < 0) return { label: `${Math.abs(days)}d overdue`, cls: "over" };
  if (days === 0) return { label: "Due today", cls: "soon" };
  if (days === 1) return { label: "Due tomorrow", cls: "soon" };
  if (days <= 3) return { label: `Due in ${days}d`, cls: "soon" };
  return { label: "Due " + d.toLocaleDateString(undefined, { month: "short", day: "numeric" }), cls: "" };
}
function fmtEstimate(min) {
  if (min < 60) return `${min} min`;
  const h = min / 60;
  return Number.isInteger(h) ? `${h}h` : `${h.toFixed(1)}h`;
}

/* ============================================================
   EVENT BINDINGS
   ============================================================ */
function bindStaticEvents() {
  // capture
  el("capture-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = el("capture-input");
    addTask(input.value);
    input.value = "";
    input.focus();
  });

  // bottom navigation
  document.querySelectorAll(".nav-item[data-view]").forEach((b) => {
    b.addEventListener("click", () => {
      view = b.dataset.view;
      syncTabs();
    });
  });
  el("btn-ai-sort").addEventListener("click", runSmartSort);
  el("btn-new-routine").addEventListener("click", newRoutine);

  // energy check-in
  document.querySelectorAll(".energy-chip").forEach((b) => {
    b.addEventListener("click", () => setEnergy(b.dataset.energy));
  });

  // top bar
  el("btn-theme").addEventListener("click", toggleTheme);
  el("btn-settings").addEventListener("click", openSettings);

  // focus card
  el("btn-focus-start").addEventListener("click", () => {
    const id = el("focus-card").dataset.id;
    openTimer(id, 5); // tiny default: starting matters more than finishing
    toast("You started. That was the hardest part. ✨");
  });
  el("btn-focus-swap").addEventListener("click", swapFocus);
  // the focus task isn't in the list, so the card itself opens the detail sheet
  const openFocusDetail = () => {
    const id = el("focus-card").dataset.id;
    if (id) openDetail(id);
  };
  el("btn-focus-open").addEventListener("click", openFocusDetail);
  el("focus-title").addEventListener("click", openFocusDetail);
  el("focus-subtask-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = el("focus-subtask-input");
    const v = inp.value.trim();
    if (!v) return;
    const id = el("focus-card").dataset.id;
    const t = store.getTask(id);
    if (!t) return;
    t.subtasks = t.subtasks || [];
    t.subtasks.push({ id: store.makeId(), title: v, done: false });
    inp.value = "";
    store.upsert(t);
    inp.focus(); // keep the entry flow going
  });
  el("btn-focus-done").addEventListener("click", () => {
    const id = el("focus-card").dataset.id;
    if (id) toggleDone(id, null);
  });
  el("btn-focus-step").addEventListener("click", () => {
    const id = el("focus-card").dataset.id;
    if (id) runSmallestStep(id);
  });

  // detail sheet
  el("detail-close").addEventListener("click", () => hideModal("detail-overlay"));
  el("detail-save").addEventListener("click", saveDetail);
  el("detail-delete").addEventListener("click", () => {
    if (detailId && confirm("Delete this task?")) {
      store.remove(detailId);
      hideModal("detail-overlay");
      toast("Deleted");
    }
  });
  el("btn-breakdown").addEventListener("click", runBreakdown);
  el("detail-repeat").addEventListener("change", syncRepeatUI);
  el("subtask-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const inp = el("subtask-input");
    const v = inp.value.trim();
    if (!v) return;
    const t = store.getTask(detailId);
    t.subtasks = t.subtasks || [];
    t.subtasks.push({ id: store.makeId(), title: v, done: false });
    store.upsert(t);
    renderSubtasks(t);
    inp.value = "";
    inp.focus();
  });

  // settings
  el("settings-close").addEventListener("click", () => hideModal("settings-overlay"));
  el("settings-save").addEventListener("click", saveSettingsForm);
  el("btn-genkey").addEventListener("click", () => {
    el("set-spacekey").value = "space-" + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  });

  // timer
  el("timer-toggle").addEventListener("click", () => (timer.running ? pauseTimer() : startTimer()));
  el("timer-close").addEventListener("click", closeTimer);
  el("timer-done").addEventListener("click", () => {
    if (timer.taskId) toggleDone(timer.taskId, null);
    closeTimer();
  });
  document.querySelectorAll(".timer-presets button").forEach((b) => {
    b.addEventListener("click", () => {
      document.querySelectorAll(".timer-presets button").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      setTimer(Number(b.dataset.min) * 60);
      startTimer();
    });
  });

  // tap backdrop to close
  document.querySelectorAll(".modal-overlay").forEach((ov) => {
    ov.addEventListener("click", (e) => {
      if (e.target === ov) hideModal(ov.id);
    });
  });

  // Esc closes any modal
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") document.querySelectorAll(".modal-overlay:not(.hidden)").forEach((m) => hideModal(m.id));
  });
}

/* ---------- service worker ---------- */
function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  const isLocal = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (isLocal) {
    // Don't cache during local development — it hides edits. Clean up any
    // previously-registered worker so dev reloads always hit the server.
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    if (window.caches) caches.keys().then((ks) => ks.forEach((k) => caches.delete(k))).catch(() => {});
    return;
  }
  if (location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  }
}

/* ---------- go ---------- */
start();
