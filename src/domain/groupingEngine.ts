import type {
  AppData,
  AppLocale,
  CustomSortOrders,
  Icon,
  ItemGroup,
  ItemGroupScope,
  PreferredSortModes,
  SortMode,
} from "./types";
import { uid } from "./formatters";

export const GROUP_ICON_CHOICES: Icon[] = [
  "link-outline",
  "home-outline",
  "car-outline",
  "shield-checkmark-outline",
  "people-outline",
  "heart-outline",
  "paw-outline",
  "airplane-outline",
  "business-outline",
  "briefcase-outline",
  "wallet-outline",
  "tv-outline",
  "musical-notes-outline",
  "flash-outline",
  "school-outline",
  "barbell-outline",
  "cart-outline",
  "medkit-outline",
  "boat-outline",
  "layers-outline",
];

const GROUP_ICON_SET = new Set<string>(GROUP_ICON_CHOICES);

export function normalizeGroupIcon(icon: unknown): Icon | undefined {
  return typeof icon === "string" && GROUP_ICON_SET.has(icon)
    ? (icon as Icon)
    : undefined;
}

export const VALID_GROUP_SCOPES: ItemGroupScope[] = [
  "insurance",
  "subscription",
  "goal",
  "income",
  "expense",
];

const VALID_SCOPE_SET = new Set<ItemGroupScope>(VALID_GROUP_SCOPES);

const VALID_SORT_SET = new Set<SortMode>([
  "cost-desc",
  "cost-asc",
  "category-asc",
  "category-desc",
  "person-asc",
  "custom",
]);

export type DisplayEntry<T> =
  | {
      kind: "single";
      key: string;
      item: T;
      sortValue: number;
      sortCategory: string;
      sortPerson: string;
    }
  | {
      kind: "group";
      key: string;
      group: ItemGroup;
      items: T[];
      sortValue: number;
      sortCategory: string;
      sortPerson: string;
    };

export function normalizeItemGroups(
  raw: unknown,
  validIdsByScope?: Partial<Record<ItemGroupScope, Set<string>>>,
): ItemGroup[] {
  if (!Array.isArray(raw)) return [];
  const usedIdsByScope = new Map<ItemGroupScope, Set<string>>();
  const seenGroupIds = new Set<string>();
  const result: ItemGroup[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const g = entry as Partial<ItemGroup>;
    if (
      typeof g.id !== "string" ||
      !g.id.trim() ||
      seenGroupIds.has(g.id) ||
      typeof g.scope !== "string" ||
      !VALID_SCOPE_SET.has(g.scope as ItemGroupScope) ||
      typeof g.name !== "string" ||
      !Array.isArray(g.itemIds)
    ) {
      continue;
    }

    const scope = g.scope as ItemGroupScope;
    const name = g.name.trim();
    if (!name) continue;

    const validSet = validIdsByScope?.[scope];
    if (!usedIdsByScope.has(scope)) usedIdsByScope.set(scope, new Set());
    const used = usedIdsByScope.get(scope)!;

    const cleanIds: string[] = [];
    for (const id of g.itemIds) {
      if (typeof id !== "string" || !id.trim()) continue;
      if (validSet && !validSet.has(id)) continue;
      if (used.has(id) || cleanIds.includes(id)) continue;
      cleanIds.push(id);
    }

    if (cleanIds.length < 2) continue;

    cleanIds.forEach((id) => used.add(id));
    seenGroupIds.add(g.id);
    const icon = normalizeGroupIcon(g.icon);
    result.push({
      id: g.id,
      scope,
      name,
      ...(icon ? { icon } : {}),
      itemIds: cleanIds,
    });
  }

  return result;
}

export function normalizeCustomSortOrders(raw: unknown): CustomSortOrders {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const out: CustomSortOrders = {};
  for (const scope of VALID_GROUP_SCOPES) {
    const list = obj[scope];
    if (!Array.isArray(list)) continue;
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const entry of list) {
      if (typeof entry !== "string" || !entry.trim() || seen.has(entry)) continue;
      seen.add(entry);
      clean.push(entry);
    }
    if (clean.length > 0) {
      out[scope] = clean;
    }
  }
  return out;
}

export function normalizeSortPreferences(raw: unknown): PreferredSortModes {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const out: PreferredSortModes = {};
  for (const scope of VALID_GROUP_SCOPES) {
    const val = obj[scope];
    if (typeof val === "string" && VALID_SORT_SET.has(val as SortMode)) {
      out[scope] = val as SortMode;
    }
  }
  return out;
}

export function getValidIdsByScope(
  data: Pick<AppData, "insurance" | "subscriptions" | "goals" | "incomes" | "expenses">,
): Record<ItemGroupScope, Set<string>> {
  const insuranceIds = new Set(data.insurance.map((x) => x.id));
  const subscriptionIds = new Set(data.subscriptions.map((x) => x.id));
  const goalIds = new Set(data.goals.map((x) => x.id));
  const incomeIds = new Set(data.incomes.map((x) => x.id));
  const expenseIds = new Set<string>([
    ...data.expenses.map((x) => x.id),
    ...data.insurance.map((x) => `bi-${x.id}`),
    ...data.subscriptions.map((x) => `bs-${x.id}`),
  ]);

  return {
    insurance: insuranceIds,
    subscription: subscriptionIds,
    goal: goalIds,
    income: incomeIds,
    expense: expenseIds,
  };
}

export function pruneItemGroupsAndOrders(data: AppData): AppData {
  const validByScope = getValidIdsByScope(data);
  const itemGroups = normalizeItemGroups(data.itemGroups, validByScope);

  const validGroupIdsByScope: Record<ItemGroupScope, Set<string>> = {
    insurance: new Set(),
    subscription: new Set(),
    goal: new Set(),
    income: new Set(),
    expense: new Set(),
  };
  for (const g of itemGroups) {
    validGroupIdsByScope[g.scope].add(g.id);
  }

  const rawOrders = normalizeCustomSortOrders(data.customSortOrders);
  const cleanedOrders: CustomSortOrders = {};
  for (const scope of VALID_GROUP_SCOPES) {
    const list = rawOrders[scope];
    if (!list?.length) continue;
    const kept = list.filter(
      (key) =>
        validByScope[scope].has(key) || validGroupIdsByScope[scope].has(key),
    );
    if (kept.length > 0) {
      cleanedOrders[scope] = kept;
    }
  }

  return {
    ...data,
    itemGroups,
    customSortOrders: cleanedOrders,
  };
}

export function createOrUpdateItemGroup(
  currentGroups: ItemGroup[] | undefined,
  draft: {
    id?: string;
    scope: ItemGroupScope;
    name: string;
    icon?: Icon;
    itemIds: string[];
  },
): ItemGroup[] {
  const cleanName = draft.name.trim();
  const uniqueIds = [...new Set(draft.itemIds.filter(Boolean))];
  const base = currentGroups || [];

  if (!cleanName || uniqueIds.length < 2) {
    return draft.id ? base.filter((g) => g.id !== draft.id) : base;
  }

  const assignedSet = new Set(uniqueIds);
  const groupId = draft.id || uid("grp");

  // Remove selected items from any other groups in the same scope, and drop groups that fall below 2 items
  const updatedOthers = base
    .filter((g) => g.id !== groupId)
    .map((g) => {
      if (g.scope !== draft.scope) return g;
      const remaining = g.itemIds.filter((id) => !assignedSet.has(id));
      return { ...g, itemIds: remaining };
    })
    .filter((g) => g.itemIds.length >= 2);

  const existing = draft.id ? base.find((g) => g.id === draft.id) : undefined;
  const resolvedIcon =
    draft.icon !== undefined
      ? normalizeGroupIcon(draft.icon)
      : normalizeGroupIcon(existing?.icon);

  const nextGroup: ItemGroup = {
    id: groupId,
    scope: draft.scope,
    name: cleanName,
    ...(resolvedIcon && resolvedIcon !== "link-outline"
      ? { icon: resolvedIcon }
      : {}),
    itemIds: uniqueIds,
  };

  if (draft.id) {
    const existingIndex = base.findIndex((g) => g.id === draft.id);
    if (existingIndex >= 0) {
      const result: ItemGroup[] = [];
      let inserted = false;
      for (const g of base) {
        if (g.id === draft.id) {
          result.push(nextGroup);
          inserted = true;
        } else {
          const kept = updatedOthers.find((u) => u.id === g.id);
          if (kept) result.push(kept);
        }
      }
      if (!inserted) result.push(nextGroup);
      return result;
    }
  }

  return [...updatedOthers, nextGroup];
}

export function dissolveItemGroup(
  currentGroups: ItemGroup[] | undefined,
  groupId: string,
): ItemGroup[] {
  return (currentGroups || []).filter((g) => g.id !== groupId);
}

export function removeItemFromGroup(
  currentGroups: ItemGroup[] | undefined,
  groupId: string,
  itemId: string,
): ItemGroup[] {
  return (currentGroups || [])
    .map((g) =>
      g.id === groupId
        ? { ...g, itemIds: g.itemIds.filter((id) => id !== itemId) }
        : g,
    )
    .filter((g) => g.itemIds.length >= 2);
}

export function moveOrderKey(
  currentKeys: string[],
  key: string,
  direction: "up" | "down",
): string[] {
  const index = currentKeys.indexOf(key);
  if (index < 0) return currentKeys;
  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= currentKeys.length) return currentKeys;
  const next = [...currentKeys];
  const [moved] = next.splice(index, 1);
  next.splice(target, 0, moved);
  return next;
}

export function reorderOrderKeys(
  currentKeys: string[],
  fromIndex: number,
  toIndex: number,
): string[] {
  if (
    fromIndex < 0 ||
    fromIndex >= currentKeys.length ||
    toIndex < 0 ||
    toIndex >= currentKeys.length ||
    fromIndex === toIndex
  ) {
    return currentKeys;
  }
  const next = [...currentKeys];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export type DragEntryMeta =
  | {
      kind: "single";
      key: string;
      id: string;
      title: string;
      category?: string;
    }
  | {
      kind: "group";
      key: string;
      group: ItemGroup;
      title: string;
    };

export function buildMergedGroupDraft(params: {
  source: DragEntryMeta;
  target: DragEntryMeta;
  scope: ItemGroupScope;
  translateCategory?: (category: string) => string;
}): {
  id?: string;
  scope: ItemGroupScope;
  name: string;
  icon?: Icon;
  itemIds: string[];
} | null {
  const { source, target, scope, translateCategory } = params;
  if (source.key === target.key) return null;

  const sourceIds =
    source.kind === "group" ? source.group.itemIds : [source.id];
  const targetIds =
    target.kind === "group" ? target.group.itemIds : [target.id];

  const mergedIds = [...new Set([...targetIds, ...sourceIds].filter(Boolean))];
  if (mergedIds.length < 2) return null;

  if (target.kind === "group") {
    return {
      id: target.group.id,
      scope,
      name: target.group.name,
      icon: target.group.icon,
      itemIds: mergedIds,
    };
  }

  if (source.kind === "group") {
    return {
      id: source.group.id,
      scope,
      name: source.group.name,
      icon: source.group.icon,
      itemIds: [...new Set([...sourceIds, ...targetIds].filter(Boolean))],
    };
  }

  const cleanSourceTitle = source.title.trim();
  const cleanTargetTitle = target.title.trim();

  let name = "";
  if (
    cleanTargetTitle &&
    cleanSourceTitle &&
    cleanTargetTitle.toLocaleLowerCase("nb-NO") ===
      cleanSourceTitle.toLocaleLowerCase("nb-NO")
  ) {
    name = cleanTargetTitle;
  } else {
    const suggested = suggestGroupName([cleanTargetTitle, cleanSourceTitle]);
    if (suggested) {
      name = suggested;
    } else if (
      source.category &&
      target.category &&
      source.category === target.category &&
      source.category !== "Annet" &&
      source.category !== "Other"
    ) {
      name = translateCategory
        ? translateCategory(target.category)
        : target.category;
    } else {
      name = [cleanTargetTitle, cleanSourceTitle].filter(Boolean).join(" + ");
    }
  }

  if (!name.trim()) return null;

  return {
    scope,
    name: name.trim(),
    itemIds: mergedIds,
  };
}

export type VerticalRect = {
  key: string;
  y: number;
  height: number;
};

export type VerticalDragTarget =
  | { kind: "none" }
  | { kind: "merge"; targetKey: string }
  | { kind: "reorder"; insertIndex: number };

/**
 * Given measured vertical frames of visual entries in top-to-bottom order and the
 * vertical center of the dragged card, determines whether releasing will:
 * - merge/link onto a target card (center zone of another card), or
 * - reorder to an insertion slot (edge/gap zone between cards or ends of list).
 */
export function resolveVerticalDragTarget(
  rects: VerticalRect[],
  draggedKey: string,
  dragCenterY: number,
): VerticalDragTarget {
  const dragIndex = rects.findIndex((r) => r.key === draggedKey);
  if (dragIndex < 0 || rects.length < 2) return { kind: "none" };

  // 1. Check if center falls inside the inner merge zone of any OTHER card.
  for (let i = 0; i < rects.length; i += 1) {
    const r = rects[i];
    if (r.key === draggedKey || r.height <= 0) continue;
    const edgePad = Math.min(22, Math.max(12, r.height * 0.24));
    const mergeTop = r.y + edgePad;
    const mergeBottom = r.y + r.height - edgePad;
    if (mergeBottom > mergeTop && dragCenterY >= mergeTop && dragCenterY <= mergeBottom) {
      return { kind: "merge", targetKey: r.key };
    }
  }

  // 2. Otherwise resolve insertion slot (0..rects.length) based on card midpoints.
  let insertIndex = rects.length;
  for (let i = 0; i < rects.length; i += 1) {
    const mid = rects[i].y + rects[i].height / 2;
    if (dragCenterY < mid) {
      insertIndex = i;
      break;
    }
  }

  // Dropping right before or right after the dragged item's own slot is a no-op.
  if (insertIndex === dragIndex || insertIndex === dragIndex + 1) {
    return { kind: "none" };
  }

  return { kind: "reorder", insertIndex };
}

/**
 * Converts a visual insertion slot (0..length) into the final destination array index
 * for `reorderOrderKeys(keys, fromIndex, toIndex)`.
 */
export function insertionSlotToTargetIndex(
  fromIndex: number,
  insertSlot: number,
  length: number,
): number {
  const raw = insertSlot > fromIndex ? insertSlot - 1 : insertSlot;
  return Math.max(0, Math.min(length - 1, raw));
}

export function buildDisplayEntries<T>(params: {
  items: T[];
  groups: ItemGroup[] | undefined;
  scope: ItemGroupScope;
  sort: SortMode;
  customOrder?: string[];
  getId: (item: T) => string;
  getValue: (item: T) => number;
  getCategory: (item: T) => string;
  getPerson: (item: T) => string;
  locale: AppLocale;
}): DisplayEntry<T>[] {
  const {
    items,
    groups,
    scope,
    sort,
    customOrder,
    getId,
    getValue,
    getCategory,
    getPerson,
    locale,
  } = params;

  const byId = new Map<string, T>();
  for (const item of items) {
    byId.set(getId(item), item);
  }

  const scopeGroups = (groups || []).filter((g) => g.scope === scope);
  const groupedItemIds = new Set<string>();
  const entries: DisplayEntry<T>[] = [];

  for (const group of scopeGroups) {
    const visibleMembers = group.itemIds
      .map((id) => byId.get(id))
      .filter((x): x is T => x !== undefined);

    if (visibleMembers.length >= 2) {
      visibleMembers.forEach((m) => groupedItemIds.add(getId(m)));
      const sortValue = visibleMembers.reduce(
        (sum, m) => sum + getValue(m),
        0,
      );
      const localeCodeForGroup = locale === "en" ? "en" : "nb";
      const sortPerson = visibleMembers
        .map((m) => getPerson(m))
        .sort((a, b) => a.localeCompare(b, localeCodeForGroup))[0];
      entries.push({
        kind: "group",
        key: group.id,
        group,
        items: visibleMembers,
        sortValue,
        sortCategory: group.name,
        sortPerson,
      });
    }
  }

  for (const item of items) {
    const id = getId(item);
    if (groupedItemIds.has(id)) continue;
    entries.push({
      kind: "single",
      key: id,
      item,
      sortValue: getValue(item),
      sortCategory: getCategory(item),
      sortPerson: getPerson(item),
    });
  }

  const localeCode = locale === "en" ? "en" : "nb";

  if (sort === "custom") {
    const orderIndex = new Map<string, number>();
    (customOrder || []).forEach((k, idx) => orderIndex.set(k, idx));
    return [...entries].sort((a, b) => {
      const idxA = orderIndex.has(a.key)
        ? orderIndex.get(a.key)!
        : Number.MAX_SAFE_INTEGER;
      const idxB = orderIndex.has(b.key)
        ? orderIndex.get(b.key)!
        : Number.MAX_SAFE_INTEGER;
      if (idxA !== idxB) return idxA - idxB;
      return b.sortValue - a.sortValue;
    });
  }

  return [...entries].sort((a, b) => {
    if (sort === "person-asc") {
      return (
        a.sortPerson.localeCompare(b.sortPerson, localeCode) ||
        b.sortValue - a.sortValue
      );
    }
    if (sort === "category-asc") {
      return (
        a.sortCategory.localeCompare(b.sortCategory, localeCode) ||
        b.sortValue - a.sortValue
      );
    }
    if (sort === "category-desc") {
      return (
        b.sortCategory.localeCompare(a.sortCategory, localeCode) ||
        b.sortValue - a.sortValue
      );
    }
    if (sort === "cost-asc") {
      return a.sortValue - b.sortValue;
    }
    return b.sortValue - a.sortValue;
  });
}

export type CategorizedSection<T> = {
  id: string;
  title: string;
  total: number;
  sortPerson: string;
  entries: DisplayEntry<T>[];
};

/**
 * Groups DisplayEntry items (both single items and linked groups) into category sections
 * and applies the active sort mode consistently to BOTH sections and entries within them.
 * - Linked groups whose members share a single category live inside that category section.
 * - Cross-category linked groups form their own section titled with the group name and
 *   participate in the exact same sorting rules as every other section.
 */
export function buildCategorizedSections<T>(params: {
  entries: DisplayEntry<T>[];
  sort: SortMode;
  getCategory: (item: T) => string;
  translateCategory: (category: string) => string;
  locale: AppLocale;
}): CategorizedSection<T>[] {
  const { entries, sort, getCategory, translateCategory, locale } = params;
  const localeCode = locale === "en" ? "en" : "nb";

  const sectionMap = new Map<string, CategorizedSection<T>>();

  const addToSection = (id: string, title: string, entry: DisplayEntry<T>) => {
    let section = sectionMap.get(id);
    if (!section) {
      section = {
        id,
        title,
        total: 0,
        sortPerson: entry.sortPerson,
        entries: [],
      };
      sectionMap.set(id, section);
    }
    section.entries.push(entry);
    section.total += entry.sortValue;
    if (entry.sortPerson.localeCompare(section.sortPerson, localeCode) < 0) {
      section.sortPerson = entry.sortPerson;
    }
  };

  for (const entry of entries) {
    if (entry.kind === "single") {
      const cat = getCategory(entry.item);
      addToSection(`cat-${cat}`, translateCategory(cat), entry);
    } else {
      const distinctCats = new Set(entry.items.map(getCategory));
      if (distinctCats.size === 1) {
        const onlyCat = getCategory(entry.items[0]);
        addToSection(`cat-${onlyCat}`, translateCategory(onlyCat), entry);
      } else {
        addToSection(`grp-${entry.group.id}`, entry.group.name, entry);
      }
    }
  }

  const sections = [...sectionMap.values()];

  for (const section of sections) {
    section.entries.sort((a, b) => {
      if (sort === "person-asc") {
        return (
          a.sortPerson.localeCompare(b.sortPerson, localeCode) ||
          b.sortValue - a.sortValue
        );
      }
      if (sort === "category-asc") {
        return (
          a.sortCategory.localeCompare(b.sortCategory, localeCode) ||
          b.sortValue - a.sortValue
        );
      }
      if (sort === "category-desc") {
        return (
          b.sortCategory.localeCompare(a.sortCategory, localeCode) ||
          b.sortValue - a.sortValue
        );
      }
      if (sort === "cost-asc") {
        return a.sortValue - b.sortValue;
      }
      return b.sortValue - a.sortValue;
    });
  }

  sections.sort((a, b) => {
    if (sort === "category-asc") {
      return a.title.localeCompare(b.title, localeCode) || b.total - a.total;
    }
    if (sort === "category-desc") {
      return b.title.localeCompare(a.title, localeCode) || b.total - a.total;
    }
    if (sort === "person-asc") {
      return (
        a.sortPerson.localeCompare(b.sortPerson, localeCode) ||
        b.total - a.total ||
        a.title.localeCompare(b.title, localeCode)
      );
    }
    if (sort === "cost-asc") {
      return a.total - b.total || a.title.localeCompare(b.title, localeCode);
    }
    return b.total - a.total || a.title.localeCompare(b.title, localeCode);
  });

  return sections;
}

export function suggestGroupName(names: string[]): string {
  const cleaned = names.map((n) => n.trim()).filter(Boolean);
  if (cleaned.length < 2) return "";

  // Look for a shared trailing token (e.g. "Husforsikring Storgata 12" + "Innboforsikring Storgata 12" -> "Storgata 12")
  const tokenLists = cleaned.map((n) => n.split(/\s+/));
  const firstTokens = tokenLists[0];
  const sharedTokens = firstTokens.filter((token) => {
    if (token.length < 2) return false;
    const low = token.toLocaleLowerCase("nb-NO");
    return tokenLists.every((list) =>
      list.some((t) => t.toLocaleLowerCase("nb-NO") === low),
    );
  });

  if (sharedTokens.length > 0) {
    return sharedTokens.join(" ");
  }

  return "";
}
