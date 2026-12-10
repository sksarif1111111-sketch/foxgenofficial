/**
 * Decides when two resellers sell the same product and which listing the store shows.
 * Matching is deliberately strict (same words + same duration); the owner fixes misses in Admin.
 */
const FILLER = new Set(["account", "accounts", "subscription", "sub", "plan", "the", "for", "of", "and", "with", "google", "openai", "microsoft", "adobe"]);

function durationToken(amount: number, unit: string) {
  if (unit.startsWith("d")) return `${amount}d`;
  if (unit.startsWith("w")) return `${amount * 7}d`;
  if (unit.startsWith("y")) return `${amount * 12}m`;
  return `${amount}m`;
}

function tokens(text: string) {
  const durations: string[] = [];
  const rest = text
    .toLowerCase()
    .replace(/['’]s\b/g, "s")
    .replace(/\b(\d+)\s*-?\s*(days?|d|weeks?|wk|months?|mos?|mon|m|years?|yrs?|y)\b/g, (_all, n: string, unit: string) => { durations.push(durationToken(Number(n), unit)); return " "; })
    .replace(/\b(monthly)\b/g, () => { durations.push("1m"); return " "; })
    .replace(/\b(yearly|annual)\b/g, () => { durations.push("12m"); return " "; })
    .replace(/[^a-z0-9]+/g, " ");
  return { words: rest.split(" ").filter((word) => word && !FILLER.has(word)), durations };
}

/** Same key = same product. Null when the name is too generic to match safely. */
export function productMatchKey(name: string, durationLabel?: string | null): string | null {
  const parsed = tokens(name);
  const durations = parsed.durations.length ? parsed.durations : tokens(durationLabel ?? "").durations;
  const words = [...new Set(parsed.words)].sort();
  if (!words.length || words.join("").length < 3) return null;
  return [...words, ...[...new Set(durations)].sort()].join(" ");
}

export type MatchItem = { id: string; supplier: string; name: string; duration: string | null; override: string | null; costUsd: number; inStock: boolean; shown: boolean };

/** Owner override wins: "solo" never groups, any other value is a hand-made group. */
export function effectiveMatchKey(item: Pick<MatchItem, "name" | "duration" | "override">): string | null {
  if (item.override === "solo") return null;
  return item.override ?? productMatchKey(item.name, item.duration);
}

/**
 * Groups listings sold by more than one reseller. The winner is the cheapest listing that is in stock
 * (cheapest overall when none is); a tie keeps whichever is already shown so listings do not flip.
 */
export function resolveDuplicateGroups(items: MatchItem[]) {
  const byKey = new Map<string, MatchItem[]>();
  for (const item of items) {
    const key = effectiveMatchKey(item);
    if (key) byKey.set(key, [...(byKey.get(key) ?? []), item]);
  }
  const groups: Array<{ key: string; winner: MatchItem; losers: MatchItem[] }> = [];
  for (const [key, members] of byKey) {
    if (new Set(members.map((member) => member.supplier)).size < 2) continue;
    const priced = members.filter((member) => member.costUsd > 0);
    const pool = priced.some((member) => member.inStock) ? priced.filter((member) => member.inStock) : priced;
    const candidates = pool.length ? pool : members;
    const winner = [...candidates].sort((a, b) => a.costUsd - b.costUsd || Number(b.shown) - Number(a.shown) || a.id.localeCompare(b.id))[0]!;
    groups.push({ key, winner, losers: members.filter((member) => member.id !== winner.id) });
  }
  return groups;
}
