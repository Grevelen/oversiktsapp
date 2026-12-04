import { useEffect, useMemo, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { Ionicons } from "@expo/vector-icons";
import type { AppData, PersonFilter } from "../domain/types";
import {
  interpretLocalAgentCommand,
  simulateAgentOperations,
  type AgentChangeSet,
  type AgentOperation,
  type AgentTurnResult,
} from "../domain/agent";
import { kr, periodLabel, periodToMonthly } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import { SheetHandle } from "./Common";
import { GlassCloseButton } from "./LiquidGlass";

export function AgentCommandModal({
  visible,
  close,
  data,
  activeMonthKey,
  personFilter,
  onApplyOperations,
}: {
  visible: boolean;
  close: () => void;
  data: AppData;
  activeMonthKey: string;
  personFilter: PersonFilter;
  onApplyOperations: (operations: AgentOperation[], undoLabel: string) => void;
}) {
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const { tr, trCat, locale, isBusiness } = useI18n();
  const [input, setInput] = useState("");
  const [result, setResult] = useState<AgentTurnResult | null>(null);
  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!visible) {
      setInput("");
      setResult(null);
      setExcludedIds({});
    }
  }, [visible]);

  const starterPrompts = useMemo(() => {
    if (locale === "en") {
      return isBusiness
        ? [
            "Add Fiken 499/mo",
            "What if costs increase by 15 000?",
            "How much is left over?",
            "Show largest costs",
          ]
        : [
            "Electricity 1 850/mo and Netflix 199",
            "What if rent increases by 2 000?",
            "Save 3 000/mo to emergency fund",
            "How much is left over?",
          ];
    }
    return isBusiness
      ? [
          "Legg til Fiken 499 kr/mnd",
          "Hva hvis kostnader øker med 15 000 kr?",
          "Hvor mye har vi til overs?",
          "Vis største kostnader",
        ]
      : [
          "Strøm 1 850 kr/mnd og Netflix 199 kr",
          "Hva hvis husleie øker med 2 000 kr?",
          "Spar 3 000 kr/mnd til buffer",
          "Hvor mye har jeg til overs?",
        ];
  }, [isBusiness, locale]);

  const runCommand = (textOverride?: string) => {
    const query = (textOverride ?? input).trim();
    if (!query) return;
    if (textOverride !== undefined) {
      setInput(textOverride);
    }
    Keyboard.dismiss();
    const next = interpretLocalAgentCommand(query, {
      data,
      activeMonthKey,
      personFilter,
      locale,
    });
    setResult(next);
    setExcludedIds({});
  };

  const activeProposal: AgentChangeSet | null =
    result?.kind === "proposal" ? result.changeSet : null;

  const selectedOps = useMemo(() => {
    if (!activeProposal) return [];
    return activeProposal.operations.filter((op) => !excludedIds[op.id]);
  }, [activeProposal, excludedIds]);

  const liveImpact = useMemo(() => {
    if (!activeProposal) return null;
    if (selectedOps.length === activeProposal.operations.length) {
      return activeProposal.impact;
    }
    return simulateAgentOperations(data, selectedOps, activeMonthKey, personFilter);
  }, [activeProposal, selectedOps, data, activeMonthKey, personFilter]);

  const toggleOperation = (opId: string) => {
    setExcludedIds((prev) => ({ ...prev, [opId]: !prev[opId] }));
  };

  const promoteSimulationToProposal = (changeSet: AgentChangeSet) => {
    setResult({
      kind: "proposal",
      summary:
        changeSet.operations.length === 1
          ? tr("1 foreslått endring klar til godkjenning", "1 proposed change ready to apply")
          : tr(
              `${changeSet.operations.length} foreslåtte endringer klare til godkjenning`,
              `${changeSet.operations.length} proposed changes ready to apply`,
            ),
      changeSet,
    });
    setExcludedIds({});
  };

  const handleApply = () => {
    if (!selectedOps.length) return;
    const undoLabel =
      selectedOps.length === 1
        ? tr("Utførte 1 kommandoendring", "Applied 1 command change")
        : tr(
            `Utførte ${selectedOps.length} kommandoendringer`,
            `Applied ${selectedOps.length} command changes`,
          );
    onApplyOperations(selectedOps, undoLabel);
    close();
  };

  const formatScopeLabel = (scope: AgentOperation["kind"] extends string ? string : never) => {
    switch (scope) {
      case "income":
        return isBusiness ? tr("Inntekt", "Revenue") : tr("Inntekt", "Income");
      case "expense":
        return isBusiness ? tr("Kostnad", "Cost") : tr("Utgift", "Expense");
      case "insurance":
        return tr("Forsikring", "Insurance");
      case "subscription":
        return isBusiness ? tr("Avtale", "Agreement") : tr("Abonnement", "Subscription");
      case "goal":
        return isBusiness ? tr("Reserve", "Reserve") : tr("Sparing", "Savings");
      default:
        return scope;
    }
  };

  const formatPeopleLabel = (splits?: { personId: string; share: number }[]) => {
    if (!splits || splits.length === 0) return null;
    return splits
      .map((s) => {
        const p = data.people.find((person) => person.id === s.personId);
        return p ? `${p.name} ${Math.round(s.share)}%` : null;
      })
      .filter(Boolean)
      .join(" · ");
  };

  const renderOpMeta = (op: AgentOperation) => {
    if (op.kind === "add_item") {
      const monthly = Math.round(periodToMonthly(op.amount, op.period));
      const parts = [
        tr("Ny", "New"),
        formatScopeLabel(op.scope),
        op.scope === "insurance" && op.provider
          ? op.provider
          : trCat(op.category),
      ];
      const splitStr = formatPeopleLabel(op.splits);
      if (splitStr) parts.push(splitStr);
      return {
        title: op.name,
        subtitle: parts.join(" · "),
        amount:
          op.period === "once"
            ? `${kr(Math.round(op.amount))} (${periodLabel("once", locale)})`
            : `${kr(monthly)}/${tr("mnd", "mo")}`,
        tone:
          op.scope === "income"
            ? "positive"
            : op.scope === "goal"
              ? "saving"
              : "neutral",
      };
    }

    if (op.kind === "update_item") {
      const nextMonthly = Math.round(periodToMonthly(op.nextAmount, op.nextPeriod));
      const parts = [
        tr("Endre", "Update"),
        formatScopeLabel(op.scope),
        `${kr(Math.round(op.previousMonthly))} → ${kr(nextMonthly)}`,
      ];
      const splitStr = formatPeopleLabel(op.nextSplits);
      if (splitStr) parts.push(splitStr);
      return {
        title: op.targetName,
        subtitle: parts.join(" · "),
        amount: `${kr(nextMonthly)}/${tr("mnd", "mo")}`,
        tone: "neutral",
      };
    }

    if (op.kind === "remove_item") {
      return {
        title: op.targetName,
        subtitle: `${tr("Fjern", "Remove")} · ${formatScopeLabel(op.scope)}`,
        amount: `−${kr(Math.round(op.previousMonthly))}/${tr("mnd", "mo")}`,
        tone: "negative",
      };
    }

    return {
      title: op.goalName,
      subtitle: `${tr("Ny saldo", "New balance")} · ${kr(Math.round(op.previousSaved))} → ${kr(Math.round(op.nextSaved))}`,
      amount: kr(Math.round(op.nextSaved)),
      tone: "saving",
    };
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={[
          S.modalWrap,
          modalHorizontalInsets,
          { paddingTop: insets.top + 12 },
        ]}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={S.backdrop} onPress={close} />
        <View
          style={[
            styles.sheet,
            sheetContainerStyle,
            { paddingBottom: Math.max(24, insets.bottom + 14) },
          ]}
        >
          <SheetHandle />

          <View style={styles.header}>
            <View style={styles.headerTitleWrap}>
              <Text style={styles.title}>
                {tr("Kommando og simulering", "Command & simulation")}
              </Text>
              <Text style={styles.subtitle}>
                {tr(
                  "Legg til, endre, simuler hva-hvis eller spør om tallene dine.",
                  "Add, update, run what-if scenarios, or ask about your figures.",
                )}
              </Text>
            </View>
            <GlassCloseButton
              onPress={close}
              accessibilityLabel={tr("Lukk", "Close")}
              iconSize={20}
            />
          </View>

          <View style={styles.inputRow}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={
                isBusiness
                  ? tr(
                      "F.eks. «Legg til Fiken 499/mnd» eller «Hva hvis…»",
                      "E.g. “Add Fiken 499/mo” or “What if…”",
                    )
                  : tr(
                      "F.eks. «Strøm 1 850 kr/mnd» eller «Hva hvis…»",
                      "E.g. “Electricity 1 850/mo” or “What if…”",
                    )
              }
              placeholderTextColor={C.muted}
              style={styles.input}
              returnKeyType="send"
              onSubmitEditing={() => runCommand()}
              autoCorrect
              blurOnSubmit={false}
            />
            {input.length > 0 ? (
              <Pressable
                onPress={() => {
                  setInput("");
                  setResult(null);
                  setExcludedIds({});
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={tr("Tøm felt", "Clear input")}
                style={({ pressed }) => [
                  styles.clearBtn,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Ionicons name="close-circle" size={18} color={C.muted} />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => runCommand()}
              disabled={!input.trim()}
              accessibilityRole="button"
              accessibilityLabel={tr("Kjør kommando", "Run command")}
              style={({ pressed }) => [
                styles.sendBtn,
                !input.trim() && styles.sendBtnDisabled,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="arrow-up" size={18} color={C.white} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {!result ? (
              <View style={styles.examplesSection}>
                <Text style={styles.examplesLabel}>
                  {tr("Eksempler du kan prøve", "Examples to try")}
                </Text>
                <View style={styles.examplesList}>
                  {starterPrompts.map((prompt) => (
                    <Pressable
                      key={prompt}
                      onPress={() => runCommand(prompt)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.exampleRow,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Text style={styles.exampleText}>{prompt}</Text>
                      <Ionicons
                        name="arrow-forward"
                        size={15}
                        color={C.muted}
                      />
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {result?.kind === "unrecognized" ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>
                  {tr("Fant ingen handling ennå", "No action matched yet")}
                </Text>
                <Text style={styles.cardDetail}>{result.message}</Text>
                <View style={styles.examplesList}>
                  {result.examples.map((ex) => (
                    <Pressable
                      key={ex}
                      onPress={() => runCommand(ex)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.exampleRow,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Text style={styles.exampleText}>{ex}</Text>
                      <Ionicons
                        name="arrow-forward"
                        size={15}
                        color={C.muted}
                      />
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {result?.kind === "query" ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{result.query.headline}</Text>
                <Text style={styles.cardDetail}>{result.query.detail}</Text>

                {result.query.metrics.length > 0 ? (
                  <View style={styles.metricsGrid}>
                    {result.query.metrics.map((m) => (
                      <View key={`${m.label}-${m.value}`} style={styles.metricCell}>
                        <Text style={styles.metricLabel}>{m.label}</Text>
                        <Text
                          style={[
                            styles.metricValue,
                            m.tone === "positive" && styles.tonePositive,
                            m.tone === "negative" && styles.toneNegative,
                            m.tone === "saving" && styles.toneSaving,
                          ]}
                        >
                          {m.value}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                {result.optionalProposal ? (
                  <Pressable
                    onPress={() =>
                      promoteSimulationToProposal(result.optionalProposal!)
                    }
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {tr(
                        "Gjør simuleringen til endringsforslag",
                        "Turn simulation into change proposal",
                      )}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {activeProposal && liveImpact ? (
              <View style={styles.proposalWrap}>
                <View style={styles.impactBanner}>
                  <View style={styles.impactCol}>
                    <Text style={styles.impactLabel}>
                      {isBusiness
                        ? tr("Fritt overskudd / mnd", "Net surplus / mo")
                        : tr("Til overs / mnd", "Left over / mo")}
                    </Text>
                    <Text style={styles.impactAmount}>
                      {kr(liveImpact.before.left)} → {kr(liveImpact.after.left)}
                    </Text>
                  </View>
                  <View style={styles.impactDeltaWrap}>
                    <Text style={styles.impactDelta}>
                      {liveImpact.deltaMonthlyLeft >= 0 ? "+" : ""}
                      {kr(liveImpact.deltaMonthlyLeft)}/{tr("mnd", "mo")}
                    </Text>
                    <Text style={styles.impactDeltaSub}>
                      {liveImpact.deltaAnnualLeft >= 0 ? "+" : ""}
                      {kr(liveImpact.deltaAnnualLeft)}/{tr("år", "yr")}
                    </Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <Text style={styles.cardTitle}>
                    {tr("Foreslåtte endringer", "Proposed changes")}
                  </Text>
                  {activeProposal.operations.map((op) => {
                    const checked = !excludedIds[op.id];
                    const meta = renderOpMeta(op);
                    return (
                      <Pressable
                        key={op.id}
                        onPress={() => toggleOperation(op.id)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked }}
                        style={({ pressed }) => [
                          styles.opRow,
                          !checked && styles.opRowDisabled,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <View
                          style={[
                            styles.checkbox,
                            checked && styles.checkboxChecked,
                          ]}
                        >
                          {checked ? (
                            <Ionicons name="checkmark" size={14} color={C.white} />
                          ) : null}
                        </View>
                        <View style={styles.opBody}>
                          <Text style={styles.opTitle}>{meta.title}</Text>
                          <Text style={styles.opSub}>{meta.subtitle}</Text>
                        </View>
                        <Text
                          style={[
                            styles.opAmount,
                            meta.tone === "positive" && styles.tonePositive,
                            meta.tone === "negative" && styles.toneNegative,
                            meta.tone === "saving" && styles.toneSaving,
                          ]}
                        >
                          {meta.amount}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {activeProposal.warnings.length > 0 ? (
                    <Text style={styles.warningText}>
                      {activeProposal.warnings.join(" ")}
                    </Text>
                  ) : null}
                </View>

                <Pressable
                  onPress={handleApply}
                  disabled={selectedOps.length === 0}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.applyBtn,
                    selectedOps.length === 0 && styles.sendBtnDisabled,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={styles.applyBtnText}>
                    {selectedOps.length === 1
                      ? tr("Bruk 1 endring", "Apply 1 change")
                      : tr(
                          `Bruk ${selectedOps.length} endringer`,
                          `Apply ${selectedOps.length} changes`,
                        )}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            <Text style={styles.localNote}>
              {tr(
                "Kjører lokalt på enheten. Ingenting endres før du bekrefter.",
                "Runs locally on your device. Nothing changes until you confirm.",
              )}
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create(
  applyBrandTypography({
    sheet: {
      flexShrink: 1,
      maxHeight: "88%",
      backgroundColor: C.bg,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      paddingHorizontal: 20,
      paddingTop: 12,
    },
    header: {
      flexDirection: "row",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 12,
      marginBottom: 14,
    },
    headerTitleWrap: {
      flex: 1,
    },
    title: {
      fontSize: 21,
      fontWeight: "800",
      letterSpacing: -0.5,
      color: C.ink,
    },
    subtitle: {
      fontSize: 13,
      lineHeight: 18.5,
      color: C.sub,
      marginTop: 3,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.line,
      borderRadius: 18,
      paddingLeft: 14,
      paddingRight: 6,
      paddingVertical: 6,
      gap: 6,
      marginBottom: 14,
    },
    input: {
      flex: 1,
      fontSize: 15,
      color: C.ink,
      paddingVertical: 8,
    },
    clearBtn: {
      padding: 4,
    },
    sendBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: C.dark,
      alignItems: "center",
      justifyContent: "center",
    },
    sendBtnDisabled: {
      opacity: 0.4,
    },
    scroll: {
      flexShrink: 1,
    },
    scrollContent: {
      paddingBottom: 8,
      gap: 12,
    },
    examplesSection: {
      gap: 8,
    },
    examplesLabel: {
      fontSize: 12.5,
      fontWeight: "700",
      color: C.muted,
      paddingHorizontal: 2,
    },
    examplesList: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.cardHairline,
      borderRadius: 18,
      overflow: "hidden",
    },
    exampleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      paddingHorizontal: 15,
      paddingVertical: 13,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: C.line,
    },
    exampleText: {
      flex: 1,
      fontSize: 14,
      fontWeight: "600",
      color: C.ink,
    },
    card: {
      backgroundColor: C.surface,
      borderWidth: 1,
      borderColor: C.cardHairline,
      borderRadius: 20,
      padding: 16,
      gap: 10,
    },
    cardTitle: {
      fontSize: 15.5,
      fontWeight: "800",
      letterSpacing: -0.2,
      color: C.ink,
    },
    cardDetail: {
      fontSize: 13.5,
      lineHeight: 20,
      color: C.sub,
    },
    metricsGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
      marginTop: 4,
    },
    metricCell: {
      flexBasis: "47%",
      flexGrow: 1,
      backgroundColor: C.bg,
      borderRadius: 14,
      padding: 12,
    },
    metricLabel: {
      fontSize: 12,
      color: C.muted,
      fontWeight: "600",
    },
    metricValue: {
      fontSize: 16,
      fontWeight: "800",
      color: C.ink,
      fontVariant: ["tabular-nums"],
      marginTop: 3,
    },
    tonePositive: {
      color: C.green,
    },
    toneNegative: {
      color: C.red,
    },
    toneSaving: {
      color: C.savingBlue,
    },
    secondaryBtn: {
      marginTop: 4,
      borderRadius: 99,
      borderWidth: 1,
      borderColor: C.line,
      backgroundColor: C.bg,
      paddingVertical: 12,
      paddingHorizontal: 16,
      alignItems: "center",
    },
    secondaryBtnText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: C.dark,
    },
    proposalWrap: {
      gap: 12,
    },
    impactBanner: {
      backgroundColor: C.dark,
      borderRadius: 20,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    impactCol: {
      flex: 1,
    },
    impactLabel: {
      fontSize: 12,
      fontWeight: "600",
      color: C.heroMuted,
    },
    impactAmount: {
      fontSize: 16,
      fontWeight: "800",
      color: C.white,
      fontVariant: ["tabular-nums"],
      marginTop: 3,
    },
    impactDeltaWrap: {
      alignItems: "flex-end",
    },
    impactDelta: {
      fontSize: 14,
      fontWeight: "800",
      color: C.kickerLight,
      fontVariant: ["tabular-nums"],
    },
    impactDeltaSub: {
      fontSize: 11.5,
      fontWeight: "600",
      color: C.heroSubtle,
      fontVariant: ["tabular-nums"],
      marginTop: 2,
    },
    opRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 11,
      paddingVertical: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: C.line,
    },
    opRowDisabled: {
      opacity: 0.45,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 7,
      borderWidth: 1.5,
      borderColor: C.line,
      alignItems: "center",
      justifyContent: "center",
    },
    checkboxChecked: {
      backgroundColor: C.dark,
      borderColor: C.dark,
    },
    opBody: {
      flex: 1,
      minWidth: 0,
    },
    opTitle: {
      fontSize: 14.5,
      fontWeight: "700",
      color: C.ink,
    },
    opSub: {
      fontSize: 12,
      color: C.muted,
      marginTop: 2,
    },
    opAmount: {
      fontSize: 14,
      fontWeight: "800",
      color: C.ink,
      fontVariant: ["tabular-nums"],
    },
    warningText: {
      fontSize: 12,
      color: C.amber,
      marginTop: 4,
    },
    applyBtn: {
      backgroundColor: C.dark,
      borderRadius: 99,
      paddingVertical: 15,
      alignItems: "center",
      justifyContent: "center",
    },
    applyBtnText: {
      fontSize: 15,
      fontWeight: "700",
      color: C.white,
    },
    localNote: {
      fontSize: 12,
      color: C.muted,
      textAlign: "center",
      marginTop: 4,
      marginBottom: 4,
    },
  }),
);
