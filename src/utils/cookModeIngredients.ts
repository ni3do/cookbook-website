import { normalizeIngredientName, parseIngredient } from './ingredientParser';

export interface IngredientSection {
  heading: string;
  items: string[];
}

export interface IndexedIngredient {
  raw: string;
  sectionIndex: number;
  itemIndex: number;
  heading: string;
  /** Normalized core name, e.g. "dry white wine" */
  name: string;
  /** Last significant token, e.g. "wine" */
  head: string;
}

const GENERIC_HEADINGS = new Set([
  'ingredients',
  'ingredient',
  'sauce',
  'optional',
  'optional finish',
  'to serve',
  'garnish',
  'filling',
  'method',
  'steps',
]);

const GENERIC_HEADS = new Set([
  'oil',
  'salt',
  'water',
  'sauce',
  'pepper',
  'sugar',
  'egg',
  'milk',
  'stock',
  'wine',
  'butter',
  'flour',
  'rice',
  'pasta',
  'onion',
  'garlic',
  'beef',
  'chicken',
  'leaf',
  'seed',
  'paste',
  'juice',
  'cream',
  'cheese',
  'mix',
  'mixture',
  'taste',
  'pinch',
  'handful',
  'cup',
  'clove',
  'sprig',
]);

/**
 * Pull a comparable ingredient name from a raw markdown bullet.
 * Backtick amounts are discarded so unicode quantities don't confuse the parser.
 */
export function coreIngredientName(raw: string): string {
  const withoutAmounts = raw
    .replace(/`[^`]+`/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(
      /\b(to taste|as needed|for serving|plus more for serving|optional)\b/gi,
      ' '
    )
    .replace(/^[\s\d¼½¾⅓⅔⅛⅜⅝⅞./-]+/, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const parsed = parseIngredient(withoutAmounts || raw.replace(/`/g, ''));
  return normalizeIngredientName(parsed.name || withoutAmounts);
}

function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => normalizeIngredientName(w))
    .filter(Boolean);
}

function containsPhrase(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0) return false;
  for (let i = 0; i <= haystack.length - needle.length; i++) {
    if (needle.every((w, j) => haystack[i + j] === w)) return true;
  }
  return false;
}

/** Words that are usually a unit/count, not the ingredient itself. */
const COUNT_WORDS = new Set([
  'stalk',
  'clove',
  'sprig',
  'bunch',
  'stick',
  'fillet',
  'leaf',
  'head',
  'piece',
  'slice',
  'can',
  'pinch',
  'handful',
]);

/** Extract backtick amounts (already stripped of ticks) from a step or ingredient. */
export function backtickAmounts(text: string): string[] {
  const matches = text.match(/`([^`]+)`/g);
  if (!matches) return [];
  return matches.map((m) => m.slice(1, -1).replace(/\s+/g, ' ').trim());
}

export function indexIngredients(
  sections: IngredientSection[]
): IndexedIngredient[] {
  const indexed: IndexedIngredient[] = [];
  sections.forEach((section, sectionIndex) => {
    section.items.forEach((raw, itemIndex) => {
      const name = coreIngredientName(raw);
      const nameWords = words(name);
      let head = nameWords[nameWords.length - 1] || name;
      if (nameWords.length >= 2 && COUNT_WORDS.has(head)) {
        head = nameWords[nameWords.length - 2];
      }
      indexed.push({
        raw,
        sectionIndex,
        itemIndex,
        heading: section.heading,
        name,
        head,
      });
    });
  });
  return indexed;
}

function headingPhrase(heading: string): string[] {
  const cleaned = heading
    .toLowerCase()
    .replace(/[:.]/g, '')
    .replace(/\b(sauce|ingredients?|mixture|mix)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return words(cleaned);
}

/**
 * Decide which ingredients a step clearly mentions.
 * Conservative: an ambiguous match is dropped rather than guessed.
 */

function nameWordsOf(item: IndexedIngredient): string[] {
  return words(item.name);
}

/**
 * A unique head noun is a match unless that word also appears as a modifier
 * in another ingredient whose own head is not in the step (ambiguous
 * "tarragon" when both "tarragon sprigs" and "tarragon leaves" exist).
 * If the other ingredient's head is also in the step ("wine" and "vinegar"),
 * both are being named and the unique-head match stands.
 */
function headIsConfident(
  item: IndexedIngredient,
  ingredients: IndexedIngredient[],
  stepWords: string[]
): boolean {
  const othersWithToken = ingredients.filter((other) => {
    if (other === item) return false;
    return nameWordsOf(other).includes(item.head);
  });
  if (othersWithToken.length === 0) return true;

  const confirming = nameWordsOf(item).filter((w) => w !== item.head);
  if (confirming.some((w) => containsPhrase(stepWords, [w]))) return true;

  return othersWithToken.every((other) =>
    containsPhrase(stepWords, [other.head])
  );
}

export function matchStepIngredients(
  step: string,
  sections: IngredientSection[]
): IndexedIngredient[] {
  const ingredients = indexIngredients(sections);
  const stepWords = words(step.replace(/`[^`]+`/g, ' $& '));
  const stepAmounts = backtickAmounts(step);
  const matched = new Map<string, { item: IndexedIngredient; score: number }>();

  const keyOf = (item: IndexedIngredient) =>
    `${item.sectionIndex}-${item.itemIndex}`;

  const add = (item: IndexedIngredient, score: number) => {
    const key = keyOf(item);
    const existing = matched.get(key);
    if (!existing || score > existing.score) {
      matched.set(key, { item, score });
    }
  };

  // 1. Distinctive section headings mentioned as a noun group
  //    e.g. "bulgogi sauce ingredients", "infused vinegar", "drizzle sauce"
  for (const section of sections) {
    const headingNorm = section.heading
      .toLowerCase()
      .replace(/[:.]/g, '')
      .trim();
    if (GENERIC_HEADINGS.has(headingNorm)) continue;
    const phrase = headingPhrase(section.heading);
    if (phrase.length === 0) continue;

    const headingInStep = containsPhrase(stepWords, phrase);
    if (!headingInStep) continue;

    // Require a multi-word heading, or a single distinctive word plus
    // "sauce"/"ingredients" nearby, so verbs like "drizzle" don't expand a group.
    const distinctive =
      phrase.length >= 2 ||
      (phrase[0].length >= 6 &&
        (containsPhrase(stepWords, [...phrase, 'sauce']) ||
          containsPhrase(stepWords, [...phrase, 'ingredient']) ||
          containsPhrase(stepWords, [...phrase, 'ingredients'])));

    if (!distinctive) continue;

    const sectionIndex = sections.indexOf(section);
    ingredients
      .filter((ing) => ing.sectionIndex === sectionIndex)
      .forEach((ing) => add(ing, 4));
  }

  // 2. Phrase / head-noun matches
  for (const item of ingredients) {
    const nameWords = words(item.name);
    if (nameWords.length === 0) continue;

    if (containsPhrase(stepWords, nameWords) && nameWords.length >= 2) {
      add(item, 3);
      continue;
    }

    // Trailing 2-word phrase for longer names: "sesame oil", "white wine"
    if (nameWords.length >= 2) {
      const trailing = nameWords.slice(-2);
      if (
        trailing.every((w) => w.length >= 3) &&
        containsPhrase(stepWords, trailing)
      ) {
        add(item, 2);
        continue;
      }
    }

    // Head noun, only if it uniquely identifies this ingredient
    if (!containsPhrase(stepWords, [item.head])) continue;
    if (item.head.length < 3) continue;

    const sameHead = ingredients.filter((other) => other.head === item.head);
    if (
      sameHead.length === 1 &&
      headIsConfident(item, ingredients, stepWords)
    ) {
      add(item, 1);
      continue;
    }

    // Ambiguous head: allow a unique backtick amount as a tie-breaker
    if (stepAmounts.length > 0 && sameHead.length > 1) {
      const itemAmounts = backtickAmounts(item.raw);
      if (itemAmounts.length === 0) continue;
      const overlapping = itemAmounts.filter((a) =>
        stepAmounts.some((s) => s === a)
      );
      if (overlapping.length === 0) continue;
      const uniquelyIdentified = sameHead.filter((other) =>
        backtickAmounts(other.raw).some((a) => overlapping.includes(a))
      );
      if (uniquelyIdentified.length === 1 && uniquelyIdentified[0] === item) {
        add(item, 1);
      }
    }
  }

  // 2c. Two or more name tokens appearing together uniquely identify an item
  //     (e.g. "tarragon sprigs" vs "tarragon leaves").
  for (const item of ingredients) {
    if (matched.has(`${item.sectionIndex}-${item.itemIndex}`)) continue;
    const hits = nameWordsOf(item).filter((token) =>
      containsPhrase(stepWords, [token])
    );
    if (hits.length < 2) continue;
    const owners = ingredients.filter((other) => {
      const otherWords = nameWordsOf(other);
      return hits.every((token) => otherWords.includes(token));
    });
    if (owners.length === 1) add(item, 2);
  }

  // 2b. A distinctive token that belongs to exactly one ingredient
  //     (e.g. "eschallot" in "eschallot / shallot", "celery" in "celery stalk").
  for (const item of ingredients) {
    if (matched.has(`${item.sectionIndex}-${item.itemIndex}`)) continue;
    const tokens = new Set(nameWordsOf(item));
    const uniqueHits = [...tokens].filter((token) => {
      if (token.length < 5 && GENERIC_HEADS.has(token)) return false;
      if (token.length < 4) return false;
      if (COUNT_WORDS.has(token)) return false;
      if (!containsPhrase(stepWords, [token])) return false;
      const owners = ingredients.filter((other) =>
        nameWordsOf(other).includes(token)
      );
      return owners.length === 1;
    });
    if (uniqueHits.length > 0) add(item, 1);
  }

  // 3. If a longer phrase match is a more specific version of a shorter one
  //    (green onion vs onion), drop the less specific ingredient.
  const chosen = Array.from(matched.values());
  const suppressed = new Set<string>();
  for (const a of chosen) {
    for (const b of chosen) {
      if (a === b) continue;
      if (a.score < b.score) continue;
      const aWords = words(a.item.name);
      const bWords = words(b.item.name);
      if (
        aWords.length > bWords.length &&
        containsPhrase(aWords, bWords) &&
        a.score >= b.score &&
        // Only suppress when the step actually names the more specific item
        // ("green onion" hides "onion"). Do not drop a shorter item that was
        // pulled in by a different group heading (toasted sesame oil vs
        // drizzle sesame oil).
        (containsPhrase(stepWords, aWords) ||
          aWords.some(
            (w) => !bWords.includes(w) && containsPhrase(stepWords, [w])
          ))
      ) {
        suppressed.add(keyOf(b.item));
      }
    }
  }

  return chosen
    .filter((entry) => !suppressed.has(keyOf(entry.item)))
    .sort((a, b) => {
      if (a.item.sectionIndex !== b.item.sectionIndex) {
        return a.item.sectionIndex - b.item.sectionIndex;
      }
      return a.item.itemIndex - b.item.itemIndex;
    })
    .map((entry) => entry.item);
}
