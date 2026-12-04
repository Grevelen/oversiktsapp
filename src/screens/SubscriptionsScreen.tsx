import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  ItemGroup,
  Person,
  PersonFilter,
  SortMode,
  Subscription,
} from "../domain/types";
import { countText, fmtPct, kr, periodLabel } from "../domain/formatters";
import { subIcon } from "../domain/catalogs";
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
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  EmptyState,
  FactRow,
  Section,
  SortControl,
  Summary,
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

export function SubscriptionsScreen({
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
  items: Subscription[];
  people: Person[];
  organization: OrganizationProps;
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const { tr, trCat, locale } = useI18n();
  const { dialogRootStyle, dialogCardStyle } = useResponsiveLayout();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const sort: SortMode =
    organization.sortPreferences?.subscription ?? "cost-desc";

  const selected = useMemo(
    () => (selectedId ? items.find((x) => x.id === selectedId) || null : null),
    [items, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);

  useEffect(() => {
    if (people.length === 0 && sort === "person-asc") {
      organization.onChangeSort("subscription", "cost-desc");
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
        scope: "subscription",
        sort,
        customOrder: organization.customSortOrders?.subscription,
        getId: (x) => x.item.id,
        getValue: (x) => x.item.monthly * (x.share / 100),
        getCategory: (x) => trCat(x.item.category),
        getPerson: (x) => getPersonSortKey(x.item.splits, people),
        locale,
      }),
    [
      filteredItems,
      organization.itemGroups,
      organization.customSortOrders?.subscription,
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
              title: trCat(entry.item.item.name),
              category: entry.item.item.category,
            },
      ),
    [displayEntries, trCat],
  );

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder("subscription", nextOrder, true),
    onMerge: (source, target) => {
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope: "subscription",
        translateCategory: trCat,
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== "subscription") continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups]);

  const linkCandidates = useMemo(
    () =>
      filteredItems.map(({ item: x, share }) => ({
        id: x.id,
        title: trCat(x.name),
        subtitle: trCat(x.category),
        amount: x.monthly * (share / 100) * mult,
        existingGroupName: groupNameByItemId.get(x.id),
      })),
    [filteredItems, mult, trCat, groupNameByItemId],
  );

  const handleSortChange = (nextMode: SortMode) => {
    organization.onChangeSort(
      "subscription",
      nextMode,
      nextMode === "custom" ? entryKeys : undefined,
    );
  };

  const renderSubscriptionLine = (x: Subscription, share: number) => {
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
      trCat(x.category),
      shareHint || peopleTag || null,
      x.note || null,
    ]
      .filter(Boolean)
      .join(" • ");
    return (
      <GestureBudgetLine
        key={x.id}
        icon={subIcon(x.name, x.category)}
        name={trCat(x.name)}
        sub={sub}
        value={x.monthly * (share / 100) * mult}
        period={annual ? tr("år", "yr") : tr("mnd", "mo")}
        onPress={() => setSelectedId(x.id)}
        onEdit={() => edit(x.id)}
        onDelete={() => del(x.id, trCat(x.name))}
      />
    );
  };

  const monthlyTotal = filteredItems.reduce(
    (a, b) => a + b.item.monthly * (b.share / 100),
    0,
  );
  const secondarySummary = annual
    ? `${kr(Math.round(monthlyTotal))}/${tr("mnd", "mo")} • ${countText(filteredItems.length, tr("aktivt abonnement", "active subscription"), tr("aktive abonnement", "active subscriptions"))}`
    : `${kr(Math.round(monthlyTotal * 12))}/${tr("år", "yr")} • ${countText(filteredItems.length, tr("aktivt abonnement", "active subscription"), tr("aktive abonnement", "active subscriptions"))}`;

  const selectedShare = selected
    ? getBudgetShareForPerson(selected.splits, personFilter, validPersonIds)
    : 100;

  return (
    <>
      <Summary
        annual={annual}
        kicker={tr("LØPENDE ABONNEMENT", "ACTIVE SUBSCRIPTIONS")}
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
        onAdd={add}
      />
      <Section
        title={tr("Mine abonnement", "My subscriptions")}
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
          icon="repeat-outline"
          title={
            items.length === 0
              ? tr("Ingen abonnement ennå", "No subscriptions yet")
              : isSharedOnly
                ? tr("Ingen felles abonnement", "No shared subscriptions")
                : tr(
                    "Ingen abonnement for dette valget",
                    "No subscriptions for this selection",
                  )
          }
          subtitle={
            items.length === 0
              ? tr(
                  "Legg inn strømmetjenester, mobil, trening og medlemskap for oversikt over løpende kostnader.",
                  "Add streaming, mobile, gym, and memberships to keep track of recurring costs.",
                )
              : isSharedOnly
                ? tr(
                    "Velg «Alle» i toppteksten eller merk et abonnement som Felles.",
                    "Select “All” in the header or mark a subscription as Shared.",
                  )
                : tr(
                    "Velg «Alle» i toppteksten eller knytt et abonnement til valgt person eller avdeling.",
                    "Select “All” in the header or assign a subscription to the selected person or department.",
                  )
          }
          actionLabel={
            items.length === 0
              ? tr("Legg til abonnement", "Add subscription")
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
                    memberNames={entry.items.map((m) => trCat(m.item.name))}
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
                      renderSubscriptionLine(x, share),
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
                {renderSubscriptionLine(entry.item.item, entry.item.share)}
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
          organization.onSaveGroup({ ...draft, scope: "subscription" })
        }
        onDissolve={organization.onDissolveGroup}
      />

      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
        onRequestClose={() => setSelectedId(null)}
      >
        <View style={[S.insuranceModalRoot, dialogRootStyle]}>
          <Pressable
            style={S.insuranceModalBackdrop}
            onPress={() => setSelectedId(null)}
          />
          {selected ? (
            <View style={[S.insuranceModalCard, dialogCardStyle]}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={S.insuranceModalContent}
              >
                <View style={S.modalHead}>
                  <View style={S.flex}>
                    <Text style={S.greenKicker}>
                      {tr("ABONNEMENT", "SUBSCRIPTION")}
                    </Text>
                    <Text style={S.modalTitle}>{trCat(selected.name)}</Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedId(null)}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Lukk", "Close")}
                    style={({ pressed }) => [
                      S.closeCircle,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons name="close" size={21} color={C.ink} />
                  </Pressable>
                </View>
                <View style={S.insProviderRow}>
                  <View style={S.insProviderIcon}>
                    <Ionicons
                      name={subIcon(selected.name, selected.category)}
                      size={22}
                      color={C.green}
                    />
                  </View>
                  <View style={S.flex}>
                    <Text style={S.insEyebrow}>
                      {tr("KATEGORI", "CATEGORY")}
                    </Text>
                    <Text style={S.insProvider}>
                      {trCat(selected.category)}
                    </Text>
                  </View>
                </View>
                <View style={S.insPricePanel}>
                  <View style={S.flex}>
                    <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                      {tr("PRIS", "PRICE")}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      style={S.insPrice}
                    >
                      {kr(
                        Math.round(
                          annual ? selected.monthly * 12 : selected.monthly,
                        ),
                      )}
                      <Text style={S.insPriceUnit}>
                        /{annual ? tr("år", "yr") : tr("mnd", "mo")}
                      </Text>
                    </Text>
                  </View>
                  <View style={S.insAnnual}>
                    <Text style={S.insAnnualLabel}>
                      {annual
                        ? tr("Per måned", "Per month")
                        : tr("Per år", "Per year")}
                    </Text>
                    <Text style={S.insAnnualValue}>
                      {kr(
                        Math.round(
                          annual ? selected.monthly : selected.monthly * 12,
                        ),
                      )}
                    </Text>
                  </View>
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Betaling", "Billing")}
                  </Text>
                  {selectedShare > 0 && selectedShare < 100 ? (
                    <FactRow
                      label={tr("Valgt andel", "Selected share")}
                      value={`${fmtPct(selectedShare)} (${kr(Math.round(selected.monthly * (selectedShare / 100) * (annual ? 12 : 1)))}/${annual ? tr("år", "yr") : tr("mnd", "mo")})`}
                    />
                  ) : null}
                  <FactRow
                    label={tr("Registrert beløp", "Recorded amount")}
                    value={`${kr(Math.round(selected.registeredAmount ?? selected.monthly))} • ${periodLabel(selected.registeredPeriod ?? "month", locale).toLowerCase()}`}
                  />
                  {selected.renewal ? (
                    <FactRow
                      label={tr(
                        "Neste betaling / fornyelse",
                        "Next billing / renewal",
                      )}
                      value={selected.renewal}
                    />
                  ) : null}
                  {people.length > 0 ? (
                    <FactRow
                      label={tr("Tilknyttet", "Assigned to")}
                      value={
                        formatSplitsSummary(selected.splits, people) ||
                        tr("Felles", "Shared")
                      }
                    />
                  ) : null}
                </View>
                {selected.note ? (
                  <View style={S.insSection}>
                    <Text style={S.insSectionTitle}>{tr("Notat", "Note")}</Text>
                    <Text style={S.insNoteText}>{selected.note}</Text>
                  </View>
                ) : null}
                <View style={S.insBudgetTag}>
                  <Ionicons name="checkmark-circle" size={17} color={C.green} />
                  <Text style={S.insBudgetTagText}>
                    {tr("Lagt til i budsjettet", "Included in your budget")}
                  </Text>
                </View>
              </ScrollView>
              <View style={S.popupStickyFooter}>
                <Pressable
                  onPress={() => {
                    const id = selected.id;
                    setSelectedId(null);
                    if (Platform.OS === "ios") {
                      setTimeout(() => edit(id), 180);
                    } else {
                      edit(id);
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Rediger", "Edit")}
                  style={({ pressed }) => [
                    S.insEditAction,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="pencil-outline" size={18} color={C.green} />
                  <Text style={S.insEditActionText}>
                    {tr("Rediger", "Edit")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    const current = selected;
                    setSelectedId(null);
                    del(current.id, trCat(current.name));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Slett", "Delete")}
                  style={({ pressed }) => [
                    S.insDeleteAction,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="trash-outline" size={20} color={C.red} />
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
