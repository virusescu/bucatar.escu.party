import { escapeHtml, formatAmount, formatDuration } from './format.js';

const appEl = document.getElementById('app');
const headerActionsEl = document.getElementById('header-actions');

const state = {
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
  back: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>`,
  sun: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  reset: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
  check: `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`,
  star: `<svg class="icon star-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z"/></svg>`,
  starHalf: `<svg class="icon star-icon" viewBox="0 0 24 24" aria-hidden="true"><defs><linearGradient id="halfStarGrad"><stop offset="50%" stop-color="currentColor"/><stop offset="50%" stop-color="transparent"/></linearGradient></defs><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z" fill="url(#halfStarGrad)" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`,
  starOutline: `<svg class="icon star-icon is-empty" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.5l2.93 5.94 6.56.95-4.75 4.63 1.12 6.53L12 17.46 6.14 20.55l1.12-6.53-4.75-4.63 6.56-.95L12 2.5z"/></svg>`,
  pot: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 28h36v16a10 10 0 0 1-10 10H24a10 10 0 0 1-10-10V28Z"/><path d="M8 28h48"/><path d="M24 20c0-4 2.5-5 2.5-9M32 18c0-4 2.5-5 2.5-9M40 20c0-4 2.5-5 2.5-9"/></svg>`,
};

function renderRatingStars(rating) {
  if (typeof rating !== 'number' || !Number.isFinite(rating) || rating <= 0) return '';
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
  const label = Number.isInteger(rating) ? `${rating}/5` : `${rating.toFixed(1)}/5`;
  return `<span class="rating-stars" aria-label="Rated ${escapeHtml(label)} out of 5" title="Rated ${escapeHtml(label)}">${stars}<span class="rating-value">${escapeHtml(Number.isInteger(rating) ? String(rating) : rating.toFixed(1))}</span></span>`;
}

/* ==========================================================================
   Persistence (localStorage per recipe)
   ========================================================================== */

function storageKey(slug) {
  return `bucatar:progress:${slug}`;
}

function loadProgress(slug, defaultServings) {
  try {
    const raw = localStorage.getItem(storageKey(slug));
    if (!raw) {
      return { ingredients: [], steps: [], servings: defaultServings };
    }
    const parsed = JSON.parse(raw);
    return {
      ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      servings:
        typeof parsed.servings === 'number' && parsed.servings > 0
          ? parsed.servings
          : defaultServings,
    };
  } catch {
    return { ingredients: [], steps: [], servings: defaultServings };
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
  const btn = document.getElementById('wake-lock-btn');
  if (!btn) return;
  const active = Boolean(state.wakeLock);
  btn.classList.toggle('is-active', active);
  btn.setAttribute('aria-pressed', String(active));
  const label = btn.querySelector('.wake-label');
  if (label) {
    label.textContent = active ? 'Screen awake' : 'Keep screen awake';
  }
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
  const res = await fetch('recipes/index.json');
  if (!res.ok) throw new Error(`Failed to load recipe index (${res.status})`);
  state.index = await res.json();
  return state.index;
}

async function fetchRecipe(slug) {
  if (state.recipeCache.has(slug)) return state.recipeCache.get(slug);
  const res = await fetch(`recipes/${encodeURIComponent(slug)}.json`);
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
    { name: 'All', count: recipes.length },
    ...Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count })),
  ];
}

function filterRecipes(recipes) {
  const q = state.searchQuery.trim().toLowerCase();
  return recipes.filter((r) => {
    const matchesCategory =
      state.activeCategory === 'All' || (r.category || 'Uncategorized') === state.activeCategory;
    if (!matchesCategory) return false;
    if (!q) return true;
    const haystack = [
      r.title,
      r.subtitle,
      r.category,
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
  const totalMinutes = (r.prepMinutes || 0) + (r.cookMinutes || 0);
  const mediaHtml = r.image
    ? `<img src="${escapeHtml(r.image)}" alt="${escapeHtml(r.title)}" loading="lazy" />`
    : `<div class="card-placeholder" aria-hidden="true">${ICONS.pot}</div>`;
  const ratingBadge =
    typeof r.rating === 'number' && r.rating > 0
      ? `<span class="card-rating" aria-label="Rated ${escapeHtml(r.rating)} out of 5">${ICONS.star} ${escapeHtml(Number.isInteger(r.rating) ? String(r.rating) : r.rating.toFixed(1))}</span>`
      : '';

  return `
    <a class="recipe-card" href="#/recipe/${encodeURIComponent(r.slug)}">
      <div class="card-media">
        ${mediaHtml}
        <span class="card-category">${escapeHtml(r.category || 'Recipe')}</span>
        ${ratingBadge}
      </div>
      <div class="card-body">
        <h2 class="card-title">${escapeHtml(r.title)}</h2>
        ${r.author ? `<p class="card-author">by ${escapeHtml(r.author)}</p>` : ''}
        ${r.subtitle ? `<p class="card-subtitle">${escapeHtml(r.subtitle)}</p>` : ''}
        <div class="card-meta">
          <span class="meta-item">${ICONS.clock} ${escapeHtml(formatDuration(totalMinutes))}</span>
          ${r.servings ? `<span class="meta-item">${ICONS.users} ${escapeHtml(r.servings)} ${escapeHtml(r.servingsUnit || 'servings')}</span>` : ''}
        </div>
      </div>
    </a>
  `;
}

function renderHomeGrid(recipes) {
  const gridEl = document.getElementById('recipe-grid');
  if (!gridEl) return;
  const filtered = filterRecipes(recipes);
  if (filtered.length === 0) {
    gridEl.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <h2>No matching recipes</h2>
        <p>Try a different search term or switch back to All categories.</p>
      </div>
    `;
    return;
  }
  gridEl.innerHTML = filtered.map(renderRecipeCard).join('');
}

async function renderHome() {
  document.title = 'bucatar.escu.party — Personal Recipes';
  headerActionsEl.innerHTML = '';

  try {
    const data = await fetchIndex();
    const recipes = Array.isArray(data.recipes) ? data.recipes : [];
    const categories = getCategories(recipes);

    if (!categories.some((c) => c.name === state.activeCategory)) {
      state.activeCategory = 'All';
    }

    appEl.innerHTML = `
      <section class="home-hero">
        <div>
          <h1 class="home-title">What are we cooking?</h1>
          <p class="home-subtitle">${recipes.length} ${recipes.length === 1 ? 'recipe' : 'recipes'} ready in your kitchen.</p>
        </div>
        <div class="search-bar">
          ${ICONS.search}
          <label for="recipe-search" class="sr-only">Search recipes</label>
          <input
            id="recipe-search"
            class="search-input"
            type="search"
            placeholder="Search by dish, category, or tag..."
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
          />
          <button
            id="search-clear"
            class="search-clear"
            type="button"
            aria-label="Clear search"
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
              aria-selected="${c.name === state.activeCategory}"
              class="cat-pill ${c.name === state.activeCategory ? 'is-active' : ''}"
              data-category="${escapeHtml(c.name)}"
            >
              <span>${escapeHtml(c.name)}</span>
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
        <h2>Couldn't load recipes</h2>
        <p>${escapeHtml(err.message)}</p>
      </div>
    `;
  }
}

/* ==========================================================================
   Recipe Detail View
   ========================================================================== */

async function renderRecipe(slug) {
  appEl.innerHTML = `
    <div class="loading-state">
      <div class="spinner" aria-hidden="true"></div>
      <p>Opening recipe...</p>
    </div>
  `;

  try {
    const recipe = await fetchRecipe(slug);
    document.title = `${recipe.title} — bucatar.escu.party`;

    const baseServings = recipe.servings || 1;
    const servingsUnit = recipe.servingsUnit || 'servings';
    const progress = loadProgress(slug, baseServings);

    headerActionsEl.innerHTML = wakeLockSupported
      ? `
        <button id="wake-lock-btn" type="button" class="btn btn-wake ${state.wakeLock ? 'is-active' : ''}" aria-pressed="${Boolean(state.wakeLock)}">
          ${ICONS.sun}
          <span class="wake-label">${state.wakeLock ? 'Screen awake' : 'Keep screen awake'}</span>
        </button>
      `
      : '';

    const wakeBtn = document.getElementById('wake-lock-btn');
    if (wakeBtn) {
      wakeBtn.addEventListener('click', toggleWakeLock);
    }

    const totalMinutes = (recipe.prepMinutes || 0) + (recipe.cookMinutes || 0);
    const ingredientGroups = Array.isArray(recipe.ingredientGroups) ? recipe.ingredientGroups : [];
    const stepGroups = Array.isArray(recipe.stepGroups) ? recipe.stepGroups : [];

    const totalCheckables =
      ingredientGroups.reduce((sum, g) => sum + (g.items?.length || 0), 0) +
      stepGroups.reduce((sum, g) => sum + (g.steps?.length || 0), 0);

    function renderInteractiveContent() {
      const scale = progress.servings / baseServings;
      const isScaled = Math.abs(scale - 1) > 0.001;
      const checkedCount = progress.ingredients.length + progress.steps.length;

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
              const optBlock = item.optional ? `<span class="optional-badge">optional</span>` : '';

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
              const text = typeof step === 'string' ? step : step.text;
              const tip = typeof step === 'object' && step.tip ? step.tip : null;

              return `
                <li class="step-item ${checked ? 'is-checked' : ''}">
                  <button type="button" class="step-btn" data-step-id="${id}" aria-pressed="${checked}">
                    <span class="step-num" aria-hidden="true">${checked ? ICONS.check : stepCounter}</span>
                    <span class="step-body">
                      <p class="step-text">${escapeHtml(text)}</p>
                      ${tip ? `<div class="step-tip"><strong>Tip:</strong> ${escapeHtml(tip)}</div>` : ''}
                    </span>
                  </button>
                </li>
              `;
            })
            .join('');
          return `${heading}<ol class="step-list">${steps}</ol>`;
        })
        .join('');

      const toolbarEl = document.getElementById('kitchen-toolbar');
      if (toolbarEl) {
        toolbarEl.innerHTML = `
          <div class="scaler">
            <span class="scaler-label">Yield:</span>
            <div class="scaler-controls">
              <button type="button" class="scaler-btn" id="scale-down" aria-label="Decrease servings" ${progress.servings <= 1 ? 'disabled' : ''}>&minus;</button>
              <span class="scaler-value">${escapeHtml(progress.servings)} ${escapeHtml(servingsUnit)}</span>
              <button type="button" class="scaler-btn" id="scale-up" aria-label="Increase servings">+</button>
            </div>
            ${isScaled ? `<span class="scaler-badge">${escapeHtml(formatAmount(scale, 1))}&times;</span><button type="button" class="btn btn-ghost" id="scale-reset">Reset yield</button>` : ''}
          </div>
          <div class="toolbar-right">
            <span class="progress-pill">${checkedCount} / ${totalCheckables} done</span>
            <button type="button" class="btn" id="reset-checks" ${checkedCount === 0 ? 'disabled' : ''}>
              ${ICONS.reset} Reset checks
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
      }
    }

    const notesHtml =
      Array.isArray(recipe.notes) && recipe.notes.length > 0
        ? `
          <section class="notes-panel">
            <h2>Kitchen Notes</h2>
            <ul class="notes-list">
              ${recipe.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}
            </ul>
          </section>
        `
        : '';

    const sourceHtml = recipe.source
      ? `<p class="source-line">Source: ${
          /^https?:\/\//i.test(recipe.source)
            ? `<a href="${escapeHtml(recipe.source)}" target="_blank" rel="noopener noreferrer">${escapeHtml(recipe.source)}</a>`
            : escapeHtml(recipe.source)
        }</p>`
      : '';

    appEl.innerHTML = `
      <nav class="recipe-nav" aria-label="Breadcrumb">
        <a href="#/" class="btn">${ICONS.back} All recipes</a>
      </nav>

      <header class="recipe-hero ${recipe.image ? 'has-image' : ''}">
        <div>
          <span class="recipe-badge">${escapeHtml(recipe.category || 'Recipe')}</span>
          <h1 class="recipe-title">${escapeHtml(recipe.title)}</h1>
          ${
            recipe.author || (typeof recipe.rating === 'number' && recipe.rating > 0)
              ? `<div class="recipe-byline">
                  ${recipe.author ? `<span class="byline-author">Shared by <strong>${escapeHtml(recipe.author)}</strong></span>` : ''}
                  ${renderRatingStars(recipe.rating)}
                </div>`
              : ''
          }
          ${recipe.subtitle ? `<p class="recipe-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ''}
          <div class="recipe-stats">
            <div class="stat-chip">
              <span class="stat-label">Prep</span>
              <span class="stat-value">${escapeHtml(formatDuration(recipe.prepMinutes))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">Cook</span>
              <span class="stat-value">${escapeHtml(formatDuration(recipe.cookMinutes))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">Total</span>
              <span class="stat-value">${escapeHtml(formatDuration(totalMinutes))}</span>
            </div>
            <div class="stat-chip">
              <span class="stat-label">Base Yield</span>
              <span class="stat-value">${escapeHtml(baseServings)} ${escapeHtml(servingsUnit)}</span>
            </div>
          </div>
          ${
            Array.isArray(recipe.tags) && recipe.tags.length > 0
              ? `<div class="recipe-tags">${recipe.tags.map((t) => `<span class="tag">#${escapeHtml(t)}</span>`).join('')}</div>`
              : ''
          }
        </div>
        ${
          recipe.image
            ? `<div class="recipe-hero-image"><img src="${escapeHtml(recipe.image)}" alt="${escapeHtml(recipe.title)}" /></div>`
            : ''
        }
      </header>

      <div id="kitchen-toolbar" class="kitchen-toolbar"></div>

      <div class="recipe-columns">
        <section class="panel ingredients-panel" aria-label="Ingredients">
          <h2 class="panel-heading">Ingredients</h2>
          <div id="ingredients-content"></div>
        </section>
        <section class="panel steps-panel" aria-label="Instructions">
          <h2 class="panel-heading">Instructions</h2>
          <div id="steps-content"></div>
        </section>
      </div>

      ${notesHtml}
      ${sourceHtml}
    `;

    renderInteractiveContent();
    window.scrollTo({ top: 0, behavior: 'instant' });
  } catch (err) {
    appEl.innerHTML = `
      <div class="empty-state">
        <h2>Recipe not found</h2>
        <p>${escapeHtml(err.message)}</p>
        <p><a href="#/" class="btn btn-primary" style="margin-top: 12px;">Back to all recipes</a></p>
      </div>
    `;
  }
}

/* ==========================================================================
   Router & Init
   ========================================================================== */

function route() {
  const hash = window.location.hash || '#/';
  const match = hash.match(/^#\/recipe\/([^/?#]+)/);
  if (match) {
    renderRecipe(decodeURIComponent(match[1]));
  } else {
    renderHome();
  }
}

window.addEventListener('hashchange', route);
route();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // Service worker registration is optional
    });
  });
}
