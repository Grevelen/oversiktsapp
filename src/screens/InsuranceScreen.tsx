import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import type {
  Insurance,
  ItemGroup,
  Person,
  PersonFilter,
  SortMode,
} from "../domain/types";
import {
  countText,
  getCurrencyMeta,
  kr,
  periodLabel,
} from "../domain/formatters";
import { insIcon } from "../domain/catalogs";
import {
  buildDisplayEntries,
  buildMergedGroupDraft,
  type DragEntryMeta,
} from "../domain/groupingEngine";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  getSelectedFilterIds,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import {
  EmptyState,
  Section,
  SortControl,
  Summary,
} from "../components/Common";
import {
  BudgetDetailModal,
  type SelectedBudgetDetail,
} from "../components/BudgetDetailModal";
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

export function InsuranceScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  items,
  people,
  organization,
  add,
  del,
  edit,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  items: Insurance[];
  people: Person[];
  organization: OrganizationProps;
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const { tr, trCat, locale, currency } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const sort: SortMode =
    organization.sortPreferences?.insurance ?? "cost-desc";

  const selected = useMemo(
    () => (selectedId ? items.find((x) => x.id === selectedId) || null : null),
    [items, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);

  useEffect(() => {
    if (people.length === 0 && sort === "person-asc") {
      organization.onChangeSort("insurance", "cost-desc");
    }
  }, [people.length, sort]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredItems = useMemo(
    () =>
      items
        .map((item) => ({
          item,
          share: getBudgetShareForPerson(
            item.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [items, personFilter, validPersonIds],
  );

  const mult = annual ? 12 : 1;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: filteredItems,
        groups: organization.itemGroups,
        scope: "insurance",
        sort,
        customOrder: organization.customSortOrders?.insurance,
        getId: (x) => x.item.id,
        getValue: (x) => x.item.monthly * (x.share / 100),
        getCategory: (x) => trCat(x.item.type),
        getPerson: (x) => getPersonSortKey(x.item.splits, people),
        locale,
      }),
    [
      filteredItems,
      organization.itemGroups,
      organization.customSortOrders?.insurance,
      sort,
      people,
      locale,
      trCat,
    ],
  );

  const entryKeys = useMemo(
    () => displayEntries.map((e) => e.key),
    [displayEntries],
  );

  const dragMetaList = useMemo<DragEntryMeta[]>(
    () =>
      displayEntries.map((entry) =>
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
              id: entry.item.item.id,
              title: trCat(entry.item.item.type),
              category: entry.item.item.provider,
            },
      ),
    [displayEntries, trCat],
  );

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder("insurance", nextOrder, true),
    onMerge: (source, target) => {
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope: "insurance",
        translateCategory: trCat,
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== "insurance") continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups]);

  const linkCandidates = useMemo(
    () =>
      filteredItems.map(({ item: x, share }) => ({
        id: x.id,
        title: trCat(x.type),
        subtitle:
          x.provider === "Ikke registrert"
            ? tr("Ikke registrert", "Not recorded")
            : x.provider,
        amount: x.monthly * (share / 100) * mult,
        existingGroupName: groupNameByItemId.get(x.id),
      })),
    [filteredItems, mult, trCat, tr, groupNameByItemId],
  );

  const handleSortChange = (nextMode: SortMode) => {
    organization.onChangeSort(
      "insurance",
      nextMode,
      nextMode === "custom" ? entryKeys : undefined,
    );
  };

  const renderInsuranceLine = (x: Insurance, share: number) => {
    const peopleTag =
      formatSplitsSummary(x.splits, people) ||
      (people.length > 0 && isSharedItem(x.splits, validPersonIds)
        ? tr("Felles", "Shared")
        : "");
    const shareHint = formatFilteredShareHint(
      share,
      kr(Math.round(x.monthly * mult)),
    );
    const sub = [
      x.provider === "Ikke registrert"
        ? tr("Ikke registrert", "Not recorded")
        : x.provider,
      shareHint || peopleTag || null,
      x.note || null,
    ]
      .filter(Boolean)
      .join(" • ");
    return (
      <GestureBudgetLine
        key={x.id}
        icon={insIcon(x.type)}
        name={trCat(x.type)}
        sub={sub}
        value={x.monthly * (share / 100) * mult}
        period={annual ? tr("år", "yr") : tr("mnd", "mo")}
        onPress={() => setSelectedId(x.id)}
        onEdit={() => edit(x.id)}
        onDelete={() => del(x.id, trCat(x.type))}
      />
    );
  };

  const monthlyTotal = filteredItems.reduce(
    (a, b) => a + b.item.monthly * (b.share / 100),
    0,
  );
  const secondarySummary = annual
    ? `${kr(Math.round(monthlyTotal))}/${tr("mnd", "mo")} • ${countText(filteredItems.length, tr("registrert avtale", "recorded policy"), tr("registrerte avtaler", "recorded policies"))}`
    : `${kr(Math.round(monthlyTotal * 12))}/${tr("år", "yr")} • ${countText(filteredItems.length, tr("registrert avtale", "recorded policy"), tr("registrerte avtaler", "recorded policies"))}`;

  const selectedShare = selected
    ? getBudgetShareForPerson(selected.splits, personFilter, validPersonIds)
    : 100;
  const currencySymbol = getCurrencyMeta(currency).symbol;

  return (
    <>
      <Summary
        annual={annual}
        kicker={tr("SAMLET FORSIKRING", "TOTAL INSURANCE")}
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
        onAdd={add}
      />
      <Section
        title={tr("Mine forsikringer", "My insurance")}
        right={
          filteredItems.length > 1 ? (
            <SortControl
              inline
              value={sort}
              setValue={handleSortChange}
              showPersonSort={people.length > 0}
              onLinkItems={() => {
                setEditingGroup(null);
                setLinkModalOpen(true);
              }}
            />
          ) : undefined
        }
      />

      {filteredItems.length === 0 ? (() => {
        const selectedIds = getSelectedFilterIds(personFilter);
        const isSharedOnly =
          selectedIds.length === 1 && selectedIds[0] === "shared";
        return (
        <EmptyState
          icon="shield-checkmark-outline"
          title={
            items.length === 0
              ? tr("Ingen forsikringer ennå", "No insurance policies yet")
              : isSharedOnly
                ? tr("Ingen felles forsikringer", "No shared insurance policies")
                : tr(
                    "Ingen forsikringer for dette valget",
                    "No policies for this selection",
                  )
          }
          subtitle={
            items.length === 0
              ? tr(
                  "Samle bil-, innbo-, reise- og personforsikringer for oversikt over årskostnaden.",
                  "Gather your car, home, travel, and personal policies to track annual costs.",
                )
              : isSharedOnly
                ? tr(
                    "Velg «Alle» i toppteksten eller merk en forsikring som Felles.",
                    "Select “All” in the header or mark a policy as Shared.",
                  )
                : tr(
                    "Velg «Alle» i toppteksten eller knytt en forsikring til valgt person eller avdeling.",
                    "Select “All” in the header or assign a policy to the selected person or department.",
                  )
          }
          actionLabel={
            items.length === 0
              ? tr("Legg til forsikring", "Add insurance")
              : tr("Vis alle", "Show all")
          }
          actionIcon={items.length === 0 ? "add" : "people-outline"}
          onAction={items.length === 0 ? add : onResetPersonFilter}
        />
        );
      })() : (
        <View>
          {displayEntries.map((entry, idx) => {
            if (entry.kind === "group") {
              const expanded = Boolean(expandedGroups[entry.group.id]);
              return (
                <DraggableEntryItem
                  key={entry.group.id}
                  entryKey={entry.key}
                  visualIndex={idx}
                  controller={dragController}
                  mergeHintLabel={tr(
                    `Legg til i «${entry.group.name}»`,
                    `Add to “${entry.group.name}”`,
                  )}
                >
                  <LinkedGroupCard
                    name={entry.group.name}
                    icon={entry.group.icon}
                    memberNames={entry.items.map((m) => trCat(m.item.type))}
                    totalAmount={entry.sortValue * mult}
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
                    {entry.items.map(({ item: x, share }) =>
                      renderInsuranceLine(x, share),
                    )}
                  </LinkedGroupCard>
                </DraggableEntryItem>
              );
            }

            return (
              <DraggableEntryItem
                key={entry.key}
                entryKey={entry.key}
                visualIndex={idx}
                controller={dragController}
              >
                {renderInsuranceLine(entry.item.item, entry.item.share)}
              </DraggableEntryItem>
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
          organization.onSaveGroup({ ...draft, scope: "insurance" })
        }
        onDissolve={organization.onDissolveGroup}
      />

      <BudgetDetailModal
        selected={
          selected
            ? (() => {
                const providerLabel =
                  selected.provider && selected.provider !== "Ikke registrert"
                    ? selected.provider
                    : null;
                const policyRows = [
                  ...(selected.coverage || selected.coverageType
                    ? [
                        {
                          label: tr("Dekning", "Coverage"),
                          value:
                            selected.coverage || selected.coverageType || "",
                        },
                      ]
                    : []),
                  ...(selected.expiryDate || selected.renewal
                    ? [
                        {
                          label: tr("Fornyelse", "Renewal"),
                          value: selected.expiryDate || selected.renewal || "",
                        },
                      ]
                    : []),
                  ...(selected.deductible
                    ? [
                        {
                          label: tr("Egenandel", "Deductible"),
                          value: selected.deductible,
                        },
                      ]
                    : []),
                  ...(people.length > 0
                    ? [
                        {
                          label: tr("Tilknyttet", "Assigned to"),
                          value:
                            formatSplitsSummary(selected.splits, people) ||
                            tr("Felles", "Shared"),
                        },
                      ]
                    : []),
                ];
                const extraRows = [
                  ...(selected.bonus
                    ? [
                        {
                          label: tr("Bonus", "No-claims bonus"),
                          value: selected.bonus.includes("%")
                            ? selected.bonus
                            : locale === "en"
                              ? `${selected.bonus.trim()}%`
                              : `${selected.bonus.trim()} %`,
                        },
                      ]
                    : []),
                  ...(selected.insuredValue
                    ? [
                        {
                          label: tr("Forsikringssum", "Insured value"),
                          value: `${selected.insuredValue} ${selected.insuredValueUnit === "G" && currency === "NOK" ? "G" : currencySymbol}`,
                        },
                      ]
                    : []),
                  ...(selected.startDate
                    ? [
                        {
                          label: tr("Startdato", "Start date"),
                          value: selected.startDate,
                        },
                      ]
                    : []),
                ];
                const detail: SelectedBudgetDetail = {
                  tone: "expense",
                  icon: insIcon(selected.type),
                  title: trCat(selected.type),
                  subtitle: providerLabel
                    ? `${tr("Forsikring", "Insurance")} · ${providerLabel}`
                    : tr("Forsikring", "Insurance"),
                  category: "Forsikringer",
                  monthly: selected.monthly,
                  share: selectedShare,
                  details: [],
                  sections: [
                    {
                      title: tr("Premie", "Premium"),
                      rows: [
                        {
                          label: tr("Registrert beløp", "Recorded amount"),
                          value: `${kr(Math.round(selected.registeredAmount ?? selected.monthly))} · ${periodLabel(selected.registeredPeriod ?? "month", locale).toLowerCase()}`,
                        },
                        ...(providerLabel
                          ? [
                              {
                                label: tr("Selskap", "Provider"),
                                value: providerLabel,
                              },
                            ]
                          : []),
                      ],
                    },
                    ...(policyRows.length > 0
                      ? [{ title: tr("Avtalen", "Policy"), rows: policyRows }]
                      : []),
                    ...(extraRows.length > 0
                      ? [
                          {
                            title: tr("Flere detaljer", "More details"),
                            rows: extraRows,
                          },
                        ]
                      : []),
                  ],
                  note: selected.note || undefined,
                  footerHint: tr(
                    "Lagt til i budsjettet",
                    "Included in your budget",
                  ),
                  onEdit: () => edit(selected.id),
                  onDelete: () => del(selected.id, trCat(selected.type)),
                };
                return detail;
              })()
            : null
        }
        annual={annual}
        close={() => setSelectedId(null)}
      />
    </>
  );
}
