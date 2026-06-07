/* ============================================================
   ai.js — Anthropic integration (direct from the browser)
   Uses the Messages API with structured JSON outputs so we get
   clean, parseable results. The API key lives only in this
   browser (localStorage) and is sent only to api.anthropic.com.

   Note: requires an Anthropic *API key* (pay-as-you-go) — a
   Claude.ai subscription cannot be used programmatically.
   ============================================================ */

import { getSettings } from "./store.js";

const API_URL = "https://api.anthropic.com/v1/messages";

export function aiConfigured() {
  const s = getSettings();
  return Boolean(s.apiKey && s.apiKey.trim());
}

function model() {
  return getSettings().model || "claude-opus-4-8";
}

/**
 * Core call. Returns the parsed JSON object matching `schema`.
 * Throws a friendly Error on failure.
 */
async function callJSON({ system, user, schema, maxTokens = 1500 }) {
  const s = getSettings();
  if (!s.apiKey) throw new Error("Add your Anthropic API key in Settings first.");

  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": s.apiKey.trim(),
        "anthropic-version": "2023-06-01",
        // Required to allow calling the API straight from a browser.
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model: model(),
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
        output_config: { format: { type: "json_schema", schema } },
      }),
    });
  } catch (e) {
    throw new Error("Network error reaching Anthropic. Check your connection.");
  }

  if (!res.ok) {
    let msg = `Anthropic API error (${res.status}).`;
    try {
      const body = await res.json();
      if (res.status === 401) msg = "Invalid API key — check it in Settings.";
      else if (res.status === 429) msg = "Rate limited or out of credit. Try again shortly.";
      else if (body?.error?.message) msg = body.error.message;
    } catch {}
    throw new Error(msg);
  }

  const data = await res.json();
  const text = (data.content || []).filter((b) => b.type === "text").map((b) => b.text).join("");
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Couldn't parse the AI response. Try again.");
  }
}

/* ---------- Feature: break a big task into small steps ---------- */
export async function breakdownTask(task) {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["subtasks"],
    properties: {
      subtasks: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["title", "estimateMinutes"],
          properties: {
            title: { type: "string" },
            estimateMinutes: { type: "integer" },
          },
        },
      },
    },
  };

  const system =
    "You help people who procrastinate. Break a task into 3–7 small, concrete, " +
    "actionable steps. Each step starts with a verb and is small enough to feel easy. " +
    "Order them so the very first step is the tiniest possible way to begin (reduce " +
    "activation energy). Give a realistic estimate in minutes for each.";

  const user =
    `Break down this task into small steps.\n\nTask: ${task.title}` +
    (task.notes ? `\nContext: ${task.notes}` : "") +
    (task.estimateMinutes ? `\nRough total estimate: ${task.estimateMinutes} min` : "");

  const out = await callJSON({ system, user, schema, maxTokens: 1200 });
  return out.subtasks || [];
}

/* ---------- Feature: intelligent prioritisation ---------- */
export async function smartSort(tasks) {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["order"],
    properties: {
      order: {
        type: "array",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "reason"],
          properties: {
            id: { type: "string" },
            reason: { type: "string" },
          },
        },
      },
    },
  };

  const today = new Date().toISOString().slice(0, 10);
  const compact = tasks.map((t) => ({
    id: t.id,
    title: t.title,
    deadline: t.deadline || null,
    estimateMinutes: t.estimateMinutes || null,
    energy: t.energy || null,
  }));

  const system =
    "You are a calm productivity coach for someone who procrastinates. Re-order their " +
    "open tasks into the smartest sequence to actually make progress today. Weigh: " +
    "imminent deadlines first, then high-impact items, then quick wins (≤10 min) to build " +
    "momentum. Avoid stacking too many high-energy tasks in a row. Return EVERY task id " +
    "exactly once, best-first, each with a short (max ~8 word) reason.";

  const user = `Today is ${today}. Re-order these tasks:\n${JSON.stringify(compact)}`;

  const out = await callJSON({ system, user, schema, maxTokens: 2000 });
  return out.order || [];
}

/* ---------- Feature: smallest next step ---------- */
export async function smallestStep(task) {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["step"],
    properties: { step: { type: "string" } },
  };

  const system =
    "You help people overcome the freeze of getting started. Given a task, reply with " +
    "the single tiniest physical first action — something that takes under 2 minutes and " +
    "requires almost no willpower (e.g. 'Open a blank doc and title it'). One short sentence.";

  const user = `Task: ${task.title}` + (task.notes ? `\nContext: ${task.notes}` : "");

  const out = await callJSON({ system, user, schema, maxTokens: 200 });
  return out.step || "";
}

/* ---------- Feature: suggest a deadline for one task ---------- */
export async function suggestDeadline(task) {
  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["deadline", "reason"],
    properties: {
      deadline: { type: "string", description: "YYYY-MM-DD" },
      reason: { type: "string" },
    },
  };
  const today = new Date().toISOString().slice(0, 10);
  const system =
    "You set gentle, realistic self-imposed deadlines to fight procrastination. " +
    "Pick a near-future date (rarely more than 2 weeks out) that creates healthy " +
    "urgency without being unrealistic. Return an ISO date (YYYY-MM-DD).";
  const user =
    `Today is ${today}. Suggest a deadline for:\nTask: ${task.title}` +
    (task.estimateMinutes ? `\nEstimate: ${task.estimateMinutes} min` : "");
  return callJSON({ system, user, schema, maxTokens: 150 });
}
