import { THEME_CATEGORIES, THEMES, getThemeById } from "./theme-catalog.js";

const STORAGE_KEY = "lift-counter-state-v2";
const LEGACY_STORAGE_KEY = "lift-counter-state-v1";
const HISTORY_LIMIT = 40;
const LONG_PRESS_DELAY = 320;
const REPEAT_INTERVAL = 110;
const TIMER_INTERVAL = 250;
const FIREWORK_TRIGGER_RATE = 0.3;
const FIREWORK_PARTICLE_COUNT = 12;
const FIREWORK_MAX_PARTICLES = 48;
const EMBER_TRIGGER_RATE = 0.55;
const EMBER_PARTICLE_COUNT = 11;
const EMBER_MAX_PARTICLES = 44;
const TIMER_ALARM_NOTES = [
  { frequency: 784, start: 0, duration: 0.2 },
  { frequency: 988, start: 0.26, duration: 0.22 },
  { frequency: 1175, start: 0.54, duration: 0.3 },
  { frequency: 988, start: 0.94, duration: 0.24 },
  { frequency: 1319, start: 1.22, duration: 0.34 },
  { frequency: 1175, start: 1.66, duration: 0.42 },
  { frequency: 988, start: 2.28, duration: 0.28 },
  { frequency: 1175, start: 2.68, duration: 0.34 },
  { frequency: 784, start: 3.16, duration: 0.5 }
];

const DEFAULT_STATE = {
  name: "Push Ups",
  count: 0,
  setCount: 1,
  themeId: "graphite",
  selectedCategory: "simple",
  screenLocked: false,
  timer: {
    duration: 60,
    remaining: 60,
    isRunning: false,
    lastTickAt: null
  },
  history: []
};

const root = document.documentElement;
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
const countValue = document.getElementById("countValue");
const counterName = document.getElementById("counterName");
const themePicker = document.getElementById("themePicker");
const setValue = document.getElementById("setValue");
const setValueLarge = document.getElementById("setValueLarge");
const timerValue = document.getElementById("timerValue");
const timerDisplay = document.getElementById("timerDisplay");
const nextSetButton = document.getElementById("nextSetButton");
const resetButton = document.getElementById("resetButton");
const screenLockButton = document.getElementById("screenLockButton");
const resetSetsButton = document.getElementById("resetSetsButton");
const timerResetButton = document.getElementById("timerResetButton");
const timerStartButton = document.getElementById("timerStartButton");
const timerPauseButton = document.getElementById("timerPauseButton");
const clearHistoryButton = document.getElementById("clearHistoryButton");
const saveStatus = document.getElementById("saveStatus");
const historyList = document.getElementById("historyList");
const designToggle = document.getElementById("designToggle");
const closeDesignButton = document.getElementById("closeDesignButton");
const designDrawer = document.getElementById("designDrawer");
const categoryTabs = document.getElementById("categoryTabs");
const themeGrid = document.getElementById("themeGrid");
const actionButtons = document.querySelectorAll("[data-action]");
const setButtons = document.querySelectorAll("[data-set-action]");
const presetButtons = document.querySelectorAll("[data-duration]");
const THEME_TOKEN_KEYS = Array.from(
  new Set(THEMES.flatMap((theme) => Object.keys(theme.tokens)))
);

let state = loadState();
let repeatTimer = null;
let repeatInterval = null;
let activeButton = null;
let timerHandle = null;
let activeParticleCount = 0;
let audioContext = null;
let timerSoundReady = false;

function loadState() {
  const next = readState(STORAGE_KEY) || migrateLegacyState() || { ...DEFAULT_STATE };
  return normalizeState(next);
}

function readState(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function migrateLegacyState() {
  const legacy = readState(LEGACY_STORAGE_KEY);
  if (!legacy) {
    return null;
  }

  return {
    ...DEFAULT_STATE,
    count: Number.isFinite(legacy.count) ? legacy.count : DEFAULT_STATE.count,
    name: typeof legacy.name === "string" && legacy.name.trim() ? legacy.name.trim() : DEFAULT_STATE.name,
    themeId: legacy.theme || DEFAULT_STATE.themeId
  };
}

function normalizeState(input) {
  const theme = getThemeById(input.themeId || input.theme || DEFAULT_STATE.themeId);
  const timerDuration = clampDuration(input.timer?.duration);
  const normalized = {
    ...DEFAULT_STATE,
    ...input,
    count: Number.isFinite(input.count) ? input.count : DEFAULT_STATE.count,
    setCount: Number.isFinite(input.setCount) && input.setCount > 0 ? Math.floor(input.setCount) : DEFAULT_STATE.setCount,
    name: typeof input.name === "string" && input.name.trim() ? input.name.trim() : DEFAULT_STATE.name,
    themeId: theme.id,
    screenLocked: Boolean(input.screenLocked),
    selectedCategory: THEME_CATEGORIES.some((category) => category.id === input.selectedCategory)
      ? input.selectedCategory
      : theme.category,
    timer: {
      duration: timerDuration,
      remaining: clampTimerRemaining(input.timer?.remaining, timerDuration),
      isRunning: Boolean(input.timer?.isRunning),
      lastTickAt: typeof input.timer?.lastTickAt === "number" ? input.timer.lastTickAt : null
    },
    history: Array.isArray(input.history) ? input.history.slice(0, HISTORY_LIMIT) : []
  };

  if (normalized.timer.isRunning && normalized.timer.lastTickAt) {
    const elapsed = Math.floor((Date.now() - normalized.timer.lastTickAt) / 1000);
    normalized.timer.remaining = Math.max(0, normalized.timer.remaining - elapsed);
    normalized.timer.lastTickAt = Date.now();
    if (normalized.timer.remaining === 0) {
      normalized.timer.isRunning = false;
      normalized.timer.lastTickAt = null;
    }
  }

  return normalized;
}

function clampDuration(value) {
  const duration = Number(value);
  return [30, 60, 90].includes(duration) ? duration : DEFAULT_STATE.timer.duration;
}

function clampTimerRemaining(value, fallback) {
  const remaining = Number(value);
  if (!Number.isFinite(remaining)) {
    return fallback;
  }

  return Math.max(0, Math.min(remaining, fallback));
}

function saveState(statusText = "保存済み") {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  saveStatus.textContent = statusText;

  clearTimeout(saveState.statusTimer);
  saveState.statusTimer = window.setTimeout(() => {
    saveStatus.textContent = "自動保存オン";
  }, 1200);
}

function render() {
  updateViewportHeight();
  const activeTheme = getThemeById(state.themeId);
  applyTheme(activeTheme);
  populateThemePicker();
  renderCategoryTabs();
  renderThemeGrid();
  renderCounter();
  renderTimer();
  renderHistory();
  renderScreenLock();
  counterName.value = state.name;
  document.title = `${state.name} | Lift Counter`;
}

function updateViewportHeight() {
  const viewportHeight = window.visualViewport?.height || window.innerHeight;
  root.style.setProperty("--app-height", `${Math.round(viewportHeight)}px`);
}

function renderScreenLock() {
  updateViewportHeight();

  document.body.classList.toggle("screen-locked", state.screenLocked);
  screenLockButton.classList.toggle("is-active", state.screenLocked);
  screenLockButton.textContent = state.screenLocked ? "画面固定 On" : "画面固定 Off";
  screenLockButton.setAttribute("aria-pressed", String(state.screenLocked));
}

function applyTheme(theme) {
  root.dataset.theme = theme.id;
  THEME_TOKEN_KEYS.forEach((token) => {
    root.style.removeProperty(`--${token}`);
  });
  Object.entries(theme.tokens).forEach(([token, value]) => {
    root.style.setProperty(`--${token}`, value);
  });
  root.style.setProperty("color-scheme", theme.tokens["color-scheme"] || "dark");
  themeColorMeta?.setAttribute("content", theme.tokens["bg-bottom"] || "#09090b");
}

function populateThemePicker() {
  if (themePicker.dataset.ready !== "true") {
    themePicker.innerHTML = THEMES.map((theme) => (
      `<option value="${theme.id}">${theme.name}</option>`
    )).join("");
    themePicker.dataset.ready = "true";
  }

  themePicker.value = state.themeId;
}

function renderCategoryTabs() {
  categoryTabs.innerHTML = THEME_CATEGORIES.map((category) => {
    const activeClass = category.id === state.selectedCategory ? " is-active" : "";
    return `<button class="category-chip${activeClass}" type="button" data-category="${category.id}">${category.label}</button>`;
  }).join("");
}

function renderThemeGrid() {
  const visibleThemes = THEMES.filter((theme) => theme.category === state.selectedCategory);
  themeGrid.innerHTML = visibleThemes.map((theme) => {
    const isSelected = theme.id === state.themeId ? " is-selected" : "";
    const previewStyle = buildPreviewStyle(theme);
    const categoryLabel = THEME_CATEGORIES.find((category) => category.id === theme.category)?.label || theme.category;
    return `
      <button class="theme-card${isSelected}" type="button" data-theme-card="${theme.id}">
        <div class="theme-card-head">
          <div>
            <p class="theme-name">${theme.name}</p>
            <p class="theme-category">${categoryLabel}</p>
          </div>
          <span>${theme.id === state.themeId ? "Using" : "Preview"}</span>
        </div>
        <p class="history-detail">${theme.description}</p>
        <div class="theme-preview" style="${previewStyle}">
          <div class="preview-display">12</div>
          <div class="preview-buttons">
            <div class="preview-button"></div>
            <div class="preview-button accent"></div>
          </div>
        </div>
      </button>
    `;
  }).join("");
}

function buildPreviewStyle(theme) {
  const tokens = theme.tokens;
  return [
    `--preview-top:${tokens["bg-top"]}`,
    `--preview-bottom:${tokens["bg-bottom"]}`,
    `--preview-text:${tokens["text-main"]}`,
    `--preview-muted:${tokens["muted-button"]}`,
    `--preview-accent:${tokens.accent}`,
    `--preview-radius:${tokens["block-radius"] || "28px"}`
  ].join(";");
}

function renderCounter() {
  countValue.textContent = state.count;
  countValue.dataset.text = String(state.count);
  setValue.textContent = state.setCount;
  setValueLarge.textContent = state.setCount;
}

function renderTimer() {
  const formatted = formatTime(state.timer.remaining);
  timerValue.textContent = formatted;
  timerDisplay.textContent = formatted;
  presetButtons.forEach((button) => {
    button.classList.toggle("is-active", Number(button.dataset.duration) === state.timer.duration);
  });
}

function renderHistory() {
  if (!state.history.length) {
    historyList.innerHTML = '<div class="history-empty">まだ履歴はありません。セット完了やタイマー操作をするとここに残ります。</div>';
    return;
  }

  historyList.innerHTML = state.history.map((entry) => `
    <article class="history-item">
      <div class="history-title-row">
        <span class="history-title">${entry.title}</span>
        <span class="history-time">${formatHistoryTime(entry.timestamp)}</span>
      </div>
      <div class="history-detail">${entry.detail}</div>
    </article>
  `).join("");
}

function formatTime(totalSeconds) {
  const safe = Math.max(0, totalSeconds);
  const minutes = String(Math.floor(safe / 60)).padStart(2, "0");
  const seconds = String(safe % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

function formatHistoryTime(timestamp) {
  try {
    return new Intl.DateTimeFormat("ja-JP", {
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(timestamp));
  } catch (error) {
    return "";
  }
}

function addHistory(title, detail) {
  const nextEntry = {
    id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    title,
    detail,
    timestamp: Date.now()
  };

  state.history = [nextEntry, ...state.history].slice(0, HISTORY_LIMIT);
}

function vibrate(pattern = 12) {
  if ("vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) {
    return null;
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  return audioContext;
}

async function prepareTimerSound() {
  const context = getAudioContext();
  if (!context) {
    return;
  }

  try {
    if (context.state === "suspended") {
      await context.resume();
    }

    // iPhone Safari needs a user gesture before later timer-driven sounds can play.
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, context.currentTime);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(context.currentTime);
    oscillator.stop(context.currentTime + 0.03);
    timerSoundReady = true;
  } catch (error) {
    timerSoundReady = false;
  }
}

function scheduleAlarmTone(context, note, volume = 0.18) {
  const startAt = context.currentTime + 0.04 + note.start;
  const stopAt = startAt + note.duration;
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(note.frequency, startAt);
  oscillator.frequency.exponentialRampToValueAtTime(note.frequency * 1.012, stopAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(stopAt + 0.02);
}

async function playTimerCompleteSound() {
  const context = getAudioContext();
  if (!context || !timerSoundReady) {
    return;
  }

  try {
    if (context.state === "suspended") {
      await context.resume();
    }

    TIMER_ALARM_NOTES.forEach((note) => scheduleAlarmTone(context, note));
    scheduleAlarmTone(context, { frequency: 392, start: 0, duration: 3.88 }, 0.065);
  } catch (error) {
    timerSoundReady = false;
  }
}

function maybeLaunchFirework(button) {
  if (state.themeId !== "sparkle-fireworks") {
    return;
  }

  if (Math.random() > FIREWORK_TRIGGER_RATE) {
    return;
  }

  if (activeParticleCount >= FIREWORK_MAX_PARTICLES) {
    return;
  }

  launchFirework(button);
}

function maybeLaunchEmberFlame(button, delta) {
  if (state.themeId !== "ember-wisp") {
    return;
  }

  if (delta <= 0) {
    return;
  }

  if (Math.random() > EMBER_TRIGGER_RATE) {
    return;
  }

  if (activeParticleCount >= EMBER_MAX_PARTICLES) {
    return;
  }

  launchEmberFlame(button);
}

function launchFirework(button) {
  const rect = button.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;
  const colors = getParticlePalette();

  for (let index = 0; index < FIREWORK_PARTICLE_COUNT; index += 1) {
    if (activeParticleCount >= FIREWORK_MAX_PARTICLES) {
      break;
    }

    const particle = document.createElement("span");
    const angle = (Math.PI * 2 * index) / FIREWORK_PARTICLE_COUNT + ((Math.random() - 0.5) * 0.34);
    const distance = 34 + Math.random() * 42;
    const driftX = Math.cos(angle) * distance;
    const driftY = Math.sin(angle) * distance;
    const size = 6 + Math.random() * 6;
    const duration = 520 + Math.random() * 260;
    const scale = 0.7 + Math.random() * 0.7;
    const rotation = (Math.random() - 0.5) * 120;

    particle.className = "firework-particle";
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY}px`;
    particle.style.width = `${size}px`;
    particle.style.height = `${size}px`;
    particle.style.setProperty("--particle-x", `${driftX}px`);
    particle.style.setProperty("--particle-y", `${driftY}px`);
    particle.style.setProperty("--particle-scale", String(scale));
    particle.style.setProperty("--particle-rotate", `${rotation}deg`);
    particle.style.setProperty("--particle-duration", `${duration}ms`);
    particle.style.setProperty("--particle-color", colors[index % colors.length]);

    document.body.appendChild(particle);
    activeParticleCount += 1;

    window.setTimeout(() => {
      particle.remove();
      activeParticleCount = Math.max(0, activeParticleCount - 1);
    }, duration);
  }
}

function getParticlePalette() {
  if (state.themeId === "ember-wisp") {
    return ["#bc5438", "#f1a96f", "#7b1f24", "#fff3ec", "#d78e68"];
  }

  if (state.themeId === "sparkle-fireworks") {
    return ["#ff6aa8", "#f1ba5c", "#d82832", "#ffd86b", "#ff9fce"];
  }

  return ["#ff6aa8", "#f1ba5c", "#d82832", "#ffd86b", "#ff9fce"];
}

function launchEmberFlame(button) {
  const rect = button.getBoundingClientRect();
  const originX = rect.left + rect.width / 2;
  const originY = rect.top + rect.height / 2;
  const colors = ["#7b1f24", "#bc5438", "#f06f38", "#f1a96f", "#ffd27c"];
  const startAngle = -155;
  const endAngle = 25;

  for (let index = 0; index < EMBER_PARTICLE_COUNT; index += 1) {
    if (activeParticleCount >= EMBER_MAX_PARTICLES) {
      break;
    }

    const particle = document.createElement("span");
    const progress = index / Math.max(1, EMBER_PARTICLE_COUNT - 1);
    const angle = (startAngle + ((endAngle - startAngle) * progress) + ((Math.random() - 0.5) * 12)) * (Math.PI / 180);
    const radius = 34 + (Math.sin(progress * Math.PI) * 26) + (Math.random() * 10);
    const driftX = Math.cos(angle) * radius;
    const driftY = Math.sin(angle) * radius - 8;
    const size = 12 + Math.random() * 14;
    const duration = 620 + Math.random() * 220;
    const rotation = (angle * (180 / Math.PI)) + 95 + ((Math.random() - 0.5) * 28);
    const scale = 0.85 + Math.random() * 0.55;

    particle.className = "ember-flame-particle";
    particle.style.left = `${originX}px`;
    particle.style.top = `${originY + 8}px`;
    particle.style.width = `${size * 0.78}px`;
    particle.style.height = `${size * 1.85}px`;
    particle.style.setProperty("--ember-x", `${driftX}px`);
    particle.style.setProperty("--ember-y", `${driftY}px`);
    particle.style.setProperty("--ember-scale", String(scale));
    particle.style.setProperty("--ember-rotate", `${rotation}deg`);
    particle.style.setProperty("--ember-duration", `${duration}ms`);
    particle.style.setProperty("--ember-color", colors[index % colors.length]);

    document.body.appendChild(particle);
    activeParticleCount += 1;

    window.setTimeout(() => {
      particle.remove();
      activeParticleCount = Math.max(0, activeParticleCount - 1);
    }, duration);
  }
}

function updateCount(delta) {
  state.count += delta;
  renderCounter();
  saveState();
  vibrate(10);
}

function commitCountHistory(delta) {
  addHistory(delta > 0 ? "回数を追加" : "回数を減少", `現在 ${state.count} 回`);
  renderHistory();
  saveState("回数を保存しました");
}

function resetCount() {
  state.count = 0;
  renderCounter();
  addHistory("回数をリセット", `セット ${state.setCount} の回数を 0 に戻しました`);
  renderHistory();
  saveState("0にリセットしました");
  vibrate([14, 40, 14]);
}

function updateSetCount(delta) {
  state.setCount = Math.max(1, state.setCount + delta);
  renderCounter();
  addHistory(delta > 0 ? "セットを追加" : "セットを減少", `現在 ${state.setCount} セット`);
  renderHistory();
  saveState("セット数を保存しました");
  vibrate(12);
}

function resetSets() {
  state.setCount = 1;
  renderCounter();
  addHistory("セットをリセット", "セット数を 1 に戻しました");
  renderHistory();
  saveState("セット数をリセットしました");
}

function completeSet() {
  const completedSet = state.setCount;
  const completedCount = state.count;
  state.setCount += 1;
  state.count = 0;
  renderCounter();
  addHistory("セット完了", `${completedSet} セット目を ${completedCount} 回で完了`);
  startTimer(true);
  renderHistory();
  saveState("次のセットへ進みました");
  vibrate([12, 30, 12]);
}

function clearPressState() {
  if (repeatTimer) {
    clearTimeout(repeatTimer);
    repeatTimer = null;
  }

  if (repeatInterval) {
    clearInterval(repeatInterval);
    repeatInterval = null;
  }

  if (activeButton) {
    activeButton.classList.remove("is-pressed");
    activeButton = null;
  }
}

function startRepeating(button) {
  const delta = button.dataset.action === "increment" ? 1 : -1;
  activeButton = button;
  activeButton.classList.add("is-pressed");
  maybeLaunchFirework(button);
  maybeLaunchEmberFlame(button, delta);
  updateCount(delta);

  repeatTimer = window.setTimeout(() => {
    repeatInterval = window.setInterval(() => {
      updateCount(delta);
    }, REPEAT_INTERVAL);
  }, LONG_PRESS_DELAY);
}

function bindPress(button) {
  const start = (event) => {
    event.preventDefault();
    clearPressState();
    startRepeating(button);
  };

  const end = () => {
    clearPressState();
    const delta = button.dataset.action === "increment" ? 1 : -1;
    commitCountHistory(delta);
  };

  button.addEventListener("pointerdown", start);
  button.addEventListener("pointerup", end);
  button.addEventListener("pointerleave", clearPressState);
  button.addEventListener("pointercancel", clearPressState);
}

function setTimerDuration(seconds) {
  state.timer.duration = clampDuration(seconds);
  if (!state.timer.isRunning) {
    state.timer.remaining = state.timer.duration;
  } else if (state.timer.remaining > state.timer.duration) {
    state.timer.remaining = state.timer.duration;
  }

  renderTimer();
  addHistory("休憩時間を変更", `${state.timer.duration} 秒に設定`);
  renderHistory();
  saveState("休憩時間を保存しました");
}

function syncTimerFromClock() {
  if (!state.timer.isRunning || !state.timer.lastTickAt) {
    return;
  }

  const now = Date.now();
  const elapsed = Math.floor((now - state.timer.lastTickAt) / 1000);
  if (elapsed <= 0) {
    return;
  }

  state.timer.remaining = Math.max(0, state.timer.remaining - elapsed);
  state.timer.lastTickAt = now;

  if (state.timer.remaining === 0) {
    completeTimer();
  }
}

function ensureTimerHandle() {
  if (timerHandle) {
    return;
  }

  timerHandle = window.setInterval(() => {
    syncTimerFromClock();
    renderTimer();
  }, TIMER_INTERVAL);
}

function stopTimerHandle() {
  if (!timerHandle) {
    return;
  }

  clearInterval(timerHandle);
  timerHandle = null;
}

function startTimer(fromSetCompletion = false) {
  prepareTimerSound();
  if (state.timer.isRunning) {
    return;
  }

  const shouldResume = !fromSetCompletion && state.timer.remaining > 0 && state.timer.remaining < state.timer.duration;

  state.timer.isRunning = true;
  if (!shouldResume) {
    state.timer.remaining = state.timer.duration;
  }
  state.timer.lastTickAt = Date.now();
  ensureTimerHandle();
  renderTimer();
  addHistory(
    shouldResume ? "タイマー再開" : fromSetCompletion ? "休憩開始" : "タイマー開始",
    shouldResume ? `残り ${formatTime(state.timer.remaining)} から再開` : `${state.timer.duration} 秒の休憩を開始`
  );
  renderHistory();
  saveState(shouldResume ? "タイマーを再開しました" : "タイマーを開始しました");
}

function pauseTimer() {
  syncTimerFromClock();
  state.timer.isRunning = false;
  state.timer.lastTickAt = null;
  stopTimerHandle();
  renderTimer();
  addHistory("タイマー停止", `残り ${formatTime(state.timer.remaining)}`);
  renderHistory();
  saveState("タイマーを停止しました");
}

function resetTimer() {
  state.timer.isRunning = false;
  state.timer.lastTickAt = null;
  state.timer.remaining = state.timer.duration;
  stopTimerHandle();
  renderTimer();
  addHistory("タイマーをリセット", `${state.timer.duration} 秒に戻しました`);
  renderHistory();
  saveState("タイマーをリセットしました");
}

function completeTimer() {
  state.timer.isRunning = false;
  state.timer.lastTickAt = null;
  state.timer.remaining = 0;
  stopTimerHandle();
  renderTimer();
  addHistory("休憩終了", "次のセットに入れます");
  renderHistory();
  saveState("休憩が終わりました");
  playTimerCompleteSound();
  vibrate([50, 60, 50, 60, 90]);
}

function clearHistory() {
  state.history = [];
  renderHistory();
  saveState("履歴を削除しました");
}

function openDesignDrawer() {
  designDrawer.classList.add("is-open");
  designDrawer.setAttribute("aria-hidden", "false");
  document.body.classList.add("drawer-open");
  document.body.classList.add("design-screen-open");
}

function closeDesignDrawer() {
  designDrawer.classList.remove("is-open");
  designDrawer.setAttribute("aria-hidden", "true");
  document.body.classList.remove("drawer-open");
  document.body.classList.remove("design-screen-open");
}

function setCategory(categoryId) {
  state.selectedCategory = categoryId;
  renderCategoryTabs();
  renderThemeGrid();
  saveState("カテゴリを保存しました");
}

function setTheme(themeId) {
  const theme = getThemeById(themeId);
  state.themeId = theme.id;
  state.selectedCategory = theme.category;
  render();
  saveState("デザインを変更しました");
  vibrate(16);

  if (designDrawer.classList.contains("is-open")) {
    closeDesignDrawer();
  }
}

function toggleScreenLock() {
  state.screenLocked = !state.screenLocked;
  renderScreenLock();
  saveState(state.screenLocked ? "画面固定をオンにしました" : "画面固定をオフにしました");
  vibrate(10);
}

counterName.addEventListener("input", (event) => {
  state.name = event.target.value.trim() || DEFAULT_STATE.name;
  document.title = `${state.name} | Lift Counter`;
  saveState("名前を保存しました");
});

themePicker.addEventListener("change", (event) => {
  setTheme(event.target.value);
});

nextSetButton.addEventListener("click", completeSet);
resetButton.addEventListener("click", resetCount);
screenLockButton.addEventListener("click", toggleScreenLock);
resetSetsButton.addEventListener("click", resetSets);
timerResetButton.addEventListener("click", resetTimer);
timerStartButton.addEventListener("click", () => startTimer(false));
timerPauseButton.addEventListener("click", pauseTimer);
clearHistoryButton.addEventListener("click", clearHistory);
designToggle.addEventListener("click", openDesignDrawer);
closeDesignButton.addEventListener("click", closeDesignDrawer);
designDrawer.addEventListener("click", (event) => {
  if (event.target === designDrawer) {
    closeDesignDrawer();
  }
});

categoryTabs.addEventListener("click", (event) => {
  const target = event.target.closest("[data-category]");
  if (!target) {
    return;
  }

  setCategory(target.dataset.category);
});

themeGrid.addEventListener("click", (event) => {
  const target = event.target.closest("[data-theme-card]");
  if (!target) {
    return;
  }

  setTheme(target.dataset.themeCard);
});

setButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const delta = button.dataset.setAction === "increment" ? 1 : -1;
    updateSetCount(delta);
  });
});

presetButtons.forEach((button) => {
  button.addEventListener("click", () => {
    setTimerDuration(Number(button.dataset.duration));
  });
});

actionButtons.forEach(bindPress);

document.addEventListener(
  "touchmove",
  (event) => {
    if (!state.screenLocked) {
      return;
    }

    if (event.target instanceof Element && event.target.closest(".design-sheet")) {
      return;
    }

    event.preventDefault();
  },
  { passive: false }
);

window.addEventListener("resize", updateViewportHeight);
window.addEventListener("orientationchange", updateViewportHeight);
window.visualViewport?.addEventListener("resize", updateViewportHeight);

render();

if (state.timer.isRunning) {
  ensureTimerHandle();
}

function isLocalDevelopment() {
  return ["localhost", "127.0.0.1"].includes(window.location.hostname);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    if (isLocalDevelopment()) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
      return;
    }

    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}
