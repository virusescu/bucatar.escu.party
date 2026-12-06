/**
 * Formatting helpers for recipe quantities, durations, and safe HTML rendering.
 */

const FRACTIONS = [
  { value: 1 / 8, glyph: '⅛' },
  { value: 1 / 4, glyph: '¼' },
  { value: 1 / 3, glyph: '⅓' },
  { value: 3 / 8, glyph: '⅜' },
  { value: 1 / 2, glyph: '½' },
  { value: 5 / 8, glyph: '⅝' },
  { value: 2 / 3, glyph: '⅔' },
  { value: 3 / 4, glyph: '¾' },
  { value: 7 / 8, glyph: '⅞' },
];

/**
 * Format a single positive number nicely for kitchen display.
 * Uses culinary fractions for small values (< 10) and clean decimals otherwise.
 */
export function formatNumber(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '';
  if (n === 0) return '0';

  const roundedInt = Math.round(n);
  if (Math.abs(n - roundedInt) < 0.015) {
    return String(roundedInt);
  }

  if (n < 10) {
    const whole = Math.floor(n);
    const frac = n - whole;
    for (const f of FRACTIONS) {
      if (Math.abs(frac - f.value) < 0.035) {
        return whole > 0 ? `${whole}${f.glyph}` : f.glyph;
      }
    }
  }

  const fixed = n >= 20 ? Math.round(n) : Math.round(n * 10) / 10;
  return String(fixed).replace(/\.0$/, '');
}

/**
 * Format an ingredient amount (number, [min, max] tuple, or null) with a scale factor.
 */
export function formatAmount(amount, scale = 1) {
  if (amount === null || amount === undefined) return '';
  if (Array.isArray(amount) && amount.length === 2) {
    const a = formatNumber(amount[0] * scale);
    const b = formatNumber(amount[1] * scale);
    return a === b ? a : `${a}–${b}`;
  }
  if (typeof amount === 'number') {
    return formatNumber(amount * scale);
  }
  return String(amount);
}

/**
 * Format minutes into a concise kitchen duration (e.g. "20 min", "1 hr 15 min").
 */
export function formatDuration(minutes, labels = { hrShort: 'hr', minShort: 'min' }) {
  if (!minutes || minutes <= 0) return '-';
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins} ${labels.minShort}`;
  if (mins === 0) return `${hrs} ${labels.hrShort}`;
  return `${hrs} ${labels.hrShort} ${mins} ${labels.minShort}`;
}

/**
 * Escape text for safe insertion into HTML templates.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
