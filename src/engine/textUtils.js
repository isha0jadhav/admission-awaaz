// Unicode-safe tokenization utilities for Hindi, Marathi, Hinglish, and English.
// Never uses JS \b word boundaries on user text because \b fails on Devanagari characters.

export function tokenize(rawText) {
  if (!rawText) return [];
  return rawText
    .toLowerCase()
    .split(/[\s,.!?।;:"'()[\]{}/\\|+-]+/)
    .map((t) => t.trim())
    .filter(Boolean);
}

export function hasAnyToken(tokens, wordSet) {
  for (const tok of tokens) {
    if (wordSet.has(tok)) return true;
  }
  return false;
}

export function countMatchingTokens(tokens, wordSet) {
  let count = 0;
  for (const tok of tokens) {
    if (wordSet.has(tok)) count += 1;
  }
  return count;
}

export function containsPhrase(rawText, phrases) {
  if (!rawText) return false;
  const normalized = ` ${tokenize(rawText).join(' ')} `;
  for (const phrase of phrases) {
    const clean = tokenize(phrase).join(' ');
    if (clean && normalized.includes(` ${clean} `)) {
      return true;
    }
  }
  return false;
}
