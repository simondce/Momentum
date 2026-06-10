/* Regenerates README screenshots against http://localhost:8123.
   Seeds demo data into localStorage, then captures the main views
   at iPhone-ish size (430 CSS px wide, 2x) like the originals. */
const { chromium } = require("playwright-core");
const path = require("path");

const OUT = path.resolve(__dirname, "../../assets/screenshots");
const EXE = "C:/Users/HJMXLCO/AppData/Local/ms-playwright/chromium-1208/chrome-win64/chrome.exe";
const URL = "http://localhost:8123";

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayKey(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
function daysFromNow(n) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + n);
  return d;
}

function seedData(now) {
  const mk = (id, t) => [id, { id, createdAt: now - 86400000, updatedAt: now - 3600000, notes: "", subtasks: [], energy: null, estimateMinutes: null, deadline: null, status: "todo", ...t }];
  const tasks = Object.fromEntries([
    mk("t1", { title: "Write the project status update", order: 0, deadline: isoDate(daysFromNow(0)), estimateMinutes: 25, energy: "high" }),
    mk("t2", { title: "Reply to Sara about the offsite", order: 1, estimateMinutes: 10, energy: "low" }),
    mk("t3", { title: "Book dentist appointment", order: 2, deadline: isoDate(daysFromNow(-2)), estimateMinutes: 2 }),
    mk("t4", { title: "Clear email inbox", order: 3, estimateMinutes: 15 }),
    mk("t5", {
      title: "Draft conference talk outline", order: 4, estimateMinutes: 50, energy: "high",
      subtasks: [
        { id: "s1", title: "Pick the core story", done: true },
        { id: "s2", title: "List 5 key slides", done: false },
        { id: "s3", title: "Write the opening line", done: false },
      ],
    }),
    mk("t6", { title: "Renew passport", order: 5, deadline: isoDate(daysFromNow(12)) }),
    mk("d1", { title: "Pay the electricity bill", status: "done", completedAt: now - 2 * 3600000 }),
    mk("d2", { title: "Morning stretch", status: "done", completedAt: now - 5 * 3600000 }),
    mk("d3", { title: "Email the landlord about the leak", status: "done", completedAt: now - 26 * 3600000 }),
    mk("d4", { title: "Take out the recycling", status: "done", completedAt: now - 3 * 86400000 }),
    mk("r1", { title: "Laundry", recurrence: { interval: 1, unit: "week", resetMode: "completion" }, nextDue: isoDate(daysFromNow(0)), estimateMinutes: 45 }),
    mk("r2", { title: "Water the plants", recurrence: { interval: 3, unit: "day", resetMode: "schedule" }, nextDue: isoDate(daysFromNow(0)) }),
    mk("r3", { title: "Vacuum the flat", recurrence: { interval: 1, unit: "week", resetMode: "schedule" }, nextDue: isoDate(daysFromNow(-1)), estimateMinutes: 20 }),
    mk("r4", { title: "Check the mailbox", recurrence: { interval: 2, unit: "day", resetMode: "schedule" }, nextDue: isoDate(daysFromNow(2)) }),
    mk("r5", { title: "Bike chain service", recurrence: { interval: 1, unit: "month", resetMode: "completion" }, nextDue: isoDate(daysFromNow(20)) }),
  ]);
  const settings = {
    theme: "dark",
    streak: 6,
    lastDoneDay: dayKey(now),
    energyLevel: "ok",
    energyDay: dayKey(now),
  };
  return { tasks, settings };
}

/* List views: grow the viewport until the whole page fits, then capture the
   viewport — keeps the fixed bottom nav at the true bottom of the image. */
async function shot(page, name, opts = {}) {
  await page.waitForTimeout(opts.settle ?? 500);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  const height = Math.max(932, Math.min(h, 1600));
  await page.setViewportSize({ width: 430, height });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
  await page.setViewportSize({ width: 430, height: 932 });
  console.log("captured", name, `(viewport ${height})`);
}

/* Modal screenshots: grow the viewport so the whole sheet fits, capture viewport. */
async function modalShot(page, name) {
  await page.waitForTimeout(450);
  const h = await page.evaluate(() => {
    const sheet = document.querySelector(".modal-overlay:not(.hidden) .sheet, .modal-overlay:not(.hidden) .modal");
    return sheet ? Math.ceil(sheet.getBoundingClientRect().height) + 80 : 0;
  });
  const height = Math.max(932, Math.min(h, 1400));
  await page.setViewportSize({ width: 430, height });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name), fullPage: false });
  await page.setViewportSize({ width: 430, height: 932 });
  console.log("captured", name, `(viewport ${height})`);
}

(async () => {
  const browser = await chromium.launch({ executablePath: EXE, headless: true });
  const ctx = await browser.newContext({
    viewport: { width: 430, height: 932 },
    deviceScaleFactor: 2,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  const page = await ctx.newPage();
  // Pin the in-page clock to mid-morning so the greeting, "Done today"
  // strip and streak all read like a normal day regardless of when this runs.
  const FIXED = new Date();
  FIXED.setHours(10, 30, 0, 0);
  await page.clock.setFixedTime(FIXED);
  await page.goto(URL);
  const seed = seedData(FIXED.getTime());
  await page.evaluate(({ tasks, settings }) => {
    localStorage.setItem("momentum.tasks", JSON.stringify(tasks));
    localStorage.setItem("momentum.settings", JSON.stringify(settings));
  }, seed);
  await page.reload();
  await page.waitForSelector("#focus-card:not(.hidden)");

  // 1. Today (dark)
  await shot(page, "today-dark.png", { settle: 900 });

  // 2. Wins view
  await page.click('.nav-item[data-view="done"]');
  await shot(page, "done-view.png");

  // 3. Routines
  await page.click('.nav-item[data-view="routines"]');
  await shot(page, "routines-dark.png");

  // 4. Routine detail sheet
  await page.locator(".task-body", { hasText: "Laundry" }).first().click();
  await page.waitForSelector("#detail-overlay:not(.hidden)");
  await modalShot(page, "routine-detail.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 5. Back to Today → task detail sheet
  await page.click('.nav-item[data-view="today"]');
  await page.waitForTimeout(400);
  await page.locator(".task-body", { hasText: "Book dentist appointment" }).first().click();
  await page.waitForSelector("#detail-overlay:not(.hidden)");
  await modalShot(page, "task-detail.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 6. Focus timer (via "Just start · 5 min"); wait out the toast
  await page.click("#btn-focus-start");
  await page.waitForSelector("#timer-overlay:not(.hidden)");
  await page.waitForTimeout(3300); // let the "You started" toast fade
  await modalShot(page, "focus-timer.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 7. Settings
  await page.click("#btn-settings");
  await page.waitForSelector("#settings-overlay:not(.hidden)");
  await modalShot(page, "settings.png");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // 8. Today (light)
  await page.click("#btn-theme");
  await shot(page, "today-light.png", { settle: 700 });

  await browser.close();
})();
