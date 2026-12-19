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
 * Like `shuffle`, but the first item stays first. The homepage's lead photo is then the same one the server
 * rendered (and preloaded with high priority), so the browser never has to swap and re-download the
 * largest image after hydration.
 */
export function shufflePinningFirst<T>(items: readonly T[], random: () => number = Math.random): T[] {
  if (items.length < 3) return [...items];
  const [first, ...rest] = items;
  return [first, ...shuffle(rest, random)];
}
