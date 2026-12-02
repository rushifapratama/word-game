// Seeded random numbers for LETTER LOOM: one small deterministic generator so a
// staged screenshot (seed N) always deals the same board and the same cascades.
// mulberry32: fast, tiny, and good enough for dealing letter tiles.

/** Make a random-number generator seeded with a 32-bit integer. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick an integer in [0, n). */
export function intBelow(rng, n) {
  return Math.floor(rng() * n);
}

/** Pick one element of an array. */
export function pick(rng, items) {
  return items[intBelow(rng, items.length)];
}

/** Shuffle a copy of an array in place (Fisher-Yates) using the seeded rng. */
export function shuffle(rng, items) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = intBelow(rng, i + 1);
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}
