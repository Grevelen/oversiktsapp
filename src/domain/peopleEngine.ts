import type { AppData, Person, PersonSplit } from "./types";

export const PERSON_COLORS: string[] = [
  "#0C624E", // Skoggrønn
  "#2E5E8C", // Fjordblå
  "#A8453C", // Terrakotta
  "#95610F", // Oker
  "#6B4C7A", // Plomme
  "#2B7A78", // Sjøgrønn
  "#B35C2E", // Kobber
  "#4E6B4C", // Mosegrønn
];

export function nextPersonColor(existing: Person[]): string {
  return PERSON_COLORS[existing.length % PERSON_COLORS.length];
}

/**
 * Creates integer-percentage equal splits that always sum to 100.
 * Example: 2 people -> [50, 50], 3 people -> [34, 33, 33].
 */
export function equalSplits(personIds: string[]): PersonSplit[] {
  const unique = [...new Set(personIds.filter(Boolean))];
  if (unique.length === 0) return [];
  const base = Math.floor(100 / unique.length);
  const remainder = 100 - base * unique.length;
  return unique.map((personId, index) => ({
    personId,
    share: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Cleans and normalizes splits so valid entries always sum to 100.
 * Returns undefined when no valid splits remain (meaning "Felles").
 */
export function normalizeSplits(
  splits: PersonSplit[] | undefined,
  validPersonIds?: Set<string>,
): PersonSplit[] | undefined {
  if (!Array.isArray(splits) || splits.length === 0) return undefined;

  const merged = new Map<string, number>();
  for (const entry of splits) {
    if (!entry || typeof entry.personId !== "string" || !entry.personId) {
      continue;
    }
    if (validPersonIds && !validPersonIds.has(entry.personId)) {
      continue;
    }
    const share = Number(entry.share);
    if (!Number.isFinite(share) || share <= 0) continue;
    merged.set(entry.personId, (merged.get(entry.personId) || 0) + share);
  }

  const entries = [...merged.entries()];
  if (entries.length === 0) return undefined;
  if (entries.length === 1) {
    return [{ personId: entries[0][0], share: 100 }];
  }

  const total = entries.reduce((acc, [, share]) => acc + share, 0);
  if (total <= 0) return equalSplits(entries.map(([id]) => id));

  let running = 0;
  return entries.map(([personId, rawShare], index) => {
    if (index === entries.length - 1) {
      return { personId, share: Math.max(1, 100 - running) };
    }
    const rounded = Math.max(1, Math.round((rawShare / total) * 100));
    running += rounded;
    return { personId, share: rounded };
  });
}

export function formatSplitsSummary(
  splits: PersonSplit[] | undefined,
  people: Person[],
): string {
  if (!splits || splits.length === 0) return "";
  const byId = new Map(people.map((p) => [p.id, p]));
  const resolved = splits
    .map((s) => ({ person: byId.get(s.personId), share: s.share }))
    .filter((x): x is { person: Person; share: number } => Boolean(x.person));

  if (resolved.length === 0) return "";
  if (resolved.length === 1) return resolved[0].person.name;

  const expected = equalSplits(resolved.map((x) => x.person.id));
  const isEqual = resolved.every(
    (item, idx) => Math.abs(item.share - expected[idx].share) <= 1,
  );
  if (isEqual) {
    return resolved.map((x) => x.person.name).join(" • ");
  }
  return resolved.map((x) => `${x.person.name} ${x.share}%`).join(" • ");
}

export function countItemsForPerson(data: AppData, personId: string): number {
  const has = (splits?: PersonSplit[]) =>
    Boolean(splits?.some((s) => s.personId === personId));

  return (
    data.incomes.filter((x) => has(x.splits)).length +
    data.expenses.filter((x) => has(x.splits)).length +
    data.insurance.filter((x) => has(x.splits)).length +
    data.subscriptions.filter((x) => has(x.splits)).length +
    data.goals.filter((x) => has(x.splits)).length
  );
}

export function removePersonFromData(
  data: AppData,
  personId: string,
): AppData {
  const remainingPeople = data.people.filter((p) => p.id !== personId);
  const validIds = new Set(remainingPeople.map((p) => p.id));
  const strip = <T extends { splits?: PersonSplit[] }>(items: T[]): T[] =>
    items.map((item) => {
      if (!item.splits?.some((s) => s.personId === personId)) return item;
      return {
        ...item,
        splits: normalizeSplits(
          item.splits.filter((s) => s.personId !== personId),
          validIds,
        ),
      };
    });

  return {
    ...data,
    people: remainingPeople,
    incomes: strip(data.incomes),
    expenses: strip(data.expenses),
    insurance: strip(data.insurance),
    subscriptions: strip(data.subscriptions),
    goals: strip(data.goals),
  };
}
