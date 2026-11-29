import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { parseRecipeContent } from './parseRecipeContent';
import {
  coreIngredientName,
  matchStepIngredients,
} from './cookModeIngredients';

function load(slug: string) {
  const raw = readFileSync(
    new URL(`../content/recipes/${slug}.md`, import.meta.url),
    'utf8'
  );
  const body = raw.replace(/^---[\s\S]*?---\s*/, '');
  const parsed = parseRecipeContent(body);
  return {
    sections: parsed.filter((s) => s.type === 'ingredients'),
    steps: parsed.filter((s) => s.type === 'steps').flatMap((s) => s.items),
  };
}

function names(
  step: string,
  sections: ReturnType<typeof load>['sections']
): string[] {
  return matchStepIngredients(step, sections).map((i) => i.raw);
}

describe('parseRecipeContent', () => {
  it('keeps h2 ingredient groups on Béarnaise', () => {
    const { sections } = load('bearnaise-sauce');
    assert.deepEqual(
      sections.map((s) => s.heading),
      ['Infused Vinegar', 'Clarified Butter', 'Sauce']
    );
  });

  it('splits ### subheadings on bulgogi bowls', () => {
    const { sections } = load('korean-beef-bulgogi-bowls');
    assert.deepEqual(
      sections.map((s) => s.heading),
      [
        'Rice',
        'Beef',
        'Bulgogi Sauce',
        'Drizzle Sauce',
        'Sriracha Mayo',
        'Toppings',
      ]
    );
    assert.ok(sections[1].items.some((i) => i.includes('ground beef')));
    assert.ok(
      sections[2].items.some((i) => i.includes('onion, finely grated'))
    );
    assert.ok(sections[3].items.some((i) => i.includes('rice vinegar')));
  });
});

describe('coreIngredientName', () => {
  it('drops backtick amounts and prep notes', () => {
    assert.equal(
      coreIngredientName('`250ml` dry white wine'),
      'dry white wine'
    );
    assert.equal(
      coreIngredientName('`1 tbsp` canola oil (for the spinach)'),
      'canola oil'
    );
    assert.equal(
      coreIngredientName('`60g` parmesan, plus more for serving'),
      'parmesan'
    );
  });
});

describe('matchStepIngredients', () => {
  it('matches distinctive names in bolognese without guessing salt', () => {
    const { sections, steps } = load('bolognese');
    const first = names(steps[0], sections);
    assert.ok(first.some((i) => i.includes('onion')));
    assert.ok(first.some((i) => i.includes('celery')));
    assert.ok(first.some((i) => i.includes('carrot')));
    assert.equal(
      first.filter((i) => /pasta|stock|milk|wine/.test(i)).length,
      0
    );

    const pancetta = names(steps[2], sections);
    assert.deepEqual(pancetta, ['`90g` pancetta']);

    const wineStep = names(steps[4], sections);
    assert.ok(wineStep.some((i) => i.includes('white wine')));
    assert.ok(wineStep.some((i) => i.includes('ground beef')));

    const pasteStep = names(steps[5], sections);
    assert.ok(pasteStep.some((i) => i.includes('tomato paste')));
    assert.ok(pasteStep.some((i) => i.includes('bay leaf')));
    assert.ok(pasteStep.some((i) => i.includes('nutmeg')));

    const last = names(steps[7], sections);
    assert.ok(last.some((i) => i.includes('pasta')));
    assert.ok(last.some((i) => i.includes('parmesan')));
  });

  it('does not confuse wine with white wine vinegar in Béarnaise', () => {
    const { sections, steps } = load('bearnaise-sauce');
    const infused = names(steps[0], sections);
    assert.ok(infused.some((i) => /dry white wine/.test(i)));
    assert.ok(infused.some((i) => /white wine vinegar/.test(i)));
    assert.ok(infused.some((i) => /tarragon/.test(i) && /sprig/.test(i)));
    assert.ok(infused.some((i) => /eschallot|shallot/.test(i)));
    assert.ok(!infused.some((i) => /egg yolk/.test(i)));
    assert.ok(!infused.some((i) => /clarified|ghee|unsalted butter/.test(i)));
  });

  it('keeps rice, beef, sauces, and toppings distinct on bulgogi bowls', () => {
    const { sections, steps } = load('korean-beef-bulgogi-bowls');

    const rice = names(steps[0], sections);
    assert.ok(rice.some((i) => i.includes('short-grain rice')));
    assert.ok(!rice.some((i) => i.includes('rice vinegar')));
    assert.ok(!rice.some((i) => i.includes('ground beef')));

    const brown = names(steps[1], sections);
    assert.ok(brown.some((i) => i.includes('ground beef')));
    assert.ok(brown.some((i) => i.includes('neutral oil')));
    assert.ok(!brown.some((i) => i.includes('sesame oil')));
    assert.ok(!brown.some((i) => i.includes('soy')));

    const sauces = names(steps[2], sections);
    assert.ok(sauces.some((i) => i.includes('onion, finely grated')));
    assert.ok(sauces.some((i) => i.includes('red apple')));
    assert.ok(sauces.some((i) => i.includes('rice vinegar')));
    assert.ok(sauces.some((i) => i.includes('mayonnaise')));
    assert.ok(sauces.some((i) => i.includes('sriracha')));
    assert.ok(sauces.some((i) => i.includes('toasted sesame oil')));
    assert.ok(sauces.some((i) => i.includes('`1 tbsp` sesame oil')));
    assert.ok(!sauces.some((i) => i.includes('ground beef')));
    assert.ok(!sauces.some((i) => i.includes('cucumber')));
    assert.ok(!sauces.some((i) => i.includes('carrot')));

    const caramelize = names(steps[3], sections);
    assert.ok(caramelize.some((i) => i.includes('ground beef')));
    assert.ok(caramelize.some((i) => i.includes('brown sugar')));
    assert.ok(!caramelize.some((i) => i.includes('rice vinegar')));
    assert.ok(!caramelize.some((i) => i.includes('mayonnaise')));
    assert.ok(!caramelize.some((i) => i.includes('sriracha')));

    const eggs = names(steps[4], sections);
    assert.ok(eggs.some((i) => /egg/.test(i)));
    assert.ok(!eggs.some((i) => i.includes('ground beef')));

    const slice = names(steps[5], sections);
    assert.ok(slice.some((i) => i.includes('carrot')));
    assert.ok(slice.some((i) => i.includes('cucumber')));
    assert.ok(slice.some((i) => i.includes('green onion')));
    assert.ok(!slice.some((i) => i.includes('onion, finely grated')));

    const assemble = names(steps[6], sections);
    assert.ok(assemble.some((i) => i.includes('short-grain rice')));
    assert.ok(assemble.some((i) => i.includes('ground beef')));
    assert.ok(assemble.some((i) => /egg/.test(i)));
    assert.ok(assemble.some((i) => i.includes('sesame seeds')));
    assert.ok(assemble.some((i) => i.includes('green onion')));
    assert.ok(assemble.some((i) => i.includes('carrot')));
    assert.ok(assemble.some((i) => i.includes('rice vinegar')));
    assert.ok(assemble.some((i) => i.includes('mayonnaise')));
    // Don't also pull the grated onion when "green onion" is present
    assert.ok(!assemble.some((i) => i.includes('onion, finely grated')));
  });

  it('matches steak ingredients conservatively', () => {
    const { sections, steps } = load('pan-seared-steak');
    const first = names(steps[0], sections);
    assert.ok(first.some((i) => /steak/.test(i)));
    assert.ok(first.some((i) => /[Ss]alt/.test(i)));

    const baste = names(steps[3], sections);
    assert.ok(baste.some((i) => i.includes('butter')));
    assert.ok(baste.some((i) => i.includes('garlic')));
    assert.ok(baste.some((i) => i.includes('rosemary')));
    assert.ok(!baste.some((i) => /steak/.test(i)));
  });

  it('matches baking ingredients in brownies', () => {
    const { sections, steps } = load('chocolate-brownies');
    // Any step that mentions chocolate / butter / sugar should not invent eggs
    const mentionsEggs = steps.map((step) => ({
      step,
      eggs: names(step, sections).some((i) => /egg/.test(i)),
      textHasEgg: /egg/i.test(step),
    }));
    for (const row of mentionsEggs) {
      assert.equal(row.eggs, row.textHasEgg, row.step);
    }
  });
});
