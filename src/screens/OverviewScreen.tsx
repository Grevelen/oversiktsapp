import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetSummary,
  FormKind,
  Insight,
  PersonFilter,
  Tab,
} from "../domain/types";
import { resolveBudgetType } from "../domain/catalogs";
import { fmtPct, kr } from "../domain/formatters";
import { getBudgetShareForPerson } from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  MonthMetric,
  MonthNavigator,
  Section,
  Stat,
} from "../components/Common";
import { IntroCelebrationModal } from "../components/IntroCelebrationModal";

export function OverviewScreen({
  annual,
  monthKey,
  onChangeMonth,
  personFilter,
  data,
  setData,
  budget,
  insights,
  dismissedCount,
  onDismiss,
  onReset,
  openBudget,
  openBudgetSection,
  openStatistics,
  openQuickAdd,
  openAdd,
  onJoinWithCode,
  onOpenImport,
  go,
}: {
  annual: boolean;
  monthKey: string;
  onChangeMonth: (next: string) => void;
  personFilter: PersonFilter;
  data: AppData;
  setData: Dispatch<SetStateAction<AppData>>;
  budget: BudgetSummary;
  insights: Insight[];
  dismissedCount: number;
  onDismiss: (id: string) => void;
  onReset: () => void;
  openBudget: () => void;
  openBudgetSection: (section: "income" | "expense" | "saving") => void;
  openStatistics: () => void;
  openQuickAdd: () => void;
  openAdd: (kind: Exclude<FormKind, null>) => void;
  onJoinWithCode: () => void;
  onOpenImport: () => void;
  go: (t: Tab) => void;
}) {
  const { tr } = useI18n();
  const [all, setAll] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [showIntroCelebration, setShowIntroCelebration] = useState(false);
  const [showSkipIntroConfirm, setShowSkipIntroConfirm] = useState(false);
  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  const first = insights.length ? insights[0] : null;
  const shown = all ? insights.slice(1) : [];
  const skipped = data.skippedSetup || [];

  const setup = [
    {
      id: "income",
      kind: "income" as const,
      label: tr("Legg til en inntekt", "Add an income"),
      detail: tr(
        "Start med det som kommer inn hver måned.",
        "Start with what comes in each month.",
      ),
      done: data.incomes.length > 0,
    },
    {
      id: "expense",
      kind: "expense" as const,
      label: tr("Legg til en utgift", "Add an expense"),
      detail: tr(
        "Registrer en fast eller engangsutgift.",
        "Record a fixed or one-time expense.",
      ),
      done: data.expenses.length > 0,
    },
    {
      id: "insurance",
      kind: "insurance" as const,
      label: tr("Legg til en forsikring", "Add insurance"),
      detail: tr(
        "Registrer en forsikring. Resten kan legges til senere.",
        "Add one policy now — the rest can wait.",
      ),
      done: data.insurance.length > 0,
    },
    {
      id: "subscription",
      kind: "subscription" as const,
      label: tr("Legg til et abonnement", "Add a subscription"),
      detail: tr(
        "Registrer en løpende tjeneste eller et medlemskap.",
        "Record a recurring service or membership.",
      ),
      done: data.subscriptions.length > 0,
    },
    {
      id: "goal",
      kind: "goal" as const,
      label: tr("Opprett et sparemål", "Create a savings goal"),
      detail: tr(
        "Lag et sparemål eller en buffer.",
        "Set up a savings goal or emergency fund.",
      ),
      done: data.goals.length > 0,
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
    finishIntroduction();
  };

  if (!data.onboardingComplete) {
    return (
      <>
        <View style={S.pitch}>
          <Text style={S.greenKicker}>{tr("KOM I GANG", "GET STARTED")}</Text>
          <Text style={S.pitchTitle}>
            {tr("Bygg oversikten din", "Build your overview")}
          </Text>
          <Text style={S.small}>
            {tr(
              `${setupDone} av ${setup.length} registrert — trykk på et punkt under eller hopp over.`,
              `${setupDone} of ${setup.length} completed — tap any step below or skip.`,
            )}
          </Text>
        </View>
        {setup.map((x, i) => (
          <View key={x.id} style={S.onboardingRow}>
            <Pressable
              onPress={() => openAdd(x.kind)}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.onboardingMain,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={[S.onboardingNumber, x.done && S.onboardingDone]}>
                {x.done ? (
                  <Ionicons name="checkmark" size={18} color={C.white} />
                ) : (
                  <Text style={S.onboardingNumberText}>{i + 1}</Text>
                )}
              </View>
              <View style={S.flex}>
                <Text style={S.cardTitle}>{x.label}</Text>
                <Text style={S.cardSub}>{x.detail}</Text>
              </View>
              <Ionicons name="add-circle-outline" size={20} color={C.green} />
            </Pressable>
          </View>
        ))}
        {setupReady ? (
          <View style={S.onboardingReview}>
            <Pressable
              onPress={showCelebration}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.primary,
                { marginTop: 0 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>{tr("Fortsett", "Continue")}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={skipIntroduction}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.skipIntroductionButton,
              pressed && S.pressedSubtle,
            ]}
          >
            <Text style={S.skipIntroductionText}>
              {tr("Hopp over introduksjon", "Skip introduction")}
            </Text>
          </Pressable>
        )}
        <View style={S.onboardingSplitRow}>
          <Pressable
            onPress={onJoinWithCode}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.onboardingSplitCard,
              pressed && S.pressedSubtle,
            ]}
          >
            <View style={S.onboardingSplitTop}>
              <View style={S.onboardingNumber}>
                <Ionicons name="keypad-outline" size={18} color={C.green} />
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.muted} />
            </View>
            <View>
              <Text style={S.cardTitle} numberOfLines={1}>
                {tr("Invitasjonskode", "Invite code")}
              </Text>
              <Text style={S.cardSub} numberOfLines={2}>
                {tr(
                  "Bli med i et delt budsjett.",
                  "Join a shared budget.",
                )}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={onOpenImport}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.onboardingSplitCard,
              pressed && S.pressedSubtle,
            ]}
          >
            <View style={S.onboardingSplitTop}>
              <View style={S.onboardingNumber}>
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={C.green}
                />
              </View>
              <Ionicons name="chevron-forward" size={16} color={C.muted} />
            </View>
            <View>
              <Text style={S.cardTitle} numberOfLines={1}>
                {tr("Importer", "Import")}
              </Text>
              <Text style={S.cardSub} numberOfLines={2}>
                {tr(
                  "Last opp Excel eller CSV.",
                  "Upload Excel or CSV.",
                )}
              </Text>
            </View>
          </Pressable>
        </View>
        <Modal
          visible={showSkipIntroConfirm}
          transparent
          animationType="fade"
          statusBarTranslucent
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
              <Text style={S.skipConfirmTitle}>
                {tr("Hoppe over introduksjonen?", "Skip the introduction?")}
              </Text>
              <Text style={S.skipConfirmText}>
                {tr(
                  "Du kan når som helst legge til inntekter, utgifter, forsikringer, abonnement og sparemål senere.",
                  "You can add income, expenses, insurance, subscriptions, and savings goals at any time later.",
                )}
              </Text>
              <Pressable
                onPress={() => setShowSkipIntroConfirm(false)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.primary,
                  S.skipConfirmPrimary,
                  pressed && S.pressedSoft,
                ]}
              >
                <Text style={S.primaryText}>
                  {tr("Fortsett introduksjonen", "Continue introduction")}
                </Text>
              </Pressable>
              <Pressable
                onPress={confirmSkipIntroduction}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.skipConfirmSecondary,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={S.skipConfirmSecondaryText}>
                  {tr("Hopp over introduksjonen", "Skip introduction")}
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
  const totalInsurance = data.insurance.reduce(
    (a, b) =>
      a +
      b.monthly *
        (getBudgetShareForPerson(b.splits, personFilter, validPersonIds) / 100),
    0,
  );
  const totalSubscriptions = data.subscriptions.reduce(
    (a, b) =>
      a +
      b.monthly *
        (getBudgetShareForPerson(b.splits, personFilter, validPersonIds) / 100),
    0,
  );
  const savingsRatePct =
    activeTotals.income > 0
      ? Math.round((activeTotals.saving / activeTotals.income) * 100)
      : 0;
  const isBusiness = resolveBudgetType(data.budgetType) === "business";
  const hasUrgentInsight = insights.some(
    (i) => i.id === "negative-budget" || i.id.startsWith("duplicate-sub-"),
  );

  const insightActionLabel = (insight: Insight): string => {
    switch (insight.id) {
      case "income-missing":
        return isBusiness
          ? tr("Legg til inntekt", "Add revenue")
          : tr("Legg til inntekt", "Add income");
      case "expense-missing":
        return isBusiness
          ? tr("Legg til kostnad", "Add expense")
          : tr("Legg til utgift", "Add expense");
      case "subscription-missing":
        return tr("Legg til abonnement", "Add subscription");
      case "insurance-missing":
        return tr("Legg til forsikring", "Add insurance");
      case "business-top-department":
        return tr("Åpne statistikk", "Open statistics");
      default:
        if (insight.target === "Forsikringer")
          return tr("Åpne forsikringer", "Open insurance");
        if (insight.target === "Abonnement")
          return tr("Åpne abonnement", "Open subscriptions");
        if (insight.target === "Sparing")
          return tr("Åpne sparemål", "Open savings");
        return tr("Åpne budsjett", "Open budget");
    }
  };

  const handleInsightAction = (insight: Insight) => {
    if (insight.id === "income-missing") return openAdd("income");
    if (insight.id === "expense-missing") return openAdd("expense");
    if (insight.id === "subscription-missing") return openAdd("subscription");
    if (insight.id === "insurance-missing") return openAdd("insurance");
    if (insight.id === "buffer-missing") return openAdd("goal");
    if (insight.id === "business-top-department") return openStatistics();
    if (insight.id === "budget-surplus") return openBudget();
    go(insight.target);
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
        openBudgetSection={openBudgetSection}
        openQuickAdd={openQuickAdd}
        annual={annual}
      />
      <Pressable
        onPress={() => {
          setInsightsOpen((value) => !value);
        }}
        style={({ pressed }) => [S.insightsToggle, pressed && S.pressedSoft]}
        accessibilityRole="button"
        accessibilityState={{ expanded: insightsOpen }}
      >
        <View style={S.insightsToggleLeft}>
          <Ionicons
            name={hasUrgentInsight ? "alert-circle-outline" : "bulb-outline"}
            size={18}
            color={hasUrgentInsight ? C.red : C.green}
          />
          <Text style={S.insightsToggleText}>
            {tr("Økonomisk innsikt", "Financial insights")}
          </Text>
          {insights.length > 0 ? (
            <View
              style={[
                S.insightsBadge,
                hasUrgentInsight && S.insightsBadgeAlert,
              ]}
            >
              <Text
                style={[
                  S.insightsBadgeText,
                  hasUrgentInsight && S.insightsBadgeTextAlert,
                ]}
              >
                {insights.length}
              </Text>
            </View>
          ) : null}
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
                      <Text style={S.greenKicker}>
                        {tr("ØKONOMISK INNSIKT", "FINANCIAL INSIGHT")}
                      </Text>
                      <Text style={S.insightKind}>
                        {first.kind === "action"
                          ? tr("HANDLING", "ACTION")
                          : first.kind === "positive"
                            ? tr("POSITIVT", "POSITIVE")
                            : tr("OBSERVASJON", "OBSERVATION")}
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
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        S.surplusDoneButton,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={18}
                        color={C.white}
                      />
                      <Text style={S.surplusDoneButtonText}>
                        {tr("Forstått", "Got it")}
                      </Text>
                    </Pressable>
                  ) : first.id === "buffer-missing" ? (
                    <>
                      <Pressable
                        onPress={() => onDismiss(first.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.reviewedButton,
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Ionicons
                          name="play-skip-forward-outline"
                          size={18}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>
                          {tr("Hopp over", "Skip")}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => openAdd("goal")}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.reviewedButton,
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={18}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>
                          {isBusiness
                            ? tr("Opprett driftsbuffer", "Create reserve")
                            : tr("Opprett sparemål", "Create goal")}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Pressable
                        onPress={() => onDismiss(first.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.reviewedButton,
                          pressed && S.pressedSoft,
                        ]}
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
                            ? tr("Forstått", "Got it")
                            : first.kind === "action"
                              ? tr("Hopp over", "Skip")
                              : tr("Gjennomgått", "Done")}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => handleInsightAction(first)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.insightOpenAction,
                          pressed && S.pressedSubtle,
                        ]}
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
                  onPress={() => {
                    setAll((v) => !v);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.showInsights,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text style={S.showInsightsText}>
                    {all
                      ? tr("Skjul innsikter", "Hide insights")
                      : insights.length === 2
                        ? tr("Se 1 innsikt til", "Show 1 more insight")
                        : tr(
                            `Se ${insights.length - 1} flere innsikter`,
                            `Show ${insights.length - 1} more insights`,
                          )}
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
                        onPress={() => handleInsightAction(r)}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.insightRowMain,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <View style={S.insightNumber}>
                          <Text style={S.insightNumberText}>{i + 2}</Text>
                        </View>
                        <View style={S.flex}>
                          <View style={S.insightHeadingRow}>
                            <Text style={S.cardTitle}>{r.title}</Text>
                            <Text style={S.insightKind}>
                              {r.kind === "action"
                                ? tr("HANDLING", "ACTION")
                                : r.kind === "positive"
                                  ? tr("POSITIVT", "POSITIVE")
                                  : tr("OBSERVASJON", "OBSERVATION")}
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
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.rowDone,
                            pressed && S.pressedSoft,
                          ]}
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
                              ? tr("Forstått", "Got it")
                              : r.kind === "action"
                                ? tr("Hopp over", "Skip")
                                : tr("Gjennomgått", "Done")}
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
              <Text style={S.insightCompleteTitle}>
                {tr("God oversikt", "All caught up")}
              </Text>
              <Text style={S.insightCompleteText}>
                {tr(
                  "Du har gått gjennom innsiktene. Oppdater Overs når økonomien endrer seg.",
                  "You have reviewed all insights. Update Overs whenever your finances change.",
                )}
              </Text>
            </View>
          )}
          {dismissedCount > 0 ? (
            <Pressable
              onPress={onReset}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.revisitInsights,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="refresh-outline" size={16} color={C.green} />
              <Text style={S.revisitText}>
                {tr("Vis innsiktene på nytt", "Show dismissed insights again")}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
      <Pressable
        onPress={openStatistics}
        accessibilityRole="button"
        accessibilityLabel={tr(
          "Åpne statistikk og fordeling",
          "Open statistics and breakdown",
        )}
        style={({ pressed }) => [S.insightsToggle, pressed && S.pressedSoft]}
      >
        <View style={S.insightsToggleLeft}>
          <Ionicons name="bar-chart-outline" size={18} color={C.green} />
          <Text style={S.insightsToggleText}>
            {tr("Statistikk og fordeling", "Statistics & breakdown")}
          </Text>
        </View>
        <View style={S.overviewPeopleDots}>
          {data.people.slice(0, 4).map((p) => (
            <View
              key={p.id}
              style={[S.personDot, { backgroundColor: p.color }]}
            />
          ))}
          <Ionicons name="chevron-forward" size={18} color={C.green} />
        </View>
      </Pressable>
      <Section title={tr("Økonomien din", "Your finances")} />
      <View style={S.monthGrid}>
        <View style={S.monthGridRow}>
          <MonthMetric
            icon="pie-chart-outline"
            label={
              activeTotals.income > 0
                ? tr("Sparekvote", "Savings rate")
                : tr("Utgifter", "Expenses")
            }
            value={
              activeTotals.income > 0
                ? fmtPct(savingsRatePct)
                : kr(Math.round(activeTotals.expense))
            }
            onPress={openStatistics}
          />
          <MonthMetric
            icon="flag-outline"
            label={tr("Sparing", "Savings")}
            value={kr(Math.round(activeTotals.saving))}
            onPress={() => go("Sparing")}
            onAdd={() => openAdd("goal")}
            addLabel={tr("Legg til sparemål", "Add savings goal")}
          />
        </View>
        <View style={S.monthGridRow}>
          <MonthMetric
            icon="shield-checkmark-outline"
            label={tr("Forsikringer", "Insurance")}
            value={kr(Math.round(totalInsurance * mult))}
            onPress={() => go("Forsikringer")}
            onAdd={() => openAdd("insurance")}
            addLabel={tr("Legg til forsikring", "Add insurance")}
          />
          <MonthMetric
            icon="repeat-outline"
            label={tr("Abonnement", "Subscriptions")}
            value={kr(Math.round(totalSubscriptions * mult))}
            onPress={() => go("Abonnement")}
            onAdd={() => openAdd("subscription")}
            addLabel={tr("Legg til abonnement", "Add subscription")}
          />
        </View>
      </View>
    </>
  );
}

function OverviewHero({
  budget,
  openBudget,
  openBudgetSection,
  openQuickAdd,
  annual,
}: {
  budget: BudgetSummary;
  openBudget: () => void;
  openBudgetSection: (section: "income" | "expense" | "saving") => void;
  openQuickAdd: () => void;
  annual: boolean;
}) {
  const { tr } = useI18n();
  const totals = annual ? budget.annual : budget;
  return (
    <View style={[S.hero, totals.left < 0 && S.heroNegative]}>
      <View style={S.heroTop}>
        <View style={S.heroTopLeft}>
          <Text style={S.heroLabel}>
            {totals.left < 0
              ? tr("Minus", "Deficit")
              : tr("Til overs", "Left over")}
          </Text>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.58}
            style={S.heroAmount}
          >
            {kr(Math.round(totals.left))}
          </Text>
        </View>
        <View style={S.heroTopActions}>
          <Pressable
            onPress={openBudget}
            hitSlop={{ top: 6, bottom: 4, left: 8, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={tr("Åpne budsjett", "Open budget")}
            style={({ pressed }) => [S.heroLink, pressed && S.heroLinkPressed]}
          >
            <Text style={S.heroLinkText} numberOfLines={1}>
              {tr("Åpne budsjett", "Open budget")}
            </Text>
            <Ionicons name="chevron-forward" size={13} color={C.white} />
          </Pressable>
          <Pressable
            onPress={openQuickAdd}
            hitSlop={{ top: 4, bottom: 6, left: 8, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={tr("Legg til ny post", "Add new item")}
            style={({ pressed }) => [S.heroQuickAdd, pressed && S.pressedSoft]}
          >
            <Ionicons name="add" size={15} color={C.dark} />
            <Text style={S.heroQuickAddText} numberOfLines={1}>
              {tr("Legg til", "Add")}
            </Text>
          </Pressable>
        </View>
      </View>

      <View style={S.heroStatsRow}>
        <Stat
          label={tr("Inntekter", "Income")}
          value={kr(Math.round(totals.income))}
          onPress={() => openBudgetSection("income")}
        />
        <Stat
          label={tr("Utgifter", "Expenses")}
          value={kr(Math.round(totals.expense))}
          onPress={() => openBudgetSection("expense")}
        />
        <Stat
          label={tr("Sparing", "Savings")}
          value={kr(Math.round(totals.saving))}
          onPress={() => openBudgetSection("saving")}
        />
      </View>
    </View>
  );
}
