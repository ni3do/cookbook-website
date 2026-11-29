export interface RecipeSection {
  type: 'ingredients' | 'steps';
  heading: string;
  items: string[];
}

/**
 * Split a recipe markdown body into ingredient groups and numbered steps.
 * Ingredient groups come from `##` sections that contain bullets, and from
 * `###` subheadings inside those sections (e.g. Bulgogi / Drizzle / To Serve).
 */
export function parseRecipeContent(content: string): RecipeSection[] {
  const sections: RecipeSection[] = [];
  const parts = content.split(/^## /m).filter(Boolean);

  for (const part of parts) {
    const lines = part.trim().split('\n');
    const heading = lines[0].trim();
    const body = lines.slice(1).join('\n').trim();
    const headingLower = heading.toLowerCase();

    if (
      headingLower === 'steps' ||
      headingLower === 'instructions' ||
      headingLower === 'directions' ||
      headingLower === 'method'
    ) {
      const stepMatches = body.match(/^\d+\.\s+.+$/gm);
      if (stepMatches) {
        sections.push({
          type: 'steps',
          heading,
          items: stepMatches.map((step) =>
            step.replace(/^\d+\.\s+/, '').trim()
          ),
        });
      }
    } else if (body.includes('- ')) {
      const chunks = body.split(/^### /m);
      for (const chunk of chunks) {
        const trimmed = chunk.trim();
        if (!trimmed) continue;
        const chunkLines = trimmed.split('\n');
        const first = chunkLines[0].trim();
        const isSubheading = !first.startsWith('- ');
        const subHeading = isSubheading ? first : heading;
        const ingredients = (isSubheading ? chunkLines.slice(1) : chunkLines)
          .filter((line) => line.trim().startsWith('- '))
          .map((line) => line.replace(/^-\s+/, '').trim());
        if (ingredients.length > 0) {
          sections.push({
            type: 'ingredients',
            heading: subHeading,
            items: ingredients,
          });
        }
      }
    }
  }

  return sections;
}
