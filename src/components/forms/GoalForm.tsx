import { useRef, type ReactNode } from "react";
import {
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BudgetType, GoalCategory } from "../../domain/types";
import {
  GOAL_CATEGORIES,
  getCatalogGoalSuggestions,
  goalIcon,
  resolveBudgetType,
} from "../../domain/catalogs";
import { goalUsesTargetDate } from "../../domain/budgetEngine";
import { dateText, fmtPct, groupDigits, kr, num } from "../../domain/formatters";
import { getGoalProgressColors } from "../../domain/savingsHistoryEngine";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { Progress } from "../Common";
import { AmountHeroField } from "./AmountHeroField";
import { FormDateField } from "./FormDateField";

const INVESTMENT_CATEGORIES: ReadonlySet<GoalCategory> = new Set([
  "Fond",
  "Aksjer",
  "Pensjon",
]);

export function GoalForm({
  fields,
  setField,
  mergeFields,
  category,
  setCategory,
  holdingOnly,
  setHoldingOnly,
  moreOpen,
  setMoreOpen,
  showDate,
  setShowDate,
  showBalanceDate,
  setShowBalanceDate,
  budgetType = "personal",
  onInputFocus,
  personPicker,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  mergeFields: (patch: Record<string, string>) => void;
  category: GoalCategory | null;
  setCategory: (category: GoalCategory | null) => void;
  holdingOnly: boolean;
  setHoldingOnly: (v: boolean) => void;
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  showBalanceDate: boolean;
  setShowBalanceDate: (v: boolean) => void;
  budgetType?: BudgetType;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat, trGoalCat, locale } = useI18n();
  const primaryAmountRef = useRef<TextInputInstance>(null);
  const nameInputRef = useRef<TextInputInstance>(null);
  const resolvedBudgetType = resolveBudgetType(budgetType);
  const isBusiness = resolvedBudgetType === "business";

  const suggestions = category
    ? getCatalogGoalSuggestions(resolvedBudgetType)[category] || []
    : [];
  const currentNameLower = (fields.name || "").trim().toLowerCase();
  const currentSubTypeLower = (fields.subType || "").trim().toLowerCase();

  const isInvestment = Boolean(
    !isBusiness && category && INVESTMENT_CATEGORIES.has(category),
  );
  const isNamedInstrument = Boolean(
    !isBusiness && (category === "Aksjer" || category === "Fond"),
  );

  const parsedTarget = num(fields.target || "");
  const parsedSaved = num(fields.saved || "");
  const hasTargetPreview = !isBusiness && parsedTarget > 0;
  const previewPct = hasTargetPreview
    ? Math.round((parsedSaved / parsedTarget) * 100)
    : 0;
  const previewColors = hasTargetPreview
    ? getGoalProgressColors(previewPct)
    : null;
  const previewRemaining = Math.max(0, parsedTarget - parsedSaved);
  const previewDone = hasTargetPreview && parsedSaved >= parsedTarget;

  const handleSelectCategory = (nextCat: GoalCategory) => {
    setCategory(nextCat);
    setField("subType", "");
    if (!isBusiness) {
      if (nextCat === "Aksjer") {
        setHoldingOnly(true);
      } else {
        setHoldingOnly(false);
      }
    }
  };

  const nameLabel = (() => {
    if (isBusiness) return tr("Navn på konto eller avsetning", "Account or reserve name");
    if (category === "Aksjer") return tr("Navn på aksje / ETF", "Stock / ETF name");
    if (category === "Fond") return tr("Navn på fond", "Fund name");
    if (category === "Pensjon") return tr("Navn på pensjonssparing", "Pension name");
    if (category === "Buffer") return tr("Navn på buffer", "Emergency fund name");
    if (category === "Sparekonto") return tr("Navn på konto", "Account name");
    return tr("Navn på sparemål", "Savings goal name");
  })();

  const namePlaceholder = (() => {
    if (isBusiness) {
      if (category === "Buffer")
        return tr("F.eks. Driftsbuffer", "E.g. Operating buffer");
      if (category === "Sparekonto")
        return tr("F.eks. Skattetrekkskonto eller MVA-konto", "E.g. Tax or VAT reserve");
      if (category === "Fond")
        return tr("F.eks. Overskuddslikviditet", "E.g. Surplus liquidity fund");
      if (category === "Aksjer")
        return tr("F.eks. Aksjeinvestering", "E.g. Equity investment");
      if (category === "Pensjon")
        return tr("F.eks. Tjenestepensjon (OTP)", "E.g. Occupational pension");
      return tr("F.eks. Nytt utstyr", "E.g. New equipment");
    }
    if (category === "Buffer")
      return tr("F.eks. Bufferkonto eller Felles buffer", "E.g. Emergency fund");
    if (category === "Sparekonto")
      return tr("F.eks. Høyrentekonto eller BSU", "E.g. High-yield account or BSU");
    if (category === "Fond")
      return tr(
        "F.eks. DNB Global Indeks, KLP AksjeGlobal",
        "E.g. Vanguard FTSE All-World, Global Index",
      );
    if (category === "Aksjer")
      return tr(
        "F.eks. Equinor, Kongsberg Gruppen, Apple",
        "E.g. Equinor, Apple, Microsoft",
      );
    if (category === "Pensjon")
      return tr("F.eks. IPS eller privat pensjon", "E.g. IPS or private pension");
    return tr("F.eks. Egenkapital bolig eller Ferietur", "E.g. Home down payment or Vacation");
  })();

  return (
    <>
      <Text style={[S.formLabel, { marginTop: 2 }]}>
        {isBusiness
          ? tr("Type konto eller avsetning", "Account or reserve type")
          : tr("Type sparing", "Savings type")}
      </Text>

      {!category ? (
        <>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {isBusiness
              ? tr(
                  "Velg type konto eller avsetning først for å se relevante valg.",
                  "Choose an account or reserve type first to see relevant options.",
                )
              : tr(
                  "Velg sparetype først, så tilpasses undermeny og felter automatisk.",
                  "Choose a savings type first to see sub-options and tailored fields.",
                )}
          </Text>
          <View style={S.categoryGrid}>
            {GOAL_CATEGORIES.map((x) => (
              <Pressable
                key={x}
                onPress={() => handleSelectCategory(x)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.categoryChoice,
                  pressed && S.pressedSubtle,
                ]}
              >
                <View style={S.categoryIcon}>
                  <Ionicons
                    name={goalIcon({
                      id: "",
                      name: "",
                      target: 0,
                      saved: 0,
                      targetDate: "",
                      monthly: 0,
                      category: x,
                    })}
                    size={17}
                    color={C.green}
                  />
                </View>
                <Text style={S.categoryChoiceText}>{trGoalCat(x)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={S.categorySelectedRow}>
            <Pressable
              onPress={() => {
                setCategory(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              accessibilityHint={tr(
                "Trykk for å vise alle sparetyper",
                "Tap to show all savings types",
              )}
              style={({ pressed }) => [
                S.categoryChoice,
                S.categoryChoiceOn,
                pressed && S.pressedSoft,
              ]}
            >
              <View style={[S.categoryIcon, S.categoryIconOn]}>
                <Ionicons
                  name={goalIcon({
                    id: "",
                    name: "",
                    target: 0,
                    saved: 0,
                    targetDate: "",
                    monthly: 0,
                    category,
                  })}
                  size={17}
                  color={C.white}
                />
              </View>
              <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                {trGoalCat(category)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setCategory(null)}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.categoryBackBottom,
                { marginTop: 0, marginBottom: 0 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="chevron-back" size={15} color={C.green} />
              <Text style={S.categoryBackText}>
                {tr("Bytt type", "Change type")}
              </Text>
            </Pressable>
          </View>

          {suggestions.length > 0 ? (
            <>
              <Text style={[S.formLabel, { marginTop: 6 }]}>
                {tr("Kategori", "Category")}
              </Text>
              <View style={S.expenseOptionList}>
              {suggestions.map((item) => {
                const displayLabel = trCat(item);
                const selected = isNamedInstrument
                  ? currentSubTypeLower === item.toLowerCase() ||
                    currentSubTypeLower === displayLabel.toLowerCase()
                  : (currentSubTypeLower.length > 0 &&
                      (currentSubTypeLower === item.toLowerCase() ||
                        currentSubTypeLower === displayLabel.toLowerCase())) ||
                    (currentNameLower.length > 0 &&
                      (currentNameLower === displayLabel.toLowerCase() ||
                        currentNameLower === item.toLowerCase()));
                return (
                  <Pressable
                    key={item}
                    onPress={() => {
                      if (isNamedInstrument) {
                        setField("subType", item);
                        if (!fields.name?.trim()) {
                          setTimeout(() => nameInputRef.current?.focus(), 60);
                        } else {
                          Keyboard.dismiss();
                        }
                      } else {
                        mergeFields({
                          name: displayLabel,
                          subType: item,
                        });
                        if (!fields.target && !fields.saved && !fields.monthly) {
                          setTimeout(() => primaryAmountRef.current?.focus(), 60);
                        } else {
                          Keyboard.dismiss();
                        }
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [
                      S.expenseOption,
                      selected && S.expenseOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text
                      style={[
                        S.expenseOptionText,
                        selected && S.expenseOptionTextOn,
                      ]}
                    >
                      {displayLabel}
                    </Text>
                    {selected ? (
                      <Ionicons name="checkmark" size={18} color={C.white} />
                    ) : null}
                  </Pressable>
                );
              })}
              </View>
            </>
          ) : null}

          <Text style={[S.formLabel, { marginTop: 10 }]}>{nameLabel}</Text>
          <TextInput
            ref={nameInputRef}
            value={fields.name || ""}
            onChangeText={(v) => setField("name", v)}
            onFocus={onInputFocus}
            returnKeyType="next"
            onSubmitEditing={() => {
              primaryAmountRef.current?.focus();
            }}
            placeholder={namePlaceholder}
            placeholderTextColor={C.muted}
            style={S.input}
          />

          {isBusiness ? (
            <>
              <AmountHeroField
                label={tr("Månedlig avsetning", "Monthly transfer")}
                value={fields.monthly || ""}
                onChangeText={(v) => setField("monthly", v)}
                period="month"
                inputRef={primaryAmountRef}
                onFocus={onInputFocus}
              />
              <Text style={[S.cardSub, { marginTop: -4, marginBottom: 8 }]}>
                {tr(
                  "Du kan også sette 0 kr/mnd hvis du kun vil følge saldo på en konto eller buffer.",
                  "You can also leave monthly transfer at 0 to track an account or reserve balance only.",
                )}
              </Text>
              <Text style={S.formLabel}>
                {tr(
                  "Nåværende saldo på konto / buffer (valgfritt)",
                  "Current account / reserve balance (optional)",
                )}
              </Text>
              <TextInput
                value={fields.saved || ""}
                onChangeText={(v) => setField("saved", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("F.eks. 120 000", "E.g. 120,000")}
                placeholderTextColor={C.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
                style={S.input}
              />
              {fields.saved?.trim() ? (
                <FormDateField
                  label={tr("Dato for saldo", "Balance date")}
                  value={fields.balanceDate}
                  placeholder={dateText(new Date())}
                  accessibilityLabel={tr("Velg dato for saldo", "Choose balance date")}
                  open={showBalanceDate}
                  onOpen={() => {
                    setShowDate(false);
                    setShowBalanceDate(true);
                  }}
                  onClose={() => setShowBalanceDate(false)}
                  onChange={(d) => setField("balanceDate", d)}
                />
              ) : null}
            </>
          ) : isInvestment ? (
            <>
              <View style={{ marginTop: 4, marginBottom: 12 }}>
                <View
                  style={{
                    flexDirection: "row",
                    backgroundColor: C.bg,
                    borderRadius: 13,
                    padding: 3,
                    gap: 4,
                    borderWidth: 1,
                    borderColor: C.cardHairline,
                  }}
                >
                  <Pressable
                    onPress={() => {
                      setHoldingOnly(true);
                      if (fields.monthly) setField("monthly", "");
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: holdingOnly }}
                    style={({ pressed }) => [
                      {
                        flex: 1,
                        flexDirection: "row",
                        gap: 5,
                        paddingVertical: 9,
                        paddingHorizontal: 10,
                        borderRadius: 10,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: holdingOnly ? C.white : "transparent",
                      },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="wallet-outline"
                      size={14}
                      color={holdingOnly ? C.savingBlue : C.sub}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12.5,
                        fontWeight: holdingOnly ? "800" : "600",
                        color: holdingOnly ? C.savingBlue : C.sub,
                      }}
                    >
                      {tr("Kun beholdning", "Holding only")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setHoldingOnly(false)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: !holdingOnly }}
                    style={({ pressed }) => [
                      {
                        flex: 1,
                        flexDirection: "row",
                        gap: 5,
                        paddingVertical: 9,
                        paddingHorizontal: 10,
                        borderRadius: 10,
                        alignItems: "center",
                        justifyContent: "center",
                        backgroundColor: !holdingOnly ? C.white : "transparent",
                      },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="repeat-outline"
                      size={14}
                      color={!holdingOnly ? C.green : C.sub}
                    />
                    <Text
                      numberOfLines={1}
                      style={{
                        fontSize: 12.5,
                        fontWeight: !holdingOnly ? "800" : "600",
                        color: !holdingOnly ? C.green : C.sub,
                      }}
                    >
                      {tr("Aktiv sparing", "Active saving")}
                    </Text>
                  </Pressable>
                </View>
                <Text style={[S.cardSub, { marginTop: 6 }]}>
                  {holdingOnly
                    ? tr(
                        "Viser det du allerede eier uten månedlig trekk i budsjettet.",
                        "Tracks what you already hold without a recurring monthly transfer.",
                      )
                    : tr(
                        "Fast månedlig sparing som tas med i budsjettet, i tillegg til evt. beholdning.",
                        "Recurring monthly saving included in your budget, plus optional current balance.",
                      )}
                </Text>
              </View>

              {holdingOnly ? (
                <AmountHeroField
                  label={tr("Dagens beholdning", "Current holding")}
                  value={fields.saved || ""}
                  onChangeText={(v) => setField("saved", v)}
                  period="once"
                  inputRef={primaryAmountRef}
                  onFocus={onInputFocus}
                />
              ) : (
                <>
                  <AmountHeroField
                    label={tr("Månedlig sparing", "Monthly saving")}
                    value={fields.monthly || ""}
                    onChangeText={(v) => setField("monthly", v)}
                    period="month"
                    inputRef={primaryAmountRef}
                    onFocus={onInputFocus}
                  />
                  <Text style={S.formLabel}>
                    {tr(
                      "Dagens beholdning (valgfritt)",
                      "Current balance (optional)",
                    )}
                  </Text>
                  <TextInput
                    value={fields.saved || ""}
                    onChangeText={(v) => setField("saved", groupDigits(v))}
                    onFocus={onInputFocus}
                    placeholder={tr("F.eks. 150 000", "E.g. 150,000")}
                    placeholderTextColor={C.muted}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    style={S.input}
                  />
                </>
              )}
            </>
          ) : (
            <>
              <AmountHeroField
                label={tr("Ønsket mål (målbeløp)", "Target amount")}
                value={fields.target || ""}
                onChangeText={(v) => setField("target", v)}
                period="once"
                inputRef={primaryAmountRef}
                onFocus={onInputFocus}
              />

              <Text style={S.formLabel}>
                {tr("Dagens beholdning", "Current balance")}
              </Text>
              <TextInput
                value={fields.saved || ""}
                onChangeText={(v) => setField("saved", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("F.eks. 40 000", "E.g. 40,000")}
                placeholderTextColor={C.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
                style={S.input}
              />

              {hasTargetPreview && previewColors ? (
                <View
                  style={{
                    backgroundColor: previewColors.background,
                    borderColor: previewColors.border,
                    borderWidth: 1,
                    borderRadius: 14,
                    padding: 12,
                    marginBottom: 10,
                  }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 8,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: "800",
                        color: previewColors.badgeText,
                      }}
                    >
                      {previewDone
                        ? tr("Ferdig · målet er oppnådd", "Done · goal reached")
                        : `${fmtPct(Math.min(100, previewPct), locale)} ${tr("oppnådd", "reached")}`}
                    </Text>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: C.sub,
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {previewDone
                        ? `${kr(parsedSaved)} / ${kr(parsedTarget)}`
                        : `${kr(previewRemaining)} ${tr("gjenstår", "left")}`}
                    </Text>
                  </View>
                  <Progress
                    val={Math.min(100, previewPct)}
                    color={previewColors.accent}
                  />
                </View>
              ) : null}

              <Text style={S.formLabel}>
                {tr(
                  "Fast månedlig sparing (valgfritt)",
                  "Fixed monthly saving (optional)",
                )}
              </Text>
              <TextInput
                value={fields.monthly || ""}
                onChangeText={(v) => setField("monthly", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("0 — eller f.eks. 2 000", "0 — or e.g. 2,000")}
                placeholderTextColor={C.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
                style={[S.input, { marginBottom: 4 }]}
              />
              <Text style={[S.cardSub, { marginBottom: 10 }]}>
                {previewDone
                  ? tr(
                      "Målet er allerede oppnådd — du trenger ikke fast månedlig trekk.",
                      "This goal is already reached — no monthly saving is needed.",
                    )
                  : tr(
                      "La stå tomt (0) hvis sparingen er satt på pause og du betaler inn sporadisk.",
                      "Leave blank (0) to pause monthly saving and deposit sporadically.",
                    )}
              </Text>
            </>
          )}

          {personPicker}

          <Pressable
            onPress={() => {
              setMoreOpen(!moreOpen);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
            style={({ pressed }) => [S.extraToggle, pressed && S.pressedSubtle]}
          >
            <Text style={S.extraToggleText}>
              {moreOpen
                ? tr("Skjul flere detaljer", "Hide more details")
                : tr("Flere detaljer (valgfritt)", "More details (optional)")}
            </Text>
            <Ionicons
              name={moreOpen ? "chevron-up" : "chevron-down"}
              size={17}
              color={C.green}
            />
          </Pressable>

          {moreOpen ? (
            <>
              {(isBusiness || isInvestment) ? (
                <>
                  <Text style={S.formLabel}>
                    {tr("Ønsket målbeløp (valgfritt)", "Target amount (optional)")}
                  </Text>
                  <TextInput
                    value={fields.target || ""}
                    onChangeText={(v) => setField("target", groupDigits(v))}
                    onFocus={onInputFocus}
                    placeholder={tr("Målbeløp (valgfritt)", "Target amount (optional)")}
                    placeholderTextColor={C.muted}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    style={S.input}
                  />
                </>
              ) : null}

              {!isBusiness && fields.saved?.trim() ? (
                <FormDateField
                  label={tr("Dato for beholdning", "Balance date")}
                  value={fields.balanceDate}
                  placeholder={dateText(new Date())}
                  accessibilityLabel={tr(
                    "Velg dato for beholdning",
                    "Choose balance date",
                  )}
                  open={showBalanceDate}
                  onOpen={() => {
                    setShowDate(false);
                    setShowBalanceDate(true);
                  }}
                  onClose={() => setShowBalanceDate(false)}
                  onChange={(d) => setField("balanceDate", d)}
                />
              ) : null}

              {goalUsesTargetDate(category) ? (
                <FormDateField
                  label={tr("Måldato (valgfritt)", "Target date (optional)")}
                  value={fields.date}
                  placeholder={tr("Velg måldato", "Choose target date")}
                  accessibilityLabel={tr("Velg måldato", "Choose target date")}
                  open={showDate}
                  onOpen={() => {
                    setShowBalanceDate(false);
                    setShowDate(true);
                  }}
                  onClose={() => setShowDate(false)}
                  onChange={(d) => setField("date", d)}
                />
              ) : null}
            </>
          ) : null}
        </>
      )}
    </>
  );
}
