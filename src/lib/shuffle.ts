/** Returns a new array in random order (Fisher–Yates). The original is left untouched. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Like `shuffle`, but the first `pinned` items stay where they are. The homepage's top cards are then the same ones
 * the server rendered (and preloaded), so nothing above the fold is swapped or re-sized after hydration. Only the
 * stays further down are shuffled.
 */
export function shufflePinningFirst<T>(items: readonly T[], random: () => number = Math.random, pinned = 1): T[] {
  const keep = Math.max(0, Math.min(pinned, items.length));
  if (items.length - keep < 2) return [...items];
  return [...items.slice(0, keep), ...shuffle(items.slice(keep), random)];
}
