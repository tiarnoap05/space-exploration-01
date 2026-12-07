// A tiny deterministic random source, so a seed always builds the same sector
// and the same screenshot scenes. Nothing in the game reads Math.random for
// world building; gameplay sparkle may, but the staged shots never do.

/** Mulberry32: a small, fast, seedable generator. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A number in [min, max) from `random`. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] from `random`. */
export function rangeInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One item of `list`, picked by `random`. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}

/** A stable 32-bit hash of a short string, for seeding by name. */
export function hashString(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
