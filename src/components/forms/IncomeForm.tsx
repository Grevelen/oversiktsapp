import { useRef, type ReactNode } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BudgetType, CustomCategories, Period } from "../../domain/types";
import { incomeGroupIcon, resolveBudgetType } from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getIncomeGroups,
  isPlaceholderCategory,
  matchCategoryInput,
  normalizeCategoryText,
} from "../../domain/categoryMatcher";
import {
  dateText,
  fmtPct,
  groupDigits,
  kr,
  num,
} from "../../domain/formatters";
import {
  calculateNetFromGross,
  isTaxableIncomeCategory,
} from "../../domain/savingsHistoryEngine";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { AmountHeroField } from "./AmountHeroField";
import { AmountInput } from "./AmountInput";
import { CustomCategoryBanner } from "./CustomCategoryBanner";
import { FormDateField } from "./FormDateField";

export function IncomeForm({
  fields,
  setField,
  mergeFields,
  useGrossTax,
  setUseGrossTax,
  incomeGroup,
  setIncomeGroup,
  incomePeriod,
  setIncomePeriod,
  moreOpen,
  setMoreOpen,
  showDate,
  setShowDate,
  budgetType = "personal",
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
  personPicker,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  mergeFields: (patch: Record<string, string>) => void;
  useGrossTax: boolean;
  setUseGrossTax: (v: boolean) => void;
  incomeGroup: string | null;
  setIncomeGroup: (group: string | null) => void;
  incomePeriod: Period;
  setIncomePeriod: (period: Period) => void;
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  budgetType?: BudgetType;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat, locale } = useI18n();
  const autoOpenedRef = useRef(false);
  const categoryInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
  const resolvedBudgetType = resolveBudgetType(budgetType);

  const groups = getIncomeGroups(customCategories, resolvedBudgetType);
  const suggestions = getTextSuggestions(fields.category || "", groups, trCat);
  const inputState = matchCategoryInput(
    "income",
    fields.category || "",
    customCategories,
    { preferredGroup: incomeGroup, budgetType: resolvedBudgetType },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;
  const isBusiness = resolvedBudgetType === "business";
  const isSalary =
    !isBusiness &&
    (exactMatch?.label === "Lønn" ||
      normalizeCategoryText(fields.category || "") === "lonn");
  const isTaxableIncome =
    !isBusiness &&
    isTaxableIncomeCategory(exactMatch?.label, fields.category);

  const periodChoices = isSalary
    ? ([
        ["month", tr("Månedslønn", "Monthly")],
        ["year", tr("Årslønn", "Annual")],
        ["once", tr("Enkeltpost", "One-time")],
      ] as const)
    : ([
        ["month", tr("Måned", "Month")],
        ["quarter", tr("Kvartal", "Quarter")],
        ["year", tr("År", "Year")],
        ["once", isBusiness ? tr("Enkeltfaktura", "One-time") : tr("Enkeltpost", "One-time")],
      ] as const);

  const handleCategoryChange = (v: string) => {
    setField("category", v);
    const nextState = matchCategoryInput("income", v, customCategories, {
      preferredGroup: incomeGroup,
      budgetType: resolvedBudgetType,
    });
    if (nextState.status === "matched" && nextState.match.group) {
      if (incomeGroup !== nextState.match.group) {
        autoOpenedRef.current = true;
        setIncomeGroup(nextState.match.group);
      }
      if (
        !isBusiness &&
        nextState.match.label === "Lønn" &&
        incomePeriod === "quarter"
      ) {
        setIncomePeriod("month");
      }
    }
  };

  const parsedGross = num(fields.grossAmount || "");
  const parsedTaxRate = num(fields.taxRate || "");
  const grossCalc = calculateNetFromGross(parsedGross, parsedTaxRate);

  const handleGrossChange = (formatted: string) => {
    const nextGross = num(formatted);
    const nextTax = num(fields.taxRate || "");
    if (nextGross > 0) {
      const { net } = calculateNetFromGross(nextGross, nextTax);
      mergeFields({
        grossAmount: formatted,
        monthly: net > 0 ? groupDigits(String(net)) : "",
      });
    } else {
      mergeFields({ grossAmount: formatted, monthly: "" });
    }
  };

  const handleTaxRateChange = (raw: string) => {
    const clean = raw
      .replace(/%/g, "")
      .replace(/[^0-9.,]/g, "")
      .slice(0, 5);
    const nextTax = num(clean);
    const nextGross = num(fields.grossAmount || "");
    if (nextGross > 0) {
      const { net } = calculateNetFromGross(nextGross, nextTax);
      mergeFields({
        taxRate: clean,
        monthly: net > 0 ? groupDigits(String(net)) : "",
      });
    } else {
      setField("taxRate", clean);
    }
  };

  const periodUnitLabel =
    incomePeriod === "year"
      ? tr("år", "yr")
      : incomePeriod === "quarter"
        ? tr("kv.", "qtr")
        : incomePeriod === "once"
          ? ""
          : tr("mnd", "mo");

  const activeGroupItems = incomeGroup
    ? groups.find(([g]) => g === incomeGroup)?.[1] || []
    : [];
  const showOptionList =
    activeGroupItems.length > 0 &&
    !activeGroupItems.every((t) => isPlaceholderCategory(t));

  return (
    <>
      <Text style={[S.formLabel, { marginTop: 2 }]}>
        {isBusiness
          ? tr("Type driftsinntekt", "Revenue type")
          : tr("Type inntekt", "Income type")}
      </Text>

      {!incomeGroup ? (
        <>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {isBusiness
              ? tr(
                  "Velg type driftsinntekt først, så tilpasses undermeny og felter automatisk.",
                  "Choose a revenue type first to see sub-options and tailored fields.",
                )
              : tr(
                  "Velg inntektstype først, så tilpasses undermeny og felter automatisk.",
                  "Choose an income type first to see sub-options and tailored fields.",
                )}
          </Text>
          <View style={S.categoryGrid}>
            {groups.map(([group, items]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setIncomeGroup(group);
                  if (items.every((t) => isPlaceholderCategory(t))) {
                    setTimeout(() => categoryInputRef.current?.focus(), 60);
                  }
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.categoryChoice,
                  pressed && S.pressedSubtle,
                ]}
              >
                <View style={S.categoryIcon}>
                  <Ionicons
                    name={incomeGroupIcon(group)}
                    size={17}
                    color={C.green}
                  />
                </View>
                <Text style={S.categoryChoiceText}>{trCat(group)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={S.categorySelectedRow}>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setIncomeGroup(null);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              accessibilityHint={tr(
                "Trykk for å vise alle inntektstyper",
                "Tap to show all income types",
              )}
              style={({ pressed }) => [
                S.categoryChoice,
                S.categoryChoiceOn,
                pressed && S.pressedSoft,
              ]}
            >
              <View style={[S.categoryIcon, S.categoryIconOn]}>
                <Ionicons
                  name={incomeGroupIcon(incomeGroup)}
                  size={17}
                  color={C.white}
                />
              </View>
              <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                {trCat(incomeGroup)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setIncomeGroup(null);
              }}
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

          {showOptionList ? (
            <>
              <Text style={[S.formLabel, { marginTop: 6 }]}>
                {tr("Kategori", "Category")}
              </Text>
              <View style={S.expenseOptionList}>
                {activeGroupItems.map((t) => {
                  const isSelected =
                    !isPlaceholderCategory(t) &&
                    exactMatch?.group === incomeGroup &&
                    exactMatch?.label === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        autoOpenedRef.current = false;
                        const placeholder = isPlaceholderCategory(t);
                        setField("category", placeholder ? "" : trCat(t));
                        if (t === "Lønn" && incomePeriod === "quarter") {
                          setIncomePeriod("month");
                        }
                        if (placeholder) {
                          setTimeout(
                            () => categoryInputRef.current?.focus(),
                            60,
                          );
                        } else if (!fields.monthly) {
                          setTimeout(() => amountInputRef.current?.focus(), 60);
                        } else {
                          Keyboard.dismiss();
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      style={({ pressed }) => [
                        S.expenseOption,
                        isSelected && S.expenseOptionOn,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Text
                        style={[
                          S.expenseOptionText,
                          isSelected && S.expenseOptionTextOn,
                        ]}
                      >
                        {trCat(t)}
                      </Text>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={18} color={C.white} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <TextInput
            ref={categoryInputRef}
            key="category-input"
            value={fields.category || ""}
            onChangeText={handleCategoryChange}
            onFocus={onInputFocus}
            accessibilityLabel={
              isBusiness
                ? tr("Navn på driftsinntekt", "Revenue name")
                : tr("Navn på inntekt", "Income name")
            }
            returnKeyType={fields.monthly ? "done" : "next"}
            onSubmitEditing={() => {
              if (!fields.monthly) amountInputRef.current?.focus();
            }}
            placeholder={
              resolvedBudgetType === "business"
                ? tr(
                    "F.eks. Varesalg, Fakturering eller Tilskudd",
                    "E.g. Product sales, Invoicing, or Grant",
                  )
                : showOptionList
                  ? tr(
                      "Velg over eller skriv inn her",
                      "Choose above or type here",
                    )
                  : tr("Skriv inn navn", "Enter name")
            }
            placeholderTextColor={C.muted}
            style={[S.input, { marginTop: showOptionList ? 8 : 4 }]}
          />

          <TextSuggestions
            query={fields.category || ""}
            groups={groups}
            suggestions={suggestions}
            onSelect={({ group, label }) => {
              autoOpenedRef.current = false;
              setIncomeGroup(group);
              setField("category", trCat(label));
              if (label === "Lønn" && incomePeriod === "quarter") {
                setIncomePeriod("month");
              }
              if (!fields.monthly) {
                amountInputRef.current?.focus();
              } else {
                Keyboard.dismiss();
              }
            }}
          />

          {inputState.status === "custom" ? (
            <CustomCategoryBanner
              kind="income"
              label={inputState.label}
              canSave={inputState.canSave}
              hasSuggestions={suggestions.length > 0}
              onSave={
                onSaveCustomCategory
                  ? (label) => {
                      onSaveCustomCategory(label);
                      autoOpenedRef.current = false;
                      setIncomeGroup(CUSTOM_CATEGORY_GROUP);
                    }
                  : undefined
              }
            />
          ) : null}

          <AmountHeroField
            label={
              isBusiness
                ? tr("Beløp (eks. mva)", "Amount (excl. VAT)")
                : isTaxableIncome && useGrossTax
                  ? tr("Beregnet utbetalt (netto)", "Calculated net payout")
                  : isSalary
                    ? tr("Utbetalt beløp", "Net amount")
                    : tr("Beløp", "Amount")
            }
            value={fields.monthly || ""}
            onChangeText={(v) => {
              if (useGrossTax) {
                setUseGrossTax(false);
                mergeFields({ monthly: v, grossAmount: "", taxRate: "" });
              } else {
                setField("monthly", v);
              }
            }}
            period={incomePeriod}
            periodOptions={periodChoices}
            onSelectPeriod={setIncomePeriod}
            inputRef={amountInputRef}
            onFocus={onInputFocus}
          />

          {isTaxableIncome ? (
            <View style={{ marginTop: -2, marginBottom: 12 }}>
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
                  onPress={() => setUseGrossTax(false)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: !useGrossTax }}
                  style={({ pressed }) => [
                    {
                      flex: 1,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: !useGrossTax ? C.white : "transparent",
                    },
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 12.5,
                      fontWeight: !useGrossTax ? "800" : "600",
                      color: !useGrossTax ? C.green : C.sub,
                    }}
                  >
                    {tr("Netto (utbetalt)", "Net (take-home)")}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setUseGrossTax(true)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: useGrossTax }}
                  style={({ pressed }) => [
                    {
                      flex: 1,
                      flexDirection: "row",
                      gap: 5,
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: useGrossTax ? C.white : "transparent",
                    },
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons
                    name="calculator-outline"
                    size={14}
                    color={useGrossTax ? C.green : C.sub}
                  />
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 12.5,
                      fontWeight: useGrossTax ? "800" : "600",
                      color: useGrossTax ? C.green : C.sub,
                    }}
                  >
                    {isSalary
                      ? tr("Fra bruttolønn", "From gross salary")
                      : tr("Fra brutto", "From gross")}
                  </Text>
                </Pressable>
              </View>

              {useGrossTax ? (
                <View
                  style={[
                    S.personInfoCard,
                    { marginTop: 8, marginBottom: 0, padding: 12 },
                  ]}
                >
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    <View style={{ flex: 1.45 }}>
                      <Text
                        style={[
                          S.formLabel,
                          { marginTop: 0, marginBottom: 5, fontSize: 12 },
                        ]}
                      >
                        {isSalary
                          ? tr("Bruttolønn", "Gross salary")
                          : tr("Bruttobeløp", "Gross amount")}
                        {periodUnitLabel ? ` (/${periodUnitLabel})` : ""}
                      </Text>
                      <AmountInput
                        value={fields.grossAmount || ""}
                        onChangeText={handleGrossChange}
                        onFocus={onInputFocus}
                        placeholder={
                          incomePeriod === "year"
                            ? tr("F.eks. 650 000", "E.g. 650,000")
                            : tr("F.eks. 55 000", "E.g. 55,000")
                        }
                        placeholderTextColor={C.muted}
                        style={[S.input, { marginBottom: 0 }]}
                      />
                    </View>
                    <View style={{ flex: 0.95 }}>
                      <Text
                        style={[
                          S.formLabel,
                          { marginTop: 0, marginBottom: 5, fontSize: 12 },
                        ]}
                      >
                        {tr("Skattesats", "Tax rate")}
                      </Text>
                      <View
                        style={[
                          S.input,
                          {
                            flexDirection: "row",
                            alignItems: "center",
                            paddingVertical: 0,
                            paddingRight: 12,
                            marginBottom: 0,
                          },
                        ]}
                      >
                        <TextInput
                          value={fields.taxRate || ""}
                          onChangeText={handleTaxRateChange}
                          onFocus={onInputFocus}
                          keyboardType="decimal-pad"
                          returnKeyType={Platform.OS === "ios" ? "default" : "done"}
                          placeholder="-"
                          placeholderTextColor={C.muted}
                          style={{
                            flex: 1,
                            paddingVertical: 13,
                            fontSize: 15,
                            color: C.ink,
                          }}
                        />
                        <Text
                          style={{
                            fontSize: 15,
                            fontWeight: "800",
                            color: fields.taxRate?.trim() ? C.green : C.muted,
                            marginLeft: 4,
                          }}
                        >
                          %
                        </Text>
                      </View>
                    </View>
                  </View>

                  {parsedGross > 0 ? (
                    <View
                      style={{
                        flexDirection: "row",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                        marginTop: 10,
                        paddingTop: 9,
                        borderTopWidth: 1,
                        borderTopColor: C.cardHairline,
                      }}
                    >
                      <Text style={{ fontSize: 12, color: C.sub }}>
                        {tr("Skatt", "Tax")} (
                        {fmtPct(grossCalc.clampedTaxRate, locale)}):{" "}
                        <Text style={{ fontWeight: "700", color: C.ink }}>
                          -{kr(grossCalc.taxAmount)}
                        </Text>
                      </Text>
                      <Text
                        style={{
                          fontSize: 12.5,
                          fontWeight: "800",
                          color: C.green,
                        }}
                      >
                        {tr("Netto", "Net")}: {kr(grossCalc.net)}
                        {periodUnitLabel ? `/${periodUnitLabel}` : ""}
                      </Text>
                    </View>
                  ) : (
                    <Text style={[S.cardSub, { marginTop: 8 }]}>
                      {tr(
                        "Skriv inn bruttolønn og skattesats, så beregnes utbetalt beløp automatisk.",
                        "Enter gross amount and tax rate to calculate your net payout automatically.",
                      )}
                    </Text>
                  )}
                </View>
              ) : null}
            </View>
          ) : null}

          {isBusiness ? (
            <Text style={[S.cardSub, { marginTop: -4, marginBottom: 8 }]}>
              {tr(
                "Før inntekter eks. mva. MVA-avsetning følges under Likviditet.",
                "Record revenue excl. VAT. Track VAT reserves under Liquidity.",
              )}
            </Text>
          ) : null}

          {incomePeriod === "once" ? (
            <FormDateField
              label={
                isBusiness
                  ? tr(
                      "Fakturadato (gjelder for den måneden)",
                      "Invoice date (applies to that month)",
                    )
                  : tr(
                      "Dato (gjelder for den måneden)",
                      "Date (applies to that month)",
                    )
              }
              value={fields.date}
              placeholder={dateText(new Date())}
              accessibilityLabel={tr(
                "Velg dato for enkeltpost",
                "Choose date for one-time item",
              )}
              open={showDate}
              onOpen={() => setShowDate(true)}
              onClose={() => setShowDate(false)}
              onChange={(d) => setField("date", d)}
            />
          ) : null}

          {isBusiness ? (
            <>
              <Text style={S.formLabel}>
                {tr(
                  "Kunde eller kilde (valgfritt)",
                  "Client or source (optional)",
                )}
              </Text>
              <TextInput
                value={fields.origin || ""}
                onChangeText={(v) => setField("origin", v)}
                onFocus={onInputFocus}
                returnKeyType="done"
                placeholder={tr(
                  "F.eks. kundenavn, prosjekt eller oppdragsgiver",
                  "E.g. client name, project, or payer",
                )}
                placeholderTextColor={C.muted}
                style={S.input}
              />
            </>
          ) : null}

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
              {!isBusiness ? (
                <TextInput
                  value={fields.origin || ""}
                  onChangeText={(v) => setField("origin", v)}
                  onFocus={onInputFocus}
                  returnKeyType="done"
                  placeholder={tr(
                    "Utbetaler eller kilde (valgfritt)",
                    "Payer or source (optional)",
                  )}
                  placeholderTextColor={C.muted}
                  style={S.input}
                />
              ) : null}
              <TextInput
                value={fields.note || ""}
                onChangeText={(v) => setField("note", v)}
                onFocus={onInputFocus}
                returnKeyType="done"
                placeholder={tr("Notat (valgfritt)", "Note (optional)")}
                placeholderTextColor={C.muted}
                style={S.input}
              />
            </>
          ) : null}
        </>
      )}
    </>
  );
}
