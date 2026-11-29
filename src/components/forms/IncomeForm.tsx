import { useRef, type ReactNode } from "react";
import {
  LayoutAnimation,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CustomCategories, Period } from "../../domain/types";
import { incomeGroupIcon } from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getIncomeGroups,
  isPlaceholderCategory,
  matchCategoryInput,
  normalizeCategoryText,
} from "../../domain/categoryMatcher";
import {
  dateText,
  groupDigits,
  kr,
  num,
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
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
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const categoryInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);

  const groups = getIncomeGroups(customCategories);
  const suggestions = getTextSuggestions(fields.category || "", groups, trCat);
  const inputState = matchCategoryInput(
    "income",
    fields.category || "",
    customCategories,
    { preferredGroup: incomeGroup },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;
  const isSalary =
    exactMatch?.label === "Lønn" ||
    normalizeCategoryText(fields.category || "") === "lonn";

  const periodChoices = isSalary
    ? ([
        ["month", tr("Månedslønn", "Monthly salary")],
        ["year", tr("Årslønn", "Annual salary")],
        ["once", tr("Enkeltpost", "One-time")],
      ] as const)
    : ([
        ["month", tr("Per måned", "Per month")],
        ["quarter", tr("Per kvartal", "Per quarter")],
        ["year", tr("Per år", "Per year")],
        ["once", tr("Enkeltpost", "One-time")],
      ] as const);

  const handleCategoryChange = (v: string) => {
    setField("category", v);
    const nextState = matchCategoryInput("income", v, customCategories, {
      preferredGroup: incomeGroup,
    });
    if (nextState.status === "matched" && nextState.match.group) {
      if (incomeGroup !== nextState.match.group) {
        autoOpenedRef.current = true;
        setIncomeGroup(nextState.match.group);
      }
      if (nextState.match.label === "Lønn" && incomePeriod === "quarter") {
        setIncomePeriod("month");
      }
    } else if (autoOpenedRef.current) {
      autoOpenedRef.current = false;
      setIncomeGroup(null);
    }
  };

  const parsedAmount = num(fields.monthly);
  const monthlyPreview =
    parsedAmount > 0 && (incomePeriod === "year" || incomePeriod === "quarter")
      ? Math.round(periodToMonthly(parsedAmount, incomePeriod))
      : 0;

  return (
    <>
      <Text style={S.formLabel}>{tr("Inntektstype", "Income type")}</Text>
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
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setIncomeGroup(null);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.categoryBack,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="chevron-back" size={18} color={C.green} />
              <Text style={S.categoryBackText}>
                {tr("Alle kategorier", "All categories")}
              </Text>
            </Pressable>
            <Text style={S.expenseSelectedTitle}>{trCat(incomeGroup)}</Text>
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
                      setField("category", placeholder ? "" : t);
                      if (t === "Lønn" && incomePeriod === "quarter") {
                        setIncomePeriod("month");
                      }
                      if (placeholder) {
                        categoryInputRef.current?.focus();
                      } else if (!fields.monthly) {
                        amountInputRef.current?.focus();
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
        returnKeyType="next"
        onSubmitEditing={() => amountInputRef.current?.focus()}
        placeholder={tr(
          "Velg over eller skriv inn her",
          "Choose above or type here",
        )}
        style={S.input}
      />

      <TextSuggestions
        query={fields.category || ""}
        groups={groups}
        suggestions={suggestions}
        onSelect={({ group, label }) => {
          autoOpenedRef.current = false;
          setIncomeGroup(group);
          setField("category", label);
          if (label === "Lønn" && incomePeriod === "quarter") {
            setIncomePeriod("month");
          }
          if (!fields.monthly) amountInputRef.current?.focus();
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

      <Text style={S.formLabel}>{tr("Beløpet gjelder", "Frequency")}</Text>
      <View style={S.chips}>
        {periodChoices.map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => setIncomePeriod(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: incomePeriod === v }}
            style={({ pressed }) => [
              S.chip,
              incomePeriod === v && S.chipOn,
              pressed && S.pressedSubtle,
            ]}
          >
            <Text style={[S.chipText, incomePeriod === v && S.chipTextOn]}>
              {l}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        ref={amountInputRef}
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder={
          incomePeriod === "once"
            ? tr("Beløp (enkeltpost)", "Amount (one-time)")
            : incomePeriod === "year"
              ? isSalary
                ? tr("Beløp utbetalt per år", "Net amount per year")
                : tr("Beløp per år", "Amount per year")
              : incomePeriod === "quarter"
                ? tr("Beløp per kvartal", "Amount per quarter")
                : isSalary
                  ? tr("Beløp utbetalt per måned", "Net amount per month")
                  : tr("Beløp per måned", "Amount per month")
        }
        keyboardType="decimal-pad"
        returnKeyType="done"
        style={S.input}
      />

      {monthlyPreview > 0 ? (
        <Text style={S.periodPreviewText}>
          = {kr(monthlyPreview)}/{tr("mnd", "mo")}
        </Text>
      ) : null}

      {incomePeriod === "once" ? (
        <FormDateField
          label={tr(
            "Dato (gjelder for den måneden)",
            "Date (applies to that month)",
          )}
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

      {personPicker}

      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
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
