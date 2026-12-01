import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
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
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type {
  AppData,
  BudgetType,
  GoalCategory,
  Period,
} from "../domain/types";
import {
  GOAL_CATEGORIES,
  INSURANCE_PROVIDERS,
  getCatalogExpenseTypes,
  getCatalogIncomeTypes,
  getCatalogSubscriptionTypes,
  resolveBudgetType,
} from "../domain/catalogs";
import {
  countText,
  kr,
  num,
  periodLabel,
  periodToMonthly,
} from "../domain/formatters";
import { getOversAiImportPrompt } from "../domain/import/aiPrompt";
import {
  parseCsvOrPastedText,
  parseExcelBase64,
} from "../domain/import/spreadsheetParser";
import type {
  ImportDraftItem,
  ImportParseResult,
  ImportTargetKind,
} from "../domain/import/importTypes";
import {
  copyTextWithFallback,
  ImportFileError,
  pickSpreadsheetFile,
} from "../services/importFileService";
import { useI18n } from "../i18n";
import { translateCategory, translateGoalCategory } from "../i18n/translations";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { SheetHandle } from "./Common";

type Step = "source" | "review";

const TARGET_ORDER: ImportTargetKind[] = [
  "income",
  "expense",
  "insurance",
  "subscription",
  "goal",
];

const PERIOD_OPTIONS: Period[] = ["month", "quarter", "year", "once"];

function defaultCategoryForKind(
  kind: ImportTargetKind,
  budgetType: BudgetType,
): string {
  const isBusiness = budgetType === "business";
  switch (kind) {
    case "income":
      return isBusiness ? "Salg og fakturering" : "Arbeid";
    case "expense":
      return isBusiness ? "Lokaler og drift" : "Annet";
    case "insurance":
      return "";
    case "subscription":
      return isBusiness ? "Kontor og samhandling" : "Annet";
    case "goal":
      return "Sparemål";
  }
}

export function ImportModal({
  visible,
  close,
  data,
  budgetName,
  onConfirmImport,
}: {
  visible: boolean;
  close: () => void;
  data: AppData;
  budgetName?: string;
  onConfirmImport: (items: ImportDraftItem[]) => void;
}) {
  const { locale, tr } = useI18n();
  const insets = useSafeAreaInsets();
  const budgetType = resolveBudgetType(data.budgetType);

  const incomeGroups = useMemo(
    () => getCatalogIncomeTypes(budgetType).map(([group]) => group),
    [budgetType],
  );
  const expenseGroups = useMemo(
    () =>
      getCatalogExpenseTypes(budgetType)
        .filter(([group]) => group !== "Forsikringer" && group !== "Abonnement")
        .map(([group]) => group),
    [budgetType],
  );
  const subscriptionGroups = useMemo(
    () => getCatalogSubscriptionTypes(budgetType).map(([group]) => group),
    [budgetType],
  );

  const categoriesForKind = (kind: ImportTargetKind): string[] => {
    switch (kind) {
      case "income":
        return incomeGroups;
      case "expense":
        return expenseGroups;
      case "insurance":
        return INSURANCE_PROVIDERS.filter((p) => p !== "Annet selskap");
      case "subscription":
        return subscriptionGroups;
      case "goal":
        return GOAL_CATEGORIES;
    }
  };

  const [step, setStep] = useState<Step>("source");
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [promptVisible, setPromptVisible] = useState(false);
  const [promptFeedback, setPromptFeedback] = useState<
    null | "copied" | "shared"
  >(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");

  // Held in memory so user can switch sheets in multi-sheet Excel workbooks
  const [excelCache, setExcelCache] = useState<{
    base64: string;
    fileName: string;
  } | null>(null);
  const [parseResult, setParseResult] = useState<ImportParseResult | null>(
    null,
  );
  const [drafts, setDrafts] = useState<ImportDraftItem[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editAmountText, setEditAmountText] = useState("");

  const aiPrompt = useMemo(
    () => getOversAiImportPrompt(locale, budgetType),
    [locale, budgetType],
  );

  useEffect(() => {
    if (!visible) return;
    setStep("source");
    setBusy(false);
    setErrorText("");
    setPromptVisible(false);
    setPromptFeedback(null);
    setPasteOpen(false);
    setPasteText("");
    setExcelCache(null);
    setParseResult(null);
    setDrafts([]);
    setEditingId(null);
    setEditAmountText("");
  }, [visible]);

  const kindLabel = (kind: ImportTargetKind): string => {
    const isBiz = budgetType === "business";
    switch (kind) {
      case "income":
        return isBiz
          ? tr("Driftsinntekt", "Revenue")
          : tr("Inntekt", "Income");
      case "expense":
        return isBiz
          ? tr("Driftskostnad", "Operating cost")
          : tr("Utgift", "Expense");
      case "insurance":
        return isBiz
          ? tr("Bedriftsforsikring", "Business insurance")
          : tr("Forsikring", "Insurance");
      case "subscription":
        return isBiz
          ? tr("Programvare / avtale", "Software / service")
          : tr("Abonnement", "Subscription");
      case "goal":
        return isBiz
          ? tr("Konto / avsetning", "Reserve / account")
          : tr("Sparing", "Savings");
    }
  };

  const kindPluralLabel = (kind: ImportTargetKind): string => {
    const isBiz = budgetType === "business";
    switch (kind) {
      case "income":
        return isBiz
          ? tr("Driftsinntekter", "Operating revenue")
          : tr("Inntekter", "Income");
      case "expense":
        return isBiz
          ? tr("Driftskostnader", "Operating costs")
          : tr("Utgifter", "Expenses");
      case "insurance":
        return isBiz
          ? tr("Bedriftsforsikringer", "Business insurance")
          : tr("Forsikringer", "Insurance");
      case "subscription":
        return isBiz
          ? tr("Programvare og avtaler", "Software & agreements")
          : tr("Abonnement", "Subscriptions");
      case "goal":
        return isBiz
          ? tr("Kontoer og avsetninger", "Reserves & accounts")
          : tr("Sparing", "Savings");
    }
  };

  const categoryDisplay = (kind: ImportTargetKind, category: string): string => {
    if (!category) {
      return kind === "insurance"
        ? tr("Ukjent selskap", "Unknown provider")
        : tr("Annet", "Other");
    }
    if (kind === "goal") {
      return translateGoalCategory(category as GoalCategory, locale);
    }
    if (kind === "insurance") return category;
    return translateCategory(category, locale);
  };

  const applyParseResult = (res: ImportParseResult) => {
    setParseResult(res);
    setDrafts(res.items);
    setEditingId(null);
    if (res.items.length === 0) {
      setErrorText(
        tr(
          "Fant ingen gjenkjennelige poster med beløp i dette arket. Sjekk at beløp og navn står i egne kolonner, eller prøv en annen fane.",
          "No recognizable items with amounts were found in this sheet. Make sure names and amounts are in separate columns, or try another sheet.",
        ),
      );
      if (res.sheets.length > 1) {
        setStep("review");
      }
      return;
    }
    setErrorText("");
    setStep("review");
  };

  const handlePickFile = async () => {
    setErrorText("");
    setBusy(true);
    try {
      const picked = await pickSpreadsheetFile();
      if (picked.kind === "canceled") return;

      if (picked.format === "excel" && picked.base64) {
        setExcelCache({ base64: picked.base64, fileName: picked.fileName });
        const res = parseExcelBase64({
          base64: picked.base64,
          fileName: picked.fileName,
          existingData: data,
        });
        applyParseResult(res);
      } else if (picked.text) {
        setExcelCache(null);
        const res = parseCsvOrPastedText({
          text: picked.text,
          source: "csv",
          fileName: picked.fileName,
          existingData: data,
        });
        applyParseResult(res);
      }
    } catch (err) {
      if (err instanceof ImportFileError) {
        if (err.code === "NATIVE_UNAVAILABLE") {
          setErrorText(
            tr(
              "Filvelgeren krever en oppdatert appversjon fra TestFlight/App Store. I mellomtiden kan du lime inn CSV eller tabell rett under.",
              "The file picker requires an updated app build from TestFlight/App Store. In the meantime, you can paste a CSV or table below.",
            ),
          );
          setPasteOpen(true);
        } else if (err.code === "UNSUPPORTED_FORMAT") {
          setErrorText(
            tr(
              "Velg en Excel-fil (.xlsx / .xls) eller en CSV-fil (.csv).",
              "Please choose an Excel file (.xlsx / .xls) or a CSV file (.csv).",
            ),
          );
        } else if (err.code === "FILE_TOO_LARGE") {
          setErrorText(
            tr(
              "Filen er for stor (maks 8 MB). Prøv et mindre utdrag eller en CSV-fil.",
              "The file is too large (max 8 MB). Try a smaller sheet or a CSV file.",
            ),
          );
        } else {
          setErrorText(
            tr(
              "Kunne ikke lese filen. Prøv å lagre den på nytt som .xlsx eller .csv.",
              "Could not read the file. Try saving it again as .xlsx or .csv.",
            ),
          );
        }
      } else {
        setErrorText(
          tr(
            "Noe gikk galt under lesing av filen.",
            "Something went wrong while reading the file.",
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSelectSheet = (sheetName: string) => {
    if (!excelCache) return;
    const res = parseExcelBase64({
      base64: excelCache.base64,
      fileName: excelCache.fileName,
      sheetName,
      existingData: data,
    });
    setParseResult(res);
    setDrafts(res.items);
    setEditingId(null);
    setErrorText(
      res.items.length === 0
        ? tr(
            "Ingen poster funnet på denne fanen. Prøv en annen fane.",
            "No items found on this sheet. Try another sheet.",
          )
        : "",
    );
  };

  const handleParsePasted = () => {
    Keyboard.dismiss();
    if (!pasteText.trim()) {
      setErrorText(
        tr(
          "Lim inn tabell eller CSV-tekst først.",
          "Paste a table or CSV text first.",
        ),
      );
      return;
    }
    setExcelCache(null);
    const res = parseCsvOrPastedText({
      text: pasteText,
      source: "paste",
      fileName: tr("Innlimt tabell", "Pasted table"),
      existingData: data,
    });
    applyParseResult(res);
  };

  const handleCopyPrompt = async () => {
    try {
      const outcome = await copyTextWithFallback(
        aiPrompt,
        tr("KI-prompt for Overs", "AI prompt for Overs"),
      );
      setPromptFeedback(outcome);
      setTimeout(() => setPromptFeedback(null), 2600);
    } catch {
      // User cancelled share sheet
    }
  };

  const toggleItem = (id: string) => {
    setDrafts((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item,
      ),
    );
  };

  const selectAll = () => {
    setDrafts((prev) => prev.map((item) => ({ ...item, selected: true })));
  };

  const deselectAll = () => {
    setDrafts((prev) => prev.map((item) => ({ ...item, selected: false })));
  };

  const startEditing = (item: ImportDraftItem) => {
    if (editingId === item.id) {
      setEditingId(null);
      return;
    }
    setEditingId(item.id);
    setEditAmountText(String(item.amount).replace(".", ","));
  };

  const updateDraft = (id: string, patch: Partial<ImportDraftItem>) => {
    setDrafts((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next: ImportDraftItem = { ...item, ...patch };
        next.monthly =
          Math.round(periodToMonthly(next.amount, next.period) * 100) / 100;
        return next;
      }),
    );
  };

  const selectedItems = useMemo(
    () => drafts.filter((item) => item.selected && item.amount > 0),
    [drafts],
  );

  const groupedDrafts = useMemo(() => {
    return TARGET_ORDER.map((kind) => ({
      kind,
      items: drafts.filter((item) => item.targetKind === kind),
    })).filter((group) => group.items.length > 0);
  }, [drafts]);

  const summaryCounts = useMemo(() => {
    const counts: Record<ImportTargetKind, number> = {
      income: 0,
      expense: 0,
      insurance: 0,
      subscription: 0,
      goal: 0,
    };
    for (const item of drafts) {
      counts[item.targetKind] += 1;
    }
    return counts;
  }, [drafts]);

  const selectedMonthlyTotals = useMemo(() => {
    let income = 0;
    let out = 0;
    let saving = 0;
    for (const item of selectedItems) {
      if (item.targetKind === "income") income += item.monthly;
      else if (item.targetKind === "goal") saving += item.monthly;
      else out += item.monthly;
    }
    return { income, out, saving };
  }, [selectedItems]);

  const skippedMeaningfulCount = useMemo(() => {
    if (!parseResult) return 0;
    return parseResult.skippedRows.filter(
      (r) => r.reason === "summary" || r.reason === "transfer",
    ).length;
  }, [parseResult]);

  const summaryBreakdownText = useMemo(() => {
    const parts: string[] = [];
    if (summaryCounts.income > 0) {
      parts.push(
        countText(
          summaryCounts.income,
          tr("inntekt", "income"),
          tr("inntekter", "incomes"),
        ),
      );
    }
    if (summaryCounts.expense > 0) {
      parts.push(
        countText(
          summaryCounts.expense,
          tr("utgift", "expense"),
          tr("utgifter", "expenses"),
        ),
      );
    }
    if (summaryCounts.insurance > 0) {
      parts.push(
        countText(
          summaryCounts.insurance,
          tr("forsikring", "insurance"),
          tr("forsikringer", "insurances"),
        ),
      );
    }
    if (summaryCounts.subscription > 0) {
      parts.push(
        countText(
          summaryCounts.subscription,
          tr("abonnement", "subscription"),
          tr("abonnement", "subscriptions"),
        ),
      );
    }
    if (summaryCounts.goal > 0) {
      parts.push(
        countText(
          summaryCounts.goal,
          tr("sparing", "savings item"),
          tr("sparing", "savings items"),
        ),
      );
    }
    return parts.join(" · ");
  }, [summaryCounts, tr]);

  const handleConfirm = () => {
    if (selectedItems.length === 0) return;
    onConfirmImport(selectedItems);
    close();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={S.flex}>
        <KeyboardAvoidingView
          style={[S.aboutRoot, { paddingTop: insets.top + 12 }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={S.backdrop} onPress={close} />
          <View
            style={[
              S.aboutSheet,
              {
                maxHeight: "90%",
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <SheetHandle />
            <View style={[S.modalHead, { alignItems: "center" }]}>
              {step === "review" ? (
                <Pressable
                  onPress={() => {
                    setStep("source");
                    setEditingId(null);
                    setErrorText("");
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.menuBackRow,
                    { flexShrink: 1 },
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="chevron-back" size={20} color={C.green} />
                  <Text
                    numberOfLines={1}
                    style={[S.modalTitle, { flexShrink: 1 }]}
                  >
                    {tr("Godkjenn poster", "Review items")}
                  </Text>
                </Pressable>
              ) : (
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={S.modalTitle} numberOfLines={1}>
                    {tr("Importer budsjett", "Import budget")}
                  </Text>
                  {budgetName ? (
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: C.green,
                        marginTop: 2,
                      }}
                      numberOfLines={1}
                    >
                      {tr(`Til «${budgetName}»`, `Into “${budgetName}”`)}
                    </Text>
                  ) : null}
                </View>
              )}
              <Pressable
                onPress={close}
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

            {step === "source" ? (
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: 18 }}
              >
                {/* Primary file upload card */}
                <View style={styles.card}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.iconBadge}>
                      <Ionicons
                        name="document-text-outline"
                        size={20}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={styles.cardTitle}>
                        {tr("Last opp Excel eller CSV", "Upload Excel or CSV")}
                      </Text>
                      <Text style={styles.cardSub}>
                        {budgetType === "business"
                          ? tr(
                              "Henter automatisk driftsinntekter, kostnader, faste avtaler, forsikringer og konto-/bufferposter. Du godkjenner alt før det lagres.",
                              "Automatically extracts revenue, operating costs, software agreements, insurance, and reserves. You review everything before saving.",
                            )
                          : tr(
                              "Henter automatisk inntekter, utgifter, forsikringer, abonnement og sparing. Du godkjenner alt før det lagres.",
                              "Automatically extracts income, expenses, insurance, subscriptions, and savings. You review everything before saving.",
                            )}
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={handlePickFile}
                    disabled={busy}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      S.primary,
                      {
                        marginTop: 14,
                        flexDirection: "row",
                        justifyContent: "center",
                        paddingHorizontal: 16,
                        gap: 8,
                        opacity: busy ? 0.7 : 1,
                      },
                      pressed && S.pressedSoft,
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={C.white} />
                    ) : (
                      <Ionicons
                        name="download-outline"
                        size={18}
                        color={C.white}
                      />
                    )}
                    <Text style={S.primaryText}>
                      {busy
                        ? tr("Leser fil…", "Reading file…")
                        : tr("Velg Excel- eller CSV-fil", "Choose Excel or CSV file")}
                    </Text>
                  </Pressable>

                  <View style={styles.privacyRow}>
                    <Ionicons
                      name="lock-closed-outline"
                      size={13}
                      color={C.muted}
                    />
                    <Text style={styles.privacyText}>
                      {tr(
                        "Leses 100 % lokalt på enheten — ingen filer sendes til skyen.",
                        "Processed 100% locally on your device — no files leave your phone.",
                      )}
                    </Text>
                  </View>
                </View>

                {errorText ? (
                  <View style={styles.errorBox}>
                    <Ionicons
                      name="alert-circle-outline"
                      size={17}
                      color={C.red}
                    />
                    <Text style={styles.errorText}>{errorText}</Text>
                  </View>
                ) : null}

                {/* AI Prompt Tip Card */}
                <View style={styles.aiCard}>
                  <View style={styles.cardHeaderRow}>
                    <View style={styles.aiIconBadge}>
                      <Ionicons
                        name="sparkles-outline"
                        size={19}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={styles.aiKicker}>
                        {tr("TIPS MED EGEN KI", "TIP: USE YOUR OWN AI")}
                      </Text>
                      <Text style={styles.cardTitle}>
                        {budgetType === "business"
                          ? tr(
                              "Hent tall fra regnskap eller nettbank via KI",
                              "Turn accounting or bank exports into Excel with AI",
                            )
                          : tr(
                              "Hent tall fra mobilbanken via KI",
                              "Turn bank screenshots into Excel with AI",
                            )}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.cardSub, { marginTop: 8 }]}>
                    {budgetType === "business"
                      ? tr(
                          "Ta skjermbilder av resultatrapport, saldobalanse eller bedriftsbank, lim inn prompten under i din valgte KI-modell (f.eks. ChatGPT, Claude eller Gemini), og last opp regnearket eller lim inn tabellen tilbake her.",
                          "Take screenshots of your P&L report, trial balance, or business bank, paste the prompt below into your preferred AI tool, and upload or paste the table back here.",
                        )
                      : tr(
                          "Ta skjermbilder av mobilbanken eller kontoutskriften, lim inn prompten under i din valgte KI-modell (f.eks. ChatGPT, Claude eller Gemini), og last opp Excel-filen eller lim inn tabellen tilbake her.",
                          "Take screenshots of your mobile bank or statement, paste the prompt below into your preferred AI tool (e.g. ChatGPT, Claude, or Gemini), and upload the Excel file or paste the table back here.",
                        )}
                  </Text>

                  <Text style={styles.aiPrivacyHint}>
                    {tr(
                      "Tips: Sladd gjerne navn og kontonummer på skjermbildet før du deler med din valgte KI-tjeneste.",
                      "Tip: Feel free to mask your name and account number before sharing with your chosen AI tool.",
                    )}
                  </Text>

                  <View style={styles.aiActionsRow}>
                    <Pressable
                      onPress={handleCopyPrompt}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.aiCopyBtn,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons
                        name={
                          promptFeedback ? "checkmark-outline" : "copy-outline"
                        }
                        size={16}
                        color={C.white}
                      />
                      <Text style={styles.aiCopyBtnText}>
                        {promptFeedback === "copied"
                          ? tr("Prompt kopiert!", "Prompt copied!")
                          : promptFeedback === "shared"
                            ? tr("Klar til deling", "Ready to share")
                            : tr("Kopier KI-prompt", "Copy AI prompt")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setPromptVisible((v) => !v)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.aiSecondaryBtn,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Text style={styles.aiSecondaryBtnText}>
                        {promptVisible
                          ? tr("Skjul tekst", "Hide prompt")
                          : tr("Vis prompt", "View prompt")}
                      </Text>
                    </Pressable>
                  </View>

                  {promptVisible ? (
                    <View style={styles.promptBox}>
                      <Text selectable style={styles.promptText}>
                        {aiPrompt}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* Direct paste CSV / table option */}
                <View style={styles.card}>
                  <Pressable
                    onPress={() => setPasteOpen((v) => !v)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.pasteToggleRow,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={styles.iconBadge}>
                      <Ionicons
                        name="clipboard-outline"
                        size={19}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={styles.cardTitle}>
                        {tr(
                          "Lim inn CSV eller tabell",
                          "Paste CSV or table",
                        )}
                      </Text>
                      <Text style={styles.cardSub}>
                        {tr(
                          "Praktisk hvis du kopierte tabellen rett fra en KI-chat eller regneark.",
                          "Handy if you copied a table directly from an AI chat or spreadsheet.",
                        )}
                      </Text>
                    </View>
                    <Ionicons
                      name={pasteOpen ? "chevron-up" : "chevron-down"}
                      size={18}
                      color={C.muted}
                    />
                  </Pressable>

                  {pasteOpen ? (
                    <View style={{ marginTop: 12 }}>
                      <TextInput
                        value={pasteText}
                        onChangeText={setPasteText}
                        multiline
                        textAlignVertical="top"
                        placeholder={
                          budgetType === "business"
                            ? tr(
                                "Type;Navn;Kategori;Beløp;Periode\nInntekt;Tjenestesalg;Salg og fakturering;145000;Måned\nUtgift;Kontorleie;Lokaler og drift;18500;Måned",
                                "Type;Name;Category;Amount;Period\nIncome;Service revenue;Sales & invoicing;145000;Month\nExpense;Office rent;Premises & operations;18500;Month",
                              )
                            : tr(
                                "Type;Navn;Kategori;Beløp;Periode\nInntekt;Lønn;Arbeid;42000;Måned\nUtgift;Husleie;Bolig;13500;Måned",
                                "Type;Name;Category;Amount;Period\nIncome;Salary;Work;42000;Month\nExpense;Rent;Housing;13500;Month",
                              )
                        }
                        placeholderTextColor={C.muted}
                        style={styles.pasteInput}
                      />
                      <Pressable
                        onPress={handleParsePasted}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.analyzeBtn,
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={17}
                          color={C.white}
                        />
                        <Text style={styles.analyzeBtnText}>
                          {tr("Analyser innlimt tekst", "Analyze pasted text")}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              </ScrollView>
            ) : (
              /* STEP 2: REVIEW & APPROVE */
              <View style={styles.reviewWrap}>
                <ScrollView
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                  contentContainerStyle={{ paddingBottom: 18 }}
                >
                  {/* Summary Banner */}
                  <View style={styles.summaryCard}>
                    <View style={styles.summaryTopRow}>
                      <Text style={styles.summaryFile} numberOfLines={1}>
                        {parseResult?.fileName || tr("Import", "Import")}
                      </Text>
                      <Pressable
                        onPress={handlePickFile}
                        accessibilityRole="button"
                        style={({ pressed }) => [pressed && S.pressedSubtle]}
                      >
                        <Text style={styles.summaryLink}>
                          {tr("Bytt fil", "Change file")}
                        </Text>
                      </Pressable>
                    </View>

                    <Text style={styles.summaryHeadline}>
                      {drafts.length > 0
                        ? tr(
                            `Fant ${countText(drafts.length, "post", "poster")}`,
                            `Found ${countText(drafts.length, "item", "items")}`,
                          )
                        : tr("Ingen poster funnet", "No items found")}
                    </Text>

                    {summaryBreakdownText ? (
                      <Text style={styles.summarySub}>
                        {summaryBreakdownText}
                      </Text>
                    ) : null}

                    {skippedMeaningfulCount > 0 ? (
                      <Text style={styles.summaryMeta}>
                        {tr(
                          `${countText(skippedMeaningfulCount, "sum-/overføringsrad", "sum-/overføringsrader")} ble hoppet over automatisk.`,
                          `${countText(skippedMeaningfulCount, "summary/transfer row", "summary/transfer rows")} skipped automatically.`,
                        )}
                      </Text>
                    ) : null}

                    {parseResult?.warnings.includes("multi_month_averaged") ? (
                      <Text style={styles.summaryMeta}>
                        {tr(
                          "Flere månedskolonner ble funnet — viser gjennomsnitt per måned.",
                          "Multiple month columns detected — showing monthly average.",
                        )}
                      </Text>
                    ) : null}
                  </View>

                  {/* Multi-sheet selector */}
                  {parseResult && parseResult.sheets.length > 1 ? (
                    <View style={{ marginBottom: 12 }}>
                      <Text style={styles.sectionMiniLabel}>
                        {tr("Velg Excel-fane", "Choose Excel sheet")}
                      </Text>
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={{ gap: 8 }}
                      >
                        {parseResult.sheets.map((sheet) => {
                          const active =
                            sheet.name === parseResult.selectedSheet;
                          return (
                            <Pressable
                              key={sheet.name}
                              onPress={() => handleSelectSheet(sheet.name)}
                              style={[
                                styles.chip,
                                active && styles.chipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.chipText,
                                  active && styles.chipTextActive,
                                ]}
                              >
                                {sheet.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}

                  {errorText ? (
                    <View style={styles.errorBox}>
                      <Ionicons
                        name="alert-circle-outline"
                        size={17}
                        color={C.red}
                      />
                      <Text style={styles.errorText}>{errorText}</Text>
                    </View>
                  ) : null}

                  {/* Quick select all / none + totals */}
                  {drafts.length > 0 ? (
                    <View style={styles.bulkBar}>
                      <View style={styles.bulkButtons}>
                        <Pressable
                          onPress={selectAll}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.bulkBtnPrimary,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <Ionicons
                            name="checkmark-done-outline"
                            size={15}
                            color={C.green}
                          />
                          <Text style={styles.bulkBtnPrimaryText}>
                            {tr(
                              `Godkjenn alle (${drafts.length})`,
                              `Approve all (${drafts.length})`,
                            )}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={deselectAll}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.bulkBtnSecondary,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <Text style={styles.bulkBtnSecondaryText}>
                            {tr("Fjern alle", "Clear all")}
                          </Text>
                        </Pressable>
                      </View>

                      {selectedItems.length > 0 ? (
                        <Text style={styles.totalsLine}>
                          {[
                            selectedMonthlyTotals.income > 0
                              ? `+${kr(selectedMonthlyTotals.income)} ${tr("inn/mnd", "in/mo")}`
                              : "",
                            selectedMonthlyTotals.out > 0
                              ? `-${kr(selectedMonthlyTotals.out)} ${tr("ut/mnd", "out/mo")}`
                              : "",
                            selectedMonthlyTotals.saving > 0
                              ? `${kr(selectedMonthlyTotals.saving)} ${tr("sparing/mnd", "savings/mo")}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join("  ·  ")}
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  {/* Grouped items */}
                  {groupedDrafts.map((group) => (
                    <View key={group.kind} style={styles.groupBlock}>
                      <Text style={styles.groupHeading}>
                        {kindPluralLabel(group.kind)} ({group.items.length})
                      </Text>

                      {group.items.map((item) => {
                        const isEditing = editingId === item.id;
                        const catChoices = categoriesForKind(item.targetKind);

                        return (
                          <View
                            key={item.id}
                            style={[
                              styles.itemCard,
                              !item.selected && styles.itemCardMuted,
                            ]}
                          >
                            <View style={styles.itemRow}>
                              <Pressable
                                onPress={() => toggleItem(item.id)}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: item.selected }}
                                style={styles.checkboxHit}
                              >
                                <View
                                  style={[
                                    styles.checkbox,
                                    item.selected && styles.checkboxChecked,
                                  ]}
                                >
                                  {item.selected ? (
                                    <Ionicons
                                      name="checkmark"
                                      size={14}
                                      color={C.white}
                                    />
                                  ) : null}
                                </View>
                              </Pressable>

                              <Pressable
                                onPress={() => toggleItem(item.id)}
                                style={S.flex}
                              >
                                <Text
                                  style={[
                                    styles.itemName,
                                    !item.selected && styles.itemNameMuted,
                                  ]}
                                  numberOfLines={2}
                                >
                                  {item.name}
                                </Text>
                                <View style={styles.metaRow}>
                                  <Text style={styles.itemMeta}>
                                    {categoryDisplay(
                                      item.targetKind,
                                      item.category,
                                    )}
                                    {item.period !== "month"
                                      ? ` · ${periodLabel(item.period, locale)}`
                                      : ""}
                                  </Text>
                                </View>
                                {item.duplicateOf ? (
                                  <View style={styles.warnBadge}>
                                    <Ionicons
                                      name="copy-outline"
                                      size={11}
                                      color={C.amber}
                                    />
                                    <Text style={styles.warnBadgeText}>
                                      {tr(
                                        "Finnes allerede i budsjettet",
                                        "Already in budget",
                                      )}
                                    </Text>
                                  </View>
                                ) : item.confidence === "low" ? (
                                  <View style={styles.warnBadge}>
                                    <Ionicons
                                      name="help-circle-outline"
                                      size={11}
                                      color={C.amber}
                                    />
                                    <Text style={styles.warnBadgeText}>
                                      {tr("Sjekk kategori", "Check category")}
                                    </Text>
                                  </View>
                                ) : null}
                              </Pressable>

                              <View style={styles.amountCol}>
                                <Text
                                  style={[
                                    styles.itemAmount,
                                    item.targetKind === "income" && {
                                      color: C.green,
                                    },
                                  ]}
                                >
                                  {kr(item.amount)}
                                </Text>
                                {item.period === "quarter" ||
                                item.period === "year" ? (
                                  <Text style={styles.itemMonthlySub}>
                                    {kr(item.monthly)}/{tr("mnd", "mo")}
                                  </Text>
                                ) : null}
                              </View>

                              <Pressable
                                onPress={() => startEditing(item)}
                                accessibilityRole="button"
                                accessibilityLabel={tr("Rediger post", "Edit item")}
                                style={({ pressed }) => [
                                  styles.editBtn,
                                  isEditing && styles.editBtnActive,
                                  pressed && S.pressedSubtle,
                                ]}
                              >
                                <Ionicons
                                  name={
                                    isEditing
                                      ? "checkmark-outline"
                                      : "create-outline"
                                  }
                                  size={16}
                                  color={C.green}
                                />
                              </Pressable>
                            </View>

                            {/* Inline editor (pure React state, no LayoutAnimation) */}
                            {isEditing ? (
                              <View style={styles.editorBox}>
                                <View style={styles.editorInputRow}>
                                  <View style={{ flex: 1.4 }}>
                                    <Text style={styles.editorLabel}>
                                      {tr("Navn", "Name")}
                                    </Text>
                                    <TextInput
                                      value={item.name}
                                      onChangeText={(val) =>
                                        updateDraft(item.id, { name: val })
                                      }
                                      style={styles.editorInput}
                                    />
                                  </View>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.editorLabel}>
                                      {tr("Beløp", "Amount")}
                                    </Text>
                                    <TextInput
                                      value={editAmountText}
                                      onChangeText={(val) => {
                                        setEditAmountText(val);
                                        const parsed = num(val);
                                        if (parsed >= 0) {
                                          updateDraft(item.id, {
                                            amount: parsed,
                                          });
                                        }
                                      }}
                                      keyboardType="decimal-pad"
                                      style={styles.editorInput}
                                    />
                                  </View>
                                </View>

                                <Text style={styles.editorLabel}>
                                  {tr("Type", "Type")}
                                </Text>
                                <ScrollView
                                  horizontal
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={{ gap: 6, marginBottom: 8 }}
                                >
                                  {TARGET_ORDER.map((k) => {
                                    const active = item.targetKind === k;
                                    return (
                                      <Pressable
                                        key={k}
                                        onPress={() =>
                                          updateDraft(item.id, {
                                            targetKind: k,
                                            category: defaultCategoryForKind(
                                              k,
                                              budgetType,
                                            ),
                                            confidence: "high",
                                          })
                                        }
                                        style={[
                                          styles.miniChip,
                                          active && styles.miniChipActive,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.miniChipText,
                                            active && styles.miniChipTextActive,
                                          ]}
                                        >
                                          {kindLabel(k)}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </ScrollView>

                                <Text style={styles.editorLabel}>
                                  {tr("Periode", "Period")}
                                </Text>
                                <ScrollView
                                  horizontal
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={{ gap: 6, marginBottom: 8 }}
                                >
                                  {PERIOD_OPTIONS.map((p) => {
                                    const active = item.period === p;
                                    return (
                                      <Pressable
                                        key={p}
                                        onPress={() =>
                                          updateDraft(item.id, { period: p })
                                        }
                                        style={[
                                          styles.miniChip,
                                          active && styles.miniChipActive,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.miniChipText,
                                            active && styles.miniChipTextActive,
                                          ]}
                                        >
                                          {periodLabel(p, locale)}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </ScrollView>

                                <Text style={styles.editorLabel}>
                                  {item.targetKind === "insurance"
                                    ? tr("Forsikringsselskap", "Insurance provider")
                                    : tr("Kategori", "Category")}
                                </Text>
                                <ScrollView
                                  horizontal
                                  showsHorizontalScrollIndicator={false}
                                  contentContainerStyle={{ gap: 6 }}
                                >
                                  {catChoices.map((cat) => {
                                    const active = item.category === cat;
                                    return (
                                      <Pressable
                                        key={cat}
                                        onPress={() =>
                                          updateDraft(item.id, {
                                            category: cat,
                                            confidence: "high",
                                          })
                                        }
                                        style={[
                                          styles.miniChip,
                                          active && styles.miniChipActive,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            styles.miniChipText,
                                            active && styles.miniChipTextActive,
                                          ]}
                                        >
                                          {categoryDisplay(
                                            item.targetKind,
                                            cat,
                                          )}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </ScrollView>
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </ScrollView>

                {/* Sticky confirm footer */}
                <View style={styles.footer}>
                  <Pressable
                    onPress={handleConfirm}
                    disabled={selectedItems.length === 0}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      S.primary,
                      {
                        marginTop: 0,
                        opacity: selectedItems.length === 0 ? 0.45 : 1,
                      },
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Text style={S.primaryText}>
                      {selectedItems.length > 0
                        ? tr(
                            `Importer ${countText(selectedItems.length, "post", "poster")}`,
                            `Import ${countText(selectedItems.length, "item", "items")}`,
                          )
                        : tr("Velg minst én post", "Select at least one item")}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: C.line,
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  aiCard: {
    backgroundColor: C.pale,
    borderWidth: 1.25,
    borderColor: "rgba(12, 98, 78, 0.24)",
    borderRadius: 18,
    padding: 14,
    marginBottom: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 11,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  aiIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  aiKicker: {
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.7,
    color: C.green,
    marginBottom: 2,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: C.ink,
  },
  cardSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: C.sub,
    marginTop: 3,
  },
  privacyRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 10,
  },
  privacyText: {
    fontSize: 11.5,
    color: C.muted,
    flex: 1,
  },
  aiPrivacyHint: {
    fontSize: 11.5,
    lineHeight: 16,
    color: C.dark,
    marginTop: 7,
    opacity: 0.8,
  },
  aiActionsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  aiCopyBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: C.dark,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  aiCopyBtnText: {
    color: C.white,
    fontSize: 13,
    fontWeight: "800",
  },
  aiSecondaryBtn: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 13,
    paddingVertical: 11,
    paddingHorizontal: 13,
  },
  aiSecondaryBtnText: {
    color: C.ink,
    fontSize: 12.5,
    fontWeight: "700",
  },
  promptBox: {
    marginTop: 10,
    backgroundColor: C.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: C.line,
    padding: 11,
  },
  promptText: {
    fontSize: 11.5,
    lineHeight: 17,
    color: C.ink,
  },
  pasteToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
  },
  pasteInput: {
    minHeight: 116,
    maxHeight: 200,
    backgroundColor: C.white,
    borderWidth: 1.25,
    borderColor: C.line,
    borderRadius: 14,
    padding: 11,
    fontSize: 12.5,
    color: C.ink,
    lineHeight: 18,
  },
  analyzeBtn: {
    marginTop: 10,
    backgroundColor: C.green,
    borderRadius: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  analyzeBtnText: {
    color: C.white,
    fontSize: 13.5,
    fontWeight: "800",
  },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    backgroundColor: C.redPale,
    borderWidth: 1,
    borderColor: "rgba(168, 69, 60, 0.25)",
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    color: C.red,
    fontWeight: "600",
  },
  reviewWrap: {
    flexShrink: 1,
  },
  summaryCard: {
    backgroundColor: C.pale,
    borderWidth: 1.25,
    borderColor: "rgba(12, 98, 78, 0.22)",
    borderRadius: 16,
    padding: 13,
    marginBottom: 12,
  },
  summaryTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  summaryFile: {
    fontSize: 11.5,
    fontWeight: "700",
    color: C.green,
    flex: 1,
  },
  summaryLink: {
    fontSize: 12,
    fontWeight: "800",
    color: C.green,
  },
  summaryHeadline: {
    fontSize: 17,
    fontWeight: "900",
    color: C.ink,
  },
  summarySub: {
    fontSize: 12.5,
    color: C.dark,
    fontWeight: "600",
    marginTop: 3,
  },
  summaryMeta: {
    fontSize: 11.5,
    color: C.sub,
    marginTop: 4,
  },
  sectionMiniLabel: {
    fontSize: 11.5,
    fontWeight: "700",
    color: C.sub,
    marginBottom: 6,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
  },
  chipActive: {
    backgroundColor: C.dark,
    borderColor: C.dark,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: C.ink,
  },
  chipTextActive: {
    color: C.white,
  },
  bulkBar: {
    marginBottom: 12,
  },
  bulkButtons: {
    flexDirection: "row",
    gap: 8,
  },
  bulkBtnPrimary: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: C.green,
    borderRadius: 13,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  bulkBtnPrimaryText: {
    fontSize: 12.5,
    fontWeight: "800",
    color: C.green,
  },
  bulkBtnSecondary: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: C.line,
    borderRadius: 13,
    paddingVertical: 9,
    paddingHorizontal: 13,
  },
  bulkBtnSecondaryText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: C.sub,
  },
  totalsLine: {
    fontSize: 12,
    fontWeight: "700",
    color: C.sub,
    marginTop: 8,
  },
  groupBlock: {
    marginBottom: 12,
  },
  groupHeading: {
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.sub,
    marginBottom: 6,
    marginLeft: 2,
  },
  itemCard: {
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: C.line,
    borderRadius: 15,
    padding: 11,
    marginBottom: 7,
  },
  itemCardMuted: {
    opacity: 0.62,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  checkboxHit: {
    padding: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: C.green,
    borderColor: C.green,
  },
  itemName: {
    fontSize: 14,
    fontWeight: "800",
    color: C.ink,
  },
  itemNameMuted: {
    color: C.sub,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    marginTop: 2,
  },
  itemMeta: {
    fontSize: 11.5,
    color: C.sub,
  },
  warnBadge: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: C.amberPale,
    borderWidth: 1,
    borderColor: C.amberBorder,
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 4,
  },
  warnBadgeText: {
    fontSize: 10.5,
    fontWeight: "700",
    color: C.amber,
  },
  amountCol: {
    alignItems: "flex-end",
  },
  itemAmount: {
    fontSize: 14,
    fontWeight: "900",
    color: C.ink,
  },
  itemMonthlySub: {
    fontSize: 10.5,
    color: C.muted,
    marginTop: 1,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: C.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnActive: {
    backgroundColor: C.pale,
    borderWidth: 1,
    borderColor: C.green,
  },
  editorBox: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
  },
  editorInputRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  editorLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: C.sub,
    marginBottom: 4,
  },
  editorInput: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13.5,
    color: C.ink,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
  },
  miniChipActive: {
    backgroundColor: C.green,
    borderColor: C.green,
  },
  miniChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: C.ink,
  },
  miniChipTextActive: {
    color: C.white,
  },
  footer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
  },
});
