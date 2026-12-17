/**
 * Compare fixed-format internal dispatch secrets without early exit on the
 * first differing byte. Secret lengths are checked before the byte loop.
 *
 * JavaScript runtimes do not promise cryptographic constant-time execution;
 * this removes ordinary string-equality short-circuiting, not all timing risk.
 */
export function timingSafeStringEqual(expected: string, supplied: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(expected);
  const right = encoder.encode(supplied);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}
