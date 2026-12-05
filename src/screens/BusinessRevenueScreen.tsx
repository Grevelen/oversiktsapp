import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetItem,
  BudgetSummary,
  ItemGroup,
  PersonFilter,
  SortMode,
} from "../domain/types";
import { getIncomesForMonthFiltered } from "../domain/budgetEngine";
import { incomeIcon } from "../domain/catalogs";
import {
  buildCategorizedSections,
  buildDisplayEntries,
  buildMergedGroupDraft,
  type DragEntryMeta,
} from "../domain/groupingEngine";
import { countText, fmtPct, formatShortMonth, kr } from "../domain/formatters";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getPersonSortKey,
  getSelectedFilterIds,
  isAllPersonFilter,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  EmptyState,
  MonthNavigator,
  Section,
  SortControl,
} from "../components/Common";
import {
  DraggableEntryItem,
  useDraggableEntries,
} from "../components/DraggableEntryList";
import { GestureBudgetLine } from "../components/GestureBudgetLine";
import { GroupLinkModal } from "../components/GroupLinkModal";
import {
  LinkedGroupCard,
  type OrganizationProps,
} from "../components/LinkedGroupCard";
import {
  BudgetDetailModal,
  type SelectedBudgetDetail,
} from "../components/BudgetDetailModal";

export function BusinessRevenueScreen({
  annual,
  monthKey,
  onChangeMonth,
  personFilter,
  onResetPersonFilter,
  data,
  budget,
  organization,
  addIncome,
  editIncome,
  deleteIncome,
  duplicateIncome,
}: {
  annual: boolean;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  data: AppData;
  budget: BudgetSummary;
  organization: OrganizationProps;
  addIncome: () => void;
  editIncome: (id: string) => void;
  deleteIncome: (id: string) => void;
  duplicateIncome: (id: string) => void;
}) {
  const { tr, trCat, locale } = useI18n();
  const [editMode, setEditMode] = useState(false);
  const [openSwipeRowId, setOpenSwipeRowId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  useEffect(() => {
    setOpenSwipeRowId(null);
  }, [monthKey, personFilter, annual]);

  const sort: SortMode = organization.sortPreferences?.income ?? "cost-desc";

  useEffect(() => {
    if (data.people.length === 0 && sort === "person-asc") {
      organization.onChangeSort("income", "cost-desc");
    }
  }, [data.people.length, sort]);

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  const activeIncomes = useMemo(
    () => getIncomesForMonthFiltered(data, monthKey, personFilter, annual),
    [data, monthKey, personFilter, annual],
  );

  const hasAnyIncomesInPeriod = useMemo(
    () => getIncomesForMonthFiltered(data, monthKey, "all", annual).length > 0,
    [data, monthKey, annual],
  );

  const totals = annual ? budget.annual : budget;
  const mult = annual ? 12 : 1;

  const recurringPeriodIncome = budget.recurringIncome * mult;
  const oneTimePeriodIncome = Math.max(0, totals.income - recurringPeriodIncome);
  const recurringSharePct =
    totals.income > 0
      ? Math.round((recurringPeriodIncome / totals.income) * 100)
      : 0;

  const peopleBadgeFor = (splits: BudgetItem["splits"]): string => {
    const summary = formatSplitsSummary(splits, data.people);
    if (summary) return summary;
    if (data.people.length > 0 && isSharedItem(splits, validPersonIds)) {
      return tr("Felles", "Shared");
    }
    return "";
  };

  const rows = useMemo(
    () =>
      activeIncomes.map(({ item: x, share }) => {
        const isOneTime = x.registeredPeriod === "once";
        const peopleTag = peopleBadgeFor(x.splits);
        const shareHint = formatFilteredShareHint(
          share,
          kr(Math.round(x.monthly * (!isOneTime && annual ? 12 : 1))),
        );
        const hasOrigin = Boolean(
          x.origin &&
            x.origin !== "Ikke oppgitt" &&
            x.origin !== "Not specified",
        );
        const typeLabel = trCat(x.category || x.name);
        const displayName = hasOrigin ? x.origin! : typeLabel;
        const subParts = [
          hasOrigin ? typeLabel : null,
          shareHint || peopleTag || null,
          isOneTime
            ? `${tr("Enkeltfaktura", "One-time")}${x.monthKey ? ` • ${formatShortMonth(x.monthKey, locale)}` : ""}`
            : tr("Fast avtale", "Recurring"),
          x.note || null,
        ].filter(Boolean);
        return {
          id: x.id,
          item: x,
          share,
          name: displayName,
          sub: subParts.join(" • "),
          category: x.category,
          personKey: getPersonSortKey(x.splits, data.people),
          monthly: x.monthly * (share / 100),
          isOneTime,
          icon: incomeIcon(x.category),
        };
      }),
    [activeIncomes, annual, data.people, locale, tr, trCat, validPersonIds],
  );

  const rowValue = (row: (typeof rows)[number]) =>
    row.isOneTime ? row.monthly : row.monthly * mult;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: rows,
        groups: organization.itemGroups,
        scope: "income",
        sort,
        customOrder: organization.customSortOrders?.income,
        getId: (r) => r.id,
        getValue: rowValue,
        getCategory: (r) => trCat(r.category),
        getPerson: (r) => r.personKey || "zzz",
        locale,
      }),
    [
      rows,
      organization.itemGroups,
      organization.customSortOrders?.income,
      sort,
      locale,
      trCat,
      annual,
    ],
  );

  const entryKeys = useMemo(
    () => displayEntries.map((e) => e.key),
    [displayEntries],
  );

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== "income") continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups]);

  const linkCandidates = useMemo(
    () =>
      rows.map((r) => ({
        id: r.id,
        title: r.name,
        subtitle: trCat(r.category),
        amount: rowValue(r),
        existingGroupName: groupNameByItemId.get(r.id),
      })),
    [rows, annual, trCat, groupNameByItemId],
  );

  const flatMode = sort === "custom";

  const categorizedSections = useMemo(
    () =>
      buildCategorizedSections({
        entries: displayEntries,
        sort,
        getCategory: (r) => r.category,
        translateCategory: trCat,
        locale,
      }),
    [displayEntries, sort, trCat, locale],
  );

  const entryToDragMeta = (
    entry: (typeof displayEntries)[number],
  ): DragEntryMeta =>
    entry.kind === "group"
      ? {
          kind: "group",
          key: entry.key,
          group: entry.group,
          title: entry.group.name,
        }
      : {
          kind: "single",
          key: entry.key,
          id: entry.item.id,
          title: entry.item.name,
          category: entry.item.category,
        };

  const dragMetaList = useMemo<DragEntryMeta[]>(() => {
    if (flatMode) return displayEntries.map(entryToDragMeta);
    return categorizedSections.flatMap((sec) =>
      collapsedSections[sec.id] ? [] : sec.entries.map(entryToDragMeta),
    );
  }, [flatMode, displayEntries, categorizedSections, collapsedSections]);

  const visualIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    dragMetaList.forEach((m, idx) => map.set(m.key, idx));
    return map;
  }, [dragMetaList]);

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder("income", nextOrder, true),
    onMerge: (source, target) => {
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope: "income",
        translateCategory: trCat,
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const selected: SelectedBudgetDetail | null = useMemo(() => {
    if (!selectedId) return null;
    const match = activeIncomes.find((e) => e.item.id === selectedId);
    if (!match) return null;
    const x = match.item;
    const isOneTime = x.registeredPeriod === "once";
    const peopleTag = peopleBadgeFor(x.splits);
    const hasOrigin = Boolean(
      x.origin && x.origin !== "Ikke oppgitt" && x.origin !== "Not specified",
    );
    const displayName = hasOrigin ? x.origin! : trCat(x.category);
    return {
      tone: "income",
      kicker: tr("DRIFTSINNTEKT (EKS. MVA)", "OPERATING REVENUE (EXCL. VAT)"),
      icon: incomeIcon(x.category),
      title: displayName,
      category: x.category,
      monthly: x.monthly,
      share: match.share,
      isOneTime,
      details: [
        ...(hasOrigin
          ? [{ label: tr("Inntektstype", "Revenue type"), value: trCat(x.category) }]
          : []),
        ...(peopleTag
          ? [{ label: tr("Avdeling / tilknyttet", "Dept / assigned to"), value: peopleTag }]
          : []),
        ...(isOneTime && x.date
          ? [{ label: tr("Fakturadato", "Invoice date"), value: x.date }]
          : []),
        ...(x.note ? [{ label: tr("Notat", "Note"), value: x.note }] : []),
      ],
      onEdit: () => editIncome(x.id),
      onDelete: () => deleteIncome(x.id),
      onDuplicate: isOneTime ? () => duplicateIncome(x.id) : undefined,
    };
  }, [selectedId, activeIncomes, data.people, locale, tr, trCat]);

  const summaryDetail = useMemo(() => {
    const countPart = countText(
      activeIncomes.length,
      tr("inntektskilde", "revenue stream"),
      tr("inntektskilder", "revenue streams"),
    );
    if (totals.income <= 0) {
      return tr(
        "Alle beløp føres eks. mva",
        "All amounts recorded excl. VAT",
      );
    }
    if (recurringPeriodIncome > 0 && oneTimePeriodIncome > 0) {
      return tr(
        `${fmtPct(recurringSharePct, locale)} fast (${kr(Math.round(recurringPeriodIncome))}) • ${kr(Math.round(oneTimePeriodIncome))} enkeltfaktura`,
        `${fmtPct(recurringSharePct, locale)} recurring (${kr(Math.round(recurringPeriodIncome))}) • ${kr(Math.round(oneTimePeriodIncome))} one-time`,
      );
    }
    if (recurringPeriodIncome > 0) {
      return annual
        ? `${kr(Math.round(budget.recurringIncome))}/${tr("mnd", "mo")} • ${countPart}`
        : `${kr(Math.round(budget.annual.income))}/${tr("år", "yr")} • ${countPart}`;
    }
    return `${tr("Kun enkeltfakturaer i perioden", "One-time invoices only")} • ${countPart}`;
  }, [
    activeIncomes.length,
    totals.income,
    recurringPeriodIncome,
    oneTimePeriodIncome,
    recurringSharePct,
    annual,
    budget.recurringIncome,
    budget.annual.income,
    locale,
    tr,
  ]);

  const renderLine = (r: (typeof rows)[number]) => (
    <GestureBudgetLine
      key={r.id}
      rowId={r.id}
      openRowId={openSwipeRowId}
      onOpenRow={setOpenSwipeRowId}
      editMode={editMode}
      icon={r.icon}
      name={r.name}
      sub={r.sub}
      value={rowValue(r)}
      isOneTime={r.isOneTime}
      period={
        r.isOneTime
          ? tr("engang", "once")
          : annual
            ? tr("år", "yr")
            : tr("mnd", "mo")
      }
      onPress={() => setSelectedId(r.id)}
      onEdit={() => editIncome(r.id)}
      onDelete={() => deleteIncome(r.id)}
    />
  );

  const renderDraggableEntry = (
    entry: (typeof displayEntries)[number],
    visualIndex: number,
    sectionId?: string,
  ) => {
    if (entry.kind === "group") {
      const expanded = Boolean(expandedGroups[entry.group.id]);
      return (
        <DraggableEntryItem
          key={entry.group.id}
          entryKey={entry.key}
          visualIndex={visualIndex}
          sectionId={sectionId}
          controller={dragController}
          mergeHintLabel={tr(
            `Legg til i «${entry.group.name}»`,
            `Add to “${entry.group.name}”`,
          )}
        >
          <LinkedGroupCard
            name={entry.group.name}
            icon={entry.group.icon}
            memberNames={entry.items.map((m) => m.name)}
            totalAmount={entry.sortValue}
            period={annual ? tr("år", "yr") : tr("mnd", "mo")}
            expanded={expanded}
            onToggleExpand={() =>
              setExpandedGroups((prev) => ({
                ...prev,
                [entry.group.id]: !prev[entry.group.id],
              }))
            }
            onEditGroup={() => {
              setEditingGroup(entry.group);
              setLinkModalOpen(true);
            }}
            onDissolveGroup={() =>
              organization.onDissolveGroup(entry.group.id)
            }
          >
            {entry.items.map(renderLine)}
          </LinkedGroupCard>
        </DraggableEntryItem>
      );
    }

    return (
      <DraggableEntryItem
        key={entry.key}
        entryKey={entry.key}
        visualIndex={visualIndex}
        sectionId={sectionId}
        controller={dragController}
      >
        {renderLine(entry.item)}
      </DraggableEntryItem>
    );
  };

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />

      <View
        style={[
          S.summary,
          {
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          },
        ]}
      >
        <View style={[S.flex, { minWidth: 0, paddingRight: 12 }]}>
          <Text style={S.kicker}>
            {tr("DRIFTSINNTEKTER (EKS. MVA)", "OPERATING REVENUE (EXCL. VAT)")}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            style={S.summaryAmount}
          >
            {kr(Math.round(totals.income))}
          </Text>
          <Text style={S.summaryText}>{summaryDetail}</Text>
        </View>
        <Pressable
          onPress={addIncome}
          accessibilityRole="button"
          accessibilityLabel={tr("Legg til", "Add")}
          style={({ pressed }) => [S.heroAddButton, pressed && S.pressedSoft]}
        >
          <Ionicons name="add" size={26} color={C.white} />
        </Pressable>
      </View>

      <Section
        title={tr("Omsetning og kunder", "Revenue & clients")}
        right={
          rows.length > 0 ? (
            <SortControl
              inline
              value={sort}
              setValue={(nextMode) =>
                organization.onChangeSort(
                  "income",
                  nextMode,
                  nextMode === "custom" ? entryKeys : undefined,
                )
              }
              showPersonSort={data.people.length > 0}
              showSort={rows.length > 1}
              kind="amount"
              onLinkItems={
                rows.length > 1
                  ? () => {
                      setEditingGroup(null);
                      setLinkModalOpen(true);
                    }
                  : undefined
              }
              editMode={editMode}
              onToggleEdit={() => setEditMode((v) => !v)}
            />
          ) : undefined
        }
      />

      {rows.length === 0 ? (() => {
        const isFiltered = !isAllPersonFilter(personFilter);
        const selectedIds = getSelectedFilterIds(personFilter);
        const isSharedOnly =
          selectedIds.length === 1 && selectedIds[0] === "shared";
        return (
          <EmptyState
            icon="trending-up-outline"
            title={
              isFiltered && hasAnyIncomesInPeriod
                ? isSharedOnly
                  ? tr("Ingen felles inntekter", "No shared revenue")
                  : tr(
                      "Ingen inntekter for dette valget",
                      "No revenue for this selection",
                    )
                : tr(
                    "Ingen driftsinntekter ennå",
                    "No operating revenue yet",
                  )
            }
            subtitle={
              isFiltered && hasAnyIncomesInPeriod
                ? tr(
                    "Velg «Alle» i toppteksten eller legg til en inntekt på valgt avdeling.",
                    "Select “All” in the header or add revenue for the selected department.",
                  )
                : tr(
                    "Legg inn faste kundeavtaler, varesalg eller enkeltfakturaer (eks. mva) for å følge omsetningen.",
                    "Add recurring client contracts, product sales, or one-time invoices (excl. VAT) to track revenue.",
                  )
            }
            actionLabel={
              isFiltered && hasAnyIncomesInPeriod
                ? tr("Vis alle", "Show all")
                : tr("Legg til inntekt", "Add revenue")
            }
            actionIcon={
              isFiltered && hasAnyIncomesInPeriod ? "people-outline" : "add"
            }
            onAction={
              isFiltered && hasAnyIncomesInPeriod
                ? onResetPersonFilter
                : addIncome
            }
          />
        );
      })() : flatMode ? (
        <View>
          {displayEntries.map((entry, idx) => renderDraggableEntry(entry, idx))}
        </View>
      ) : (
        <View>
          {categorizedSections.map((section) => {
            const collapsed = Boolean(collapsedSections[section.id]);
            const secDragging =
              !collapsed &&
              dragController.isSectionDragging(
                section.entries.map((e) => e.key),
              );
            return (
              <View
                key={section.id}
                onLayout={(e) =>
                  dragController.registerSectionOffset(
                    section.id,
                    e.nativeEvent.layout.y,
                  )
                }
                style={[
                  S.budgetGroup,
                  collapsed && S.budgetGroupCollapsed,
                  secDragging && { zIndex: 100, elevation: 12 },
                ]}
              >
                <Pressable
                  onPress={() =>
                    setCollapsedSections((prev) => ({
                      ...prev,
                      [section.id]: !prev[section.id],
                    }))
                  }
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed }}
                  style={({ pressed }) => [
                    S.budgetGroupHead,
                    collapsed && S.budgetGroupHeadCollapsed,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text style={S.budgetGroupTitle} numberOfLines={1}>
                    {section.title}
                  </Text>
                  <View style={S.budgetGroupHeadRight}>
                    <Text style={S.budgetGroupTotal} numberOfLines={1}>
                      {kr(Math.round(section.total))}/
                      {annual ? tr("år", "yr") : tr("mnd", "mo")}
                    </Text>
                    <Ionicons
                      name={collapsed ? "chevron-down" : "chevron-up"}
                      size={16}
                      color={C.muted}
                    />
                  </View>
                </Pressable>
                {!collapsed
                  ? section.entries.map((entry) =>
                      renderDraggableEntry(
                        entry,
                        visualIndexByKey.get(entry.key) ?? 0,
                        section.id,
                      ),
                    )
                  : null}
              </View>
            );
          })}
        </View>
      )}

      <GroupLinkModal
        visible={linkModalOpen}
        close={() => {
          setLinkModalOpen(false);
          setEditingGroup(null);
        }}
        editingGroup={editingGroup}
        candidates={linkCandidates}
        annual={annual}
        onSave={(draft) =>
          organization.onSaveGroup({ ...draft, scope: "income" })
        }
        onDissolve={organization.onDissolveGroup}
      />

      <BudgetDetailModal
        selected={selected}
        annual={annual}
        close={() => setSelectedId(null)}
      />
    </>
  );
}
