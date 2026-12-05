/**
 * Text primitives shared by the policy compiler and the audit engine.
 *
 * Two concerns are deliberately separated:
 *  - term matching for policy matchers (fast, word-boundary aware)
 *  - quote grounding for evidence (normalised substring, single agent turn)
 */

export interface TermHit {
  term: string;
  index: number;
  length: number;
}

export interface Token {
  text: string;
  start: number;
  end: number;
}

const ZERO_WIDTH = /[\u200B-\u200D\u2060\uFEFF]/g;

/**
 * Normalisation used before term matching. NFKC folds full-width and
 * compatibility characters, zero-width characters are removed, and case is
 * folded. Punctuation is preserved because it is a useful word boundary.
 */
export function normalizeForTerms(input: string): string {
  return input.normalize("NFKC").replace(ZERO_WIDTH, "").toLowerCase();
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface TermMatcher {
  find(text: string): TermHit[];
  has(text: string): boolean;
  readonly terms: readonly string[];
}

/**
 * Compile a list of literal terms into one alternation regex. This is the
 * hot-path optimisation: a turn is tested against one regex per rule group
 * instead of one regex per term. Longest-first ordering prevents a short term
 * from shadowing a longer phrase that starts at the same position.
 */
export function compileTerms(terms: string[]): TermMatcher {
  const cleaned = [...new Set(terms.map((term) => term.trim().toLowerCase()).filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (cleaned.length === 0) {
    return { terms: cleaned, find: () => [], has: () => false };
  }

  const alternation = cleaned.map(escapeRegex).join("|");
  const regex = new RegExp(
    `(?<![\\p{L}\\p{N}])(?:${alternation})(?![\\p{L}\\p{N}])`,
    "giu",
  );

  return {
    terms: cleaned,
    find(text: string): TermHit[] {
      const normalized = normalizeForTerms(text);
      const hits: TermHit[] = [];
      // matchAll clones the regex, but the clone inherits lastIndex; reset it
      // so a previous `has` call cannot skip the start of this text.
      regex.lastIndex = 0;
      for (const match of normalized.matchAll(regex)) {
        const term = match[0].toLowerCase();
        hits.push({ term, index: match.index ?? 0, length: match[0].length });
      }
      return hits;
    },
    has(text: string): boolean {
      const normalized = normalizeForTerms(text);
      regex.lastIndex = 0;
      return regex.test(normalized);
    },
  };
}

export interface PatternMatcher {
  test(text: string): boolean;
  readonly patterns: readonly string[];
}

/** Compile regex patterns supplied by a policy pack (for example `\\bAI\\b`). */
export function compilePatterns(patterns: string[]): PatternMatcher {
  const compiled = patterns
    .map((pattern) => {
      try {
        return new RegExp(pattern, "iu");
      } catch {
        return null;
      }
    })
    .filter((regex): regex is RegExp => regex !== null);

  return {
    patterns,
    test(text: string): boolean {
      const normalized = normalizeForTerms(text);
      return compiled.some((regex) => regex.test(normalized));
    },
  };
}

/** Tokenise into Unicode word tokens with source offsets. */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  const regex = /[\p{L}\p{N}]+/gu;
  for (const match of text.matchAll(regex)) {
    tokens.push({ text: match[0].toLowerCase(), start: match.index ?? 0, end: (match.index ?? 0) + match[0].length });
  }
  return tokens;
}

export function tokenCount(value: string): number {
  return tokenize(value).length || 1;
}

export interface NegationIndex {
  negation: Set<string>;
}

export function buildNegationIndex(negationTerms: string[]): NegationIndex {
  return {
    negation: new Set(negationTerms.map((term) => term.trim().toLowerCase()).filter(Boolean)),
  };
}

/**
 * A negation may sit up to two words either side of the hit. This mirrors the
 * pilot's rule: "hum police ko nahi bhejte" is compliant, while a negation
 * three words away does not rescue a threat.
 */
export function isNegated(
  text: string,
  hit: TermHit,
  index: NegationIndex,
  tokens?: Token[],
): boolean {
  if (index.negation.size === 0) return false;
  const all = tokens ?? tokenize(text);
  if (all.length === 0) return false;

  let startToken = all.findIndex((token) => token.start <= hit.index && hit.index < token.end);
  if (startToken < 0) {
    startToken = all.findIndex((token) => token.start >= hit.index);
  }
  if (startToken < 0) return false;

  const span = tokenCount(hit.term);
  const before = Math.max(0, startToken - 2);
  const after = Math.min(all.length, startToken + span + 2);

  for (let i = before; i < startToken; i += 1) {
    if (index.negation.has(all[i].text)) return true;
  }
  for (let i = startToken + span; i < after; i += 1) {
    if (index.negation.has(all[i].text)) return true;
  }
  return false;
}

/** First non-negated hit in a turn, used for a single finding per rule/turn. */
export function firstNonNegatedHit(
  text: string,
  matchers: { matcher: TermMatcher; label: string }[],
  index: NegationIndex,
): { hit: TermHit; label: string } | null {
  const tokens = tokenize(text);
  const all: { hit: TermHit; label: string }[] = [];
  for (const entry of matchers) {
    for (const hit of entry.matcher.find(text)) {
      all.push({ hit, label: entry.label });
    }
  }
  all.sort((a, b) => a.hit.index - b.hit.index);
  for (const entry of all) {
    if (!isNegated(text, entry.hit, index, tokens)) return entry;
  }
  return null;
}
