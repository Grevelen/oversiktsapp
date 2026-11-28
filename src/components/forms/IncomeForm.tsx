import { useRef } from "react";
import {
  Keyboard,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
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
import { dateText, groupDigits, parseDate } from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { TextSuggestions } from "../Common";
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
  const autoOpenedRef = useRef(false);
  const groups = getIncomeGroups(customCategories);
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
        ["month", "Månedslønn"],
        ["year", "Årslønn"],
        ["once", "Enkeltpost"],
      ] as const)
    : ([
        ["month", "Per måned"],
        ["quarter", "Per kvartal"],
        ["year", "Per år"],
        ["once", "Enkeltpost"],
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

  return (
    <>
      <Text style={S.formLabel}>Inntektstype</Text>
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
                style={S.categoryChoice}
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
                <Text style={S.categoryChoiceText}>{group}</Text>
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
              <Text style={S.categoryBackText}>Alle kategorier</Text>
            </Pressable>
            <Text style={S.expenseSelectedTitle}>{incomeGroup}</Text>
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
                      setField("category", isPlaceholderCategory(t) ? "" : t);
                      if (t === "Lønn" && incomePeriod === "quarter") {
                        setIncomePeriod("month");
                      }
                    }}
                    style={[S.expenseOption, isSelected && S.expenseOptionOn]}
                  >
                    <Text
                      style={[
                        S.expenseOptionText,
                        isSelected && S.expenseOptionTextOn,
                      ]}
                    >
                      {t}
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
        key="category-input"
        value={fields.category || ""}
        onChangeText={handleCategoryChange}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Velg over eller skriv inn her"
        style={S.input}
      />

      <TextSuggestions
        query={fields.category || ""}
        groups={groups}
        onSelect={({ group, label }) => {
          autoOpenedRef.current = false;
          setIncomeGroup(group);
          setField("category", label);
          if (label === "Lønn" && incomePeriod === "quarter") {
            setIncomePeriod("month");
          }
        }}
      />

      {inputState.status === "custom" ? (
        <CustomCategoryBanner
          kind="income"
          label={inputState.label}
          canSave={inputState.canSave}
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

      <Text style={S.formLabel}>Beløpet gjelder</Text>
      <View style={S.chips}>
        {periodChoices.map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => setIncomePeriod(v)}
            style={[S.chip, incomePeriod === v && S.chipOn]}
          >
            <Text style={[S.chipText, incomePeriod === v && S.chipTextOn]}>
              {l}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder={
          incomePeriod === "once"
            ? "Beløp (enkeltpost)"
            : incomePeriod === "year"
              ? isSalary
                ? "Beløp utbetalt per år"
                : "Beløp per år"
              : incomePeriod === "quarter"
                ? "Beløp per kvartal"
                : isSalary
                  ? "Beløp utbetalt per måned"
                  : "Beløp per måned"
        }
        keyboardType="decimal-pad"
        style={S.input}
      />

      {incomePeriod === "once" ? (
        <>
          <Text style={S.formLabel}>Dato (gjelder for den måneden)</Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setShowDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Velg dato for enkeltpost"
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
            <DateTimePicker
              value={parseDate(fields.date) || new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onValueChange={(_, d) => {
                if (d) setField("date", dateText(d));
              }}
              onDismiss={() => setShowDate(false)}
            />
          ) : null}
        </>
      ) : null}

      <TextInput
        value={fields.origin || ""}
        onChangeText={(v) => setField("origin", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Utbetaler eller kilde (valgfritt)"
        style={S.input}
      />

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Notat (valgfritt)"
        style={S.input}
      />
    </>
  );
}
