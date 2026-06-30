/**
 * fonts.js
 * ---------------------------------------------------------------------------
 * Centralized list of Google Fonts available across the editor and the exported
 * HTML. The list is curated to cover the most common signage/display use-cases
 * (display, sans, serif, mono, handwriting, decorative) while keeping the
 * Google Fonts URL request small enough that it actually loads on TVs / set-
 * top-box browsers (many of these have URL length limits ~2KB).
 *
 * Adding or removing a font here is the ONLY place you need to edit — both
 * the in-app font picker and the exported HTML pull from this list.
 *
 * Each entry: { family, category, weights, hasItalic }
 *   - family    : exact Google Fonts family name (with spaces preserved)
 *   - category  : 'sans' | 'serif' | 'display' | 'mono' | 'handwriting'
 *   - weights   : array of weights to request (always include 400 and 700
 *                 so bold-toggle works for every font)
 *   - hasItalic : whether to request italic variants too (so italic-toggle
 *                 actually produces italic glyphs, not synthesized slants)
 */

export const GOOGLE_FONTS = [
  // ─── Sans-serif (workhorses) ───────────────────────────────────────────────
  {
    family: "Inter",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Roboto",
    category: "sans",
    weights: [300, 400, 500, 700, 900],
    hasItalic: true,
  },
  {
    family: "Open Sans",
    category: "sans",
    weights: [300, 400, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Lato",
    category: "sans",
    weights: [300, 400, 700, 900],
    hasItalic: true,
  },
  {
    family: "Montserrat",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Poppins",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Nunito",
    category: "sans",
    weights: [300, 400, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Nunito Sans",
    category: "sans",
    weights: [300, 400, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "DM Sans",
    category: "sans",
    weights: [300, 400, 500, 700],
    hasItalic: true,
  },
  {
    family: "Work Sans",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Source Sans 3",
    category: "sans",
    weights: [300, 400, 600, 700, 900],
    hasItalic: true,
  },
  {
    family: "Raleway",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Ubuntu",
    category: "sans",
    weights: [300, 400, 500, 700],
    hasItalic: true,
  },
  {
    family: "Mukta",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: false,
  },
  {
    family: "Rubik",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Karla",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Manrope",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: false,
  },
  {
    family: "Barlow",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Cabin",
    category: "sans",
    weights: [400, 500, 600, 700],
    hasItalic: true,
  },
  {
    family: "Heebo",
    category: "sans",
    weights: [300, 400, 500, 700, 800, 900],
    hasItalic: false,
  },
  {
    family: "Be Vietnam Pro",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Plus Jakarta Sans",
    category: "sans",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },

  // ─── Display / Headlines ───────────────────────────────────────────────────
  {
    family: "Bebas Neue",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Oswald",
    category: "display",
    weights: [300, 400, 500, 600, 700],
    hasItalic: false,
  },
  { family: "Anton", category: "display", weights: [400], hasItalic: false },
  {
    family: "Archivo Black",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Russo One",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Righteous",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Fjalla One",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Syne",
    category: "display",
    weights: [400, 500, 600, 700, 800],
    hasItalic: false,
  },
  {
    family: "Abril Fatface",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  { family: "Bungee", category: "display", weights: [400], hasItalic: false },
  {
    family: "Bowlby One",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Black Ops One",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Squada One",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Staatliches",
    category: "display",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Teko",
    category: "display",
    weights: [300, 400, 500, 600, 700],
    hasItalic: false,
  },

  // ─── Serif ─────────────────────────────────────────────────────────────────
  {
    family: "Playfair Display",
    category: "serif",
    weights: [400, 500, 600, 700, 800, 900],
    hasItalic: true,
  },
  {
    family: "Merriweather",
    category: "serif",
    weights: [300, 400, 700, 900],
    hasItalic: true,
  },
  {
    family: "Lora",
    category: "serif",
    weights: [400, 500, 600, 700],
    hasItalic: true,
  },
  {
    family: "PT Serif",
    category: "serif",
    weights: [400, 700],
    hasItalic: true,
  },
  {
    family: "Cormorant Garamond",
    category: "serif",
    weights: [300, 400, 500, 600, 700],
    hasItalic: true,
  },
  {
    family: "Crimson Text",
    category: "serif",
    weights: [400, 600, 700],
    hasItalic: true,
  },
  {
    family: "Libre Baskerville",
    category: "serif",
    weights: [400, 700],
    hasItalic: true,
  },
  {
    family: "EB Garamond",
    category: "serif",
    weights: [400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Bitter",
    category: "serif",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Source Serif 4",
    category: "serif",
    weights: [300, 400, 600, 700, 900],
    hasItalic: true,
  },
  {
    family: "Noto Serif",
    category: "serif",
    weights: [400, 700],
    hasItalic: true,
  },
  { family: "Cardo", category: "serif", weights: [400, 700], hasItalic: true },

  // ─── Monospace ─────────────────────────────────────────────────────────────
  {
    family: "Space Mono",
    category: "mono",
    weights: [400, 700],
    hasItalic: true,
  },
  {
    family: "JetBrains Mono",
    category: "mono",
    weights: [300, 400, 500, 600, 700, 800],
    hasItalic: true,
  },
  {
    family: "Fira Code",
    category: "mono",
    weights: [300, 400, 500, 600, 700],
    hasItalic: false,
  },
  {
    family: "IBM Plex Mono",
    category: "mono",
    weights: [300, 400, 500, 600, 700],
    hasItalic: true,
  },
  {
    family: "Roboto Mono",
    category: "mono",
    weights: [300, 400, 500, 600, 700],
    hasItalic: true,
  },
  {
    family: "Source Code Pro",
    category: "mono",
    weights: [300, 400, 500, 600, 700, 900],
    hasItalic: true,
  },

  // ─── Handwriting / Script ─────────────────────────────────────────────────
  {
    family: "Pacifico",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Caveat",
    category: "handwriting",
    weights: [400, 500, 600, 700],
    hasItalic: false,
  },
  {
    family: "Dancing Script",
    category: "handwriting",
    weights: [400, 500, 600, 700],
    hasItalic: false,
  },
  {
    family: "Great Vibes",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Satisfy",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Sacramento",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Indie Flower",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Shadows Into Light",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
  {
    family: "Permanent Marker",
    category: "handwriting",
    weights: [400],
    hasItalic: false,
  },
];

// Sorted alphabetically for the picker, but with the most-used pinned to top.
const PINNED = [
  "Inter",
  "Roboto",
  "Poppins",
  "Montserrat",
  "DM Sans",
  "Bebas Neue",
  "Oswald",
  "Playfair Display",
];
export const FONT_FAMILIES = (() => {
  const all = GOOGLE_FONTS.map((f) => f.family);
  const pin = PINNED.filter((p) => all.includes(p));
  const rest = all
    .filter((p) => !pin.includes(p))
    .sort((a, b) => a.localeCompare(b));
  return [...pin, ...rest];
})();

/**
 * Build a Google Fonts CSS2 URL.
 *
 * @param families  Array of family names to fetch. If empty/null → all fonts.
 *                  Defaults to all fonts (used on editor mount).
 * @param onlyUsed  When true, only includes families in the `families` array
 *                  (used on EXPORT — we only want fonts actually placed on
 *                  the canvas to keep the player's network request small).
 */
export function buildGoogleFontsUrl(families = null) {
  // Semantics:
  //   null/undefined → load the FULL curated library (editor mount).
  //   []             → no fonts requested (return null — caller decides).
  //   ['A','B']      → load only those families.
  let list;
  if (families === null || families === undefined) {
    list = GOOGLE_FONTS;
  } else if (Array.isArray(families) && families.length === 0) {
    return null;
  } else {
    list = GOOGLE_FONTS.filter((f) => families.includes(f.family));
  }

  if (!list.length) return null;

  // CSS2 URL spec: family=Name:ital,wght@0,400;0,700;1,400;1,700
  const params = list.map((f) => {
    const familyEnc = f.family.replace(/ /g, "+");
    const weights = (f.weights && f.weights.length ? f.weights : [400, 700])
      .slice()
      .sort((a, b) => a - b);

    if (f.hasItalic) {
      const axisTuples = [];
      // Roman first (ital=0), then italic (ital=1)
      weights.forEach((w) => axisTuples.push(`0,${w}`));
      weights.forEach((w) => axisTuples.push(`1,${w}`));
      return `family=${familyEnc}:ital,wght@${axisTuples.join(";")}`;
    }
    // No italic: weight axis only
    return `family=${familyEnc}:wght@${weights.join(";")}`;
  });

  return `https://fonts.googleapis.com/css2?${params.join("&")}&display=swap`;
}

/** Look up font metadata by family name (used by export to know weights/italic). */
export function getFontMeta(family) {
  return GOOGLE_FONTS.find((f) => f.family === family) || null;
}
