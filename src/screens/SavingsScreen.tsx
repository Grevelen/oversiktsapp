import { useEffect, useMemo, useState } from "react";
import { ImageBackground, Pressable, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import type { Goal, Person, PersonFilter, SortMode } from "../domain/types";
import { calculateGoalMetrics } from "../domain/budgetEngine";
import { kr } from "../domain/formatters";
import { GOAL_CATEGORIES, goalIcon } from "../domain/catalogs";
import { formatSplitsSummary } from "../domain/peopleEngine";
import { getShareForFilter } from "../domain/statisticsEngine";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  Progress,
  Section,
  SortControl,
  Summary,
  Trash,
} from "../components/Common";
import { PersonFilterBar } from "../components/PersonFilterBar";

export function SavingsScreen({
  annual,
  togglePeriod,
  goals,
  people,
  add,
  del,
  edit,
  update,
}: {
  annual: boolean;
  togglePeriod: () => void;
  goals: Goal[];
  people: Person[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
  update: (id: string, amount: number) => void;
}) {
  const [sort, setSort] = useState<SortMode>("cost-desc");
  const [personFilter, setPersonFilter] = useState<PersonFilter>("all");

  useEffect(() => {
    if (
      personFilter !== "all" &&
      personFilter !== "shared" &&
      !people.some((p) => p.id === personFilter)
    ) {
      setPersonFilter("all");
    }
  }, [people, personFilter]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredGoals = useMemo(
    () =>
      goals
        .map((goal) => ({
          goal,
          share: getShareForFilter(goal.splits, personFilter, validPersonIds),
        }))
        .filter((x) => x.share > 0),
    [goals, personFilter, validPersonIds],
  );

  const groups = [...GOAL_CATEGORIES].sort((a, b) =>
    sort === "category-desc"
      ? b.localeCompare(a, "nb")
      : a.localeCompare(b, "nb"),
  );

  const monthlyTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.monthly * (b.share / 100),
    0,
  );
  const savedTotal = filteredGoals.reduce(
    (a, b) => a + b.goal.saved * (b.share / 100),
    0,
  );

  return (
    <>
      <PersonFilterBar
        people={people}
        value={personFilter}
        onChange={setPersonFilter}
      />
      <Summary
        annual={annual}
        togglePeriod={togglePeriod}
        kicker="FAST SPARING"
        monthlyAmount={monthlyTotal}
        detail={`${kr(Math.round(savedTotal))} satt inn totalt`}
      />
      <Section
        title="Sparing og investering"
        action="Legg til"
        onPress={add}
      />
      <SortControl value={sort} setValue={setSort} />
      {groups.map((category) => {
        const list = filteredGoals
          .filter((x) => x.goal.category === category)
          .sort((a, b) =>
            sort === "cost-asc"
              ? a.goal.monthly - b.goal.monthly || a.goal.saved - b.goal.saved
              : b.goal.monthly - a.goal.monthly || b.goal.saved - a.goal.saved,
          );
        if (!list.length) return null;
        return (
          <View key={category}>
            <Text style={S.groupTitle}>{category}</Text>
            {list.map(({ goal: g }) => (
              <GoalCard
                key={g.id}
                annual={annual}
                goal={g}
                peopleTag={formatSplitsSummary(g.splits, people)}
                del={() => del(g.id, g.name)}
                edit={() => edit(g.id)}
                update={(n) => update(g.id, n)}
              />
            ))}
          </View>
        );
      })}
    </>
  );
}

function GoalCard({
  goal,
  annual,
  peopleTag,
  del,
  edit,
  update,
}: {
  goal: Goal;
  annual: boolean;
  peopleTag: string;
  del: () => void;
  edit: () => void;
  update: (n: number) => void;
}) {
  const [pay, setPay] = useState(Math.max(500, goal.monthly || 1000));
  const [showExtra, setShowExtra] = useState(false);

  const {
    usesTarget,
    hasTarget,
    pct,
    remaining,
    forecast,
    requiredMonthly,
    planText,
  } = calculateGoalMetrics(goal);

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
            <Text style={S.goalLight}>{goal.name}</Text>
            <Text style={S.goalMeta}>
              {goal.category}
              {peopleTag ? ` • ${peopleTag}` : ""}
              {goal.targetDate ? ` • ${goal.targetDate}` : ""}
            </Text>
          </View>
        </ImageBackground>
      ) : (
        <View style={S.goalFallback}>
          <Ionicons name={goalIcon(goal)} size={32} color={C.green} />
          <View style={S.flex}>
            <Text style={S.groupTitle}>{goal.name}</Text>
            <Text style={S.cardSub}>
              {goal.category}
              {peopleTag ? ` • ${peopleTag}` : ""}
              {goal.targetDate ? ` • ${goal.targetDate}` : ""}
            </Text>
          </View>
        </View>
      )}
      <View style={S.trashFloat}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          accessibilityLabel={`Rediger ${goal.name}`}
          style={S.editMini}
        >
          <Ionicons name="pencil-outline" size={18} color={C.green} />
        </Pressable>
        <Trash onPress={del} />
      </View>
      <View style={S.goalBody}>
        <Text style={S.goalMonthly}>
          Fast {kr(Math.round(goal.monthly * (annual ? 12 : 1)))}/
          {annual ? "år" : "mnd"}
        </Text>
        <Text style={S.goalSaved}>
          Totalt satt inn: {kr(goal.saved)}
          {usesTarget && hasTarget ? (
            <Text style={S.goalTarget}> av {kr(goal.target)}</Text>
          ) : null}
        </Text>
        {usesTarget && hasTarget ? (
          <>
            <Progress val={Math.min(100, pct)} />
            <Text style={S.cardSub}>
              {pct}% • fast {kr(goal.monthly)}/mnd • lagt til i budsjettet
            </Text>
          </>
        ) : (
          <Text style={S.cardSub}>
            Fast {kr(goal.monthly)}/mnd • lagt til i budsjettet
          </Text>
        )}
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
                goal.monthly >= Number(requiredMonthly || 0)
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
          onPress={() => setShowExtra((v) => !v)}
          style={S.extraToggle}
        >
          <Text style={S.extraToggleText}>
            {showExtra
              ? "Skjul ekstra innbetaling"
              : "Legg til ekstra innbetaling"}
          </Text>
          <Ionicons
            name={showExtra ? "chevron-up" : "chevron-down"}
            size={17}
            color={C.green}
          />
        </Pressable>
        {showExtra ? (
          <View style={S.sliderBox}>
            <View style={S.rowBetween}>
              <Text style={S.cardSub}>Ekstra innbetaling</Text>
              <Text style={S.value}>{kr(pay)}</Text>
            </View>
            <Slider
              minimumValue={0}
              maximumValue={10000}
              step={100}
              value={pay}
              onValueChange={setPay}
              minimumTrackTintColor={C.green}
              maximumTrackTintColor="#D9E2DD"
              thumbTintColor={C.green}
            />
            <Pressable
              onPress={() => {
                update(pay);
                setShowExtra(false);
              }}
              accessibilityRole="button"
              accessibilityLabel="Registrer ekstra innbetaling"
              style={S.primarySmall}
            >
              <Text style={S.primaryText}>Registrer innbetaling</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
