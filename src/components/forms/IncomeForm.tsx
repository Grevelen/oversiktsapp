import { useRef, useState } from "react";
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import type { CustomCategories, Period } from "../../domain/types";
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
  parseDate,
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { CustomCategoryBanner } from "./CustomCategoryBanner";

export function IncomeForm({
  fields,
  setField,
  incomeGroup,
  setIncomeGroup,
  incomePeriod,
  setIncomePeriod,
  showDate,
  setShowDate,
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  incomeGroup: string | null;
  setIncomeGroup: (group: string | null) => void;
  incomePeriod: Period;
  setIncomePeriod: (period: Period) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
}) {
  const { tr, trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const categoryInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
  const [moreOpen, setMoreOpen] = useState(
    Boolean(fields.origin || fields.note),
  );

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
                style={({ pressed }) => [
                  S.categoryChoice,
                  pressed && S.pressedSubtle,
                ]}
              >
                {group === CUSTOM_CATEGORY_GROUP ? (
                  <View style={S.categoryIcon}>
                    <Ionicons
                      name="bookmark-outline"
                      size={16}
                      color={C.green}
                    />
                  </View>
                ) : null}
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
              style={S.categoryBack}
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
        style={S.input}
      />

      {monthlyPreview > 0 ? (
        <Text style={S.periodPreviewText}>
          = {kr(monthlyPreview)}/{tr("mnd", "mo")}
        </Text>
      ) : null}

      {incomePeriod === "once" ? (
        <>
          <Text style={S.formLabel}>
            {tr("Dato (gjelder for den måneden)", "Date (applies to that month)")}
          </Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setShowDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={tr(
              "Velg dato for enkeltpost",
              "Choose date for one-time item",
            )}
            style={S.datePickerButton}
          >
            <Text
              style={fields.date ? S.datePickerValue : S.datePickerPlaceholder}
            >
              {fields.date || dateText(new Date())}
            </Text>
            <Ionicons name="calendar-outline" size={21} color={C.green} />
          </Pressable>
          {showDate ? (
            <>
              {Platform.OS === "ios" ? (
                <View style={S.datePickerDoneRow}>
                  <Pressable
                    onPress={() => setShowDate(false)}
                    style={S.datePickerDoneBtn}
                  >
                    <Text style={S.datePickerDoneText}>
                      {tr("Ferdig", "Done")}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              <DateTimePicker
                value={parseDate(fields.date) || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onValueChange={(_, d) => {
                  if (d) setField("date", dateText(d));
                }}
                onDismiss={() => setShowDate(false)}
              />
            </>
          ) : null}
        </>
      ) : null}

      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setMoreOpen((v) => !v);
        }}
        style={S.extraToggle}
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
