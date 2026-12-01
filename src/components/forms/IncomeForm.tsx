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
import type { BudgetType, CustomCategories, Period } from "../../domain/types";
import { incomeGroupIcon, resolveBudgetType } from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getIncomeGroups,
  isPlaceholderCategory,
  matchCategoryInput,
  normalizeCategoryText,
} from "../../domain/categoryMatcher";
import { dateText } from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { AmountHeroField } from "./AmountHeroField";
import { CustomCategoryBanner } from "./CustomCategoryBanner";
import { FormDateField } from "./FormDateField";

export function IncomeForm({
  fields,
  setField,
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
  const { tr, trCat } = useI18n();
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
    } else if (autoOpenedRef.current) {
      autoOpenedRef.current = false;
      setIncomeGroup(null);
    }
  };

  return (
    <>
      <AmountHeroField
        label={
          isBusiness
            ? tr("Beløp (eks. mva)", "Amount (excl. VAT)")
            : isSalary
              ? tr("Utbetalt beløp", "Net amount")
              : tr("Beløp", "Amount")
        }
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", v)}
        period={incomePeriod}
        periodOptions={periodChoices}
        onSelectPeriod={setIncomePeriod}
        inputRef={amountInputRef}
        onFocus={onInputFocus}
      />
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

      <Text style={S.formLabel}>
        {isBusiness
          ? tr("Type driftsinntekt", "Revenue type")
          : tr("Inntektstype", "Income type")}
      </Text>
      <View>
        {!incomeGroup ? (
          <View style={S.categoryGrid}>
            {groups.map(([group]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setIncomeGroup(group);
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
                    size={18}
                    color={C.green}
                  />
                </View>
                <Text style={S.categoryChoiceText}>{trCat(group)}</Text>
              </Pressable>
            ))}
          </View>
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
                  "Trykk for å vise alle kategorier",
                  "Tap to show all categories",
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
                    size={18}
                    color={C.white}
                  />
                </View>
                <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                  {trCat(incomeGroup)}
                </Text>
              </Pressable>
            </View>
            <View style={S.expenseOptionList}>
              {(groups.find(([g]) => g === incomeGroup)?.[1] || []).map((t) => {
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
                        categoryInputRef.current?.focus();
                      } else if (!fields.monthly) {
                        amountInputRef.current?.focus();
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
                      <Ionicons name="checkmark" size={20} color={C.white} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </View>

      <TextInput
        ref={categoryInputRef}
        key="category-input"
        value={fields.category || ""}
        onChangeText={handleCategoryChange}
        onFocus={onInputFocus}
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
            : tr(
                "Velg over eller skriv inn her",
                "Choose above or type here",
              )
        }
        style={S.input}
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

      {incomeGroup ? (
        <Pressable
          onPress={() => {
            autoOpenedRef.current = false;
            setIncomeGroup(null);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.categoryBackBottom,
            pressed && S.pressedSubtle,
          ]}
        >
          <Ionicons name="chevron-back" size={16} color={C.green} />
          <Text style={S.categoryBackText}>
            {tr("Alle kategorier", "All categories")}
          </Text>
        </Pressable>
      ) : null}

      {isBusiness ? (
        <>
          <Text style={S.formLabel}>
            {tr("Kunde eller kilde (valgfritt)", "Client or source (optional)")}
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
              style={S.input}
            />
          ) : null}
          <TextInput
            value={fields.note || ""}
            onChangeText={(v) => setField("note", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder={tr("Notat (valgfritt)", "Note (optional)")}
            style={S.input}
          />
        </>
      ) : null}
    </>
  );
}
