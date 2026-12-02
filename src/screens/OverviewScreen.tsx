import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetSummary,
  BudgetType,
  FormKind,
  Goal,
  Insight,
  OverviewCardId,
  PersonFilter,
  Tab,
} from "../domain/types";
import { calculateGoalMetrics } from "../domain/budgetEngine";
import { resolveBudgetType } from "../domain/catalogs";
import { durationText, fmtPct, kr } from "../domain/formatters";
import {
  buildOverviewDashboard,
  DEFAULT_OVERVIEW_CARDS,
  OVERVIEW_CARD_CATALOG,
  type OverviewCardAction,
  type OverviewSheetCardModel,
} from "../domain/overviewCardsEngine";
import { calculateSavingsSuggestions } from "../domain/savingsHistoryEngine";
import { getBudgetShareForPerson } from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { translateCategory } from "../i18n/translations";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { MonthNavigator, SheetHandle, Stat } from "../components/Common";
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
  openPeople,
  openQuickAdd,
  openAdd,
  onSetGoalMonthly,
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
  openPeople: () => void;
  openQuickAdd: () => void;
  openAdd: (kind: Exclude<FormKind, null>) => void;
  onSetGoalMonthly?: (id: string, monthly: number) => void;
  onJoinWithCode: () => void;
  onOpenImport: () => void;
  go: (t: Tab) => void;
}) {
  const { tr, locale } = useI18n();
  const [all, setAll] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [showIntroCelebration, setShowIntroCelebration] = useState(false);
  const [showSkipIntroConfirm, setShowSkipIntroConfirm] = useState(false);
  const dashboard = useMemo(
    () =>
      buildOverviewDashboard({
        data,
        budget,
        monthKey,
        annual,
        personFilter,
        locale,
      }),
    [data, budget, monthKey, annual, personFilter, locale],
  );

  const isBusiness = resolveBudgetType(data.budgetType) === "business";
  const first = insights.length ? insights[0] : null;
  const shown = all ? insights.slice(1) : [];
  const skipped = data.skippedSetup || [];

  const setup = (
    isBusiness
      ? [
          {
            id: "income",
            kind: "income" as const,
            label: tr("Legg til en driftsinntekt", "Add operating revenue"),
            detail: tr(
              "Start med faste kundeavtaler, varesalg eller fakturering (eks. mva).",
              "Start with client contracts, product sales, or invoicing (excl. VAT).",
            ),
            done: data.incomes.length > 0,
          },
          {
            id: "expense",
            kind: "expense" as const,
            label: tr("Legg til en driftskostnad", "Add an operating cost"),
            detail: tr(
              "Registrer lønn, kontorleie, varekjøp eller regnskapsfører.",
              "Record payroll, office rent, inventory, or accounting fees.",
            ),
            done: data.expenses.length > 0,
          },
          {
            id: "subscription",
            kind: "subscription" as const,
            label: tr(
              "Legg til programvare eller fast avtale",
              "Add software or recurring agreement",
            ),
            detail: tr(
              "Få oversikt over regnskapssystem, lisenser, sky og forsikring.",
              "Track accounting software, SaaS tools, cloud, and insurance.",
            ),
            done: data.subscriptions.length > 0 || data.insurance.length > 0,
          },
          {
            id: "goal",
            kind: "goal" as const,
            label: tr(
              "Sett opp skatt, MVA eller driftsbuffer",
              "Set up tax, VAT, or operating buffer",
            ),
            detail: tr(
              "Følg saldo på skattetrekkskonto, MVA-konto eller likviditetsreserve.",
              "Track your tax withholding account, VAT reserve, or cash buffer.",
            ),
            done: data.goals.length > 0,
          },
        ]
      : [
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
        ]
  ).map((x) => ({ ...x, skipped: skipped.includes(x.id) }));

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
          <Text style={S.greenKicker}>
            {isBusiness
              ? tr("NYTT BEDRIFTSBUDSJETT", "NEW BUSINESS BUDGET")
              : tr("KOM I GANG", "GET STARTED")}
          </Text>
          <Text style={S.pitchTitle}>
            {isBusiness
              ? tr("Sett opp bedriftsbudsjettet", "Set up your business budget")
              : tr("Bygg oversikten din", "Build your overview")}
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
              {isBusiness
                ? tr("Gå rett til oversikten", "Go straight to overview")
                : tr("Hopp over introduksjon", "Skip introduction")}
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
                {isBusiness
                  ? tr("Last opp regneark eller CSV.", "Upload sheet or CSV.")
                  : tr("Last opp Excel eller CSV.", "Upload Excel or CSV.")}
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
                {isBusiness
                  ? tr("Gå videre til oversikten?", "Continue to overview?")
                  : tr("Hoppe over introduksjonen?", "Skip the introduction?")}
              </Text>
              <Text style={S.skipConfirmText}>
                {isBusiness
                  ? tr(
                      "Du kan når som helst legge til inntekter, driftskostnader, faste avtaler og avsetninger fra menyene.",
                      "You can add revenue, operating costs, agreements, and reserves anytime from the tabs.",
                    )
                  : tr(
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
                  {isBusiness
                    ? tr("Fortsett oppsettet", "Continue setup")
                    : tr("Fortsett introduksjonen", "Continue introduction")}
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
                  {isBusiness
                    ? tr("Gå til oversikten", "Go to overview")
                    : tr("Hopp over introduksjonen", "Skip introduction")}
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

  const hasUrgentInsight = insights.some(
    (i) => i.id === "negative-budget" || i.id.startsWith("duplicate-sub-"),
  );

  const handleDashboardAction = (action: OverviewCardAction) => {
    if (action.type === "statistics") return openStatistics();
    if (action.type === "budget") return openBudget();
    if (action.type === "budgetSection") return openBudgetSection(action.section);
    if (action.type === "add") return openAdd(action.kind);
    if (action.type === "people") return openPeople();
    go(action.tab);
  };

  const updateOverviewCards = (nextIds: OverviewCardId[]) => {
    setData((prev) => ({
      ...prev,
      overviewCards: {
        ...prev.overviewCards,
        [dashboard.budgetType]: nextIds,
      },
    }));
  };

  const handleToggleOverviewCard = (cardId: OverviewCardId) => {
    const current = dashboard.selectedIds;
    if (current.includes(cardId)) {
      if (current.length <= 1) return;
      updateOverviewCards(current.filter((id) => id !== cardId));
    } else {
      updateOverviewCards([...current, cardId]);
    }
  };

  const handleMoveOverviewCard = (
    cardId: OverviewCardId,
    direction: -1 | 1,
  ) => {
    const current = [...dashboard.selectedIds];
    const index = current.indexOf(cardId);
    const nextIndex = index + direction;
    if (index < 0 || nextIndex < 0 || nextIndex >= current.length) return;
    const [moved] = current.splice(index, 1);
    current.splice(nextIndex, 0, moved);
    updateOverviewCards(current);
  };

  const handleResetOverviewCards = () => {
    updateOverviewCards([...DEFAULT_OVERVIEW_CARDS[dashboard.budgetType]]);
  };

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
        return isBusiness
          ? tr("Legg til avtale", "Add service")
          : tr("Legg til abonnement", "Add subscription");
      case "insurance-missing":
        return tr("Legg til forsikring", "Add insurance");
      case "business-top-department":
        return tr("Åpne statistikk", "Open statistics");
      default:
        if (insight.target === "Forsikringer" || insight.target === "Abonnement" || insight.target === "Avtaler") {
          if (isBusiness) return tr("Åpne avtaler", "Open agreements");
          return insight.target === "Forsikringer"
            ? tr("Åpne forsikringer", "Open insurance")
            : tr("Åpne abonnement", "Open subscriptions");
        }
        if (insight.target === "Sparing" || insight.target === "Likviditet") {
          return isBusiness
            ? tr("Åpne likviditet", "Open liquidity")
            : tr("Åpne sparemål", "Open savings");
        }
        if (insight.target === "Inntekter") {
          return tr("Åpne inntekter", "Open revenue");
        }
        return isBusiness
          ? tr("Åpne resultat", "Open result")
          : tr("Åpne budsjett", "Open budget");
    }
  };

  const handleInsightAction = (insight: Insight) => {
    if (insight.id === "income-missing") return openAdd("income");
    if (insight.id === "expense-missing") return openAdd("expense");
    if (insight.id === "subscription-missing") return openAdd("subscription");
    if (insight.id === "insurance-missing") return openAdd("insurance");
    if (insight.id === "buffer-missing") return openAdd("goal");
    if (insight.id === "business-top-department") return openStatistics();
    if (
      insight.id === "business-income-concentration" ||
      insight.id === "business-onetime-revenue"
    ) {
      return go("Inntekter");
    }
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
        isBusiness={isBusiness}
        openBudget={openBudget}
        openBudgetSection={openBudgetSection}
        openQuickAdd={openQuickAdd}
        go={go}
        annual={annual}
      />
      <View style={S.bentoSectionHead}>
        <Text style={S.bentoSectionTitle}>{dashboard.sectionTitle}</Text>
        <Pressable
          onPress={() => setCustomizeOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={tr("Tilpass oversikten", "Customize overview")}
          style={({ pressed }) => [pressed && S.pressedSubtle]}
        >
          <Text style={S.bentoSectionAction}>
            {tr("Tilpass", "Customize")}
          </Text>
        </Pressable>
      </View>
      <OverviewBentoGrid
        cards={dashboard.cards}
        data={data}
        budget={budget}
        personFilter={personFilter}
        isBusiness={isBusiness}
        onAction={handleDashboardAction}
        onSetGoalMonthly={onSetGoalMonthly}
        onAddGoal={() => openAdd("goal")}
      />
      <View style={S.bentoSectionHead}>
        <Text style={S.bentoSectionTitle}>
          {tr("Innsikt", "Insights")}
        </Text>
      </View>
      <Pressable
        onPress={openStatistics}
        accessibilityRole="button"
        accessibilityLabel={tr(
          "Åpne statistikk og fordeling",
          "Open statistics and breakdown",
        )}
        style={({ pressed }) => [S.bentoActionRow, pressed && S.pressedSoft]}
      >
        <View style={S.insightsToggleLeft}>
          <Ionicons name="bar-chart-outline" size={19} color={C.green} />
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
          <Ionicons name="chevron-forward" size={18} color={C.muted} />
        </View>
      </Pressable>
      {insights.length > 0 || dismissedCount > 0 ? (
        <Pressable
          onPress={() => {
            setInsightsOpen((value) => !value);
          }}
          style={({ pressed }) => [S.bentoActionRow, pressed && S.pressedSoft]}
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
            color={C.muted}
          />
        </Pressable>
      ) : null}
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
                          ? tr("MERKNAD", "NOTE")
                          : first.kind === "positive"
                            ? tr("STATUS", "STATUS")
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
                            ? tr("Legg til driftsbuffer", "Add reserve")
                            : tr("Legg til sparemål", "Add goal")}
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
                                ? tr("MERKNAD", "NOTE")
                                : r.kind === "positive"
                                  ? tr("STATUS", "STATUS")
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
      <OverviewCustomizeModal
        visible={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        budgetType={dashboard.budgetType}
        selectedIds={dashboard.selectedIds}
        isCustomized={dashboard.isCustomized}
        onToggle={handleToggleOverviewCard}
        onMove={handleMoveOverviewCard}
        onReset={handleResetOverviewCards}
      />
    </>
  );
}

const BENTO_ACCENT: Record<OverviewCardId, string> = {
  "weekly-safe-spend": "#0C624E",
  "money-leaks": "#0C624E",
  "goals-on-track": "#2E5E8C",
  "expense-split": "#2B7A78",
  "upcoming-renewals": "#95610F",
  "loan-breakdown": "#A8453C",
  "fixed-baseline": "#5B6661",
  "insurance-subs": "#6B4C7A",
  "business-result": "#0C624E",
  "break-even-runway": "#2E5E8C",
  "owner-payout": "#0C624E",
  "state-money": "#95610F",
  departments: "#2B7A78",
  "software-saas": "#6B4C7A",
  "payroll-cogs": "#A8453C",
};

function BentoRingChart({
  segments,
  centerValue,
  centerSub,
}: {
  segments: { value: number; color: string }[];
  centerValue: string;
  centerSub?: string;
}) {
  const TOTAL_SLOTS = 36;
  const active = segments.filter((s) => s.value > 0);
  const slotColors: string[] = [];

  if (active.length === 0) {
    for (let i = 0; i < TOTAL_SLOTS; i++) slotColors.push(C.track);
  } else if (active.length === 1) {
    const filled = Math.max(
      2,
      Math.min(TOTAL_SLOTS, Math.round((active[0].value / 100) * TOTAL_SLOTS)),
    );
    for (let i = 0; i < TOTAL_SLOTS; i++) {
      slotColors.push(i < filled ? active[0].color : C.track);
    }
  } else {
    const gapSlots = active.length;
    const usableSlots = TOTAL_SLOTS - gapSlots;
    const sum = active.reduce((acc, s) => acc + s.value, 0) || 1;
    const counts = active.map((s) =>
      Math.max(2, Math.round((s.value / sum) * usableSlots)),
    );
    let diff = counts.reduce((a, b) => a + b, 0) - usableSlots;
    while (diff > 0) {
      let maxIdx = 0;
      for (let i = 1; i < counts.length; i++) {
        if (counts[i] > counts[maxIdx]) maxIdx = i;
      }
      if (counts[maxIdx] <= 2) break;
      counts[maxIdx] -= 1;
      diff -= 1;
    }
    while (diff < 0) {
      counts[0] += 1;
      diff += 1;
    }
    for (let i = 0; i < active.length; i++) {
      for (let k = 0; k < counts[i]; k++) slotColors.push(active[i].color);
      slotColors.push("transparent");
    }
    while (slotColors.length < TOTAL_SLOTS) slotColors.push("transparent");
  }

  return (
    <View style={S.bentoRingWrap}>
      {slotColors.slice(0, TOTAL_SLOTS).map((color, idx) => (
        <View
          key={idx}
          style={[
            S.bentoRingSeg,
            {
              backgroundColor: color,
              transform: [{ rotate: `${idx * 10}deg` }, { translateY: -36 }],
            },
          ]}
        />
      ))}
      <View style={S.bentoRingCenter}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={S.bentoRingValue}
        >
          {centerValue}
        </Text>
        {centerSub ? (
          <Text numberOfLines={1} style={S.bentoRingSub}>
            {centerSub}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

function OverviewMoneyBreakdownCard({
  card,
  onAction,
}: {
  card: OverviewSheetCardModel;
  onAction: (action: OverviewCardAction) => void;
}) {
  const { tr } = useI18n();
  const [showAll, setShowAll] = useState(false);
  const categories = card.bars || [];
  const visibleCategories = showAll ? categories : categories.slice(0, 5);
  const topForBar = categories.slice(0, 5);
  const otherPct = categories
    .slice(5)
    .reduce((acc, c) => acc + Math.max(1, c.pct), 0);

  return (
    <Pressable
      onPress={() => onAction(card.action)}
      accessibilityRole="button"
      accessibilityLabel={`${card.title}${card.headline ? `: ${card.headline}` : ""}`}
      style={({ pressed }) => [
        S.bentoTile,
        S.bentoTileFeatured,
        pressed && S.pressedSoft,
      ]}
    >
      <View style={S.bentoTileTop}>
        <View style={S.bentoTileTopLeft}>
          <Ionicons name={card.icon} size={17} color={C.green} />
          <Text
            numberOfLines={1}
            style={[
              S.bentoTileTitle,
              S.bentoTileTitleFeatured,
              { color: C.ink },
            ]}
          >
            {card.title}
          </Text>
        </View>
        <View style={S.bentoMoneyHeadRight}>
          {card.headline ? (
            <Text numberOfLines={1} style={S.bentoMoneyTotal}>
              {card.headline}
            </Text>
          ) : null}
          <Ionicons name="chevron-forward" size={16} color={C.muted} />
        </View>
      </View>

      {categories.length === 0 ? (
        <Text style={[S.bentoFeaturedNote, { marginTop: 12 }]}>
          {card.callout?.text ||
            tr(
              "Registrer utgifter eller abonnement for å se fordelingen.",
              "Add expenses or subscriptions to see the breakdown.",
            )}
        </Text>
      ) : (
        <>
          <View style={S.bentoMoneyBar}>
            {topForBar.map((cat) => (
              <View
                key={cat.key}
                style={[
                  S.stackedBarSeg,
                  {
                    flex: Math.max(2, cat.pct),
                    backgroundColor: cat.color,
                  },
                ]}
              />
            ))}
            {otherPct > 0 ? (
              <View
                style={[
                  S.stackedBarSeg,
                  { flex: Math.max(2, otherPct), backgroundColor: C.muted },
                ]}
              />
            ) : null}
          </View>

          <View style={S.statsList}>
            {visibleCategories.map((cat) => (
              <View key={cat.key} style={S.statsCatRow}>
                <View style={S.statsCatTop}>
                  <View style={S.statsCatLeft}>
                    <View
                      style={[S.personDot, { backgroundColor: cat.color }]}
                    />
                    <Text numberOfLines={1} style={S.statsRowName}>
                      {cat.label}
                    </Text>
                  </View>
                  <Text style={S.statsRowValue}>{cat.valueText}</Text>
                </View>
                <View style={S.statsMiniTrack}>
                  <View
                    style={[
                      S.statsMiniFill,
                      {
                        width: `${Math.min(100, Math.max(2, cat.pct))}%`,
                        backgroundColor: cat.color,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>

          {categories.length > 5 ? (
            <Pressable
              onPress={(e) => {
                e.stopPropagation();
                setShowAll((v) => !v);
              }}
              hitSlop={6}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.statsMoreLink,
                pressed && S.pressedSubtle,
              ]}
            >
              <Text style={S.statsMoreLinkText}>
                {showAll
                  ? tr("Vis færre", "Show fewer")
                  : tr(
                      `Vis alle (${categories.length})`,
                      `Show all (${categories.length})`,
                    )}
              </Text>
              <Ionicons
                name={showAll ? "chevron-up" : "chevron-down"}
                size={15}
                color={C.green}
              />
            </Pressable>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

function OverviewSavingsBentoCard({
  card,
  data,
  budget,
  personFilter,
  isBusiness,
  onAction,
  onSetGoalMonthly,
  onAddGoal,
}: {
  card: OverviewSheetCardModel;
  data: AppData;
  budget: BudgetSummary;
  personFilter: PersonFilter;
  isBusiness: boolean;
  onAction: (action: OverviewCardAction) => void;
  onSetGoalMonthly?: (id: string, monthly: number) => void;
  onAddGoal: () => void;
}) {
  const { tr, locale } = useI18n();
  const accent = BENTO_ACCENT["goals-on-track"];
  const monthlySurplus = Math.max(0, Math.round(budget.left));

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  // Eligible goals with 0 kr/mo that are not already reached
  const eligibleGoals = useMemo(() => {
    const out: { goal: Goal; remaining: number; hasTarget: boolean; requiredMonthly: number | null }[] = [];
    for (const goal of data.goals) {
      const share =
        getBudgetShareForPerson(goal.splits, personFilter, validPersonIds) /
        100;
      if (share <= 0) continue;
      if (goal.monthly > 0) continue;
      const metrics = calculateGoalMetrics(goal);
      if (metrics.hasTarget && metrics.remaining <= 0) continue;
      out.push({
        goal,
        remaining: metrics.remaining,
        hasTarget: metrics.hasTarget,
        requiredMonthly: metrics.requiredMonthly,
      });
    }
    return out;
  }, [data.goals, personFilter, validPersonIds]);

  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const activeEntry =
    eligibleGoals.find((e) => e.goal.id === selectedGoalId) ??
    eligibleGoals[0] ??
    null;

  const suggestions = useMemo(() => {
    if (monthlySurplus < 100) return [];
    if (activeEntry) {
      return calculateSavingsSuggestions({
        remaining: activeEntry.remaining,
        hasTarget: activeEntry.hasTarget,
        monthlySurplus,
        requiredMonthly: activeEntry.requiredMonthly,
      });
    }
    if (data.goals.length === 0) {
      return calculateSavingsSuggestions({
        remaining: 0,
        hasTarget: false,
        monthlySurplus,
        requiredMonthly: null,
      });
    }
    return [];
  }, [activeEntry, data.goals.length, monthlySurplus]);

  const activeSuggestionIdx =
    selectedIdx !== null && selectedIdx >= 0 && selectedIdx < suggestions.length
      ? selectedIdx
      : suggestions.length >= 2
        ? 1
        : 0;
  const activeSuggestion = suggestions[activeSuggestionIdx];

  const showCalculator =
    suggestions.length > 0 &&
    Boolean(activeSuggestion) &&
    (Boolean(activeEntry && onSetGoalMonthly) || data.goals.length === 0);

  return (
    <View style={[S.bentoTile, S.bentoTileFeatured]}>
      <Pressable
        onPress={() => onAction(card.action)}
        accessibilityRole="button"
        accessibilityLabel={`${card.title}: ${card.bento.primary}`}
        style={({ pressed }) => [pressed && S.pressedSubtle]}
      >
        <View style={S.bentoTileTop}>
          <View style={S.bentoTileTopLeft}>
            <Ionicons name={card.icon} size={17} color={accent} />
            <Text
              numberOfLines={1}
              style={[
                S.bentoTileTitle,
                S.bentoTileTitleFeatured,
                { color: accent },
              ]}
            >
              {card.title}
            </Text>
          </View>
          <View style={S.bentoTileTopRight}>
            {card.badge ? (
              <View
                style={[
                  S.overviewPulseBadge,
                  card.badge.tone === "positive" &&
                    S.overviewPulseBadgePositive,
                  card.badge.tone === "warning" && S.overviewPulseBadgeWarning,
                  card.badge.tone === "danger" && S.overviewPulseBadgeDanger,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    S.overviewPulseBadgeText,
                    card.badge.tone === "positive" &&
                      S.overviewPulseBadgeTextPositive,
                    card.badge.tone === "warning" &&
                      S.overviewPulseBadgeTextWarning,
                    card.badge.tone === "danger" &&
                      S.overviewPulseBadgeTextDanger,
                  ]}
                >
                  {card.badge.text}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={C.muted} />
          </View>
        </View>

        <View style={S.bentoSavingsHeadStats}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={S.bentoPrimaryFeatured}
          >
            {card.headline || card.bento.primary}
          </Text>
          {card.headlineSub ? (
            <Text style={S.bentoSavingsSub}>{card.headlineSub}</Text>
          ) : null}
        </View>

        {card.bars && card.bars.length > 0 ? (
          <View style={S.bentoSavingsGoalList}>
            {card.bars.slice(0, 3).map((bar) => (
              <View key={bar.key} style={S.statsCatRow}>
                <View style={S.statsCatTop}>
                  <View style={S.statsCatLeft}>
                    <View
                      style={[S.personDot, { backgroundColor: bar.color }]}
                    />
                    <Text numberOfLines={1} style={S.statsRowName}>
                      {bar.label}
                    </Text>
                  </View>
                  <View style={S.overviewSheetBarRight}>
                    <Text numberOfLines={1} style={S.statsRowValue}>
                      {bar.valueText}
                    </Text>
                    {bar.statusBadge ? (
                      <View
                        style={[
                          S.overviewSheetMiniStatus,
                          bar.statusBadge.tone === "positive" &&
                            S.overviewPulseBadgePositive,
                          bar.statusBadge.tone === "warning" &&
                            S.overviewPulseBadgeWarning,
                          bar.statusBadge.tone === "danger" &&
                            S.overviewPulseBadgeDanger,
                        ]}
                      >
                        <Text
                          numberOfLines={1}
                          style={[
                            S.overviewSheetMiniStatusText,
                            bar.statusBadge.tone === "positive" &&
                              S.overviewPulseBadgeTextPositive,
                            bar.statusBadge.tone === "warning" &&
                              S.overviewPulseBadgeTextWarning,
                            bar.statusBadge.tone === "danger" &&
                              S.overviewPulseBadgeTextDanger,
                          ]}
                        >
                          {bar.statusBadge.text}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={S.statsMiniTrack}>
                  <View
                    style={[
                      S.statsMiniFill,
                      {
                        width: `${Math.min(100, Math.max(2, bar.pct))}%`,
                        backgroundColor: bar.color,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : card.callout ? (
          <Text style={S.bentoSavingsSub}>{card.callout.text}</Text>
        ) : null}
      </Pressable>

      {showCalculator && activeSuggestion ? (
        <View style={S.bentoCalcBox}>
          <View style={S.bentoCalcHead}>
            <View style={S.bentoCalcHeadLeft}>
              <Ionicons name="calculator-outline" size={16} color={C.green} />
              <Text numberOfLines={1} style={S.bentoCalcTitle}>
                {activeEntry && eligibleGoals.length === 1
                  ? `${tr("Regneeksempler", "Examples")} · ${translateCategory(activeEntry.goal.name, locale)}`
                  : tr(
                      "Regneeksempler fra budsjettet",
                      "Examples from your budget",
                    )}
              </Text>
            </View>
          </View>

          <Text style={S.bentoCalcSub}>
            {tr(
              `Registrert til overs: ${kr(monthlySurplus)}/mnd.`,
              `Recorded surplus: ${kr(monthlySurplus)}/mo.`,
            )}
          </Text>

          {eligibleGoals.length > 1 ? (
            <View style={S.bentoCalcGoalTabs}>
              {eligibleGoals.map((entry) => {
                const isSelected = activeEntry?.goal.id === entry.goal.id;
                return (
                  <Pressable
                    key={entry.goal.id}
                    onPress={() => {
                      setSelectedGoalId(entry.goal.id);
                      setSelectedIdx(null);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={({ pressed }) => [
                      S.bentoCalcGoalTab,
                      isSelected && S.bentoCalcGoalTabActive,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        S.bentoCalcGoalTabText,
                        isSelected && S.bentoCalcGoalTabTextActive,
                      ]}
                    >
                      {translateCategory(entry.goal.name, locale)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={S.bentoCalcChips}>
            {suggestions.map((opt, idx) => {
              const active = idx === activeSuggestionIdx;
              return (
                <Pressable
                  key={opt.monthly}
                  onPress={() => setSelectedIdx(idx)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    S.bentoCalcChip,
                    active && S.bentoCalcChipActive,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      S.bentoCalcChipAmt,
                      active && S.bentoCalcChipAmtActive,
                    ]}
                  >
                    {kr(opt.monthly)}/{tr("mnd", "mo")}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[
                      S.bentoCalcChipPct,
                      active && S.bentoCalcChipPctActive,
                    ]}
                  >
                    {fmtPct(opt.shareOfSurplusPct, locale)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={S.bentoCalcSummary}>
            {activeSuggestion.monthsToGoal !== null
              ? tr(
                  `Med ${kr(activeSuggestion.monthly)}/mnd utgjør innbetalingene målbeløpet på ca. ${durationText(activeSuggestion.monthsToGoal, locale)} (uten renter/avkastning).`,
                  `At ${kr(activeSuggestion.monthly)}/mo, contributions reach the target in about ${durationText(activeSuggestion.monthsToGoal, locale)} (excluding interest/returns).`,
                )
              : tr(
                  `Tilsvarer ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} av registrert overskudd per måned.`,
                  `Equals ${fmtPct(activeSuggestion.shareOfSurplusPct, locale)} of your recorded monthly surplus.`,
                )}
          </Text>

          {activeEntry && onSetGoalMonthly ? (
            <Pressable
              onPress={() =>
                onSetGoalMonthly(activeEntry.goal.id, activeSuggestion.monthly)
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                S.primarySmall,
                { marginTop: 10 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {isBusiness
                  ? tr(
                      `Sett fast avsetning til ${kr(activeSuggestion.monthly)}/mnd`,
                      `Set monthly transfer to ${kr(activeSuggestion.monthly)}/mo`,
                    )
                  : tr(
                      `Sett fast sparing til ${kr(activeSuggestion.monthly)}/mnd`,
                      `Set monthly saving to ${kr(activeSuggestion.monthly)}/mo`,
                    )}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={onAddGoal}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.primarySmall,
                { marginTop: 10 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {tr("Opprett sparemål", "Create savings goal")}
              </Text>
            </Pressable>
          )}

          <Text style={S.bentoCalcFootnote}>
            {activeEntry?.goal.category === "Fond"
              ? tr(
                  "Kun regneeksempel basert på dine tall. Fondsverdier svinger — avkastning, risiko og gebyrer er ikke medregnet.",
                  "Calculation example based on your figures only. Fund values fluctuate — returns, risk, and fees are not included.",
                )
              : tr(
                  "Regneeksempel basert kun på tallene du har lagt inn. Du velger beløp selv.",
                  "Calculation example based solely on the figures you entered. You choose the amount yourself.",
                )}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function OverviewBentoGrid({
  cards,
  data,
  budget,
  personFilter,
  isBusiness,
  onAction,
  onSetGoalMonthly,
  onAddGoal,
}: {
  cards: OverviewSheetCardModel[];
  data: AppData;
  budget: BudgetSummary;
  personFilter: PersonFilter;
  isBusiness: boolean;
  onAction: (action: OverviewCardAction) => void;
  onSetGoalMonthly?: (id: string, monthly: number) => void;
  onAddGoal: () => void;
}) {
  if (cards.length === 0) return null;

  // Group cards cleanly:
  // - money-leaks ("Hvor går pengene?") and goals-on-track ("Sparing og mål") always span full width
  // - First card spans full width (featured) if it isn't already a dedicated full-width card
  // - Remaining cards pair into spacious 2-up square Bento rows (or full-width if odd)
  const blocks: (
    | { kind: "money"; card: OverviewSheetCardModel }
    | { kind: "savings"; card: OverviewSheetCardModel }
    | { kind: "featured"; card: OverviewSheetCardModel }
    | { kind: "wide"; card: OverviewSheetCardModel }
    | { kind: "pair"; left: OverviewSheetCardModel; right: OverviewSheetCardModel }
  )[] = [];

  let pendingSquares: OverviewSheetCardModel[] = [];
  const flushSquares = () => {
    for (let i = 0; i < pendingSquares.length; i += 2) {
      if (i + 1 < pendingSquares.length) {
        blocks.push({
          kind: "pair",
          left: pendingSquares[i],
          right: pendingSquares[i + 1],
        });
      } else {
        blocks.push({ kind: "wide", card: pendingSquares[i] });
      }
    }
    pendingSquares = [];
  };

  cards.forEach((card, index) => {
    if (card.id === "money-leaks") {
      flushSquares();
      blocks.push({ kind: "money", card });
    } else if (card.id === "goals-on-track") {
      flushSquares();
      blocks.push({ kind: "savings", card });
    } else if (index === 0) {
      blocks.push({ kind: "featured", card });
    } else {
      pendingSquares.push(card);
    }
  });
  flushSquares();

  return (
    <View style={S.bentoGrid}>
      {blocks.map((block) => {
        if (block.kind === "money") {
          return (
            <OverviewMoneyBreakdownCard
              key={block.card.id}
              card={block.card}
              onAction={onAction}
            />
          );
        }
        if (block.kind === "savings") {
          return (
            <OverviewSavingsBentoCard
              key={block.card.id}
              card={block.card}
              data={data}
              budget={budget}
              personFilter={personFilter}
              isBusiness={isBusiness}
              onAction={onAction}
              onSetGoalMonthly={onSetGoalMonthly}
              onAddGoal={onAddGoal}
            />
          );
        }
        if (block.kind === "featured") {
          return (
            <OverviewBentoTile
              key={block.card.id}
              card={block.card}
              variant="featured"
              onAction={onAction}
            />
          );
        }
        if (block.kind === "wide") {
          return (
            <OverviewBentoTile
              key={block.card.id}
              card={block.card}
              variant="wide"
              onAction={onAction}
            />
          );
        }
        return (
          <View key={`${block.left.id}-${block.right.id}`} style={S.bentoRow}>
            <OverviewBentoTile
              card={block.left}
              variant="square"
              onAction={onAction}
            />
            <OverviewBentoTile
              card={block.right}
              variant="square"
              onAction={onAction}
            />
          </View>
        );
      })}
    </View>
  );
}

function OverviewBentoTile({
  card,
  variant,
  onAction,
}: {
  card: OverviewSheetCardModel;
  variant: "featured" | "square" | "wide";
  onAction: (action: OverviewCardAction) => void;
}) {
  const { tr } = useI18n();
  const { bento } = card;
  const accent = BENTO_ACCENT[card.id] ?? C.green;
  const hasAlertDot =
    card.badge?.tone === "warning" || card.badge?.tone === "danger";
  const alertDotColor = card.badge?.tone === "danger" ? C.red : C.amber;

  const primaryColor =
    bento.primaryTone === "danger"
      ? C.red
      : variant === "square"
        ? accent
        : C.ink;

  const metaToneStyle =
    bento.metaTone === "positive"
      ? S.overviewPulseBadgeTextPositive
      : bento.metaTone === "warning"
        ? S.overviewPulseBadgeTextWarning
        : bento.metaTone === "danger"
          ? S.overviewPulseBadgeTextDanger
          : undefined;

  if (variant === "featured") {
    const hasStacked = Boolean(card.stackedBar && card.stackedBar.length > 0);
    const hasBars = Boolean(card.bars && card.bars.length > 0);
    const hasFacts = Boolean(card.facts && card.facts.length > 0);

    let ringSegments: { value: number; color: string }[] | null = null;
    let ringCenter = "";
    let ringSub: string | undefined;

    if (hasStacked) {
      ringSegments = card.stackedBar!.map((s) => ({
        value: s.flex,
        color: s.color,
      }));
      const lastSeg = card.stackedBar![card.stackedBar!.length - 1];
      ringCenter = lastSeg.valueText;
      ringSub =
        card.id === "business-result"
          ? tr("fri", "free")
          : card.id === "loan-breakdown"
            ? tr("avdrag", "equity")
            : tr("overs", "left");
    } else if (hasBars) {
      ringSegments = card.bars!.slice(0, 3).map((b) => ({
        value: Math.max(4, b.pct),
        color: b.color,
      }));
      ringCenter = `${card.bars![0].pct} %`;
      ringSub = card.bars![0].label.slice(0, 9);
    } else if (bento.progressPct !== undefined && bento.progressPct > 0) {
      ringSegments = [
        { value: bento.progressPct, color: bento.progressColor ?? accent },
      ];
      ringCenter = `${Math.round(bento.progressPct)} %`;
    }

    const noteText =
      card.headlineSub ||
      (card.callout ? card.callout.text : undefined) ||
      bento.meta;

    return (
      <Pressable
        onPress={() => onAction(card.action)}
        accessibilityRole="button"
        accessibilityLabel={`${card.title}: ${bento.primary}`}
        style={({ pressed }) => [
          S.bentoTile,
          S.bentoTileFeatured,
          pressed && S.pressedSoft,
        ]}
      >
        <View style={S.bentoTileTop}>
          <View style={S.bentoTileTopLeft}>
            <Ionicons name={card.icon} size={17} color={accent} />
            <Text
              numberOfLines={1}
              style={[
                S.bentoTileTitle,
                S.bentoTileTitleFeatured,
                { color: accent },
              ]}
            >
              {card.title}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={17} color={C.muted} />
        </View>

        <View style={S.bentoFeaturedBody}>
          <View style={S.bentoFeaturedLeft}>
            <View style={S.bentoPrimaryRow}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.68}
                style={[
                  S.bentoPrimaryFeatured,
                  bento.primaryTone === "danger" && { color: C.red },
                ]}
              >
                {bento.primary}
              </Text>
              {bento.primaryUnit ? (
                <Text style={S.bentoPrimaryUnit}>{bento.primaryUnit}</Text>
              ) : null}
            </View>

            {hasStacked ? (
              <View style={S.bentoFeaturedLegend}>
                {card.stackedBar!.map((seg) => (
                  <View key={seg.key} style={S.bentoFeaturedLegendRow}>
                    <View
                      style={[
                        S.bentoLegendDot,
                        { backgroundColor: seg.color },
                      ]}
                    />
                    <Text numberOfLines={1} style={S.bentoFeaturedLegendText}>
                      {seg.label}:{" "}
                      <Text style={S.bentoFeaturedLegendVal}>
                        {seg.valueText}
                      </Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : hasBars ? (
              <View style={S.bentoFeaturedLegend}>
                {card.bars!.slice(0, 3).map((bar) => (
                  <View key={bar.key} style={S.bentoFeaturedLegendRow}>
                    <View
                      style={[
                        S.bentoLegendDot,
                        { backgroundColor: bar.color },
                      ]}
                    />
                    <Text numberOfLines={1} style={S.bentoFeaturedLegendText}>
                      {bar.label}:{" "}
                      <Text style={S.bentoFeaturedLegendVal}>
                        {bar.valueText}
                      </Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : hasFacts ? (
              <View style={S.bentoFeaturedLegend}>
                {card.facts!.slice(0, 3).map((fact) => (
                  <View key={fact.key} style={S.bentoFeaturedLegendRow}>
                    <View
                      style={[
                        S.bentoLegendDot,
                        { backgroundColor: fact.dotColor ?? accent },
                      ]}
                    />
                    <Text numberOfLines={1} style={S.bentoFeaturedLegendText}>
                      {fact.label}:{" "}
                      <Text style={S.bentoFeaturedLegendVal}>{fact.value}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          {ringSegments ? (
            <BentoRingChart
              segments={ringSegments}
              centerValue={ringCenter}
              centerSub={ringSub}
            />
          ) : null}
        </View>

        {noteText ? (
          <Text numberOfLines={2} style={S.bentoFeaturedNote}>
            {noteText}
          </Text>
        ) : null}
      </Pressable>
    );
  }

  if (variant === "wide") {
    const hasBars = Boolean(card.bars && card.bars.length > 0);
    const hasStacked = Boolean(card.stackedBar && card.stackedBar.length > 0);
    const hasFacts = Boolean(card.facts && card.facts.length > 0);

    return (
      <Pressable
        onPress={() => onAction(card.action)}
        accessibilityRole="button"
        accessibilityLabel={`${card.title}: ${bento.primary}`}
        style={({ pressed }) => [
          S.bentoTile,
          S.bentoTileWide,
          pressed && S.pressedSoft,
        ]}
      >
        <View style={S.bentoTileTop}>
          <View style={S.bentoTileTopLeft}>
            <Ionicons name={card.icon} size={16} color={accent} />
            <Text
              numberOfLines={1}
              style={[S.bentoTileTitle, { color: accent }]}
            >
              {card.title}
            </Text>
          </View>
          <View style={S.bentoTileTopRight}>
            {card.badge ? (
              <View
                style={[
                  S.overviewPulseBadge,
                  card.badge.tone === "positive" && S.overviewPulseBadgePositive,
                  card.badge.tone === "warning" && S.overviewPulseBadgeWarning,
                  card.badge.tone === "danger" && S.overviewPulseBadgeDanger,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    S.overviewPulseBadgeText,
                    card.badge.tone === "positive" &&
                      S.overviewPulseBadgeTextPositive,
                    card.badge.tone === "warning" &&
                      S.overviewPulseBadgeTextWarning,
                    card.badge.tone === "danger" &&
                      S.overviewPulseBadgeTextDanger,
                  ]}
                >
                  {card.badge.text}
                </Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color={C.muted} />
          </View>
        </View>

        <View style={S.bentoWideBody}>
          {hasBars ? (
            <>
              <View style={S.bentoWideBar}>
                {card.bars!.slice(0, 4).map((bar) => (
                  <View
                    key={bar.key}
                    style={[
                      S.bentoChunkySeg,
                      {
                        flex: Math.max(4, bar.pct),
                        backgroundColor: bar.color,
                      },
                    ]}
                  />
                ))}
              </View>
              <View style={S.bentoWideChips}>
                {card.bars!.slice(0, 3).map((bar) => (
                  <View key={bar.key} style={S.bentoWideChip}>
                    <View
                      style={[
                        S.bentoLegendDot,
                        { backgroundColor: bar.color },
                      ]}
                    />
                    <Text numberOfLines={1} style={S.bentoWideChipText}>
                      {bar.label}{" "}
                      <Text style={S.bentoWideChipVal}>{bar.valueText}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : hasStacked ? (
            <>
              <View style={S.bentoPrimaryRow}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[
                    S.bentoPrimaryWide,
                    bento.primaryTone === "danger" && { color: C.red },
                  ]}
                >
                  {bento.primary}
                </Text>
                {bento.primaryUnit ? (
                  <Text style={S.bentoPrimaryUnit}>{bento.primaryUnit}</Text>
                ) : null}
              </View>
              <View style={S.bentoWideBar}>
                {card.stackedBar!.map((seg) =>
                  seg.flex > 0 ? (
                    <View
                      key={seg.key}
                      style={[
                        S.bentoChunkySeg,
                        { flex: seg.flex, backgroundColor: seg.color },
                      ]}
                    />
                  ) : null,
                )}
              </View>
              <View style={S.bentoWideChips}>
                {card.stackedBar!.map((seg) => (
                  <View key={seg.key} style={S.bentoWideChip}>
                    <View
                      style={[
                        S.bentoLegendDot,
                        { backgroundColor: seg.color },
                      ]}
                    />
                    <Text numberOfLines={1} style={S.bentoWideChipText}>
                      {seg.label}{" "}
                      <Text style={S.bentoWideChipVal}>{seg.valueText}</Text>
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : (
            <>
              <View style={S.bentoPrimaryRow}>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[
                    S.bentoPrimaryWide,
                    bento.primaryTone === "danger" && { color: C.red },
                  ]}
                >
                  {bento.primary}
                </Text>
                {bento.primaryUnit ? (
                  <Text style={S.bentoPrimaryUnit}>{bento.primaryUnit}</Text>
                ) : null}
              </View>
              {hasFacts ? (
                <View style={S.bentoWideChips}>
                  {card.facts!.slice(0, 3).map((fact) => (
                    <View key={fact.key} style={S.bentoWideChip}>
                      {fact.dotColor ? (
                        <View
                          style={[
                            S.bentoLegendDot,
                            { backgroundColor: fact.dotColor },
                          ]}
                        />
                      ) : null}
                      <Text numberOfLines={1} style={S.bentoWideChipText}>
                        {fact.label}{" "}
                        <Text style={S.bentoWideChipVal}>{fact.value}</Text>
                      </Text>
                    </View>
                  ))}
                </View>
              ) : bento.meta ? (
                <Text numberOfLines={1} style={[S.bentoSquareMeta, metaToneStyle]}>
                  {bento.meta}
                </Text>
              ) : null}
            </>
          )}
        </View>
      </Pressable>
    );
  }

  // Spacious square Bento tile (2 side-by-side)
  const isIndividualBands = card.id === "break-even-runway";
  const hasBars = Boolean(card.bars && card.bars.length > 0);
  const hasStacked = Boolean(card.stackedBar && card.stackedBar.length > 0);

  return (
    <Pressable
      onPress={() => onAction(card.action)}
      accessibilityRole="button"
      accessibilityLabel={`${card.title}: ${bento.primary}`}
      style={({ pressed }) => [
        S.bentoTile,
        S.bentoTileSquare,
        pressed && S.pressedSoft,
      ]}
    >
      <View style={S.bentoTileTop}>
        <Text
          numberOfLines={1}
          style={[S.bentoTileTitle, { color: accent }]}
        >
          {card.title}
        </Text>
        <View style={S.bentoTileTopRight}>
          {hasAlertDot ? (
            <View
              style={[S.bentoStatusDot, { backgroundColor: alertDotColor }]}
            />
          ) : null}
          <Ionicons name="chevron-forward" size={15} color={C.muted} />
        </View>
      </View>

      <View style={S.bentoSquareVisual}>
        {hasBars && isIndividualBands ? (
          <>
            {card.bars!.slice(0, 2).map((bar) => (
              <View key={bar.key} style={S.bentoBandTrack}>
                <View
                  style={[
                    S.bentoBandFill,
                    {
                      width: `${Math.min(100, Math.max(14, bar.pct))}%`,
                      backgroundColor: bar.color,
                    },
                  ]}
                >
                  <View style={S.bentoBandPip} />
                </View>
              </View>
            ))}
          </>
        ) : hasBars ? (
          <View style={S.bentoChunkyBar}>
            {card.bars!.slice(0, 3).map((bar) => (
              <View
                key={bar.key}
                style={[
                  S.bentoChunkySeg,
                  {
                    flex: Math.max(6, bar.pct),
                    backgroundColor: bar.color,
                  },
                ]}
              />
            ))}
          </View>
        ) : hasStacked ? (
          <View style={S.bentoChunkyBar}>
            {card.stackedBar!.map((seg) =>
              seg.flex > 0 ? (
                <View
                  key={seg.key}
                  style={[
                    S.bentoChunkySeg,
                    { flex: seg.flex, backgroundColor: seg.color },
                  ]}
                />
              ) : null,
            )}
          </View>
        ) : bento.progressPct !== undefined && bento.progressPct > 0 ? (
          <View style={S.bentoBandTrack}>
            <View
              style={[
                S.bentoBandFill,
                {
                  width: `${Math.min(100, Math.max(14, bento.progressPct))}%`,
                  backgroundColor: bento.progressColor ?? accent,
                },
              ]}
            >
              <View style={S.bentoBandPip} />
            </View>
          </View>
        ) : null}

        {bento.meta ? (
          <Text numberOfLines={1} style={[S.bentoSquareMeta, metaToneStyle]}>
            {bento.meta}
          </Text>
        ) : null}
      </View>

      <View style={S.bentoPrimaryRow}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          style={[S.bentoPrimarySquare, { color: primaryColor }]}
        >
          {bento.primary}
        </Text>
        {bento.primaryUnit ? (
          <Text style={S.bentoPrimaryUnit}>{bento.primaryUnit}</Text>
        ) : null}
      </View>
    </Pressable>
  );
}

function OverviewCustomizeModal({
  visible,
  onClose,
  budgetType,
  selectedIds,
  isCustomized,
  onToggle,
  onMove,
  onReset,
}: {
  visible: boolean;
  onClose: () => void;
  budgetType: BudgetType;
  selectedIds: OverviewCardId[];
  isCustomized: boolean;
  onToggle: (id: OverviewCardId) => void;
  onMove: (id: OverviewCardId, direction: -1 | 1) => void;
  onReset: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { tr, locale } = useI18n();
  const isEn = locale === "en";
  const catalog = OVERVIEW_CARD_CATALOG[budgetType];
  const byId = new Map(catalog.map((c) => [c.id, c]));

  const activeEntries = selectedIds
    .map((id) => byId.get(id))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const inactiveEntries = catalog.filter(
    (entry) => !selectedIds.includes(entry.id),
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={S.sortModalRoot}>
        <Pressable style={S.sortBackdrop} onPress={onClose} />
        <View
          style={[
            S.overviewCustomizeSheet,
            { paddingBottom: Math.max(22, insets.bottom + 12) },
          ]}
        >
          <SheetHandle />
          <View style={S.sortSheetHead}>
            <Text style={S.sortSheetTitle}>
              {tr("Tilpass oversikten", "Customize overview")}
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={tr("Lukk", "Close")}
              style={({ pressed }) => [S.closeCircle, pressed && S.pressedSoft]}
            >
              <Ionicons name="close" size={21} color={C.ink} />
            </Pressable>
          </View>
          <Text style={S.overviewCustomizeSub}>
            {tr(
              "Velg hvilke fliser du vil se på forsiden, og endre rekkefølgen. Den første flisen vises som hovedflis.",
              "Choose which tiles to show on the home screen and reorder them. The first tile is shown as the main tile.",
            )}
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={S.overviewCustomizeGroupLabel}>
              {tr(
                `AKTIVE FLISER (${activeEntries.length})`,
                `ACTIVE TILES (${activeEntries.length})`,
              )}
            </Text>
            {activeEntries.map((entry, idx) => {
              const title = isEn ? entry.titleEn : entry.titleNb;
              const desc = isEn ? entry.descEn : entry.descNb;
              const canDisable = activeEntries.length > 1;
              return (
                <View
                  key={entry.id}
                  style={[S.overviewCustomizeRow, S.overviewCustomizeRowActive]}
                >
                  <View style={S.overviewSheetIcon}>
                    <Ionicons name={entry.icon} size={17} color={C.green} />
                  </View>
                  <View style={S.overviewCustomizeRowBody}>
                    <Text style={S.overviewCustomizeRowTitle}>{title}</Text>
                    <Text style={S.overviewCustomizeRowDesc}>{desc}</Text>
                  </View>
                  <View style={S.overviewCustomizeOrderBtns}>
                    <Pressable
                      onPress={() => onMove(entry.id, -1)}
                      disabled={idx === 0}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={tr("Flytt opp", "Move up")}
                      style={({ pressed }) => [
                        S.overviewCustomizeIconBtn,
                        idx === 0 && S.overviewCustomizeIconBtnDisabled,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons name="chevron-up" size={16} color={C.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => onMove(entry.id, 1)}
                      disabled={idx === activeEntries.length - 1}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={tr("Flytt ned", "Move down")}
                      style={({ pressed }) => [
                        S.overviewCustomizeIconBtn,
                        idx === activeEntries.length - 1 &&
                          S.overviewCustomizeIconBtnDisabled,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons name="chevron-down" size={16} color={C.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => onToggle(entry.id)}
                      disabled={!canDisable}
                      hitSlop={4}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: true, disabled: !canDisable }}
                      accessibilityLabel={title}
                      style={({ pressed }) => [
                        S.overviewCustomizeToggle,
                        S.overviewCustomizeToggleOn,
                        !canDisable && S.overviewCustomizeIconBtnDisabled,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color={C.white} />
                    </Pressable>
                  </View>
                </View>
              );
            })}

            {inactiveEntries.length > 0 ? (
              <>
                <Text style={S.overviewCustomizeGroupLabel}>
                  {tr("FLERE FLISER DU KAN LEGGE TIL", "MORE TILES TO ADD")}
                </Text>
                {inactiveEntries.map((entry) => {
                  const title = isEn ? entry.titleEn : entry.titleNb;
                  const desc = isEn ? entry.descEn : entry.descNb;
                  return (
                    <Pressable
                      key={entry.id}
                      onPress={() => onToggle(entry.id)}
                      accessibilityRole="switch"
                      accessibilityState={{ checked: false }}
                      accessibilityLabel={title}
                      style={({ pressed }) => [
                        S.overviewCustomizeRow,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <View style={S.overviewSheetIcon}>
                        <Ionicons name={entry.icon} size={17} color={C.sub} />
                      </View>
                      <View style={S.overviewCustomizeRowBody}>
                        <Text style={S.overviewCustomizeRowTitle}>{title}</Text>
                        <Text style={S.overviewCustomizeRowDesc}>{desc}</Text>
                      </View>
                      <View style={S.overviewCustomizeToggle}>
                        <Ionicons name="add" size={16} color={C.green} />
                      </View>
                    </Pressable>
                  );
                })}
              </>
            ) : null}
          </ScrollView>

          <View style={S.overviewCustomizeFooter}>
            {isCustomized ? (
              <Pressable
                onPress={onReset}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.overviewCustomizeReset,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Ionicons name="refresh-outline" size={15} color={C.green} />
                <Text style={S.overviewCustomizeResetText}>
                  {tr("Tilbakestill", "Reset")}
                </Text>
              </Pressable>
            ) : (
              <View />
            )}
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.overviewCustomizeDone,
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.overviewCustomizeDoneText}>
                {tr("Ferdig", "Done")}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function OverviewHero({
  budget,
  isBusiness,
  openBudget,
  openBudgetSection,
  openQuickAdd,
  go,
  annual,
}: {
  budget: BudgetSummary;
  isBusiness: boolean;
  openBudget: () => void;
  openBudgetSection: (section: "income" | "expense" | "saving") => void;
  openQuickAdd: () => void;
  go: (t: Tab) => void;
  annual: boolean;
}) {
  const { tr, locale } = useI18n();
  const totals = annual ? budget.annual : budget;
  const operatingResult = totals.income - totals.expense;
  const operatingMarginPct =
    totals.income > 0 ? Math.round((operatingResult / totals.income) * 100) : null;

  return (
    <View style={[S.hero, totals.left < 0 && S.heroNegative]}>
      <View style={S.heroTop}>
        <View style={S.heroTopLeft}>
          <Text style={S.heroLabel}>
            {totals.left < 0
              ? isBusiness
                ? tr("Underskudd", "Deficit")
                : tr("Minus", "Deficit")
              : isBusiness
                ? tr("Fritt overskudd", "Net surplus")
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
          {isBusiness && (totals.income > 0 || totals.expense > 0) ? (
            <Text
              numberOfLines={1}
              style={{
                fontSize: 12,
                fontWeight: "600",
                color: C.heroMuted,
                marginTop: 2,
              }}
            >
              {operatingMarginPct !== null
                ? locale === "en"
                  ? `Operating result ${kr(Math.round(operatingResult))} · ${operatingMarginPct}% margin`
                  : `Driftsresultat ${kr(Math.round(operatingResult))} · ${operatingMarginPct} % margin`
                : tr(
                    `Driftsresultat ${kr(Math.round(operatingResult))}`,
                    `Operating result ${kr(Math.round(operatingResult))}`,
                  )}
            </Text>
          ) : null}
        </View>
        <View style={S.heroTopActions}>
          <Pressable
            onPress={openBudget}
            hitSlop={{ top: 6, bottom: 4, left: 8, right: 6 }}
            accessibilityRole="button"
            accessibilityLabel={
              isBusiness
                ? tr("Åpne resultat", "Open result")
                : tr("Åpne budsjett", "Open budget")
            }
            style={({ pressed }) => [S.heroLink, pressed && S.heroLinkPressed]}
          >
            <Text style={S.heroLinkText} numberOfLines={1}>
              {isBusiness
                ? tr("Åpne resultat", "Open result")
                : tr("Åpne budsjett", "Open budget")}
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
          label={isBusiness ? tr("Omsetning", "Revenue") : tr("Inntekter", "Income")}
          value={kr(Math.round(totals.income))}
          onPress={() =>
            isBusiness ? go("Inntekter") : openBudgetSection("income")
          }
        />
        <Stat
          label={isBusiness ? tr("Kostnader", "Costs") : tr("Utgifter", "Expenses")}
          value={kr(Math.round(totals.expense))}
          onPress={() => openBudgetSection("expense")}
        />
        <Stat
          label={
            isBusiness ? tr("Avsetninger", "Reserves") : tr("Sparing", "Savings")
          }
          value={kr(Math.round(totals.saving))}
          onPress={() =>
            isBusiness ? go("Likviditet") : openBudgetSection("saving")
          }
        />
      </View>
    </View>
  );
}
