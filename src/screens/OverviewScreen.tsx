import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type {
  AppData,
  BudgetSummary,
  BudgetType,
  FormKind,
  Insight,
  OverviewCardId,
  PersonFilter,
  Tab,
} from "../domain/types";
import { resolveBudgetType } from "../domain/catalogs";
import { kr } from "../domain/formatters";
import {
  buildOverviewDashboard,
  DEFAULT_OVERVIEW_CARDS,
  OVERVIEW_CARD_CATALOG,
  type OverviewCardAction,
  type OverviewSheetCardModel,
} from "../domain/overviewCardsEngine";
import { useI18n } from "../i18n";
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
      <View style={S.overviewSectionHead}>
        <Text style={S.sectionTitle}>{dashboard.sectionTitle}</Text>
        <Pressable
          onPress={() => setCustomizeOpen(true)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={tr("Tilpass ark på forsiden", "Customize overview sheets")}
          style={({ pressed }) => [
            S.overviewCustomizeBtn,
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name="options-outline" size={14} color={C.green} />
          <Text style={S.overviewCustomizeBtnText}>
            {tr("Tilpass", "Customize")}
          </Text>
        </Pressable>
      </View>
      <View style={S.overviewSheetList}>
        {dashboard.cards.map((card) => (
          <OverviewSheetCard
            key={card.id}
            card={card}
            onAction={handleDashboardAction}
          />
        ))}
      </View>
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

function OverviewSheetCard({
  card,
  onAction,
}: {
  card: OverviewSheetCardModel;
  onAction: (action: OverviewCardAction) => void;
}) {
  return (
    <Pressable
      onPress={() => onAction(card.action)}
      accessibilityRole="button"
      accessibilityLabel={`${card.title}${card.headline ? `: ${card.headline}` : ""}`}
      style={({ pressed }) => [S.overviewSheetCard, pressed && S.pressedSoft]}
    >
      <View style={S.overviewSheetHead}>
        <View style={S.overviewSheetHeadLeft}>
          <View style={S.overviewSheetIcon}>
            <Ionicons name={card.icon} size={18} color={C.green} />
          </View>
          <View style={S.overviewSheetTitleWrap}>
            <Text numberOfLines={1} style={S.overviewSheetKicker}>
              {card.kicker}
            </Text>
            <Text style={S.overviewSheetTitle}>{card.title}</Text>
          </View>
        </View>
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
                card.badge.tone === "danger" && S.overviewPulseBadgeTextDanger,
              ]}
            >
              {card.badge.text}
            </Text>
          </View>
        ) : null}
      </View>

      {card.headline ? (
        <View style={S.overviewSheetHeadlineWrap}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            style={[
              S.overviewSheetHeadline,
              card.headlineTone === "positive" &&
                S.overviewSheetHeadlinePositive,
              card.headlineTone === "danger" && S.overviewSheetHeadlineDanger,
            ]}
          >
            {card.headline}
          </Text>
          {card.headlineSub ? (
            <Text style={S.overviewSheetHeadlineSub}>{card.headlineSub}</Text>
          ) : null}
        </View>
      ) : null}

      {card.stackedBar && card.stackedBar.length > 0 ? (
        <>
          <View style={S.overviewPulseBar}>
            {card.stackedBar.map((seg) =>
              seg.flex > 0 ? (
                <View
                  key={seg.key}
                  style={[
                    S.overviewPulseBarSeg,
                    { flex: seg.flex, backgroundColor: seg.color },
                  ]}
                />
              ) : null,
            )}
          </View>
          <View style={S.overviewPulseStats}>
            {card.stackedBar.map((seg) => (
              <View key={seg.key} style={S.overviewPulseStatCol}>
                <View style={S.overviewPulseStatLabelRow}>
                  <View
                    style={[
                      S.overviewPulseDot,
                      { backgroundColor: seg.color },
                    ]}
                  />
                  <Text numberOfLines={1} style={S.overviewPulseStatLabel}>
                    {seg.label}
                  </Text>
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.72}
                  style={S.overviewPulseStatValue}
                >
                  {seg.valueText}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {card.bars && card.bars.length > 0 ? (
        <View style={S.overviewSheetBars}>
          {card.bars.map((bar) => (
            <View key={bar.key} style={S.overviewSheetBarRow}>
              <View style={S.overviewSheetBarTop}>
                <View style={S.overviewSheetBarLeft}>
                  <View
                    style={[
                      S.overviewPulseDot,
                      { backgroundColor: bar.color },
                    ]}
                  />
                  <Text numberOfLines={1} style={S.overviewSheetBarLabel}>
                    {bar.label}
                  </Text>
                </View>
                <View style={S.overviewSheetBarRight}>
                  <Text numberOfLines={1} style={S.overviewSheetBarVal}>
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
              <View style={S.overviewSheetTrack}>
                <View
                  style={[
                    S.overviewSheetFill,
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
      ) : null}

      {card.facts && card.facts.length > 0 ? (
        <View style={S.overviewSheetFacts}>
          {card.facts.map((fact) => (
            <View key={fact.key} style={S.overviewSheetFactRow}>
              <View style={S.overviewSheetFactLeft}>
                {fact.dotColor ? (
                  <View
                    style={[
                      S.overviewPulseDot,
                      { backgroundColor: fact.dotColor },
                    ]}
                  />
                ) : null}
                <Text numberOfLines={1} style={S.overviewSheetFactLabel}>
                  {fact.label}
                </Text>
              </View>
              <Text
                numberOfLines={1}
                style={[
                  S.overviewSheetFactValue,
                  fact.tone === "positive" && S.overviewPulseBadgeTextPositive,
                  fact.tone === "warning" && S.overviewPulseBadgeTextWarning,
                  fact.tone === "danger" && S.overviewPulseBadgeTextDanger,
                ]}
              >
                {fact.value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {card.callout ? (
        <View
          style={[
            S.overviewSheetCallout,
            card.callout.tone === "positive" && S.overviewSheetCalloutPositive,
            card.callout.tone === "warning" && S.overviewSheetCalloutWarning,
            card.callout.tone === "danger" && S.overviewSheetCalloutDanger,
          ]}
        >
          <Ionicons
            name={card.callout.icon}
            size={15}
            color={
              card.callout.tone === "positive"
                ? C.green
                : card.callout.tone === "warning"
                  ? C.amber
                  : card.callout.tone === "danger"
                    ? C.red
                    : C.sub
            }
            style={{ marginTop: 1 }}
          />
          <Text
            style={[
              S.overviewSheetCalloutText,
              card.callout.tone === "positive" &&
                S.overviewSheetCalloutTextPositive,
              card.callout.tone === "warning" &&
                S.overviewSheetCalloutTextWarning,
              card.callout.tone === "danger" &&
                S.overviewSheetCalloutTextDanger,
            ]}
          >
            {card.callout.text}
          </Text>
        </View>
      ) : null}

      <View style={S.overviewSheetFooter}>
        <View style={S.overviewSheetFooterLink}>
          <Text style={S.overviewSheetFooterLinkText}>{card.actionLabel}</Text>
          <Ionicons name="chevron-forward" size={14} color={C.green} />
        </View>
        {card.secondaryAction ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onAction(card.secondaryAction!.action);
            }}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.overviewSheetFooterSecondary,
              pressed && S.pressedSoft,
            ]}
          >
            <Text style={S.overviewSheetFooterSecondaryText}>
              {card.secondaryAction.label}
            </Text>
          </Pressable>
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
              {tr("Tilpass ark", "Customize sheets")}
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
              "Velg hvilke ark du vil se på forsiden, og endre rekkefølgen. Minst ett ark må være aktivt.",
              "Choose which sheets to show on the home screen and reorder them. At least one sheet must stay active.",
            )}
          </Text>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={S.overviewCustomizeGroupLabel}>
              {tr(
                `AKTIVE ARK (${activeEntries.length})`,
                `ACTIVE SHEETS (${activeEntries.length})`,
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
                  {tr("FLERE ARK DU KAN LEGGE TIL", "MORE SHEETS TO ADD")}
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
