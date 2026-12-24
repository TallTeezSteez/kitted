export const newId = (): string => crypto.randomUUID()

/** A position strictly between two neighbours (either may be missing). */
export function posBetween(before?: number, after?: number): number {
  if (before == null && after == null) return 1
  if (before == null) return after! - 1
  if (after == null) return before + 1
  return (before + after) / 2
}
