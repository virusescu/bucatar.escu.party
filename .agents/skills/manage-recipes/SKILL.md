---
name: manage-recipes
description: >-
  Add, edit, update, or remove recipes in the bucatar.escu.party static recipe site.
  Use whenever the user pastes recipe notes, a link, or a photo to add a new recipe,
  or asks to modify ingredients, steps, categories, images, or notes for an existing recipe.
---

# Manage Recipes (`bucatar.escu.party`)

This repository is a zero-build static recipe website deployed directly to Cloudflare Workers Static Assets (`wrangler.jsonc` serves `.`). Recipes live as individual JSON files under `recipes/<slug>.json`, indexed by `recipes/index.json`, with optional photos in `images/<slug>.webp`.

## Strict Writing & Unit Rules

1. **NEVER use the em dash character (U+2014)** anywhere in recipe text, subtitles, steps, tips, notes, or code. Use standard punctuation instead: `-`, `:`, `;`, `,`, or parentheses `()`.
2. **Use metric units only**: prefer `g`, `kg`, `ml`, and `l`. Avoid imperial units like `cups`, `oz`, `fl oz`, or `lb` (convert them to grams or milliliters when importing a recipe). Standard spoons (`linguri`, `lingurițe`, `tbsp`, `tsp`) and piece counts are fine when natural.
3. **Categories & EN/RO translations**:
   - The UI has an EN/RO language toggle powered by `CATEGORIES` in `js/i18n.js`.
   - Always set `"category"` in recipe JSON to a canonical English key from `CATEGORIES` in `js/i18n.js` (e.g. `Breakfast`, `Mains`, `Soups`, `Salads`, `Sides`, `Desserts`, `Bakery`, `Appetizers`, `Sauces`, `Drinks`).
   - If a new recipe requires a category that does not exist yet in `js/i18n.js`, add its `{ en: "...", ro: "..." }` entry to `CATEGORIES` in `js/i18n.js` (and bump `CACHE_NAME` in `sw.js`).
4. **Nutritional values per 100g & edible serving weight**:
   - Always calculate and include `"nutritionPer100g"` (`calories`, `protein`, `carbs`, `fat`, `defaultPortionGrams`, `servingGrams`, optional `servingLabel`, optional `note`) based strictly on the **finished edible weight** of the dish:
     - Exclude inedible parts (shells, bones, pits, peels, unused frying oil) and account for realistic moisture loss or sauce reduction during cooking/baking.
     - Set `"servingGrams"` to the estimated edible weight of 1 serving (total finished edible weight divided by `servings`, or 1 slice/piece for baked goods with `"servingLabel"`, e.g. `"1 felie"`). This powers the quick **1 serving (`X g`)** preset button in the nutrition panel.
     - Whenever inedible parts are excluded (e.g. mussels in shell, bone-in meat/ribs, whole fish), explicitly explain in `"note"` that values are per 100g edible portion and state what 1 serving (`servingGrams`) represents (e.g. half the pan without shells).
5. **Interactive step timers**:
   - Consider adding `"timers"` to steps that involve explicit waiting, resting, proofing, kneading, simmering, searing, baking, or cooling durations.
   - Each timer entry is `{ "label": "Short descriptive label", "minutes": 15 }` (or `"seconds": 30`, or both). A single step can have multiple timers (users can run multiple timers in parallel). Keep labels short and in the same language as the recipe, and only add timers where they genuinely help while cooking (don't clutter trivial steps).

## Workflows

### 1. Adding a New Recipe

1. **Read `recipes/index.json` and `js/i18n.js`** to see existing slugs and available translated category keys.
2. **Choose a clean slug**: lowercase ASCII kebab-case (strip diacritics, e.g. `ciorba-de-burta`, `cozonac-de-casa`). Ensure it does not collide with an existing slug.
3. **Preserve the recipe's language**: keep the recipe title, ingredients, steps, and notes in whatever language the user wrote them (Romanian, English, etc.). Keep JSON keys and `"category"` keys in English.
4. **Structure ingredient quantities for the servings scaler**:
   - Use metric units (`g`, `kg`, `ml`, `l`) and avoid cups/oz.
   - Use a numeric `amount` (`200`, `0.5`, `1.5`) whenever scalable.
   - Use a 2-element array `[min, max]` for ranges (e.g. `[2, 3]`).
   - Use `null` for non-scalable items ("to taste", "a pinch", "for frying").
   - Put preparation details ("finely chopped", "room temperature") in `note`, not `name`, so lists stay scannable.
   - Set `"optional": true` on optional ingredients.
5. **Estimate `nutritionPer100g` & `servingGrams`**: compute calories (kcal), protein (g), carbs (g), and fat (g) per 100g of finished **edible** dish (excluding bones, shells, or other inedible parts, and accounting for cooking moisture loss). Always set `servingGrams` (and optional `servingLabel`), `defaultPortionGrams`, and clarify edible-portion assumptions in `note` whenever relevant.
6. **Handle recipe photo (if provided)**:
   - Save to `images/<slug>.webp` (resize to max width ~1200px, quality ~82 using `ffmpeg`, `magick`, or Python `PIL`; otherwise copy as `images/<slug>.jpg` or `.png`).
   - Set `"image": "images/<slug>.webp"` in both `recipes/<slug>.json` and `recipes/index.json`. If no photo is provided, set `"image": null`.
7. **Write `recipes/<slug>.json`** following the schema below.
8. **Update `recipes/index.json`**:
   - Insert the new summary entry at the top of `recipes` (newest first).
   - Update top-level `"updatedAt"` to today's `YYYY-MM-DD` date.
9. **Validate JSON & check for em dashes**: parse modified JSON files and verify no em dash (U+2014) slipped in.
10. **Review before git**: show a concise summary of the created/modified files and **wait for user approval** before running `git add`, `git commit`, and `git push`.

### 2. Editing an Existing Recipe

1. Read `recipes/<slug>.json` (and `recipes/index.json` if you don't know the slug).
2. Apply the requested edits (quantities, steps, tips, photo, category, author, rating, nutrition, notes, etc.).
3. If any summary field changed (`title`, `subtitle`, `category`, `author`, `rating`, `tags`, `prepMinutes`, `cookMinutes`, `servings`, `servingsUnit`, `image`), update the matching entry in `recipes/index.json` and bump `"updatedAt"`.
4. Validate modified JSON files (and check for em dashes).
5. Show a concise summary of changes and **wait for user approval** before committing and pushing.

### 3. Removing a Recipe

1. Delete `recipes/<slug>.json` and its `images/<slug>.*` file (if any).
2. Remove the entry from `recipes/index.json` and bump `"updatedAt"`.
3. Validate `recipes/index.json`, summarize, and wait for user approval before committing and pushing.

---

## JSON Schemas

### `recipes/<slug>.json`

```json
{
  "slug": "example-slug",
  "title": "Recipe Title",
  "subtitle": "Short one-line description shown on the card and hero.",
  "category": "Mains",
  "author": "Name of original cook / friend (or null)",
  "rating": 4.5,
  "tags": ["quick", "pasta"],
  "prepMinutes": 10,
  "cookMinutes": 20,
  "servings": 4,
  "servingsUnit": "servings",
  "image": "images/example-slug.webp",
  "addedAt": "2026-12-06",
  "source": null,
  "nutritionPer100g": {
    "calories": 240,
    "protein": 11.5,
    "carbs": 28.0,
    "fat": 9.2,
    "defaultPortionGrams": 150,
    "servingGrams": 250,
    "servingLabel": "1 serving",
    "note": "Estimated per 100g finished edible dish."
  },
  "ingredientGroups": [
    {
      "title": "Optional Group Heading (empty string if single group)",
      "items": [
        { "amount": 250, "unit": "g", "name": "flour" },
        { "amount": [2, 3], "unit": "cloves", "name": "garlic", "note": "minced" },
        { "amount": null, "unit": "", "name": "Salt", "note": "to taste", "optional": false }
      ]
    }
  ],
  "stepGroups": [
    {
      "title": "",
      "steps": [
        {
          "text": "Clear, actionable step text.",
          "tip": "Optional chef tip shown in a callout under the step.",
          "timers": [
            { "label": "Simmer sauce", "minutes": 15 }
          ]
        }
      ]
    }
  ],
  "notes": [
    "Optional kitchen notes or storage tips."
  ]
}
```

### `recipes/index.json` Entry

```json
{
  "slug": "example-slug",
  "title": "Recipe Title",
  "subtitle": "Short one-line description shown on the card and hero.",
  "category": "Mains",
  "author": "Name of original cook / friend (or null)",
  "rating": 4.5,
  "tags": ["quick", "pasta"],
  "prepMinutes": 10,
  "cookMinutes": 20,
  "servings": 4,
  "servingsUnit": "servings",
  "image": "images/example-slug.webp",
  "addedAt": "2026-12-06"
}
```
