/**
 * Parallel kitchen timer manager for bucatar.escu.party.
 * Uses wall-clock timestamps so timers remain accurate across tab sleep,
 * and synthesizes a gentle offline chime via Web Audio API when finished.
 */

const timers = new Map();
const listeners = new Set();
let tickInterval = null;
let audioCtx = null;

function ensureAudioContext() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

export function playTimerChime() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [587.33, 880, 1174.66]; // Warm D5 -> A5 -> D6 chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.6);
    });
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

function notify(reason = 'update') {
  listeners.forEach((fn) => {
    try {
      fn(reason);
    } catch {
      // Ignore listener errors
    }
  });
}

function hasRunningTimers() {
  for (const timer of timers.values()) {
    if (timer.status === 'running') return true;
  }
  return false;
}

function syncInterval() {
  if (hasRunningTimers()) {
    if (!tickInterval) {
      tickInterval = window.setInterval(tick, 250);
    }
  } else if (tickInterval) {
    window.clearInterval(tickInterval);
    tickInterval = null;
  }
}

function tick() {
  const now = Date.now();
  let anyStateChange = false;
  let anyFinished = false;

  for (const timer of timers.values()) {
    if (timer.status !== 'running') continue;
    const rem = Math.max(0, timer.endAt - now);
    timer.remainingMs = rem;
    if (rem <= 0) {
      timer.status = 'done';
      timer.endAt = null;
      anyStateChange = true;
      anyFinished = true;
    }
  }

  if (anyFinished) {
    playTimerChime();
  }
  syncInterval();
  notify(anyStateChange ? 'state' : 'tick');
}

export function registerTimer({ id, stepId, label, totalSeconds }) {
  const sec = Math.max(1, Math.round(Number(totalSeconds) || 60));
  const existing = timers.get(id);
  if (existing) {
    existing.label = label;
    existing.stepId = stepId;
    if (existing.status === 'idle') {
      existing.totalSeconds = sec;
      existing.remainingMs = sec * 1000;
    }
    return existing;
  }
  const timer = {
    id,
    stepId,
    label,
    totalSeconds: sec,
    remainingMs: sec * 1000,
    status: 'idle',
    endAt: null,
  };
  timers.set(id, timer);
  return timer;
}

export function getTimer(id) {
  return timers.get(id) || null;
}

export function getActiveTimers() {
  return Array.from(timers.values()).filter((t) => t.status !== 'idle');
}

export function startTimer(id) {
  const timer = timers.get(id);
  if (!timer) return;
  ensureAudioContext();
  if (timer.status === 'done' || timer.remainingMs <= 0) {
    timer.remainingMs = timer.totalSeconds * 1000;
  }
  timer.status = 'running';
  timer.endAt = Date.now() + timer.remainingMs;
  syncInterval();
  notify('state');
}

export function pauseTimer(id) {
  const timer = timers.get(id);
  if (!timer || timer.status !== 'running') return;
  timer.remainingMs = Math.max(0, timer.endAt - Date.now());
  timer.status = 'paused';
  timer.endAt = null;
  syncInterval();
  notify('state');
}

export function resetTimer(id) {
  const timer = timers.get(id);
  if (!timer) return;
  timer.status = 'idle';
  timer.endAt = null;
  timer.remainingMs = timer.totalSeconds * 1000;
  syncInterval();
  notify('state');
}

export function addTimerSeconds(id, deltaSeconds = 60) {
  const timer = timers.get(id);
  if (!timer) return;
  ensureAudioContext();
  const deltaMs = deltaSeconds * 1000;
  if (deltaMs < 0) {
    if (timer.status === 'running') {
      const currentRem = Math.max(0, timer.endAt - Date.now());
      const minMs = currentRem > 5000 ? 5000 : 1000;
      const nextRem = Math.max(minMs, currentRem + deltaMs);
      timer.remainingMs = nextRem;
      timer.endAt = Date.now() + nextRem;
    } else if (timer.status === 'paused') {
      const minMs = timer.remainingMs > 5000 ? 5000 : 1000;
      timer.remainingMs = Math.max(minMs, timer.remainingMs + deltaMs);
    } else {
      return;
    }
  } else if (timer.status === 'running') {
    timer.endAt += deltaMs;
    timer.remainingMs = Math.max(0, timer.endAt - Date.now());
  } else if (timer.status === 'done') {
    timer.remainingMs = deltaMs;
    timer.status = 'running';
    timer.endAt = Date.now() + deltaMs;
  } else {
    timer.remainingMs += deltaMs;
  }
  syncInterval();
  notify('state');
}

export function setTimerSeconds(id, newSeconds) {
  const timer = timers.get(id);
  if (!timer) return;
  const sec = Math.max(1, Math.round(Number(newSeconds) || 60));
  timer.remainingMs = sec * 1000;
  if (timer.status === 'running') {
    timer.endAt = Date.now() + timer.remainingMs;
  } else if (timer.status === 'done') {
    timer.status = 'paused';
    timer.endAt = null;
  }
  syncInterval();
  notify('state');
}

export function formatTimerClock(ms) {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function subscribeTimers(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
