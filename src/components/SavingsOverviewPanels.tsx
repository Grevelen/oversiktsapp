import { useMemo, useState } from "react";
import { Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Goal } from "../domain/types";
import { durationText, kr } from "../domain/formatters";
import {
  SAVINGS_BENCHMARK_SOURCES,
  buildCombinedSavingsHistory,
  calculateSurplusAllocationPlan,
  computeBalanceTrend,
} from "../domain/savingsHistoryEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { SavingsHistoryChart } from "./SavingsHistoryChart";

const SURPLUS_FRACTION_OPTIONS = [
  { value: 0.5, label: "50 %" },
  { value: 0.75, label: "75 %" },
  { value: 1, label: "100 %" },
] as const;

export function SurplusAllocationPanel({
  goals,
  monthlySurplus,
  monthlyOperatingExpense,
  onSetMonthly,
  style,
}: {
  goals: Goal[];
  monthlySurplus: number;
  monthlyOperatingExpense: number;
  onSetMonthly?: (id: string, monthly: number) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { tr, trCat, trGoalCat, locale } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [showBenchmarkSources, setShowBenchmarkSources] = useState(false);
  const [surplusFraction, setSurplusFraction] = useState<number>(0.75);

  const allocationPlan = useMemo(
    () =>
      calculateSurplusAllocationPlan({
        goals,
        monthlySurplus,
        monthlyOperatingExpense,
        surplusFraction,
      }),
    [goals, monthlySurplus, monthlyOperatingExpense, surplusFraction],
  );

  if (!onSetMonthly || !allocationPlan || allocationPlan.items.length === 0) {
    return null;
  }

  const formatMonthsNum = (val: number) =>
    Number.isInteger(val)
      ? String(val)
      : locale === "en"
        ? val.toFixed(1)
        : val.toFixed(1).replace(".", ",");

  return (
    <View style={style}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          S.extraToggle,
          { marginTop: 0, backgroundColor: C.surface },
          pressed && S.pressedSubtle,
        ]}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            flex: 1,
          }}
        >
          <Ionicons name="calculator-outline" size={17} color={C.green} />
          <Text style={S.extraToggleText} numberOfLines={1}>
            {tr(
              "Forslag til fordeling av overskudd",
              "Suggested surplus allocation",
            )}
          </Text>
          <Text
            style={{
              fontSize: 12,
              fontWeight: "800",
              color: C.green,
              fontVariant: ["tabular-nums"],
            }}
          >
            +{kr(allocationPlan.allocatedPool)}/{tr("mnd", "mo")}
          </Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={17}
          color={C.green}
        />
      </Pressable>

      {expanded ? (
        <View
          style={{
            marginTop: 8,
            padding: 14,
            borderRadius: 18,
            backgroundColor: C.surface,
            borderWidth: 1,
            borderColor: C.cardHairline,
          }}
        >
          <Text style={{ fontSize: 12.5, color: C.ink, lineHeight: 18 }}>
            {tr(
              `Registrert overskudd i budsjettet: ${kr(allocationPlan.monthlySurplus)}/mnd.`,
              `Recorded budget surplus: ${kr(allocationPlan.monthlySurplus)}/mo.`,
            )}{" "}
            <Text style={{ color: C.sub }}>
              {allocationPlan.bufferNeedsPriority
                ? tr(
                    "Buffer er vektet høyest frem til målet er nådd, deretter sparemål, fond og pensjon.",
                    "Emergency buffer is weighted highest until reached, followed by goals, funds, and pension.",
                  )
                : tr(
                    "Buffer er dekket — hovedvekten legges på fond, sparemål og pensjon.",
                    "Buffer is covered — primary weight shifts to funds, goals, and pension.",
                  )}
            </Text>
          </Text>

          {allocationPlan.bufferMonthsCovered !== null ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
                marginTop: 8,
                paddingHorizontal: 10,
                paddingVertical: 7,
                borderRadius: 11,
                backgroundColor: C.bg,
              }}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={15}
                color={
                  allocationPlan.bufferMonthsCovered >= 2 ? C.green : C.amber
                }
              />
              <Text
                style={{
                  flex: 1,
                  fontSize: 11.5,
                  color: C.ink,
                  fontWeight: "600",
                }}
              >
                {tr(
                  `Registrert buffer dekker ca. ${formatMonthsNum(allocationPlan.bufferMonthsCovered)} mnd utgifter (referansemål: 1–3 mnd).`,
                  `Recorded buffer covers ~${formatMonthsNum(allocationPlan.bufferMonthsCovered)} mo of expenses (reference: 1–3 mo).`,
                )}
              </Text>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginTop: 11,
            }}
          >
            <Text style={{ fontSize: 11.5, fontWeight: "700", color: C.sub }}>
              {tr("Andel av overskudd:", "Share of surplus:")}
            </Text>
            <View style={{ flexDirection: "row", gap: 6 }}>
              {SURPLUS_FRACTION_OPTIONS.map((opt) => {
                const active = surplusFraction === opt.value;
                return (
                  <Pressable
                    key={opt.label}
                    onPress={() => setSurplusFraction(opt.value)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    style={({ pressed }) => [
                      {
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: 10,
                        backgroundColor: active ? C.green : C.bg,
                        borderWidth: 1,
                        borderColor: active ? C.green : C.line,
                      },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 11.5,
                        fontWeight: "800",
                        color: active ? C.white : C.ink,
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ marginTop: 11, gap: 8 }}>
            {allocationPlan.items.map((item) => {
              const priorityLabel =
                item.weightRank === "high"
                  ? tr("Prioritet 1 · Buffer", "Priority 1 · Buffer")
                  : item.weightRank === "long-term"
                    ? tr(
                        `Langsiktig · ${trGoalCat(item.category)}`,
                        `Long-term · ${trGoalCat(item.category)}`,
                      )
                    : trGoalCat(item.category);
              return (
                <View
                  key={item.goalId}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: 11,
                    borderRadius: 14,
                    backgroundColor: C.bg,
                    borderWidth: 1,
                    borderColor: C.cardHairline,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 13.5,
                        fontWeight: "800",
                        color: C.ink,
                      }}
                    >
                      {trCat(item.goalName)}
                    </Text>
                    <Text
                      style={{
                        fontSize: 11.5,
                        color: C.sub,
                        marginTop: 2,
                      }}
                    >
                      {priorityLabel} • {item.shareOfPoolPct} %
                      {item.monthsToGoal !== null
                        ? ` • ca. ${durationText(item.monthsToGoal, locale)}`
                        : ""}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: C.green,
                        marginTop: 3,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      +{kr(item.suggestedAddition)}/{tr("mnd", "mo")}
                      {item.currentMonthly > 0
                        ? ` (${tr("totalt", "total")} ${kr(item.suggestedTotalMonthly)}/${tr("mnd", "mo")})`
                        : ""}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() =>
                      onSetMonthly(item.goalId, item.suggestedTotalMonthly)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`${tr("Bruk forslag for", "Apply suggestion for")} ${trCat(item.goalName)}`}
                    style={({ pressed }) => [
                      {
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 11,
                        backgroundColor: C.green,
                      },
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "800",
                        color: C.white,
                      }}
                    >
                      {tr("Bruk", "Apply")}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {allocationPlan.unallocatedSurplus > 0 ? (
            <Text
              style={{
                fontSize: 11.5,
                color: C.sub,
                marginTop: 9,
              }}
            >
              {tr(
                `Gjenstående fri margin i budsjettet: ${kr(allocationPlan.unallocatedSurplus)}/mnd.`,
                `Remaining unallocated buffer in budget: ${kr(allocationPlan.unallocatedSurplus)}/mo.`,
              )}
            </Text>
          ) : null}

          <Pressable
            onPress={() => setShowBenchmarkSources((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showBenchmarkSources }}
            style={({ pressed }) => [
              {
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginTop: 11,
                paddingTop: 10,
                borderTopWidth: 1,
                borderTopColor: C.cardHairline,
              },
              pressed && S.pressedSubtle,
            ]}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <Ionicons name="book-outline" size={15} color={C.green} />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "800",
                  color: C.green,
                }}
              >
                {tr(
                  "Kilder og anbefalte måltall",
                  "Sources & reference benchmarks",
                )}
              </Text>
            </View>
            <Ionicons
              name={showBenchmarkSources ? "chevron-up" : "chevron-down"}
              size={15}
              color={C.green}
            />
          </Pressable>

          {showBenchmarkSources ? (
            <View style={{ marginTop: 9, gap: 9 }}>
              {SAVINGS_BENCHMARK_SOURCES.map((src) => (
                <View
                  key={src.id}
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    backgroundColor: C.bg,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: "800",
                      color: C.ink,
                    }}
                  >
                    {locale === "en"
                      ? src.categoryLabelEn
                      : src.categoryLabelNb}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11.5,
                      color: C.sub,
                      marginTop: 3,
                      lineHeight: 16,
                    }}
                  >
                    {locale === "en" ? src.targetEn : src.targetNb}
                  </Text>
                  <Text
                    style={{
                      fontSize: 10.5,
                      fontWeight: "700",
                      color: C.green,
                      marginTop: 4,
                    }}
                  >
                    {tr("Kilde:", "Source:")}{" "}
                    {locale === "en" ? src.sourcesEn : src.sourcesNb}
                  </Text>
                </View>
              ))}
              <Text
                style={{
                  fontSize: 10.5,
                  color: C.muted,
                  lineHeight: 15,
                }}
              >
                {tr(
                  "Veiledende regneeksempel basert på generelle tommelfingerregler fra kildene over — ikke personlig finansiell rådgivning. Nedbetaling av dyr gjeld bør alltid vurderes først.",
                  "Indicative calculation based on general rules of thumb from the sources above — not personal financial advice. Paying down high-interest debt should always be considered first.",
                )}
              </Text>
            </View>
          ) : (
            <Text
              style={{
                fontSize: 10.5,
                color: C.muted,
                marginTop: 6,
                lineHeight: 15,
              }}
            >
              {tr(
                "Basert på måltall fra Forbrukerrådet, Finansportalen, SIFO, Finans Norge og Norsk Pensjon. Kun veiledende regneeksempel.",
                "Based on benchmarks from Forbrukerrådet, Finansportalen, SIFO, Finance Norway, and Norsk Pensjon. Calculation example only.",
              )}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

export function CombinedSavingsTrendPanel({
  filteredGoals,
  isBusiness,
  style,
}: {
  filteredGoals: { goal: Goal; share: number }[];
  isBusiness: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { tr } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const combinedHistory = useMemo(
    () => buildCombinedSavingsHistory(filteredGoals),
    [filteredGoals],
  );
  const combinedTrend = useMemo(
    () => computeBalanceTrend(combinedHistory),
    [combinedHistory],
  );

  if (combinedHistory.length < 2) return null;

  return (
    <View style={style}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          S.extraToggle,
          { marginTop: 0, backgroundColor: C.surface },
          pressed && S.pressedSubtle,
        ]}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            flex: 1,
          }}
        >
          <Ionicons name="trending-up-outline" size={17} color={C.green} />
          <Text style={S.extraToggleText}>
            {isBusiness
              ? tr("Samlet saldoutvikling", "Combined balance trend")
              : tr("Samlet spareutvikling", "Combined savings trend")}
          </Text>
          {combinedTrend ? (
            <Text
              style={{
                fontSize: 12,
                fontWeight: "800",
                color: combinedTrend.delta >= 0 ? C.green : C.red,
                fontVariant: ["tabular-nums"],
              }}
            >
              {combinedTrend.delta >= 0 ? "+" : ""}
              {kr(combinedTrend.delta)}
            </Text>
          ) : null}
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={17}
          color={C.green}
        />
      </Pressable>
      {expanded ? (
        <SavingsHistoryChart entries={combinedHistory} height={128} />
      ) : null}
    </View>
  );
}
