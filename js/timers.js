/**
 * Parallel kitchen timer manager for bucatar.escu.party.
 * Uses wall-clock timestamps so timers remain accurate across tab sleep,
 * and plays a clear repeating kitchen alarm via Web Audio API until stopped.
 */

const timers = new Map();
const listeners = new Set();
let tickInterval = null;
let alarmInterval = null;
let alarmRingsCount = 0;
const MAX_ALARM_RINGS = 80; // ~3 minutes safety cap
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

export function playAlarmBurst() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    // Classic unmistakable 4-beep kitchen timer cadence
    const beepTimes = [0, 0.16, 0.32, 0.48];
    beepTimes.forEach((offset) => {
      const start = now + offset;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(1046.5, start); // C6
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1567.98, start); // G6 harmonic

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.36, start + 0.012);
      gain.gain.setValueAtTime(0.32, start + 0.085);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.13);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(start);
      osc2.start(start);
      osc1.stop(start + 0.14);
      osc2.stop(start + 0.14);
    });
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

function hasRingingTimers() {
  for (const timer of timers.values()) {
    if (timer.status === 'done' && timer.ringing) return true;
  }
  return false;
}

function syncAlarmLoop() {
  if (hasRingingTimers()) {
    if (!alarmInterval) {
      alarmRingsCount = 1;
      playAlarmBurst();
      alarmInterval = window.setInterval(() => {
        if (!hasRingingTimers() || alarmRingsCount >= MAX_ALARM_RINGS) {
          stopAllAlarms();
          return;
        }
        alarmRingsCount += 1;
        playAlarmBurst();
      }, 1900);
    }
  } else if (alarmInterval) {
    window.clearInterval(alarmInterval);
    alarmInterval = null;
    alarmRingsCount = 0;
  }
}

export function isAlarmRinging() {
  return hasRingingTimers();
}

export function stopTimerAlarm(id) {
  const timer = timers.get(id);
  if (!timer) return;
  timer.ringing = false;
  syncAlarmLoop();
  notify('state');
}

export function stopAllAlarms() {
  let changed = false;
  for (const timer of timers.values()) {
    if (timer.ringing) {
      timer.ringing = false;
      changed = true;
    }
  }
  if (alarmInterval) {
    window.clearInterval(alarmInterval);
    alarmInterval = null;
    alarmRingsCount = 0;
  }
  if (changed) notify('state');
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

  for (const timer of timers.values()) {
    if (timer.status !== 'running') continue;
    const rem = Math.max(0, timer.endAt - now);
    timer.remainingMs = rem;
    if (rem <= 0) {
      timer.status = 'done';
      timer.ringing = true;
      timer.endAt = null;
      anyStateChange = true;
    }
  }

  syncInterval();
  syncAlarmLoop();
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
    ringing: false,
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
  timer.ringing = false;
  timer.endAt = Date.now() + timer.remainingMs;
  syncInterval();
  syncAlarmLoop();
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
  timer.ringing = false;
  timer.endAt = null;
  timer.remainingMs = timer.totalSeconds * 1000;
  syncInterval();
  syncAlarmLoop();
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
    timer.ringing = false;
    timer.endAt = Date.now() + deltaMs;
  } else {
    timer.remainingMs += deltaMs;
  }
  syncInterval();
  syncAlarmLoop();
  notify('state');
}

export function setTimerSeconds(id, newSeconds) {
  const timer = timers.get(id);
  if (!timer) return;
  const sec = Math.max(1, Math.round(Number(newSeconds) || 60));
  timer.remainingMs = sec * 1000;
  timer.ringing = false;
  if (timer.status === 'running') {
    timer.endAt = Date.now() + timer.remainingMs;
  } else if (timer.status === 'done') {
    timer.status = 'paused';
    timer.endAt = null;
  }
  syncInterval();
  syncAlarmLoop();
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
