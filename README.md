# The Kyburz Table

Public cookbook: <https://recipes.kyburz.dev>. This repository owns the edition settings, recipes, and recipe photos. Shared application code lives in [`ni3do/cookbook-engine`](https://github.com/ni3do/cookbook-engine). Jarvis infrastructure lives in `ni3do/k-lab`.

## Add a recipe

1. Add `src/content/recipes/<slug>.md` and its photo under `public/images/recipes/`. Use a lowercase hyphenated slug and credit your source. Use `title`, `image`, `author`, `prep_time`, `cook_time`, and `servings` in the frontmatter. Use metric quantities in backticks under `## Ingredients` and a numbered list under `## Steps`.
2. Open a PR against `main`. The **Jarvis release** check builds the edition and validates all recipe frontmatter against the shared engine’s `src/content/config.ts` schema. Check the CI result before merging.
3. After merge, watch **Jarvis release** publish and verify `/recipes/<slug>` on the public site. No Jarvis access is needed.

Kyburz is the canary: it tests new shared-engine `main` commits before the other editions build them. Hosted CI checks for shared-engine updates on a staggered schedule. `/cookbook-release.json` identifies the served engine and content revisions. Browser submissions are enabled.
