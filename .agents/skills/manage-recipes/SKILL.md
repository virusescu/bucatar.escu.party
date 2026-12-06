---
name: manage-recipes
description: >-
  Add, edit, update, or remove recipes in the bucatar.escu.party static recipe site.
  Use whenever the user pastes recipe notes, a link, or a photo to add a new recipe,
  or asks to modify ingredients, steps, categories, images, or notes for an existing recipe.
---

# Manage Recipes (`bucatar.escu.party`)

This repository is a zero-build static recipe website deployed directly to Cloudflare Workers Static Assets (`wrangler.jsonc` serves `.`). Recipes live as individual JSON files under `recipes/<slug>.json`, indexed by `recipes/index.json`, with optional photos in `images/<slug>.webp`.

## Workflows

### 1. Adding a New Recipe

1. **Read `recipes/index.json`** first to see existing slugs and category names (reuse existing category names when appropriate so tabs stay tidy).
2. **Choose a clean slug**: lowercase ASCII kebab-case (strip diacritics, e.g. `ciorba-de-burta`, `garlic-butter-pasta`). Ensure it does not collide with an existing slug.
3. **Preserve the recipe's language**: keep the recipe title, ingredients, steps, and notes in whatever language the user wrote them (Romanian, English, etc.). Keep JSON keys in English.
4. **Structure ingredient quantities for the servings scaler**:
   - Use a numeric `amount` (`200`, `0.5`, `1.5`) whenever scalable.
   - Use a 2-element array `[min, max]` for ranges (e.g. `[2, 3]`).
   - Use `null` for non-scalable items ("to taste", "a pinch", "for frying").
   - Put preparation details ("finely chopped", "room temperature") in `note`, not `name`, so lists stay scannable.
   - Set `"optional": true` on optional ingredients.
5. **Handle recipe photo (if provided)**:
   - Save to `images/<slug>.webp` (resize to max width ~1200px, quality ~82 using `magick`, `ffmpeg`, or Python `PIL` if available; otherwise copy as `images/<slug>.jpg` or `.png`).
   - Set `"image": "images/<slug>.webp"` in both `recipes/<slug>.json` and `recipes/index.json`. If no photo is provided, set `"image": null`.
6. **Write `recipes/<slug>.json`** following the schema below.
7. **Update `recipes/index.json`**:
   - Insert the new summary entry at the top of `recipes` (newest first).
   - Update top-level `"updatedAt"` to today's `YYYY-MM-DD` date.
8. **Validate JSON**: parse both `recipes/<slug>.json` and `recipes/index.json` (e.g. with PowerShell `Get-Content ... | ConvertFrom-Json` or `python -m json.tool`) to guarantee valid JSON.
9. **Review before git**: show a concise summary of the created/modified files and **wait for user approval** before running `git add`, `git commit`, and `git push`.

### 2. Editing an Existing Recipe

1. Read `recipes/<slug>.json` (and `recipes/index.json` if you don't know the slug).
2. Apply the requested edits (quantities, steps, tips, photo, category, etc.).
3. If any summary field changed (`title`, `subtitle`, `category`, `author`, `rating`, `tags`, `prepMinutes`, `cookMinutes`, `servings`, `servingsUnit`, `image`), update the matching entry in `recipes/index.json` and bump `"updatedAt"`.
4. Validate modified JSON files.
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
  "rating": 5,
  "tags": ["quick", "pasta"],
  "prepMinutes": 10,
  "cookMinutes": 20,
  "servings": 4,
  "servingsUnit": "servings",
  "image": "images/example-slug.webp",
  "addedAt": "2026-12-06",
  "source": null,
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
          "tip": "Optional chef tip shown in a callout under the step."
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
  "rating": 5,
  "tags": ["quick", "pasta"],
  "prepMinutes": 10,
  "cookMinutes": 20,
  "servings": 4,
  "servingsUnit": "servings",
  "image": "images/example-slug.webp",
  "addedAt": "2026-12-06"
}
```
