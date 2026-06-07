/* ============================================================
   store.js — data layer
   Two modes, transparent to the rest of the app:
     • Local-only  → tasks live in localStorage
     • Synced      → tasks live in Firebase Firestore (real-time),
                     mirrored to localStorage for instant offline load.
   A task is a plain object keyed by id. The store keeps an in-memory
   map and notifies subscribers whenever it changes.
   ============================================================ */

const LS_TASKS = "momentum.tasks";
const LS_SETTINGS = "momentum.settings";

/** @typedef {Object} Task */

const state = {
  tasks: /** @type {Record<string, any>} */ ({}),
  settings: loadSettings(),
  mode: "local", // "local" | "synced"
  db: null,
  unsub: null,
  ready: false,
};

const listeners = new Set();

/* ---------- settings ---------- */
function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(LS_SETTINGS) || "{}");
  } catch {
    return {};
  }
}
export function getSettings() {
  return { ...state.settings };
}
export function saveSettings(patch) {
  state.settings = { ...state.settings, ...patch };
  localStorage.setItem(LS_SETTINGS, JSON.stringify(state.settings));
}

/* ---------- local cache ---------- */
function loadLocalTasks() {
  try {
    return JSON.parse(localStorage.getItem(LS_TASKS) || "{}");
  } catch {
    return {};
  }
}
function persistLocal() {
  localStorage.setItem(LS_TASKS, JSON.stringify(state.tasks));
}

/* ---------- subscription ---------- */
export function subscribe(cb) {
  listeners.add(cb);
  if (state.ready) cb(getTasks());
  return () => listeners.delete(cb);
}
function notify() {
  const snapshot = getTasks();
  listeners.forEach((cb) => cb(snapshot));
}

export function getTasks() {
  return Object.values(state.tasks);
}
export function getTask(id) {
  return state.tasks[id] ? { ...state.tasks[id] } : null;
}

/* ---------- mutations ---------- */
export function upsert(task) {
  if (!task.id) task.id = makeId();
  task.updatedAt = Date.now();
  state.tasks[task.id] = task;
  persistLocal();
  notify();
  pushRemote(task);
  return task;
}
export function bulkUpsert(tasks) {
  tasks.forEach((t) => {
    if (!t.id) t.id = makeId();
    t.updatedAt = Date.now();
    state.tasks[t.id] = t;
  });
  persistLocal();
  notify();
  tasks.forEach(pushRemote);
}
export function remove(id) {
  delete state.tasks[id];
  persistLocal();
  notify();
  deleteRemote(id);
}

export function makeId() {
  return "t_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
}

/* ---------- Firebase (lazy) ---------- */
let firestoreApi = null;

async function loadFirestore() {
  if (firestoreApi) return firestoreApi;
  const appMod = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js");
  const fsMod = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
  firestoreApi = { ...appMod, ...fsMod };
  return firestoreApi;
}

function parseFirebaseConfig(raw) {
  if (!raw) return null;
  try {
    const cfg = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (cfg && cfg.projectId) return cfg;
  } catch {
    /* fall through */
  }
  return null;
}

/**
 * Initialise the store. Decides local vs synced from settings.
 * Returns a status string for the UI.
 */
export async function init() {
  // Always start from the local cache so the UI paints instantly.
  state.tasks = loadLocalTasks();
  state.ready = true;
  notify();

  const cfg = parseFirebaseConfig(state.settings.firebaseConfig);
  const spaceKey = (state.settings.spaceKey || "").trim();

  if (cfg && spaceKey) {
    try {
      await connectFirestore(cfg, spaceKey);
      state.mode = "synced";
      return { mode: "synced" };
    } catch (err) {
      console.error("Firestore connect failed:", err);
      state.mode = "local";
      return { mode: "local", error: err.message || "Sync failed — staying local." };
    }
  }
  state.mode = "local";
  return { mode: "local" };
}

async function connectFirestore(cfg, spaceKey) {
  const api = await loadFirestore();
  const app = api.initializeApp(cfg, "momentum-" + spaceKey.slice(0, 6));
  state.db = api.getFirestore(app);
  state._spaceKey = spaceKey;

  const col = api.collection(state.db, "spaces", spaceKey, "tasks");

  // Real-time listener: remote is the source of truth once connected.
  if (state.unsub) state.unsub();
  state.unsub = api.onSnapshot(
    col,
    (snap) => {
      const next = {};
      snap.forEach((d) => {
        next[d.id] = { id: d.id, ...d.data() };
      });
      state.tasks = next;
      persistLocal();
      notify();
    },
    (err) => console.error("onSnapshot error:", err)
  );

  // Push any local-only tasks created before sync was set up.
  const local = loadLocalTasks();
  for (const t of Object.values(local)) {
    await pushRemote(t);
  }
}

async function pushRemote(task) {
  if (state.mode !== "synced" || !state.db) return;
  try {
    const api = await loadFirestore();
    const ref = api.doc(state.db, "spaces", state._spaceKey, "tasks", task.id);
    const { id, ...data } = task;
    await api.setDoc(ref, data, { merge: true });
  } catch (err) {
    console.error("pushRemote failed (kept locally):", err);
  }
}

async function deleteRemote(id) {
  if (state.mode !== "synced" || !state.db) return;
  try {
    const api = await loadFirestore();
    const ref = api.doc(state.db, "spaces", state._spaceKey, "tasks", id);
    await api.deleteDoc(ref);
  } catch (err) {
    console.error("deleteRemote failed:", err);
  }
}

export function getMode() {
  return state.mode;
}
