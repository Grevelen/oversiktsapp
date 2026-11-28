import { useState } from "react";
import { ImageBackground, Pressable, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import type { Goal, SortMode } from "../domain/types";
import { calculateGoalMetrics } from "../domain/budgetEngine";
import { kr } from "../domain/formatters";
import { GOAL_CATEGORIES, goalIcon } from "../domain/catalogs";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  Progress,
  Section,
  SortControl,
  Summary,
  Trash,
} from "../components/Common";

export function SavingsScreen({
  annual,
  togglePeriod,
  goals,
  add,
  del,
  edit,
  update,
}: {
  annual: boolean;
  togglePeriod: () => void;
  goals: Goal[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
  update: (id: string, amount: number) => void;
}) {
  const [sort, setSort] = useState<SortMode>("cost-desc");

  const groups = [...GOAL_CATEGORIES].sort((a, b) =>
    sort === "category-desc"
      ? b.localeCompare(a, "nb")
      : a.localeCompare(b, "nb"),
  );

  const monthlyTotal = goals.reduce((a, b) => a + b.monthly, 0);
  const savedTotal = goals.reduce((a, b) => a + b.saved, 0);

  return (
    <>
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
        const list = goals
          .filter((g) => g.category === category)
          .sort((a, b) =>
            sort === "cost-asc"
              ? a.monthly - b.monthly || a.saved - b.saved
              : b.monthly - a.monthly || b.saved - a.saved,
          );
        if (!list.length) return null;
        return (
          <View key={category}>
            <Text style={S.groupTitle}>{category}</Text>
            {list.map((g) => (
              <GoalCard
                key={g.id}
                annual={annual}
                goal={g}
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
  del,
  edit,
  update,
}: {
  goal: Goal;
  annual: boolean;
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
