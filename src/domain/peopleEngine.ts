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

export function isDepartment(person?: Person | null): boolean {
  return person?.kind === "department";
}

export function reorderPeople(
  people: Person[],
  fromIndex: number,
  toIndex: number,
): Person[] {
  if (
    fromIndex < 0 ||
    fromIndex >= people.length ||
    toIndex < 0 ||
    toIndex >= people.length ||
    fromIndex === toIndex
  ) {
    return people;
  }
  const next = [...people];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export type HorizontalRect = {
  x: number;
  width: number;
};

/**
 * Resolves the target index when dragging a chip horizontally across sibling rects.
 */
export function resolveHorizontalDragIndex(
  rects: HorizontalRect[],
  fromIndex: number,
  dragCenterX: number,
): number {
  if (rects.length <= 1 || fromIndex < 0 || fromIndex >= rects.length) {
    return fromIndex;
  }
  for (let i = 0; i < rects.length; i += 1) {
    const mid = rects[i].x + rects[i].width / 2;
    if (dragCenterX < mid) {
      return i;
    }
  }
  return rects.length - 1;
}

/**
 * Adds a person or department to a budget.
 * When adding the very first *person* (not department), automatically creates
 * a "self" entry (e.g. "Meg" or the user's first name) alongside it unless
 * the created person already has the same name.
 */
export function addPersonWithAutoSelf(
  existing: Person[],
  created: Person,
  selfName: string,
  selfId: string,
): { people: Person[]; selfCreated: Person | null } {
  const normalizedCreated: Person = {
    ...created,
    name: created.name.trim(),
    kind: created.kind === "department" ? "department" : "person",
  };

  if (existing.length === 0 && normalizedCreated.kind !== "department") {
    const cleanSelf = selfName.trim() || "Meg";
    if (normalizedCreated.name.toLowerCase() !== cleanSelf.toLowerCase()) {
      const selfColor =
        PERSON_COLORS.find((c) => c !== normalizedCreated.color) ||
        PERSON_COLORS[0];
      const selfPerson: Person = {
        id: selfId,
        name: cleanSelf,
        color: selfColor,
        kind: "person",
      };
      return {
        people: [selfPerson, normalizedCreated],
        selfCreated: selfPerson,
      };
    }
  }

  return {
    people: [...existing, normalizedCreated],
    selfCreated: null,
  };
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

  // Largest-remainder (Hamilton) apportionment guaranteeing each entry >= 1 and exact sum === 100.
  const exact = entries.map(([personId, rawShare], index) => {
    const quota = (rawShare / total) * 100;
    const base = Math.max(1, Math.floor(quota));
    return {
      personId,
      index,
      base,
      remainder: quota - Math.floor(quota),
    };
  });

  let sum = exact.reduce((acc, e) => acc + e.base, 0);
  if (sum < 100) {
    const byRemainder = [...exact].sort(
      (a, b) => b.remainder - a.remainder || a.index - b.index,
    );
    let idx = 0;
    while (sum < 100) {
      byRemainder[idx % byRemainder.length].base += 1;
      sum += 1;
      idx += 1;
    }
  } else if (sum > 100) {
    const bySmallestRem = [...exact].sort(
      (a, b) => a.remainder - b.remainder || b.index - a.index,
    );
    let guard = 0;
    while (sum > 100 && guard < 200) {
      let reduced = false;
      for (const item of bySmallestRem) {
        if (sum <= 100) break;
        if (item.base > 1) {
          item.base -= 1;
          sum -= 1;
          reduced = true;
        }
      }
      if (!reduced) break;
      guard += 1;
    }
  }

  return exact.map((e) => ({ personId: e.personId, share: e.base }));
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
