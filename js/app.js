import { escapeHtml, formatAmount, formatDuration } from './format.js';
import { t, translateCategory } from './i18n.js';
import {
  registerTimer,
  getTimer,
  getActiveTimers,
  startTimer,
  pauseTimer,
  resetTimer,
  addTimerSeconds,
  setTimerSeconds,
  stopTimerAlarm,
  stopAllAlarms,
  isAlarmRinging,
  formatTimerClock,
  subscribeTimers,
} from './timers.js';

const appEl = document.getElementById('app');
const headerActionsEl = document.getElementById('header-actions');
const footerCopyEl = document.getElementById('footer-copy');
const APP_BUILD = 'v16 · 2026-12-09 20:13';
const timersTrayEl = document.getElementById('timers-tray');
const christmasLightsEl = document.getElementById('christmas-lights');
const snowCanvasEl = document.getElementById('snow-canvas');

const DAILY_REFERENCE = {
  calories: 2000,
  protein: 50,
  carbs: 260,
  fat: 70,
};

function loadLang() {
  try {
    const saved = localStorage.getItem('bucatar:lang');
    if (saved === 'ro' || saved === 'en') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

function isChristmasSeason(date = new Date()) {
  const month = date.getMonth(); // 0 = Jan, 11 = Dec
  const day = date.getDate();
  return month === 11 || (month === 0 && day <= 7);
}

function loadTheme() {
  try {
    const saved = localStorage.getItem('bucatar:theme');
    if (saved === 'christmas' || saved === 'default') return saved;
  } catch {
    // Ignore storage errors
  }
  return isChristmasSeason() ? 'christmas' : 'default';
}

const state = {
  lang: loadLang(),
  theme: loadTheme(),
  index: null,
  recipeCache: new Map(),
  activeCategory: 'All',
  searchQuery: '',
  wakeLock: null,
  wakeLockWanted: false,
};

/* ==========================================================================
   Inline SVG Icons
   ========================================================================== */

const ICONS = {
  search: `<svg class="icon search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`,
  close: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
  clock: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  users: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  chef: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 13.87A4 4 0 0 1 7.41 6a5.11 5.11 0 0 1 1.05-1.54 5 5 0 0 1 7.08 0A5.11 5.11 0 0 1 16.59 6 4 4 0 0 1 18 13.87V21H6Z"/><line x1="6" y1="17" x2="18" y2="17"/></svg>`,
  back: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  arrowUp: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
  sun: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  reset: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
  check: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  copy: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>`,
  print: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect width="12" height="8" x="6" y="14"/></svg>`,
  timer: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/></svg>`,
  play: `<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="6 4 20 12 6 20 6 4"/></svg>`,
  pause: `<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>`,
  bell: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  star: `<svg class="icon star-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z"/></svg>`,
  starHalf: `<svg class="icon star-icon" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="halfStarGrad"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z" fill="url(#halfStarGrad)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  starOutline: `<svg class="icon star-icon is-empty" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z"/></svg>`,
  pot: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 36c-6 0-10-4.5-10-10 0-5 3.6-9 8.5-9.8C16.5 11.2 22.2 8 32 8s15.5 3.2 17.5 8.2c4.9.8 8.5 4.8 8.5 9.8 0 5.5-4 10-10 10H16Z"/><rect x="16" y="38" width="32" height="14" rx="4"/></svg>`,
};

function renderRatingStars(rating) {
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0) return '';
  const ui = t(state.lang);
  const clamped = Math.max(0.5, Math.min(5, Math.round(rating * 2) / 2));
  let stars = '';
  for (let i = 1; i <= 5; i += 1) {
    if (clamped >= i) {
      stars += ICONS.star;
    } else if (clamped >= i - 0.5) {
      stars += ICONS.starHalf;
    } else {
      stars += ICONS.starOutline;
    }
  }
  const valStr = Number.isInteger(rating) ? String(rating) : rating.toFixed(1);
  return `<span class="rating-stars" aria-label="${escapeHtml(ui.ratedOutOf(valStr))}" title="${escapeHtml(ui.ratedOutOf(valStr))}">${stars}<span class="rating-value">${escapeHtml(valStr)}</span></span>`;
}

/* ==========================================================================
   Language Switcher & Header Actions
   ========================================================================== */

function setLanguage(lang) {
  if (lang !== 'en' && lang !== 'ro') return;
  state.lang = lang;
  document.documentElement.lang = lang;
  try {
    localStorage.setItem('bucatar:lang', lang);
  } catch {
    // Ignore storage errors
  }
  updateChrome();
  route();
}

function updateChrome() {
  const ui = t(state.lang);
  document.documentElement.lang = state.lang;
  if (footerCopyEl) {
    footerCopyEl.textContent = `${ui.footerCopy} · ${APP_BUILD}`;
  }
  renderTimersTray();
}

function renderHeaderActions({ showWakeLock = false } = {}) {
  const ui = t(state.lang);
  const wakeHtml =
    showWakeLock && wakeLockSupported
      ? `
        <button id="wake-lock-btn" type="button" class="btn btn-wake ${state.wakeLock ? 'is-active' : ''}" aria-pressed="${Boolean(state.wakeLock)}" aria-label="${escapeHtml(state.wakeLock ? ui.screenAwake : ui.keepAwake)}" title="${escapeHtml(state.wakeLock ? ui.screenAwake : ui.keepAwake)}">
          ${ICONS.sun}
          <span class="wake-label">${escapeHtml(state.wakeLock ? ui.screenAwake : ui.keepAwake)}</span>
        </button>
      `
      : '';

  const isChristmas = state.theme === 'christmas';
  const christmasHtml = `
    <button
      id="christmas-theme-btn"
      type="button"
      class="btn btn-christmas ${isChristmas ? 'is-active' : ''}"
      aria-pressed="${isChristmas}"
      aria-label="${escapeHtml(ui.christmasTheme)}"
      title="${escapeHtml(ui.christmasTheme)}"
    >
      <span aria-hidden="true">${isChristmas ? '❄️' : '🎄'}</span>
    </button>
  `;

  const langHtml = `
    <div class="lang-toggle" role="group" aria-label="Language">
      <button type="button" class="lang-btn ${state.lang === 'en' ? 'is-active' : ''}" data-lang="en" aria-pressed="${state.lang === 'en'}">EN</button>
      <button type="button" class="lang-btn ${state.lang === 'ro' ? 'is-active' : ''}" data-lang="ro" aria-pressed="${state.lang === 'ro'}">RO</button>
    </div>
  `;

  headerActionsEl.innerHTML = `${wakeHtml}${christmasHtml}${langHtml}`;

  document.getElementById('wake-lock-btn')?.addEventListener('click', toggleWakeLock);
  document.getElementById('christmas-theme-btn')?.addEventListener('click', toggleChristmasTheme);
  headerActionsEl.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.lang !== state.lang) {
        setLanguage(btn.dataset.lang);
      }
    });
  });
}

/* ==========================================================================
   Persistence (localStorage per recipe)
   ========================================================================== */

function storageKey(slug) {
  return `bucatar:progress:${slug}`;
}

function loadProgress(slug, defaultServings, defaultPortionGrams = 100) {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    if (!raw) {
      return {
        ingredients: [],
        steps: [],
        servings: defaultServings,
        portionGrams: defaultPortionGrams,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      servings:
        typeof parsed.servings === 'number' && parsed.servings > 0
          ? parsed.servings
          : defaultServings,
      portionGrams:
        typeof parsed.portionGrams === 'number' && parsed.portionGrams > 0
          ? parsed.portionGrams
          : defaultPortionGrams,
    };
  } catch {
    return {
      ingredients: [],
      steps: [],
      servings: defaultServings,
      portionGrams: defaultPortionGrams,
    };
  }
}

function saveProgress(slug, progress) {
  try {
    localStorage.setItem(storageKey(slug), JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

/* ==========================================================================
   Screen Wake Lock (Keep Screen Awake while cooking)
   ========================================================================== */

const wakeLockSupported = 'wakeLock' in navigator;

async function acquireWakeLock() {
  if (!wakeLockSupported) return false;
  try {
    state.wakeLock = await navigator.wakeLock.request('screen');
    state.wakeLock.addEventListener('release', () => {
      state.wakeLock = null;
      updateWakeLockButton();
    });
    updateWakeLockButton();
    return true;
  } catch {
    state.wakeLockWanted = false;
    updateWakeLockButton();
    return false;
  }
}

async function releaseWakeLock() {
  state.wakeLockWanted = false;
  if (state.wakeLock) {
    try {
      await state.wakeLock.release();
    } catch {
      // Ignore release errors
    }
    state.wakeLock = null;
  }
  updateWakeLockButton();
}

async function toggleWakeLock() {
  if (!wakeLockSupported) return;
  if (state.wakeLockWanted) {
    await releaseWakeLock();
  } else {
    state.wakeLockWanted = true;
    await acquireWakeLock();
  }
}

function updateWakeLockButton() {
  const ui = t(state.lang);
  const active = Boolean(state.wakeLock);
  ['wake-lock-btn', 'completion-wake-btn'].forEach((id) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
    const text = active ? ui.screenAwake : ui.keepAwake;
    if (id === 'wake-lock-btn') {
      btn.setAttribute('aria-label', text);
      btn.setAttribute('title', text);
    }
    const label = btn.querySelector('.wake-label');
    if (label) {
      label.textContent = text;
    }
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state.wakeLockWanted && !state.wakeLock) {
    acquireWakeLock();
  }
});

/* ==========================================================================
   Data Fetching
   ========================================================================== */

async function fetchIndex() {
  if (state.index) return state.index;
  const res = await fetch('/recipes/index.json');
  if (!res.ok) throw new Error(`Failed to load recipe index (${res.status})`);
  state.index = await res.json();
  return state.index;
}

async function fetchRecipe(slug) {
  if (state.recipeCache.has(slug)) return state.recipeCache.get(slug);
  const res = await fetch(`/recipes/${encodeURIComponent(slug)}.json`);
  if (!res.ok) throw new Error(`Recipe "${slug}" not found`);
  const data = await res.json();
  state.recipeCache.set(slug, data);
  return data;
}

/* ==========================================================================
   Homepage View
   ========================================================================== */

function getCategories(recipes) {
  const counts = new Map();
  for (const r of recipes) {
    const cat = r.category || 'Uncategorized';
    counts.set(cat, (counts.get(cat) || 0) + 1);
  }
  return [
    { key: 'All', count: recipes.length },
    ...Array.from(counts.entries())
      .sort((a, b) =>
        translateCategory(a[0], state.lang).localeCompare(translateCategory(b[0], state.lang))
      )
      .map(([key, count]) => ({ key, count })),
  ];
}

function filterRecipes(recipes) {
  const q = state.searchQuery.trim().toLowerCase();
  return recipes.filter((r) => {
    const matchesCategory =
      state.activeCategory === 'All' || (r.category || 'Uncategorized') === state.activeCategory;
    if (!matchesCategory) return false;
    if (!q) return true;
    const catKey = r.category || 'Uncategorized';
    const haystack = [
      r.title,
      r.subtitle,
      catKey,
      translateCategory(catKey, 'en'),
      translateCategory(catKey, 'ro'),
      r.author,
      ...(Array.isArray(r.tags) ? r.tags : []),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function renderRecipeCard(r) {
  const ui = t(state.lang);
  const totalMinutes = (r.prepMinutes || 0) + (r.cookMinutes || 0);
  const mediaHtml = r.image
    ? `<img src="/${escapeHtml(String(r.image).replace(/^\/+/, ''))}" alt="${escapeHtml(r.title)}" loading="lazy" />`
    : `<div class="card-placeholder" aria-hidden="true">${ICONS.pot}</div>`;

  const ratingVal =
    typeof r.rating === 'number' && r.rating > 0
      ? Number.isInteger(r.rating)
        ? String(r.rating)
        : r.rating.toFixed(1)
      : null;

  const ratingBadge = ratingVal
    ? `<span class="card-rating" aria-label="${escapeHtml(ui.ratedOutOf(ratingVal))}">${ICONS.star} ${escapeHtml(ratingVal)}</span>`
    : '';

  const categoryLabel = translateCategory(r.category || 'Uncategorized', state.lang);
  const servingsLabel = r.servingsUnit || ui.servingsDefault;

  return `
    <a class="recipe-card" href="/recipe/${encodeURIComponent(r.slug)}">
      <div class="card-media">
        ${mediaHtml}
      </div>
      <div class="card-body">
        <div class="card-top-row">
          <span class="card-category">${escapeHtml(categoryLabel)}</span>
          ${ratingBadge}
        </div>
        <h2 class="card-title">${escapeHtml(r.title)}</h2>
        ${
          r.author
            ? `<div class="card-cook">${ICONS.chef}<span>${escapeHtml(ui.cookLabel)}: <strong>${escapeHtml(r.author)}</strong></span></div>`
            : ''
        }
        ${r.subtitle ? `<p class="card-subtitle">${escapeHtml(r.subtitle)}</p>` : ''}
        <div class="card-meta">
          <span class="meta-item">${ICONS.clock} ${escapeHtml(formatDuration(totalMinutes, ui))}</span>
          ${r.servings ? `<span class="meta-item">${ICONS.users} ${escapeHtml(r.servings)} ${escapeHtml(servingsLabel)}</span>` : ''}
        </div>
      </div>
    </a>
  `;
}

function renderHomeGrid(recipes) {
  const gridEl = document.getElementById('recipe-grid');
  if (!gridEl) return;
  const ui = t(state.lang);
  const filtered = filterRecipes(recipes);
  if (filtered.length === 0) {
    gridEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h2>${escapeHtml(ui.noMatchingTitle)}</h2>
        <p>${escapeHtml(ui.noMatchingBody)}</p>
      </div>
    `;
    return;
  }
  gridEl.innerHTML = filtered.map(renderRecipeCard).join('');
}

async function renderHome() {
  const ui = t(state.lang);
  document.title = ui.siteTitle;
  renderHeaderActions({ showWakeLock: false });

  try {
    const data = await fetchIndex();
    const recipes = Array.isArray(data.recipes) ? data.recipes : [];
    const categories = getCategories(recipes);

    if (!categories.some((c) => c.key === state.activeCategory)) {
      state.activeCategory = 'All';
    }

    const countText =
      recipes.length === 1 ? ui.recipeCountOne : ui.recipeCountMany(recipes.length);

    appEl.innerHTML = `
      <section class="home-hero">
        <div>
          <h1 class="home-title">${escapeHtml(ui.homeTitle)}</h1>
          <p class="home-subtitle">${escapeHtml(countText)}</p>
        </div>
        <div class="search-bar">
          ${ICONS.search}
          <label for="recipe-search" class="sr-only">${escapeHtml(ui.searchLabel)}</label>
          <input
            id="recipe-search"
            class="search-input"
            type="search"
            placeholder="${escapeHtml(ui.searchPlaceholder)}"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
          />
          <button
            id="search-clear"
            class="search-clear"
            type="button"
            aria-label="${escapeHtml(ui.clearSearch)}"
            ${state.searchQuery ? '' : 'hidden'}
          >
            ${ICONS.close}
          </button>
        </div>
        <div class="category-bar" role="tablist" aria-label="Recipe categories">
          ${categories
            .map(
              (c) => `
            <button
              type="button"
              role="tab"
              aria-selected="${c.key === state.activeCategory}"
              class="cat-pill ${c.key === state.activeCategory ? 'is-active' : ''}"
              data-category="${escapeHtml(c.key)}"
            >
              <span>${escapeHtml(translateCategory(c.key, state.lang))}</span>
              <span class="cat-count">${c.count}</span>
            </button>
          `
            )
            .join('')}
        </div>
      </section>
      <section id="recipe-grid" class="recipe-grid" aria-label="Recipes"></section>
    `;

    renderHomeGrid(recipes);

    const searchInput = document.getElementById('recipe-search');
    const clearBtn = document.getElementById('search-clear');

    searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      clearBtn.hidden = !state.searchQuery;
      renderHomeGrid(recipes);
    });

    clearBtn.addEventListener('click', () => {
      state.searchQuery = '';
      searchInput.value = '';
      clearBtn.hidden = true;
      searchInput.focus();
      renderHomeGrid(recipes);
    });

    appEl.querySelectorAll('.cat-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.activeCategory = btn.dataset.category;
        appEl.querySelectorAll('.cat-pill').forEach((b) => {
          const active = b.dataset.category === state.activeCategory;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        renderHomeGrid(recipes);
      });
    });
  } catch (err) {
    appEl.innerHTML = `
      <div class="empty-state">
        <h2>${escapeHtml(ui.loadErrorTitle)}</h2>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  }
}

/* ==========================================================================
   Nutritional Values Panel
   ========================================================================== */

function fmtMacro(val, isKcal = false) {
  if (isKcal) return `${Math.round(val)} kcal`;
  const rounded = Math.round(val * 10) / 10;
  return `${String(rounded).replace(/\.0$/, '')} g`;
}

function fmtPct(val, ref) {
  if (!ref) return '-';
  return `${Math.round((val / ref) * 100)}%`;
}

function renderNutritionRows(nutrition, grams) {
  const ui = t(state.lang);
  const factor = grams / 100;
  const rows = [
    { label: ui.calories, val: nutrition.calories || 0, ref: DAILY_REFERENCE.calories, isKcal: true, dot: 'dot-cal' },
    { label: ui.protein, val: nutrition.protein || 0, ref: DAILY_REFERENCE.protein, isKcal: false, dot: 'dot-protein' },
    { label: ui.carbs, val: nutrition.carbs || 0, ref: DAILY_REFERENCE.carbs, isKcal: false, dot: 'dot-carbs' },
    { label: ui.fat, val: nutrition.fat || 0, ref: DAILY_REFERENCE.fat, isKcal: false, dot: 'dot-fat' },
  ];

  return rows
    .map(
      (r) => `
      <tr>
        <td><span class="metric-cell"><i class="dot ${r.dot}"></i>${escapeHtml(r.label)}</span></td>
        <td><strong>${escapeHtml(fmtMacro(r.val * factor, r.isKcal))}</strong></td>
        <td><span class="daily-pill ${grams !== 100 ? 'is-accent' : ''}">${escapeHtml(fmtPct(r.val * factor, r.ref))}</span></td>
      </tr>
    `
    )
    .join('');
}

function renderNutritionCard(nutrition, portionGrams) {
  const ui = t(state.lang);
  const grams = Math.max(1, Number(portionGrams) || 100);

  const pCal = (nutrition.protein || 0) * 4;
  const cCal = (nutrition.carbs || 0) * 4;
  const fCal = (nutrition.fat || 0) * 9;
  const macroTotalCal = pCal + cCal + fCal || 1;
  const pPct = Math.round((pCal / macroTotalCal) * 100);
  const cPct = Math.round((cCal / macroTotalCal) * 100);
  const fPct = Math.max(0, 100 - pPct - cPct);

  const presets = [50, 100, 150, 200];
  const servingGrams =
    typeof nutrition.servingGrams === 'number' && nutrition.servingGrams > 0
      ? Math.round(nutrition.servingGrams)
      : null;
  const servingLabel = nutrition.servingLabel || null;

  return `
    <div class="nutrition-header">
      <div>
        <h2 class="nutrition-title">${escapeHtml(ui.nutritionTitle)}</h2>
        ${nutrition.note ? `<p class="nutrition-note">${escapeHtml(nutrition.note)}</p>` : ''}
      </div>
      <div class="portion-control">
        <label for="portion-grams-input" class="portion-label">${escapeHtml(ui.nutritionPortionLabel)}</label>
        <div class="portion-input-row">
          <input
            id="portion-grams-input"
            class="portion-input"
            type="number"
            min="1"
            max="5000"
            step="10"
            value="${escapeHtml(grams)}"
          />
          <span class="portion-unit">g</span>
          <div class="portion-presets">
            ${
              servingGrams
                ? `<button type="button" class="preset-btn is-serving ${grams === servingGrams ? 'is-active' : ''}" data-grams="${servingGrams}">${escapeHtml(ui.oneServingPreset(servingGrams, servingLabel))}</button>`
                : ''
            }
            ${presets
              .map(
                (p) =>
                  `<button type="button" class="preset-btn ${grams === p ? 'is-active' : ''}" data-grams="${p}">${p}g</button>`
              )
              .join('')}
          </div>
          <button type="button" id="portion-reset-btn" class="btn btn-ghost btn-sm" ${grams === 100 ? 'hidden' : ''}>
            ${ICONS.reset} ${escapeHtml(ui.resetTo100g)}
          </button>
        </div>
      </div>
    </div>

    <div class="macro-bar-wrap" aria-label="Macro split">
      <div class="macro-bar">
        <div class="macro-seg seg-protein" style="width: ${pPct}%" title="${escapeHtml(ui.protein)} ${pPct}%"></div>
        <div class="macro-seg seg-carbs" style="width: ${cPct}%" title="${escapeHtml(ui.carbs)} ${cPct}%"></div>
        <div class="macro-seg seg-fat" style="width: ${fPct}%" title="${escapeHtml(ui.fat)} ${fPct}%"></div>
      </div>
      <div class="macro-legend">
        <span><i class="dot dot-protein"></i>${escapeHtml(ui.protein)} ${pPct}%</span>
        <span><i class="dot dot-carbs"></i>${escapeHtml(ui.carbs)} ${cPct}%</span>
        <span><i class="dot dot-fat"></i>${escapeHtml(ui.fat)} ${fPct}%</span>
      </div>
    </div>

    <div class="nutrition-table-wrap">
      <table class="nutrition-table">
        <thead>
          <tr>
            <th>${escapeHtml(ui.nutritionMetric)}</th>
            <th id="nutrition-amount-col">${escapeHtml(ui.nutritionYourServing(grams))}</th>
            <th>${escapeHtml(ui.nutritionDailyServing)}</th>
          </tr>
        </thead>
        <tbody id="nutrition-tbody">
          ${renderNutritionRows(nutrition, grams)}
        </tbody>
      </table>
    </div>
    <p class="nutrition-footnote">${escapeHtml(ui.nutritionFootnote)}</p>
  `;
}

/* ==========================================================================
   Recipe Detail View
   ========================================================================== */

async function renderRecipe(slug) {
  const ui = t(state.lang);
  appEl.innerHTML = `
    <div class="loading-state">
      <div class="spinner" aria-hidden="true"></div>
      <p>${escapeHtml(ui.openingRecipe)}</p>
    </div>
  `;

  try {
    const recipe = await fetchRecipe(slug);
    document.title = `${recipe.title} | ${ui.siteTitle}`;
    renderHeaderActions({ showWakeLock: true });

    const baseServings = recipe.servings || 1;
    const servingsUnit = recipe.servingsUnit || ui.servingsDefault;
    const defaultPortion = recipe.nutritionPer100g?.defaultPortionGrams || 100;
    const progress = loadProgress(slug, baseServings, defaultPortion);

    const totalMinutes = (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0);
    const ingredientGroups = Array.isArray(recipe.ingredientGroups) ? recipe.ingredientGroups : [];
    const stepGroups = Array.isArray(recipe.stepGroups) ? recipe.stepGroups : [];

    const totalCheckables =
      ingredientGroups.reduce((sum, g) => sum + (g.items?.length || 0), 0) +
      stepGroups.reduce((sum, g) => sum + (g.steps?.length || 0), 0);

    function bindNutritionPanel() {
      if (!recipe.nutritionPer100g) return;
      const panelEl = document.getElementById('nutrition-panel');
      if (!panelEl) return;
      panelEl.innerHTML = renderNutritionCard(recipe.nutritionPer100g, progress.portionGrams);

      const inputEl = document.getElementById('portion-grams-input');
      const resetEl = document.getElementById('portion-reset-btn');
      const amountColEl = document.getElementById('nutrition-amount-col');
      const tbodyEl = document.getElementById('nutrition-tbody');
      const presetBtns = panelEl.querySelectorAll('.preset-btn');

      function applyPortion(val, syncInput = false) {
        const clamped = Math.max(1, Math.min(5000, Number(val) || 100));
        progress.portionGrams = clamped;
        saveProgress(slug, progress);
        if (syncInput && inputEl) inputEl.value = String(clamped);
        if (amountColEl) amountColEl.textContent = ui.nutritionYourServing(clamped);
        if (tbodyEl) tbodyEl.innerHTML = renderNutritionRows(recipe.nutritionPer100g, clamped);
        if (resetEl) resetEl.hidden = clamped === 100;
        presetBtns.forEach((b) => {
          b.classList.toggle('is-active', Number(b.dataset.grams) === clamped);
        });
      }

      inputEl?.addEventListener('input', () => {
        const raw = Number(inputEl.value);
        if (Number.isFinite(raw) && raw > 0) {
          applyPortion(raw, false);
        }
      });

      inputEl?.addEventListener('change', () => {
        applyPortion(inputEl.value, true);
      });

      presetBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          applyPortion(Number(btn.dataset.grams) || 100, true);
        });
      });

      resetEl?.addEventListener('click', () => {
        applyPortion(100, true);
      });
    }

    function renderInteractiveContent() {
      const scale = progress.servings / baseServings;
      const isScaled = Math.abs(scale - 1) > 0.001;
      const checkedCount = progress.ingredients.length + progress.steps.length;

      // Determine the first unchecked step so we can highlight it in high contrast
      let nextStepId = null;
      for (let gIdx = 0; gIdx < stepGroups.length && !nextStepId; gIdx += 1) {
        const steps = stepGroups[gIdx].steps || [];
        for (let sIdx = 0; sIdx < steps.length; sIdx += 1) {
          const id = `step-${gIdx}-${sIdx}`;
          if (!progress.steps.includes(id)) {
            nextStepId = id;
            break;
          }
        }
      }

      let stepCounter = 0;

      const ingredientsHtml = ingredientGroups
        .map((group, gIdx) => {
          const heading = group.title
            ? `<h3 class="group-heading">${escapeHtml(group.title)}</h3>`
            : '';
          const items = (group.items || [])
            .map((item, iIdx) => {
              const id = `ing-${gIdx}-${iIdx}`;
              const checked = progress.ingredients.includes(id);
              const amtStr = formatAmount(item.amount, scale);
              const unitStr = item.unit ? ` ${escapeHtml(item.unit)}` : '';
              const amountBlock = amtStr
                ? `<span class="ingredient-amount ${isScaled ? 'is-scaled' : ''}">${escapeHtml(amtStr)}${unitStr}</span> `
                : '';
              const noteBlock = item.note
                ? ` <span class="ingredient-note">(${escapeHtml(item.note)})</span>`
                : '';
              const optBlock = item.optional
                ? `<span class="optional-badge">${escapeHtml(ui.optional)}</span>`
                : '';

              return `
                <li class="ingredient-item ${checked ? 'is-checked' : ''}">
                  <label class="check-label">
                    <input type="checkbox" class="check-box" data-ing-id="${id}" ${checked ? 'checked' : ''} />
                    <span class="ingredient-text">${amountBlock}${escapeHtml(item.name)}${noteBlock}${optBlock}</span>
                  </label>
                </li>
              `;
            })
            .join('');
          return `${heading}<ul class="ingredient-list">${items}</ul>`;
        })
        .join('');

      const totalIngredients = ingredientGroups.reduce((sum, g) => sum + (g.items?.length || 0), 0);

      function buildStepTimersHtml(step, stepId) {
        const rawList =
          typeof step === 'object' && step
            ? Array.isArray(step.timers)
              ? step.timers
              : step.timer
                ? [step.timer]
                : []
            : [];
        if (rawList.length === 0) return '';

        const chips = rawList
          .map((spec, tIdx) => {
            if (!spec || typeof spec !== 'object') return '';
            const secs =
              (typeof spec.minutes === 'number' ? spec.minutes * 60 : 0) +
              (typeof spec.seconds === 'number' ? spec.seconds : 0);
            if (secs <= 0) return '';
            const timerId = `${slug}:${stepId}:${tIdx}`;
            const label = spec.label || formatDuration(Math.round(secs / 60), ui);
            const timer = registerTimer({ id: timerId, stepId, label, totalSeconds: secs });
            return renderTimerChipHtml(timer, ui);
          })
          .filter(Boolean)
          .join('');

        return chips ? `<div class="step-timers">${chips}</div>` : '';
      }

      const stepsHtml = stepGroups
        .map((group, gIdx) => {
          const heading = group.title
            ? `<h3 class="group-heading">${escapeHtml(group.title)}</h3>`
            : '';
          const steps = (group.steps || [])
            .map((step, sIdx) => {
              stepCounter += 1;
              const id = `step-${gIdx}-${sIdx}`;
              const checked = progress.steps.includes(id);
              const isNext = id === nextStepId;
              const text = typeof step === 'string' ? step : step.text;
              const tip = typeof step === 'object' && step.tip ? step.tip : null;
              const timersHtml = buildStepTimersHtml(step, id);

              const stateClass = checked ? 'is-checked' : isNext ? 'is-next' : 'is-upcoming';

              return `
                <li class="step-item ${stateClass}" id="${id}">
                  <button type="button" class="step-btn" data-step-id="${id}" aria-pressed="${checked}">
                    <span class="step-num" aria-hidden="true">${checked ? ICONS.check : stepCounter}</span>
                    <span class="step-body">
                      ${isNext ? `<span class="next-step-badge">${escapeHtml(ui.nextStepBadge)}</span>` : ''}
                      <p class="step-text">${escapeHtml(text)}</p>
                      ${tip ? `<div class="step-tip"><strong>${escapeHtml(ui.tipPrefix)}</strong> ${escapeHtml(tip)}</div>` : ''}
                    </span>
                  </button>
                  ${timersHtml}
                </li>
              `;
            })
            .join('');
          return `${heading}<ol class="step-list">${steps}</ol>`;
        })
        .join('');

      const ingProgressEl = document.getElementById('ingredients-progress');
      if (ingProgressEl) {
        const doneIng = progress.ingredients.length;
        ingProgressEl.textContent = ui.ingredientsReady(doneIng, totalIngredients);
        ingProgressEl.classList.toggle('is-complete', totalIngredients > 0 && doneIng >= totalIngredients);
      }

      const completionResetBtn = document.getElementById('completion-reset-btn');
      if (completionResetBtn) {
        completionResetBtn.disabled = checkedCount === 0;
      }

      const toolbarEl = document.getElementById('kitchen-toolbar');
      if (toolbarEl) {
        toolbarEl.innerHTML = `
          <div class="scaler">
            <span class="scaler-label">${escapeHtml(ui.yieldLabel)}</span>
            <div class="scaler-controls">
              <button type="button" class="scaler-btn" id="scale-down" aria-label="${escapeHtml(ui.decreaseServings)}" ${progress.servings <= 1 ? 'disabled' : ''}>&minus;</button>
              <span class="scaler-value">${escapeHtml(progress.servings)} ${escapeHtml(servingsUnit)}</span>
              <button type="button" class="scaler-btn" id="scale-up" aria-label="${escapeHtml(ui.increaseServings)}">+</button>
            </div>
            ${isScaled ? `<span class="scaler-badge">${escapeHtml(formatAmount(scale, 1))}&times;</span><button type="button" class="btn btn-ghost" id="scale-reset">${escapeHtml(ui.resetYield)}</button>` : ''}
          </div>
          <div class="toolbar-right">
            <span class="progress-pill">${escapeHtml(ui.progressDone(checkedCount, totalCheckables))}</span>
            <button type="button" class="btn" id="reset-checks" ${checkedCount === 0 ? 'disabled' : ''}>
              ${ICONS.reset} ${escapeHtml(ui.resetChecks)}
            </button>
          </div>
        `;

        document.getElementById('scale-down')?.addEventListener('click', () => {
          if (progress.servings > 1) {
            progress.servings -= 1;
            saveProgress(slug, progress);
            renderInteractiveContent();
          }
        });

        document.getElementById('scale-up')?.addEventListener('click', () => {
          progress.servings += 1;
          saveProgress(slug, progress);
          renderInteractiveContent();
        });

        document.getElementById('scale-reset')?.addEventListener('click', () => {
          progress.servings = baseServings;
          saveProgress(slug, progress);
          renderInteractiveContent();
        });

        document.getElementById('reset-checks')?.addEventListener('click', () => {
          progress.ingredients = [];
          progress.steps = [];
          saveProgress(slug, progress);
          renderInteractiveContent();
        });
      }

      const ingContainer = document.getElementById('ingredients-content');
      if (ingContainer) {
        ingContainer.innerHTML = ingredientsHtml;
        ingContainer.querySelectorAll('input[data-ing-id]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const id = cb.dataset.ingId;
            if (cb.checked) {
              if (!progress.ingredients.includes(id)) progress.ingredients.push(id);
            } else {
              progress.ingredients = progress.ingredients.filter((x) => x !== id);
            }
            saveProgress(slug, progress);
            renderInteractiveContent();
          });
        });
      }

      const stepsContainer = document.getElementById('steps-content');
      if (stepsContainer) {
        stepsContainer.innerHTML = stepsHtml;
        stepsContainer.querySelectorAll('button[data-step-id]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const id = btn.dataset.stepId;
            if (progress.steps.includes(id)) {
              progress.steps = progress.steps.filter((x) => x !== id);
            } else {
              progress.steps.push(id);
            }
            saveProgress(slug, progress);
            renderInteractiveContent();
          });
        });
        bindTimerContainer(stepsContainer);
      }
    }

    const notesHtml =
      Array.isArray(recipe.notes) && recipe.notes.length > 0
        ? `
          <section class="notes-panel">
            <h2>${escapeHtml(ui.kitchenNotes)}</h2>
            <ul class="notes-list">
              ${recipe.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
            </ul>
          </section>
        `
        : '';

    const sourceHtml = recipe.source
      ? `<p class="source-line">${escapeHtml(ui.sourceLabel)}: ${
          /^https?:\/\//i.test(recipe.source)
            ? `<a href="${escapeHtml(recipe.source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(recipe.source)}</a>`
            : escapeHtml(recipe.source)
        }</p>`
      : '';

    const categoryLabel = translateCategory(recipe.category || 'Uncategorized', state.lang);

    appEl.innerHTML = `
      <nav class="recipe-nav" aria-label="Breadcrumb">
        <a href="/" class="btn">${ICONS.back} ${escapeHtml(ui.allRecipes)}</a>
        <div class="recipe-nav-actions">
          <button type="button" id="copy-ingredients-btn" class="btn">
            ${ICONS.copy} <span class="copy-label">${escapeHtml(ui.copyIngredients)}</span>
          </button>
          <button type="button" id="print-recipe-btn" class="btn btn-primary">
            ${ICONS.print} <span>${escapeHtml(ui.printRecipe)}</span>
          </button>
        </div>
      </nav>

      <header class="recipe-hero ${recipe.image ? 'has-image' : ''}">
        <div>
          <span class="recipe-badge">${escapeHtml(categoryLabel)}</span>
          <h1 class="recipe-title">${escapeHtml(recipe.title)}</h1>
          ${
            recipe.author || (typeof recipe.rating === 'number' && recipe.rating > 0)
              ? `<div class="recipe-byline">
                  ${recipe.author ? `<span class="byline-author">${ICONS.chef}<span>${escapeHtml(ui.sharedBy)}: <strong>${escapeHtml(recipe.author)}</strong></span></span>` : ''}
                  ${renderRatingStars(recipe.rating)}
                </div>`
              : ''
          }
          ${recipe.subtitle ? `<p class="recipe-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ''}
          <div class="recipe-stats">
            <div class="stat-chip">
              <span class="stat-label">${escapeHtml(ui.prep)}</span>
              <span class="stat-value">${escapeHtml(formatDuration(recipe.prepMinutes, ui))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">${escapeHtml(ui.cook)}</span>
              <span class="stat-value">${escapeHtml(formatDuration(recipe.cookMinutes, ui))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">${escapeHtml(ui.total)}</span>
              <span class="stat-value">${escapeHtml(formatDuration(totalMinutes, ui))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">${escapeHtml(ui.baseYield)}</span>
              <span class="stat-value">${escapeHtml(baseServings)} ${escapeHtml(servingsUnit)}</span>
            </div>
          </div>
          ${
            Array.isArray(recipe.tags) && recipe.tags.length > 0
              ? `<div class="recipe-tags">${recipe.tags.map((tag) => `<span class="tag">#${escapeHtml(tag)}</span>`).join('')}</div>`
              : ''
          }
        </div>
        ${
          recipe.image
            ? `<div class="recipe-hero-image"><img src="/${escapeHtml(String(recipe.image).replace(/^\/+/, ''))}" alt="${escapeHtml(recipe.title)}" /></div>`
            : ''
        }
      </header>

      ${recipe.nutritionPer100g ? `<section id="nutrition-panel" class="nutrition-panel" aria-label="${escapeHtml(ui.nutritionTitle)}"></section>` : ''}

      <div id="kitchen-toolbar" class="kitchen-toolbar"></div>

      <div class="recipe-columns">
        <section class="panel ingredients-panel" aria-label="${escapeHtml(ui.ingredients)}">
          <div class="panel-header">
            <h2 class="panel-heading">${escapeHtml(ui.ingredients)}</h2>
            <span id="ingredients-progress" class="ing-progress-pill"></span>
          </div>
          <div id="ingredients-content"></div>
        </section>
        <section class="panel steps-panel" aria-label="${escapeHtml(ui.instructions)}">
          <h2 class="panel-heading">${escapeHtml(ui.instructions)}</h2>
          <div id="steps-content"></div>
        </section>
      </div>

      ${notesHtml}

      <section class="completion-card" aria-label="${escapeHtml(ui.completionTitle)}">
        ${
          typeof recipe.rating === 'number' && recipe.rating > 0
            ? `<div class="completion-rating">${renderRatingStars(recipe.rating)}</div>`
            : `<div class="completion-icon" aria-hidden="true">${ICONS.star}</div>`
        }
        <h2 class="completion-title">${escapeHtml(ui.completionTitle)}</h2>
        <p class="completion-subtitle">${escapeHtml(ui.completionBody)}</p>
        <div class="completion-actions">
          <button type="button" id="completion-reset-btn" class="btn">
            ${ICONS.reset} <span>${escapeHtml(ui.resetChecks)}</span>
          </button>
          ${
            wakeLockSupported
              ? `<button type="button" id="completion-wake-btn" class="btn btn-wake ${state.wakeLock ? 'is-active' : ''}" aria-pressed="${Boolean(state.wakeLock)}">
                  ${ICONS.sun} <span class="wake-label">${escapeHtml(state.wakeLock ? ui.screenAwake : ui.keepAwake)}</span>
                </button>`
              : ''
          }
          <button type="button" id="completion-top-btn" class="btn">
            ${ICONS.arrowUp} <span>${escapeHtml(ui.backToTop)}</span>
          </button>
        </div>
      </section>

      ${sourceHtml}
    `;

    const copyBtn = document.getElementById('copy-ingredients-btn');
    copyBtn?.addEventListener('click', async () => {
      const scale = progress.servings / baseServings;
      const text = buildIngredientsPlainText(recipe, ingredientGroups, scale, progress.servings, servingsUnit);
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      copyBtn.classList.add('is-copied');
      const labelEl = copyBtn.querySelector('.copy-label');
      if (labelEl) labelEl.textContent = ui.copiedIngredients;
      window.setTimeout(() => {
        copyBtn.classList.remove('is-copied');
        if (labelEl) labelEl.textContent = ui.copyIngredients;
      }, 2000);
    });

    document.getElementById('print-recipe-btn')?.addEventListener('click', () => {
      window.print();
    });

    document.getElementById('completion-reset-btn')?.addEventListener('click', () => {
      progress.ingredients = [];
      progress.steps = [];
      saveProgress(slug, progress);
      renderInteractiveContent();
    });

    document.getElementById('completion-wake-btn')?.addEventListener('click', toggleWakeLock);

    document.getElementById('completion-top-btn')?.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    bindNutritionPanel();
    renderInteractiveContent();
    renderTimersTray();
    window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (err) {
    appEl.innerHTML = `
      <div class="empty-state">
        <h2>${escapeHtml(ui.notFoundTitle)}</h2>
        <p>${escapeHtml(err.message)}</p>
        <p><a href="/" class="btn btn-primary" style="margin-top: 12px;">${escapeHtml(ui.backToAll)}</a></p>
      </div>
    `;
  }
}

/* ==========================================================================
   Timers UI & Ingredients Copy Helper
   ========================================================================== */

function buildIngredientsPlainText(recipe, ingredientGroups, scale, servings, servingsUnit) {
  const lines = [`${recipe.title} (${servings} ${servingsUnit})`];
  for (const group of ingredientGroups) {
    lines.push('');
    if (group.title) lines.push(`${group.title}:`);
    for (const item of group.items || []) {
      const amtStr = formatAmount(item.amount, scale);
      const unitStr = item.unit ? ` ${item.unit}` : '';
      const qty = amtStr ? `${amtStr}${unitStr} ` : '';
      const note = item.note ? ` (${item.note})` : '';
      lines.push(`- ${qty}${item.name}${note}`);
    }
  }
  return lines.join('\n');
}

function renderTimerChipHtml(timer, ui) {
  const clock = timer.status === 'done' ? ui.timerDone : formatTimerClock(timer.remainingMs);
  if (timer.status === 'idle') {
    return `
      <button type="button" class="timer-chip is-idle" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="start">
        ${ICONS.timer}
        <span class="timer-chip-label">${escapeHtml(timer.label)}</span>
        <span class="timer-chip-time" data-timer-clock="${escapeHtml(timer.id)}">${escapeHtml(clock)}</span>
      </button>
    `;
  }

  const stateClass =
    timer.status === 'running'
      ? 'is-running'
      : timer.status === 'paused'
        ? 'is-paused'
        : timer.ringing
          ? 'is-done is-ringing'
          : 'is-done';
  const icon = timer.status === 'done' ? ICONS.bell : ICONS.timer;
  const isEditable = timer.status === 'running' || timer.status === 'paused';

  return `
    <div class="timer-chip ${stateClass}" data-timer-id="${escapeHtml(timer.id)}">
      ${icon}
      <span class="timer-chip-label">${escapeHtml(timer.label)}</span>
      ${
        isEditable
          ? `<button type="button" class="timer-chip-time is-editable" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="edit" data-timer-clock="${escapeHtml(timer.id)}" title="${escapeHtml(ui.timerEditHint)}">${escapeHtml(clock)}</button>`
          : `<span class="timer-chip-time" data-timer-clock="${escapeHtml(timer.id)}">${escapeHtml(clock)}</span>`
      }
      <span class="timer-chip-controls">
        ${
          timer.status === 'done' && timer.ringing
            ? `<button type="button" class="timer-ctrl-btn is-stop-alarm" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="stopAlarm">${escapeHtml(ui.timerStopAlarm)}</button>`
            : ''
        }
        ${
          timer.status === 'running'
            ? `<button type="button" class="timer-ctrl-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="pause" aria-label="${escapeHtml(ui.timerPause)}" title="${escapeHtml(ui.timerPause)}">${ICONS.pause}</button>`
            : timer.status === 'paused'
              ? `<button type="button" class="timer-ctrl-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="start" aria-label="${escapeHtml(ui.timerResume)}" title="${escapeHtml(ui.timerResume)}">${ICONS.play}</button>`
              : ''
        }
        ${
          isEditable
            ? `<button type="button" class="timer-ctrl-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="sub60" title="${escapeHtml(ui.timerSubMin)}">${escapeHtml(ui.timerSubMin)}</button>`
            : ''
        }
        <button type="button" class="timer-ctrl-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="add60" title="${escapeHtml(ui.timerAddMin)}">${escapeHtml(ui.timerAddMin)}</button>
        <button type="button" class="timer-ctrl-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="reset" aria-label="${escapeHtml(timer.status === 'done' ? ui.timerDismiss : ui.timerReset)}" title="${escapeHtml(timer.status === 'done' ? ui.timerDismiss : ui.timerReset)}">${timer.status === 'done' ? ICONS.close : ICONS.reset}</button>
      </span>
    </div>
  `;
}

function openInlineTimerEdit(triggerEl, id) {
  const timer = getTimer(id);
  if (!timer || !triggerEl || triggerEl.dataset.editing === '1') return;
  const currentMins = Math.max(1, Math.round(timer.remainingMs / 60000));
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '1';
  input.max = '999';
  input.step = '1';
  input.value = String(currentMins);
  input.className = 'timer-edit-input';
  input.setAttribute('aria-label', `${timer.label} (min)`);
  triggerEl.replaceWith(input);
  input.focus();
  input.select();

  let done = false;
  const commit = (apply) => {
    if (done) return;
    done = true;
    if (apply) {
      const val = Number(input.value);
      if (Number.isFinite(val) && val > 0) {
        setTimerSeconds(id, val * 60);
        return;
      }
    }
    refreshTimersUI('state');
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      commit(false);
    }
  });
  input.addEventListener('blur', () => commit(true));
  input.addEventListener('click', (e) => e.stopPropagation());
}

function handleTimerAction(action, id, triggerEl) {
  if (action === 'stopAllAlarms') {
    stopAllAlarms();
    return;
  }
  if (!id) return;
  if (action === 'start') startTimer(id);
  else if (action === 'pause') pauseTimer(id);
  else if (action === 'reset') resetTimer(id);
  else if (action === 'add60') addTimerSeconds(id, 60);
  else if (action === 'sub60') addTimerSeconds(id, -60);
  else if (action === 'stopAlarm') stopTimerAlarm(id);
  else if (action === 'edit') openInlineTimerEdit(triggerEl, id);
}

function bindTimerContainer(container) {
  if (!container || container.dataset.timerBound === '1') return;
  container.dataset.timerBound = '1';
  container.addEventListener('click', (e) => {
    const actionBtn = e.target.closest('[data-timer-action]');
    if (actionBtn) {
      e.stopPropagation();
      handleTimerAction(actionBtn.dataset.timerAction, actionBtn.dataset.timerId, actionBtn);
      return;
    }
    const jumpBtn = e.target.closest('[data-jump-step]');
    if (jumpBtn) {
      const targetEl = document.getElementById(jumpBtn.dataset.jumpStep);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

function renderTimersTray() {
  if (!timersTrayEl) return;
  const active = getActiveTimers();
  if (active.length === 0) {
    timersTrayEl.hidden = true;
    timersTrayEl.innerHTML = '';
    return;
  }

  const ui = t(state.lang);
  const ringing = isAlarmRinging();
  timersTrayEl.hidden = false;
  timersTrayEl.classList.toggle('is-ringing', ringing);
  timersTrayEl.innerHTML = `
    <div class="timers-tray-header ${ringing ? 'is-ringing' : ''}">
      <span class="timers-tray-title">${ringing ? ICONS.bell : ICONS.timer} ${escapeHtml(ui.activeTimers(active.length))}</span>
      ${
        ringing
          ? `<button type="button" class="tray-stop-alarm-btn" data-timer-action="stopAllAlarms">${escapeHtml(ui.timerStopAlarm)}</button>`
          : ''
      }
    </div>
    <div class="timers-tray-list">
      ${active
        .map((timer) => {
          const isDone = timer.status === 'done';
          const isEditable = timer.status === 'running' || timer.status === 'paused';
          const clock = isDone ? ui.timerDone : formatTimerClock(timer.remainingMs);
          return `
            <div class="tray-timer-row ${isDone ? 'is-done' : ''}">
              <div class="tray-timer-info">
                <button type="button" class="tray-timer-label-btn" data-jump-step="${escapeHtml(timer.stepId)}">
                  <span class="tray-timer-label">${escapeHtml(timer.label)}</span>
                </button>
                ${
                  isEditable
                    ? `<button type="button" class="tray-timer-time is-editable" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="edit" data-timer-clock="${escapeHtml(timer.id)}" title="${escapeHtml(ui.timerEditHint)}">${escapeHtml(clock)}</button>`
                    : `<span class="tray-timer-time" data-timer-clock="${escapeHtml(timer.id)}">${escapeHtml(clock)}</span>`
                }
              </div>
              <div class="tray-timer-actions">
                ${
                  isDone && timer.ringing
                    ? `<button type="button" class="tray-btn is-stop-alarm" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="stopAlarm">${escapeHtml(ui.timerStopAlarm)}</button>`
                    : ''
                }
                ${
                  timer.status === 'running'
                    ? `<button type="button" class="tray-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="pause" aria-label="${escapeHtml(ui.timerPause)}" title="${escapeHtml(ui.timerPause)}">${ICONS.pause}</button>`
                    : timer.status === 'paused'
                      ? `<button type="button" class="tray-btn is-primary" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="start" aria-label="${escapeHtml(ui.timerResume)}" title="${escapeHtml(ui.timerResume)}">${ICONS.play}</button>`
                      : ''
                }
                ${
                  isEditable
                    ? `<button type="button" class="tray-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="sub60" title="${escapeHtml(ui.timerSubMin)}">${escapeHtml(ui.timerSubMin)}</button>`
                    : ''
                }
                <button type="button" class="tray-btn" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="add60">${escapeHtml(ui.timerAddMin)}</button>
                <button type="button" class="tray-btn ${isDone ? 'is-primary' : ''}" data-timer-id="${escapeHtml(timer.id)}" data-timer-action="reset" aria-label="${escapeHtml(isDone ? ui.timerDismiss : ui.timerReset)}" title="${escapeHtml(isDone ? ui.timerDismiss : ui.timerReset)}">${isDone ? ICONS.close : ICONS.reset}</button>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
  bindTimerContainer(timersTrayEl);
}

function refreshTimersUI(reason) {
  const ui = t(state.lang);
  if (reason === 'tick') {
    document.querySelectorAll('[data-timer-clock]').forEach((el) => {
      const timer = getTimer(el.dataset.timerClock);
      if (!timer) return;
      el.textContent = timer.status === 'done' ? ui.timerDone : formatTimerClock(timer.remainingMs);
    });
    return;
  }

  // Re-render inline chips whose state changed
  document.querySelectorAll('.step-timers [data-timer-id]').forEach((el) => {
    if (!el.classList.contains('timer-chip')) return;
    const timer = getTimer(el.dataset.timerId);
    if (!timer) return;
    const wrapper = document.createElement('div');
    wrapper.innerHTML = renderTimerChipHtml(timer, ui).trim();
    if (wrapper.firstElementChild) {
      el.replaceWith(wrapper.firstElementChild);
    }
  });

  renderTimersTray();
}

subscribeTimers(refreshTimersUI);

/* ==========================================================================
   Christmas Theme (String Lights + Gentle Falling Snow)
   ========================================================================== */

const BULB_COLORS = ['#ffe082', '#ff4d5a', '#4ade80', '#ffd166', '#60a5fa', '#ff5964'];
let snowRafId = null;
let snowFlakes = [];
let snowCssW = 0;
let snowCssH = 0;

function populateChristmasLights() {
  if (!christmasLightsEl) return;
  const count = Math.max(12, Math.min(36, Math.floor(window.innerWidth / 44)));
  if (christmasLightsEl.childElementCount === count) return;
  const frag = document.createDocumentFragment();
  for (let i = 0; i < count; i += 1) {
    const bulb = document.createElement('span');
    bulb.className = 'light-bulb';
    bulb.style.setProperty('--bulb-color', BULB_COLORS[i % BULB_COLORS.length]);
    bulb.style.setProperty('--bulb-delay', `${((i * 0.37) % 2.4).toFixed(2)}s`);
    frag.appendChild(bulb);
  }
  christmasLightsEl.innerHTML = '';
  christmasLightsEl.appendChild(frag);
}

function resizeSnowCanvas() {
  if (!snowCanvasEl) return;
  const w = Math.max(1, Math.round(snowCanvasEl.clientWidth || window.innerWidth));
  const h = Math.max(1, Math.round(snowCanvasEl.clientHeight || window.innerHeight));
  if (w === snowCssW && h === snowCssH) return;
  const prevH = snowCssH;
  snowCssW = w;
  snowCssH = h;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  snowCanvasEl.width = Math.floor(w * dpr);
  snowCanvasEl.height = Math.floor(h * dpr);
  const ctx = snowCanvasEl.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (prevH > 0 && snowFlakes.length > 0 && h > prevH) {
    const ratio = h / prevH;
    for (const f of snowFlakes) {
      f.y *= ratio;
    }
  }
}

function initSnowFlakes() {
  const w = snowCssW || window.innerWidth;
  const h = snowCssH || window.innerHeight;
  const count = Math.max(36, Math.min(75, Math.floor(w / 22)));
  snowFlakes = Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    r: 1.6 + Math.random() * 3.1,
    speedY: 0.45 + Math.random() * 0.95,
    drift: (Math.random() - 0.5) * 0.35,
    phase: Math.random() * Math.PI * 2,
    alpha: 0.45 + Math.random() * 0.45,
  }));
}

function drawSnowFrame() {
  if (state.theme !== 'christmas' || document.hidden || !snowCanvasEl) {
    snowRafId = null;
    return;
  }
  resizeSnowCanvas();
  const ctx = snowCanvasEl.getContext('2d');
  if (!ctx) return;

  const w = snowCssW || window.innerWidth;
  const h = snowCssH || window.innerHeight;
  ctx.clearRect(0, 0, w, h);

  for (const f of snowFlakes) {
    f.phase += 0.012;
    f.y += f.speedY;
    f.x += f.drift + Math.sin(f.phase) * 0.32;

    if (f.y > h + f.r) {
      f.y = -f.r * 2;
      f.x = Math.random() * w;
    } else if (f.x < -10) {
      f.x = w + 10;
    } else if (f.x > w + 10) {
      f.x = -10;
    }

    ctx.beginPath();
    ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, f.alpha + 0.12)})`;
    ctx.shadowColor = 'rgba(255, 255, 255, 0.75)';
    ctx.shadowBlur = 5;
    ctx.fill();
  }

  snowRafId = window.requestAnimationFrame(drawSnowFrame);
}

function stopSnow() {
  if (snowRafId) {
    window.cancelAnimationFrame(snowRafId);
    snowRafId = null;
  }
  if (snowCanvasEl) {
    const ctx = snowCanvasEl.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, snowCanvasEl.width, snowCanvasEl.height);
  }
}

function startSnow() {
  if (!snowCanvasEl) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    stopSnow();
    return;
  }
  resizeSnowCanvas();
  if (snowFlakes.length === 0) initSnowFlakes();
  if (!snowRafId) {
    snowRafId = window.requestAnimationFrame(drawSnowFrame);
  }
}

function applyTheme(theme) {
  state.theme = theme === 'christmas' ? 'christmas' : 'default';
  const isChristmas = state.theme === 'christmas';
  if (isChristmas) {
    document.documentElement.setAttribute('data-theme', 'christmas');
    populateChristmasLights();
    startSnow();
  } else {
    document.documentElement.removeAttribute('data-theme');
    stopSnow();
  }

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.setAttribute('content', isChristmas ? '#0C3522' : '#4A2C18');
  }

  const btn = document.getElementById('christmas-theme-btn');
  if (btn) {
    btn.classList.toggle('is-active', isChristmas);
    btn.setAttribute('aria-pressed', String(isChristmas));
    const iconSpan = btn.querySelector('span');
    if (iconSpan) iconSpan.textContent = isChristmas ? '❄️' : '🎄';
  }
}

function toggleChristmasTheme() {
  const next = state.theme === 'christmas' ? 'default' : 'christmas';
  try {
    localStorage.setItem('bucatar:theme', next);
  } catch {
    // Ignore storage errors
  }
  applyTheme(next);
}

window.addEventListener('resize', () => {
  if (state.theme === 'christmas') {
    populateChristmasLights();
    resizeSnowCanvas();
  }
});

document.addEventListener('visibilitychange', () => {
  if (state.theme === 'christmas') {
    if (document.hidden) stopSnow();
    else startSnow();
  }
});

/* ==========================================================================
   Router & Init
   ========================================================================== */

function navigate(path) {
  if (window.location.pathname + window.location.search !== path) {
    history.pushState(null, '', path);
  }
  route();
}

function route() {
  const hash = window.location.hash;
  if (hash) {
    const hashMatch = hash.match(/^#\/recipe\/([^/?#]+)/);
    if (hashMatch) {
      history.replaceState(
        null,
        '',
        `/recipe/${encodeURIComponent(decodeURIComponent(hashMatch[1]))}`
      );
    } else if (hash === '#/' || hash === '#') {
      history.replaceState(null, '', '/');
    }
  }

  const match = window.location.pathname.match(/^\/recipe\/([^/?#]+)\/?$/);
  if (match) {
    renderRecipe(decodeURIComponent(match[1]));
  } else {
    renderHome();
  }
}

document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
    return;
  }
  const link = e.target.closest('a[href]');
  if (!link || link.hasAttribute('download')) return;
  const target = link.getAttribute('target');
  if (target && target !== '_self') return;
  if (link.origin !== window.location.origin) return;

  if (link.pathname === '/' || /^\/recipe\/[^/?#]+\/?$/.test(link.pathname)) {
    e.preventDefault();
    navigate(link.pathname);
  }
});

applyTheme(state.theme);
updateChrome();
window.addEventListener('popstate', route);
window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Service worker registration is optional
    });
  });
}
