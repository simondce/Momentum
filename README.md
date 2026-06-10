# Momentum

**A calm, AI-assisted task manager built for people who procrastinate.**

Momentum is a tiny, fast, installable web app (PWA) that helps you *start*. Instead of
drowning you in projects, labels and dashboards, it shows you **one thing** to do next,
celebrates every win, and uses AI to shrink scary tasks into steps small enough to feel easy.

No account. No tracking. Works offline. Your data lives on your own device (and optionally
syncs across your devices through your own Firebase project).

<p align="center">
  <img src="assets/screenshots/today-dark.png" alt="Momentum — Today view (dark)" width="300" />
  <img src="assets/screenshots/today-light.png" alt="Momentum — Today view (light)" width="300" />
</p>

---

## Why Momentum

Most to-do apps are built for *organising*. Momentum is built for the harder problem:
**overcoming the freeze of getting started.** Every design choice nudges you toward one
small, doable action and rewards you for taking it.

- **Reduce activation energy** — AI breaks tasks down and surfaces the tiniest first step.
- **One thing at a time** — a single focus card beats an intimidating wall of tasks.
- **Reward the start, not just the finish** — confetti, streaks, and gentle encouragement.
- **Calm by default** — soft palette, no nags, no red badges screaming at you.

---

## Features

### 📥 Frictionless capture
A single brain-dump box at the top. Type a task, hit enter, keep going. *Capture now,
organise later* — the list does the remembering so you don't have to.

### 🎯 "Your one thing" focus card
One task is promoted into a prominent focus card with its deadline and estimate, plus four
actions: **Just start · 5 min** (a tiny timer block — starting matters more than finishing),
**Done**, **Smallest step** (AI), and **Swap** (not feeling this one? trade it for another
open task, no judgement). Which task the card suggests adapts to your daily energy check-in.

### 🔋 Daily energy check-in
A one-tap check-in at the top of the Today view — **🪫 Low / 🙂 Okay / ⚡ High** — once per
day (tap again to clear). Momentum meets you where you are:

- **Low** — the focus card suggests a tiny or easy task and relabels itself
  **"A gentle first win"**, so you keep the chain alive without forcing it.
- **High** — it surfaces a demanding, high-energy task while you have the fuel for it.
- **Okay** — your own priority order stands.

### 📊 Progress ring & encouraging copy
A live ring shows how many tasks you've completed today vs. what's left, paired with a
rotating, supportive message ("Just finishing one thing changes the whole day").

### 🔥 Daily streak
A flame counter tracks consecutive days you completed *something*. It grows when you keep
showing up and quietly resets if a day lapses — momentum you can see.

### 🧭 Floating bottom navigation
A thumb-friendly floating bar at the bottom of the screen — right where your thumb already
is on a phone — switches views:

- **🎯 Today** — your day, progressively disclosed (see below).
- **🗂️ All** — open tasks followed by completed ones.
- **🏆 Wins** — everything you've finished, newest first.
- **🔁 Routines** — your recurring chores, kept separate (see below).

### 🪜 Progressive disclosure on Today
The Today view never shows a wall of tasks. At most you see:

- the **focus card** — your one thing;
- two **"Up next"** tasks, with a rough time budget for what's in view (*≈ 35 min in view*)
  so the visible plan always feels finite;
- a collapsed **"Later · N"** row holding everything else — parked, not forgotten;
- a collapsible **"🎉 Done today"** strip that keeps today's wins visible without
  cluttering the list.

### ✋ Drag-and-drop reordering
Reorder open tasks by dragging the handle. Built on SortableJS with smooth, touch-friendly
behaviour for iPhone. Your manual order is saved.

### 📝 Rich task detail sheet
Tap any task to open a sheet where you can set:

- **Notes / context** — capture the "why".
- **Deadline** — with smart relative labels (*Due today*, *Due tomorrow*, *2d overdue · reschedule?*).
- **Estimate** — quick presets from 2 min to half a day.
- **Energy** — low (easy) or high (demanding).
- **Subtasks** — add, check off, and remove small steps.

<p align="center">
  <img src="assets/screenshots/task-detail.png" alt="Task detail and breakdown sheet" width="300" />
</p>

### 🏷️ At-a-glance chips
Tasks show contextual chips: subtask progress (`✓ 1/3`), time estimate, deadline status, and
a special **"⚡ 2-min — just do it"** chip for tiny tasks to nudge you into action. Overdue
tasks are gently highlighted, and the overdue chip is **tappable** — one tap moves the
deadline to today for a fresh start, instead of leaving a standing reminder of failure.

### 🎉 Delightful completion
Checking a task off triggers a confetti burst, a rotating word of encouragement, and a soft
haptic buzz on supported devices. (Confetti respects *prefers-reduced-motion*.)

### ⏱️ Built-in focus timer (Pomodoro)
Start a focus block on any task. Presets of **5 / 15 / 25 / 50 minutes**, with pause/resume,
mark-done, and a celebration when the block completes. **Just start** on the focus card opens
a deliberately tiny 5-minute block — "One small block. Just begin — you can stop any time."

<p align="center">
  <img src="assets/screenshots/focus-timer.png" alt="Focus timer" width="300" />
</p>

### 🔁 Routines (recurring chores)
A dedicated **Routines** tab handles repeating chores — laundry, vacuuming, checking the
mailbox, bike servicing — **completely separate from your one-off tasks** so your main list
never gets cluttered. The key idea: a routine **only shows up when it's due**, then quietly
reschedules itself the moment you tick it off.

- **Set any cadence** — Daily, Weekly, Monthly, or **Custom** (every *N* days / weeks / months).
- **Surfaces only when needed** — due and overdue routines sit at the top; ones that aren't
  due yet are dimmed and show their next date, so you see the day's chores at a glance.
- **Reschedules on completion** — ticking a routine doesn't send it to Done; it jumps to its
  next occurrence and dims until then. You still get the confetti, the encouragement, and the streak.
- **Two reset modes, per routine:**
  - **On schedule** — keeps a fixed cadence (e.g. *every Sunday*), even if you do it late.
  - **After I finish** — counts the next occurrence from when you actually completed it
    (great for things like laundry or bike servicing).

Create one with **＋ New routine** on the Routines tab, or flip the **Repeat** switch on any
task in its detail sheet.

<p align="center">
  <img src="assets/screenshots/routines-dark.png" alt="Routines tab" width="300" />
  <img src="assets/screenshots/routine-detail.png" alt="Configuring a routine" width="300" />
</p>

> **Tip:** Momentum is a tool for things you *put off*, not pure habits. Track chores you
> genuinely forget or avoid (laundry, vacuuming, mailbox, servicing). Skip the automatic stuff
> you'll never forget — eating, tea, coffee — so the app stays calm and every tick feels earned.

### ✦ AI assistance (bring your own Anthropic key)
Powered by the Claude API, sent **directly from your browser** to Anthropic — your key never
touches a third-party server:

- **Break it down** — splits a task into 3–7 concrete, verb-first steps with time estimates,
  ordered so the very first step is the easiest possible way to begin.
- **Smart sort** — re-orders your open tasks into the smartest sequence for *today*, weighing
  imminent deadlines, impact, and quick wins, while avoiding stacking high-energy tasks.
- **Smallest step** — returns the single tiniest physical first action (under 2 minutes,
  near-zero willpower) to break the freeze.

Choose your model in Settings — **Claude Opus 4.8** (smartest), **Haiku 4.5** (cheapest &
fastest), or **Sonnet 4.6** (balanced). Personal use typically costs pennies a month.

### ☁️ Optional cross-device sync
Stay local-only by default, or paste your own **Firebase** web config plus a private
**"space key"** to sync your laptop and phone in real time. No login required — devices that
share the same space key share the same tasks. Includes ready-to-use `firestore.rules`.

### 📱 Installable PWA, offline-first
- Install to your home screen on iOS/Android/desktop.
- A service worker caches the app shell so it **works fully offline**.
- Local-first storage means it's instant and usable with no connection and no account.

### 🌗 Light & dark themes
A one-tap theme toggle that also follows your system preference, with the browser
theme-colour kept in sync.

### ⚙️ Settings, privacy & accessibility
- All settings (API key, model, Firebase config, space key, theme) live in your browser's
  `localStorage` — nothing is uploaded anywhere you don't control.
- ARIA labels throughout, `Esc`-to-close and tap-the-backdrop on every modal, and reduced-motion support.

<p align="center">
  <img src="assets/screenshots/settings.png" alt="Settings" width="300" />
  <img src="assets/screenshots/done-view.png" alt="Wins view" width="300" />
</p>

---

## Tech stack

- **Vanilla JavaScript (ES modules)** — no framework, no build step.
- **HTML + CSS** — a single hand-written stylesheet with CSS custom properties for theming.
- **[SortableJS](https://sortablejs.github.io/Sortable/)** — drag-and-drop reordering.
- **[Anthropic Messages API](https://docs.anthropic.com/)** — AI features (structured JSON output).
- **[Firebase Firestore](https://firebase.google.com/docs/firestore)** — optional real-time sync (lazy-loaded).
- **Service Worker + Web App Manifest** — offline support and installability.

### Project layout

```
index.html            App shell and all markup
css/styles.css        Styles + light/dark themes
js/app.js             UI, rendering, interactions, timer, confetti
js/store.js           Data layer: localStorage + optional Firestore sync
js/ai.js              Anthropic API integration (breakdown, smart sort, smallest step)
manifest.json         PWA manifest
service-worker.js     Offline app-shell caching
firestore.rules       Security rules for the space-key sync model
.claude/serve.py      Local dev server with correct ES-module MIME types
.claude/shots/        Playwright script that regenerates the README screenshots
```

---

## Getting started

### Run locally

The app is fully static, but ES modules need to be served over HTTP (not opened as a
`file://`). A small dev server with the correct MIME types is included:

```bash
python .claude/serve.py
# then open http://localhost:8123
```

Any static server works too (e.g. `npx serve`, VS Code Live Server).

### Deploy

It's a static site — host it anywhere. For **GitHub Pages**, push to your repo and enable
Pages; a `.nojekyll` file is included so the `js/` and `assets/` folders are served as-is.

---

## Enabling AI features

1. Create an **Anthropic API key** at
   [console.anthropic.com](https://console.anthropic.com/settings/keys).
   *(This requires a pay-as-you-go API key — a Claude.ai subscription can't be used here.)*
2. Open **Settings (⚙)** in Momentum and paste the key.
3. Pick a model and save. The ✦ buttons (Break it down, Smart sort, Smallest step) are now live.

Your key is stored only in your browser and sent only to `api.anthropic.com`.

---

## Setting up cross-device sync (optional)

1. Create a free **Firebase** project and add a **Web app** to get its config object.
2. Enable **Cloud Firestore**.
3. Paste the rules from [`firestore.rules`](firestore.rules) into
   Firebase Console → Firestore → **Rules** → Publish.
4. In Momentum's **Settings**, paste the Firebase config JSON and a private **space key**
   (use the **Generate** button, then the *same* key on every device).

> **Security note:** the space-key model has no login — anyone who knows your space key can
> read and write that space. The key is a long, unguessable string that only lives on your
> devices. That's fine for a personal to-do list, but not for sensitive data. To harden,
> switch to Firebase Auth (see the comments in `firestore.rules`).

---

## Privacy

- **Local-first.** With sync off, everything stays in your browser's `localStorage`.
- **Your keys, your data.** API key and Firebase config never leave your device except to
  the services you configured (Anthropic / your own Firebase project).
- **No analytics, no accounts, no third-party tracking.**
