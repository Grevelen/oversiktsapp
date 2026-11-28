import { useState, type Dispatch, type SetStateAction } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { AppData, BudgetSummary, Insight, Tab } from "../domain/types";
import { kr } from "../domain/formatters";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { MonthMetric, MonthNavigator, PeriodControl, Section, Stat } from "../components/Common";
import { IntroCelebrationModal } from "../components/IntroCelebrationModal";

export function OverviewScreen({
  annual,
  togglePeriod,
  monthKey,
  onChangeMonth,
  data,
  setData,
  budget,
  insights,
  dismissedCount,
  onDismiss,
  onReset,
  openBudget,
  openStatistics,
  go,
}: {
  annual: boolean;
  togglePeriod: () => void;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  budget: BudgetSummary;
  insights: Insight[];
  dismissedCount: number;
  onDismiss: (id: string) => void;
  onReset: () => void;
  openBudget: () => void;
  openStatistics: () => void;
  go: (t: Tab) => void;
}) {
  const [all, setAll] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [showIntroCelebration, setShowIntroCelebration] = useState(false);
  const [showSkipIntroConfirm, setShowSkipIntroConfirm] = useState(false);

  const first = insights.length ? insights[0] : null;
  const shown = all ? insights.slice(1) : [];
  const skipped = data.skippedSetup || [];

  const setup = [
    {
      id: "income",
      label: "Legg til en inntekt",
      detail: "Start med det som kommer inn hver måned.",
      done: data.incomes.length > 0,
      target: "Budsjett" as Tab,
    },
    {
      id: "expense",
      label: "Legg til en utgift",
      detail: "Registrer en fast eller variabel utgift.",
      done: data.expenses.length > 0,
      target: "Budsjett" as Tab,
    },
    {
      id: "insurance",
      label: "Legg til en forsikring",
      detail: "Registrer en forsikring. Resten kan legges til senere.",
      done: data.insurance.length > 0,
      target: "Forsikringer" as Tab,
    },
    {
      id: "subscription",
      label: "Legg til et abonnement",
      detail: "Registrer en løpende tjeneste eller et medlemskap.",
      done: data.subscriptions.length > 0,
      target: "Abonnement" as Tab,
    },
    {
      id: "goal",
      label: "Opprett et sparemål",
      detail: "Lag et sparemål eller en buffer.",
      done: data.goals.length > 0,
      target: "Sparing" as Tab,
    },
  ].map((x) => ({ ...x, skipped: skipped.includes(x.id) }));

  const setupDone = setup.filter((x) => x.done || x.skipped).length;
  const setupReady = setupDone === setup.length;

  const showCelebration = () => setShowIntroCelebration(true);
  const finishIntroduction = () => {
    setShowIntroCelebration(false);
    setData((d) => ({ ...d, onboardingComplete: true, dismissedInsights: [] }));
  };
  const skipIntroduction = () => setShowSkipIntroConfirm(true);
  const confirmSkipIntroduction = () => {
    setShowSkipIntroConfirm(false);
    showCelebration();
  };

  if (!data.onboardingComplete) {
    return (
      <>
        <View style={S.pitch}>
          <Text style={S.greenKicker}>KOM I GANG</Text>
          <Text style={S.pitchTitle}>Bygg oversikten din</Text>
          <Text style={S.small}>
            {setupDone} av {setup.length} registrert.
          </Text>
          <Text style={S.small}>
            Når grunnlaget er lagt inn bidrar Overs til å gi deg økonomisk
            oversikt.
          </Text>
        </View>
        {setup.map((x, i) => (
          <View key={x.id} style={S.onboardingRow}>
            <Pressable onPress={() => go(x.target)} style={S.onboardingMain}>
              <View style={[S.onboardingNumber, x.done && S.onboardingDone]}>
                {x.done ? (
                  <Ionicons name="checkmark" size={18} color={C.white} />
                ) : (
                  <Text style={S.onboardingNumberText}>{i + 1}</Text>
                )}
              </View>
              <View style={S.flex}>
                <Text style={S.cardTitle}>{x.label}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.green} />
            </Pressable>
          </View>
        ))}
        {setupReady ? (
          <View style={S.onboardingReview}>
            <Text style={S.pitchTitle}>Godt jobbet med første steg</Text>
            <Text style={S.small}>
              Du er nå godt i gang på vei mot bedre økonomisk oversikt.
            </Text>
            <Pressable onPress={showCelebration} style={S.primary}>
              <Text style={S.primaryText}>Fortsett</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={skipIntroduction}
            accessibilityRole="button"
            style={S.skipIntroductionButton}
          >
            <Text style={S.skipIntroductionText}>Hopp over introduksjon</Text>
          </Pressable>
        )}
        <Modal
          visible={showSkipIntroConfirm}
          transparent
          animationType="fade"
          onRequestClose={() => setShowSkipIntroConfirm(false)}
        >
          <View style={S.skipConfirmRoot}>
            <Pressable
              style={S.skipConfirmBackdrop}
              onPress={() => setShowSkipIntroConfirm(false)}
            />
            <View style={S.skipConfirmCard}>
              <View style={S.skipConfirmIcon}>
                <Ionicons name="compass-outline" size={26} color={C.green} />
              </View>
              <Text style={S.skipConfirmTitle}>Hoppe over introduksjonen?</Text>
              <Text style={S.skipConfirmText}>
                Du kan når som helst legge til inntekter, utgifter, forsikringer,
                abonnement og sparemål senere.
              </Text>
              <Pressable
                onPress={() => setShowSkipIntroConfirm(false)}
                style={[S.primary, S.skipConfirmPrimary]}
              >
                <Text style={S.primaryText}>Fortsett introduksjonen</Text>
              </Pressable>
              <Pressable
                onPress={confirmSkipIntroduction}
                style={S.skipConfirmSecondary}
              >
                <Text style={S.skipConfirmSecondaryText}>
                  Hopp over introduksjonen
                </Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        <IntroCelebrationModal
          visible={showIntroCelebration}
          onContinue={finishIntroduction}
        />
      </>
    );
  }

  const mult = annual ? 12 : 1;
  const activeTotals = annual ? budget.annual : budget;
  const totalInsurance = data.insurance.reduce((a, b) => a + b.monthly, 0);
  const totalSubscriptions = data.subscriptions.reduce(
    (a, b) => a + b.monthly,
    0,
  );

  const insightActionLabel = (insight: Insight): string => {
    switch (insight.id) {
      case "income-missing":
        return "Legg til inntekt";
      case "expense-missing":
        return "Legg til utgift";
      case "subscription-missing":
        return "Legg til abonnement";
      case "insurance-missing":
        return "Legg til forsikring";
      default:
        if (insight.target === "Forsikringer") return "Åpne forsikringer";
        if (insight.target === "Abonnement") return "Åpne abonnement";
        if (insight.target === "Sparing") return "Åpne sparemål";
        return "Åpne budsjett";
    }
  };

  return (
    <>
      <MonthNavigator
        monthKey={monthKey}
        onChange={onChangeMonth}
        annual={annual}
      />
      <OverviewHero
        budget={budget}
        openBudget={openBudget}
        annual={annual}
        togglePeriod={togglePeriod}
      />
      <Pressable
        onPress={() => setInsightsOpen((value) => !value)}
        style={S.insightsToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: insightsOpen }}
      >
        <View style={S.insightsToggleLeft}>
          <Ionicons name="bulb-outline" size={18} color={C.green} />
          <Text style={S.insightsToggleText}>Økonomisk innsikt</Text>
        </View>
        <Ionicons
          name={insightsOpen ? "chevron-up" : "chevron-down"}
          size={18}
          color={C.green}
        />
      </Pressable>
      {insightsOpen ? (
        <>
          {first ? (
            <>
              <View key={first.id} style={S.pitch}>
                <View style={S.insightMain}>
                  <View style={S.icon}>
                    <Ionicons name={first.icon} size={23} color={C.green} />
                  </View>
                  <View style={S.flex}>
                    <View style={S.insightHeadingRow}>
                      <Text style={S.greenKicker}>ØKONOMISK INNSIKT</Text>
                      <Text style={S.insightKind}>
                        {first.kind === "action"
                          ? "HANDLING"
                          : first.kind === "positive"
                            ? "POSITIVT"
                            : "OBSERVASJON"}
                      </Text>
                    </View>
                    <Text style={S.pitchTitle}>{first.title}</Text>
                    <Text style={S.small}>{first.detail}</Text>
                  </View>
                </View>
                <View style={S.insightFooter}>
                  {first.id === "budget-surplus" ? (
                    <Pressable
                      onPress={() => onDismiss(first.id)}
                      style={S.surplusDoneButton}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color={C.white}
                      />
                      <Text style={S.surplusDoneButtonText}>Topp</Text>
                    </Pressable>
                  ) : first.id === "buffer-missing" ? (
                    <>
                      <Pressable
                        onPress={() => onDismiss(first.id)}
                        style={S.reviewedButton}
                      >
                        <Ionicons
                          name="play-skip-forward-outline"
                          size={18}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>Hopp over</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => go("Sparing")}
                        style={S.reviewedButton}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={18}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>
                          Opprett sparemål
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() => onDismiss(first.id)}
                        style={S.reviewedButton}
                      >
                        <Ionicons
                          name={
                            first.kind === "positive"
                              ? "checkmark-circle-outline"
                              : first.kind === "action"
                                ? "play-skip-forward-outline"
                                : "checkmark-outline"
                          }
                          size={18}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>
                          {first.kind === "positive"
                            ? "Topp"
                            : first.kind === "action"
                              ? "Hopp over"
                              : "Gjennomgått"}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => go(first.target)}
                        style={S.insightOpenAction}
                      >
                        <Text style={S.insightOpenActionText}>
                          {insightActionLabel(first)}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={15}
                          color={C.green}
                        />
                      </Pressable>
                    </>
                  )}
                </View>
              </View>
              {insights.length > 1 ? (
                <Pressable
                  onPress={() => setAll((v) => !v)}
                  style={S.showInsights}
                >
                  <Text style={S.showInsightsText}>
                    {all
                      ? "Skjul innsikter"
                      : `Se ${insights.length - 1} flere innsikter`}
                  </Text>
                  <Ionicons
                    name={all ? "chevron-up" : "chevron-down"}
                    size={17}
                    color={C.green}
                  />
                </Pressable>
              ) : null}
              {shown.length ? (
                <View style={S.insightList}>
                  {shown.map((r, i) => (
                    <View key={r.id} style={S.insightRow}>
                      <Pressable
                        onPress={() => go(r.target)}
                        style={S.insightRowMain}
                      >
                        <View style={S.insightNumber}>
                          <Text style={S.insightNumberText}>{i + 2}</Text>
                        </View>
                        <View style={S.flex}>
                          <View style={S.insightHeadingRow}>
                            <Text style={S.cardTitle}>{r.title}</Text>
                            <Text style={S.insightKind}>
                              {r.kind === "action"
                                ? "HANDLING"
                                : r.kind === "positive"
                                  ? "POSITIVT"
                                  : "OBSERVASJON"}
                            </Text>
                          </View>
                          <Text style={S.cardSub}>{r.detail}</Text>
                        </View>
                        <Ionicons
                          name="chevron-forward"
                          size={17}
                          color={C.green}
                        />
                      </Pressable>
                      <View style={S.insightRowFooter}>
                        <Pressable
                          onPress={() => onDismiss(r.id)}
                          style={S.rowDone}
                        >
                          <Ionicons
                            name={
                              r.kind === "positive"
                                ? "checkmark-circle-outline"
                                : r.kind === "action"
                                  ? "play-skip-forward-outline"
                                  : "checkmark-outline"
                            }
                            size={16}
                            color={C.green}
                          />
                          <Text style={S.rowDoneText}>
                            {r.kind === "positive"
                              ? "Topp"
                              : r.kind === "action"
                                ? "Hopp over"
                                : "Gjennomgått"}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <View style={S.insightComplete}>
              <View style={S.insightCompleteIcon}>
                <Ionicons name="leaf-outline" size={24} color={C.green} />
              </View>
              <Text style={S.insightCompleteTitle}>God oversikt</Text>
              <Text style={S.insightCompleteText}>
                Du har gått gjennom innsiktene. Oppdater Overs når økonomien
                endrer seg.
              </Text>
            </View>
          )}
          {dismissedCount > 0 ? (
            <Pressable onPress={onReset} style={S.revisitInsights}>
              <Ionicons name="refresh-outline" size={16} color={C.green} />
              <Text style={S.revisitText}>Vis innsiktene på nytt</Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
      <Pressable
        onPress={openStatistics}
        accessibilityRole="button"
        accessibilityLabel="Åpne statistikk og fordeling"
        style={S.insightsToggle}
      >
        <View style={S.insightsToggleLeft}>
          <Ionicons name="bar-chart-outline" size={18} color={C.green} />
          <Text style={S.insightsToggleText}>Statistikk og fordeling</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={C.green} />
      </Pressable>
      <Section title="Økonomien din" />
      <View style={S.monthGrid}>
        <MonthMetric
          icon="wallet-outline"
          label="Til overs"
          value={kr(Math.round(activeTotals.left))}
        />
        <MonthMetric
          icon="flag-outline"
          label="Sparing"
          value={kr(Math.round(activeTotals.saving))}
        />
        <MonthMetric
          icon="shield-checkmark-outline"
          label="Forsikringer"
          value={kr(Math.round(totalInsurance * mult))}
        />
        <MonthMetric
          icon="repeat-outline"
          label="Abonnement"
          value={kr(Math.round(totalSubscriptions * mult))}
        />
      </View>
    </>
  );
}

function OverviewHero({
  budget,
  openBudget,
  annual,
  togglePeriod,
}: {
  budget: BudgetSummary;
  openBudget: () => void;
  annual: boolean;
  togglePeriod: () => void;
}) {
  const totals = annual ? budget.annual : budget;
  return (
    <View style={[S.hero, totals.left < 0 && S.heroNegative]}>
      <View style={S.inlinePeriodRow}>
        <Text style={S.heroLabel}>
          {totals.left < 0 ? "Minus" : "Penger til overs"}
        </Text>
        <PeriodControl annual={annual} toggle={togglePeriod} />
      </View>
      <Text style={S.heroAmount}>{kr(Math.round(totals.left))}</Text>
      <View style={S.row}>
        <Stat label="Inntekter" value={kr(Math.round(totals.income))} />
        <Stat label="Utgifter" value={kr(Math.round(totals.expense))} />
        <Stat label="Sparing" value={kr(Math.round(totals.saving))} />
      </View>
      <View style={S.heroLinkRow}>
        <Pressable
          onPress={openBudget}
          accessibilityRole="button"
          accessibilityLabel="Åpne budsjett"
          hitSlop={{ top: 10, bottom: 10, left: 12, right: 10 }}
          style={({ pressed }) => [S.heroLink, pressed && S.heroLinkPressed]}
        >
          <Text style={S.heroLinkText}>Åpne budsjett</Text>
          <Ionicons name="chevron-forward" size={16} color="#D9E8E2" />
        </Pressable>
      </View>
    </View>
  );
}
