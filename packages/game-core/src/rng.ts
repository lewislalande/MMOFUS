/** Générateur mulberry32 : l'état tient dans un entier, donc dans la sauvegarde du combat. */
export function nextRandom(holder: { rng: number }): number {
  holder.rng = (holder.rng + 0x6d2b79f5) >>> 0;
  let t = holder.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const randomInt = (holder: { rng: number }, min: number, max: number) =>
  min + Math.floor(nextRandom(holder) * (max - min + 1));
