/** Words on the Progress page, kept apart so they can be tested. */

/** "XP multiplier 1.00×": the bare "1.00×" did not say what it was (N4.11). */
export function multiplierText(multiplier: number): string {
  return `XP multiplier ${multiplier.toFixed(2)}×`;
}
