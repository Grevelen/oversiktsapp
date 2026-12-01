import { useEffect, useMemo, useState } from "react";
import {
  ImageBackground,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  Goal,
  GoalCategory,
  ItemGroup,
  Person,
  PersonFilter,
  SortMode,
} from "../domain/types";
import { calculateGoalMetrics } from "../domain/budgetEngine";
import { fmtPct, groupDigits, kr, num } from "../domain/formatters";
import { GOAL_CATEGORIES, goalIcon } from "../domain/catalogs";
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
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  EmptyState,
  Progress,
  Section,
  SortControl,
  Summary,
  Trash,
} from "../components/Common";
import {
  DraggableEntryItem,
  useDraggableEntries,
} from "../components/DraggableEntryList";
import { GroupLinkModal } from "../components/GroupLinkModal";
import {
  LinkedGroupCard,
  type OrganizationProps,
} from "../components/LinkedGroupCard";

const QUICK_DEPOSIT_PRESETS = [500, 1000, 2500, 5000];

export function SavingsScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  goals,
  people,
  organization,
  add,
  del,
  edit,
  update,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  goals: Goal[];
  people: Person[];
  organization: OrganizationProps;
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
  update: (id: string, amount: number) => void;
}) {
  const { tr, trCat, trGoalCat, locale } = useI18n();
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ItemGroup | null>(null);

  const sort: SortMode = organization.sortPreferences?.goal ?? "cost-desc";

  useEffect(() => {
    if (people.length === 0 && sort === "person-asc") {
      organization.onChangeSort("goal", "cost-desc");
    }
  }, [people.length, sort]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredGoals = useMemo(
    () =>
      goals
        .map((goal) => ({
          goal,
          share: getBudgetShareForPerson(
            goal.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [goals, personFilter, validPersonIds],
  );

  const mult = annual ? 12 : 1;

  const displayEntries = useMemo(
    () =>
      buildDisplayEntries({
        items: filteredGoals,
        groups: organization.itemGroups,
        scope: "goal",
        sort,
        customOrder: organization.customSortOrders?.goal,
        getId: (x) => x.goal.id,
        getValue: (x) => x.goal.monthly * (x.share / 100),
        getCategory: (x) => trGoalCat(x.goal.category),
        getPerson: (x) => getPersonSortKey(x.goal.splits, people),
        locale,
      }),
    [
      filteredGoals,
      organization.itemGroups,
      organization.customSortOrders?.goal,
      sort,
      people,
      locale,
      trGoalCat,
    ],
  );

  const entryKeys = useMemo(
    () => displayEntries.map((e) => e.key),
    [displayEntries],
  );

  const groupNameByItemId = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of organization.itemGroups || []) {
      if (g.scope !== "goal") continue;
      for (const id of g.itemIds) map.set(id, g.name);
    }
    return map;
  }, [organization.itemGroups]);

  const linkCandidates = useMemo(
    () =>
      filteredGoals.map(({ goal: g, share }) => ({
        id: g.id,
        title: trCat(g.name),
        subtitle: trGoalCat(g.category),
        amount: g.monthly * (share / 100) * mult,
        existingGroupName: groupNameByItemId.get(g.id),
      })),
    [filteredGoals, mult, trCat, trGoalCat, groupNameByItemId],
  );

  const handleSortChange = (nextMode: SortMode) => {
    organization.onChangeSort(
      "goal",
      nextMode,
      nextMode === "custom" ? entryKeys : undefined,
    );
  };

  const groups = useMemo(
    () =>
      [...GOAL_CATEGORIES].sort((a, b) =>
        sort === "category-desc"
          ? trGoalCat(b).localeCompare(
              trGoalCat(a),
              locale === "en" ? "en" : "nb",
            )
          : trGoalCat(a).localeCompare(
              trGoalCat(b),
              locale === "en" ? "en" : "nb",
            ),
      ),
    [sort, trGoalCat, locale],
  );

  const sortGoalList = (
    list: { goal: Goal; share: number }[],
  ): { goal: Goal; share: number }[] =>
    [...list].sort((a, b) => {
      if (sort === "person-asc") {
        return (
          getPersonSortKey(a.goal.splits, people).localeCompare(
            getPersonSortKey(b.goal.splits, people),
            locale === "en" ? "en" : "nb",
          ) || b.goal.monthly - a.goal.monthly
        );
      }
      return sort === "cost-asc"
        ? a.goal.monthly * (a.share / 100) -
            b.goal.monthly * (b.share / 100) ||
            a.goal.saved - b.goal.saved
        : b.goal.monthly * (b.share / 100) -
            a.goal.monthly * (a.share / 100) ||
            b.goal.saved - a.goal.saved;
    });

  const hasGoalGroups = useMemo(
    () => displayEntries.some((e) => e.kind === "group"),
    [displayEntries],
  );
  const groupByCategory =
    !hasGoalGroups && (sort === "category-asc" || sort === "category-desc");

  const categorizedSections = useMemo(() => {
    if (!groupByCategory) return [];
    const out: {
      category: GoalCategory;
      items: { goal: Goal; share: number }[];
    }[] = [];
    for (const category of groups) {
      const list = sortGoalList(
        filteredGoals.filter((x) => x.goal.category === category),
      );
      if (list.length > 0) {
        out.push({ category, items: list });
      }
    }
    return out;
  }, [groupByCategory, groups, filteredGoals, sort, people, locale]);

  const dragMetaList = useMemo<DragEntryMeta[]>(() => {
    if (groupByCategory) {
      return categorizedSections.flatMap((sec) =>
        sec.items.map(({ goal }) => ({
          kind: "single" as const,
          key: goal.id,
          id: goal.id,
          title: trCat(goal.name),
          category: goal.category,
        })),
      );
    }
    return displayEntries.map((entry) =>
      entry.kind === "group"
        ? {
            kind: "group" as const,
            key: entry.key,
            group: entry.group,
            title: entry.group.name,
          }
        : {
            kind: "single" as const,
            key: entry.key,
            id: entry.item.goal.id,
            title: trCat(entry.item.goal.name),
            category: entry.item.goal.category,
          },
    );
  }, [groupByCategory, categorizedSections, displayEntries, trCat]);

  const visualIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    dragMetaList.forEach((m, idx) => map.set(m.key, idx));
    return map;
  }, [dragMetaList]);

  const dragController = useDraggableEntries({
    entries: dragMetaList,
    onReorder: (nextOrder) =>
      organization.onUpdateCustomOrder("goal", nextOrder, true),
    onMerge: (source, target) => {
      const draft = buildMergedGroupDraft({
        source,
        target,
        scope: "goal",
        translateCategory: (cat) => trGoalCat(cat as GoalCategory),
      });
      if (draft) organization.onSaveGroup(draft);
    },
  });

  const monthlyTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.monthly * (b.share / 100),
    0,
  );
  const savedTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.saved * (b.share / 100),
    0,
  );

  const renderGoalCard = ({ goal: g, share }: { goal: Goal; share: number }) => (
    <GoalCard
      key={g.id}
      annual={annual}
      goal={g}
      share={share}
      peopleTag={
        formatSplitsSummary(g.splits, people) ||
        (people.length > 0 && isSharedItem(g.splits, validPersonIds)
          ? tr("Felles", "Shared")
          : "")
      }
      del={() => del(g.id, trCat(g.name))}
      edit={() => edit(g.id)}
      update={(n) => update(g.id, n)}
    />
  );

  return (
    <>
      <Summary
        annual={annual}
        kicker={tr("FAST SPARING", "FIXED SAVINGS")}
        monthlyAmount={monthlyTotal}
        detail={tr(
          `${kr(Math.round(savedTotal))} satt inn totalt`,
          `${kr(Math.round(savedTotal))} saved in total`,
        )}
      />
      <Section
        title={tr("Sparing og investering", "Savings & investments")}
        action={tr("Legg til", "Add")}
        onPress={add}
      />
      {filteredGoals.length > 1 ? (
        <SortControl
          value={sort}
          setValue={handleSortChange}
          showPersonSort={people.length > 0}
          kind="amount"
          onLinkItems={() => {
            setEditingGroup(null);
            setLinkModalOpen(true);
          }}
        />
      ) : null}

      {filteredGoals.length === 0 ? (() => {
        const selectedIds = getSelectedFilterIds(personFilter);
        const isSharedOnly =
          selectedIds.length === 1 && selectedIds[0] === "shared";
        return (
        <EmptyState
          icon="flag-outline"
          title={
            goals.length === 0
              ? tr("Ingen sparemål ennå", "No savings goals yet")
              : isSharedOnly
                ? tr("Ingen felles sparemål", "No shared savings goals")
                : tr(
                    "Ingen sparemål for dette valget",
                    "No goals for this selection",
                  )
          }
          subtitle={
            goals.length === 0
              ? tr(
                  "Opprett en buffer, et sparemål eller fast fondssparing for å følge utviklingen.",
                  "Create an emergency fund, savings goal, or recurring investment to track your progress.",
                )
              : isSharedOnly
                ? tr(
                    "Velg «Alle» i toppteksten eller merk et sparemål som Felles.",
                    "Select “All” in the header or mark a savings goal as Shared.",
                  )
                : tr(
                    "Velg «Alle» i toppteksten eller knytt et sparemål til valgt person eller avdeling.",
                    "Select “All” in the header or assign a savings goal to the selected person or department.",
                  )
          }
          actionLabel={
            goals.length === 0
              ? tr("Opprett sparemål", "Create savings goal")
              : tr("Vis alle", "Show all")
          }
          actionIcon={goals.length === 0 ? "add" : "people-outline"}
          onAction={goals.length === 0 ? add : onResetPersonFilter}
        />
        );
      })() : groupByCategory ? (
        <View>
          {categorizedSections.map(({ category, items: list }) => {
            const sectionId = `goal-cat-${category}`;
            const secDragging = dragController.isSectionDragging(
              list.map((x) => x.goal.id),
            );
            return (
              <View
                key={category}
                onLayout={(e) =>
                  dragController.registerSectionOffset(
                    sectionId,
                    e.nativeEvent.layout.y,
                  )
                }
                style={secDragging ? { zIndex: 100, elevation: 12 } : undefined}
              >
                <Text style={S.groupTitle}>{trGoalCat(category)}</Text>
                {list.map((entry) => (
                  <DraggableEntryItem
                    key={entry.goal.id}
                    entryKey={entry.goal.id}
                    visualIndex={visualIndexByKey.get(entry.goal.id) ?? 0}
                    sectionId={sectionId}
                    controller={dragController}
                  >
                    {renderGoalCard(entry)}
                  </DraggableEntryItem>
                ))}
              </View>
            );
          })}
        </View>
      ) : (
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
                    memberNames={entry.items.map((m) => trCat(m.goal.name))}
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
                    {entry.items.map(renderGoalCard)}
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
                {renderGoalCard(entry.item)}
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
          organization.onSaveGroup({ ...draft, scope: "goal" })
        }
        onDissolve={organization.onDissolveGroup}
      />
    </>
  );
}

function GoalCard({
  goal,
  annual,
  share,
  peopleTag,
  del,
  edit,
  update,
}: {
  goal: Goal;
  annual: boolean;
  share: number;
  peopleTag: string;
  del: () => void;
  edit: () => void;
  update: (n: number) => void;
}) {
  const { tr, trCat, trGoalCat } = useI18n();
  const [depositInput, setDepositInput] = useState(
    groupDigits(String(Math.max(500, Math.round(goal.monthly || 1000)))),
  );
  const [showExtra, setShowExtra] = useState(false);

  const displayName = trCat(goal.name);
  const ratio = share / 100;
  const scaledMonthly = goal.monthly * ratio;
  const scaledSaved = Math.round(goal.saved * ratio);
  const scaledTarget = Math.round(goal.target * ratio);
  const shareHint =
    goal.monthly > 0
      ? formatFilteredShareHint(
          share,
          kr(Math.round(goal.monthly * (annual ? 12 : 1))),
        )
      : share < 100
        ? peopleTag
        : "";

  const {
    usesTarget,
    hasTarget,
    pct,
    remaining,
    forecast,
    requiredMonthly,
    planText,
  } = calculateGoalMetrics(
    share < 100
      ? {
          ...goal,
          monthly: scaledMonthly,
          saved: goal.saved * ratio,
          target: goal.target * ratio,
        }
      : goal,
  );

  const parsedDeposit = num(depositInput);
  const metaParts = [
    trGoalCat(goal.category),
    shareHint || peopleTag || null,
    goal.targetDate || null,
  ].filter(Boolean);

  const submitCustomDeposit = () => {
    if (parsedDeposit <= 0) return;
    update(parsedDeposit);
    setShowExtra(false);
  };

  return (
    <View style={S.goal}>
      {goal.imageUri ? (
        <ImageBackground
          source={{ uri: goal.imageUri }}
          style={S.goalImage}
          imageStyle={S.goalImageInner}
        >
          <View style={S.overlay} />
          <View style={S.goalText}>
            <Text style={S.goalLight}>{displayName}</Text>
            <Text style={S.goalMeta}>{metaParts.join(" • ")}</Text>
          </View>
        </ImageBackground>
      ) : (
        <View style={S.goalFallback}>
          <Ionicons name={goalIcon(goal)} size={30} color={C.green} />
          <View style={S.flex}>
            <Text style={S.goalFallbackTitle}>{displayName}</Text>
            <Text style={S.cardSub}>{metaParts.join(" • ")}</Text>
          </View>
        </View>
      )}
      <View style={S.trashFloat}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          accessibilityLabel={`${tr("Rediger", "Edit")} ${displayName}`}
          style={({ pressed }) => [S.editMini, pressed && S.pressedSoft]}
        >
          <Ionicons name="pencil-outline" size={18} color={C.green} />
        </Pressable>
        <Trash onPress={del} />
      </View>
      <View style={S.goalBody}>
        <Text style={S.goalMonthly}>
          {tr("Fast", "Fixed")} {kr(Math.round(scaledMonthly * (annual ? 12 : 1)))}/
          {annual ? tr("år", "yr") : tr("mnd", "mo")}
        </Text>
        <Text style={S.goalSaved}>
          {tr("Totalt satt inn", "Total saved")}: {kr(scaledSaved)}
          {usesTarget && hasTarget ? (
            <Text style={S.goalTarget}>
              {" "}
              {tr("av", "of")} {kr(scaledTarget)}
            </Text>
          ) : null}
        </Text>
        {usesTarget && hasTarget ? (
          <>
            <Progress val={Math.min(100, pct)} />
            <Text style={S.cardSub}>
              {fmtPct(pct)}
              {goal.monthly > 0
                ? ` • ${tr("lagt til i budsjettet", "included in budget")}`
                : ""}
            </Text>
          </>
        ) : goal.monthly > 0 ? (
          <Text style={S.cardSub}>
            {tr("Lagt til i budsjettet", "Included in budget")}
          </Text>
        ) : null}
        <View style={S.goalForecast}>
          <Ionicons
            name={
              remaining <= 0 && usesTarget && hasTarget
                ? "checkmark-circle-outline"
                : "time-outline"
            }
            size={18}
            color={C.green}
          />
          <Text style={S.goalForecastText}>{forecast}</Text>
        </View>
        {planText ? (
          <View style={S.goalPlan}>
            <Ionicons
              name={
                scaledMonthly >= Number(requiredMonthly || 0)
                  ? "checkmark-circle-outline"
                  : "calculator-outline"
              }
              size={18}
              color={C.green}
            />
            <Text style={S.goalPlanText}>{planText}</Text>
          </View>
        ) : null}
        <Pressable
          onPress={() => {
            setShowExtra((v) => {
              const next = !v;
              if (next) {
                setDepositInput(
                  groupDigits(
                    String(Math.max(500, Math.round(goal.monthly || 1000))),
                  ),
                );
              }
              return next;
            });
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: showExtra }}
          style={({ pressed }) => [S.extraToggle, pressed && S.pressedSubtle]}
        >
          <Text style={S.extraToggleText}>
            {showExtra
              ? tr("Skjul ekstra innbetaling", "Hide extra deposit")
              : tr("Legg til ekstra innbetaling", "Add extra deposit")}
          </Text>
          <Ionicons
            name={showExtra ? "chevron-up" : "chevron-down"}
            size={17}
            color={C.green}
          />
        </Pressable>
        {showExtra ? (
          <View style={S.sliderBox}>
            {share < 100 ? (
              <Text style={S.cardSub}>
                {tr(
                  "Innbetalingen legges til hele sparemålet.",
                  "Deposits apply to the full savings goal.",
                )}
              </Text>
            ) : null}
            <View style={S.extraChipsRow}>
              {QUICK_DEPOSIT_PRESETS.map((preset) => (
                <Pressable
                  key={preset}
                  onPress={() => {
                    update(preset);
                    setShowExtra(false);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`${tr("Legg til", "Add")} ${kr(preset)}`}
                  style={({ pressed }) => [
                    S.extraChip,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.extraChipText}>+{kr(preset)}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              value={depositInput}
              onChangeText={(v) => setDepositInput(groupDigits(v))}
              keyboardType="decimal-pad"
              returnKeyType="done"
              onSubmitEditing={submitCustomDeposit}
              placeholder={tr("Eget beløp", "Custom amount")}
              style={[S.input, { marginBottom: 8 }]}
            />
            <Pressable
              onPress={submitCustomDeposit}
              disabled={parsedDeposit <= 0}
              accessibilityRole="button"
              accessibilityLabel={tr(
                "Registrer ekstra innbetaling",
                "Record extra deposit",
              )}
              style={({ pressed }) => [
                S.primarySmall,
                parsedDeposit <= 0 && { opacity: 0.5 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {tr(
                  `Registrer ${parsedDeposit > 0 ? kr(parsedDeposit) : "innbetaling"}`,
                  `Add ${parsedDeposit > 0 ? kr(parsedDeposit) : "deposit"}`,
                )}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
