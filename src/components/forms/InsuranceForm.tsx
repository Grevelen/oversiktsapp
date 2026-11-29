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
import type {
  CustomCategories,
  InsuredValueUnit,
  Period,
} from "../../domain/types";
import { INSURANCE_PROVIDERS } from "../../domain/catalogs";
import {
  getInsuranceTypes,
  isPlaceholderCategory,
  matchCategoryInput,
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

export function InsuranceForm({
  fields,
  setField,
  insurancePeriod,
  setInsurancePeriod,
  moreInsurance,
  setMoreInsurance,
  insuredValueUnit,
  setInsuredValueUnit,
  customInsuranceSelected,
  setCustomInsuranceSelected,
  showStartDate,
  setShowStartDate,
  showExpiryDate,
  setShowExpiryDate,
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  insurancePeriod: Period;
  setInsurancePeriod: (period: Period) => void;
  moreInsurance: boolean;
  setMoreInsurance: (v: boolean) => void;
  insuredValueUnit: InsuredValueUnit;
  setInsuredValueUnit: (unit: InsuredValueUnit) => void;
  customInsuranceSelected: boolean;
  setCustomInsuranceSelected: (v: boolean) => void;
  showStartDate: boolean;
  setShowStartDate: (v: boolean) => void;
  showExpiryDate: boolean;
  setShowExpiryDate: (v: boolean) => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
}) {
  const { currency, trCat } = useI18n();
  const insuranceTypes = getInsuranceTypes(customCategories);
  const suggestionGroups: [string, string[]][] = [
    ["Forsikringer", insuranceTypes],
  ];
  const suggestions = getTextSuggestions(
    fields.name || "",
    suggestionGroups,
    trCat,
  );
  const inputState = matchCategoryInput(
    "insurance",
    fields.name || "",
    customCategories,
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;

  return (
    <>
      <Text style={S.formLabel}>Type forsikring</Text>
      <View style={S.suggestionWrap}>
        {insuranceTypes.map((t) => {
          const isPlaceholder = isPlaceholderCategory(t);
          const isMatched = !isPlaceholder && exactMatch?.label === t;
          const isOtherSelected =
            isPlaceholder &&
            customInsuranceSelected &&
            inputState.status !== "matched";
          const isSelected = isMatched || isOtherSelected;

          return (
            <Pressable
              key={t}
              onPress={() => {
                setCustomInsuranceSelected(isPlaceholder);
                setField("name", isPlaceholder ? "" : t);
              }}
              style={[S.suggestionChip, isSelected && S.suggestionChipOn]}
            >
              <Text
                style={[S.suggestionText, isSelected && S.suggestionTextOn]}
              >
                {trCat(t)}
              </Text>
              {isMatched ? (
                <Ionicons name="checkmark" size={16} color={C.white} />
              ) : null}
            </Pressable>
          );
        })}
      </View>

      <TextInput
        key="category-input"
        value={fields.name || ""}
        onChangeText={(v) => {
          const nextState = matchCategoryInput(
            "insurance",
            v,
            customCategories,
          );
          setCustomInsuranceSelected(nextState.status === "custom");
          setField("name", v);
        }}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Velg over eller skriv inn her"
        style={S.input}
      />

      <TextSuggestions
        query={fields.name || ""}
        groups={suggestionGroups}
        suggestions={suggestions}
        onSelect={({ label }) => {
          setCustomInsuranceSelected(false);
          setField("name", label);
        }}
      />

      {inputState.status === "custom" ? (
        <CustomCategoryBanner
          kind="insurance"
          label={inputState.label}
          canSave={inputState.canSave}
          hasSuggestions={suggestions.length > 0}
          onSave={
            onSaveCustomCategory
              ? (label) => {
                  onSaveCustomCategory(label);
                  setCustomInsuranceSelected(false);
                }
              : undefined
          }
        />
      ) : null}

      <Text style={S.formLabel}>Forsikringsselskap</Text>
      <View style={S.suggestionWrap}>
        {INSURANCE_PROVIDERS.map((t) => (
          <Pressable
            key={t}
            onPress={() => setField("provider", t === "Annet selskap" ? "" : t)}
            style={[
              S.suggestionChip,
              fields.provider === t && S.suggestionChipOn,
            ]}
          >
            <Text
              style={[
                S.suggestionText,
                fields.provider === t && S.suggestionTextOn,
              ]}
            >
              {t}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={fields.provider || ""}
        onChangeText={(v) => setField("provider", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Velg over eller skriv inn her"
        style={S.input}
      />

      <Text style={S.formLabel}>Premien gjelder</Text>
      <View style={S.chips}>
        {(
          [
            ["month", "Per måned"],
            ["quarter", "Per kvartal"],
            ["year", "Per år"],
          ] as const
        ).map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => setInsurancePeriod(v)}
            style={[S.chip, insurancePeriod === v && S.chipOn]}
          >
            <Text style={[S.chipText, insurancePeriod === v && S.chipTextOn]}>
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
          insurancePeriod === "quarter"
            ? "Premie per kvartal"
            : insurancePeriod === "year"
              ? "Premie per år"
              : "Premie per måned"
        }
        keyboardType="decimal-pad"
        style={S.input}
      />

      {num(fields.monthly) > 0 &&
      (insurancePeriod === "quarter" || insurancePeriod === "year") ? (
        <Text style={S.periodPreviewText}>
          = {kr(Math.round(periodToMonthly(num(fields.monthly), insurancePeriod)))}/mnd
        </Text>
      ) : null}

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Notat (valgfritt)"
        style={S.input}
      />

      <Pressable
        onPress={() => setMoreInsurance(!moreInsurance)}
        style={S.moreButton}
      >
        <Text style={S.moreButtonText}>
          {moreInsurance ? "Skjul detaljer" : "Flere detaljer"}
        </Text>
      </Pressable>

      {moreInsurance ? (
        <>
          <TextInput
            value={fields.bonus || ""}
            onChangeText={(v) => setField("bonus", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder="Bonus"
            style={S.input}
          />
          <TextInput
            value={fields.coverageType || ""}
            onChangeText={(v) => setField("coverageType", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder="Dekningstype"
            style={S.input}
          />
          <Text style={S.formLabel}>Forsikringssum</Text>
          {currency === "NOK" ? (
            <View style={S.chips}>
              {(["kr", "G"] as InsuredValueUnit[]).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setInsuredValueUnit(v)}
                  style={[S.chip, insuredValueUnit === v && S.chipOn]}
                >
                  <Text
                    style={[S.chipText, insuredValueUnit === v && S.chipTextOn]}
                  >
                    {v}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <TextInput
            value={fields.insuredValue || ""}
            onChangeText={(v) => setField("insuredValue", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={
              insuredValueUnit === "G"
                ? "Antall G"
                : "Forsikringssum i kroner"
            }
            keyboardType="decimal-pad"
            style={S.input}
          />
          <TextInput
            value={fields.deductible || ""}
            onChangeText={(v) => setField("deductible", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder="Egenandel"
            keyboardType="decimal-pad"
            style={S.input}
          />

          <Text style={S.formLabel}>Tegningsdato</Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setShowStartDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Velg tegningsdato"
            style={S.datePickerButton}
          >
            <Text
              style={
                fields.startDate ? S.datePickerValue : S.datePickerPlaceholder
              }
            >
              {fields.startDate || "Velg tegningsdato"}
            </Text>
            <Ionicons name="calendar-outline" size={21} color={C.green} />
          </Pressable>
          {showStartDate ? (
            <DateTimePicker
              value={parseDate(fields.startDate) || new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onValueChange={(_, d) => {
                if (d) setField("startDate", dateText(d));
              }}
              onDismiss={() => setShowStartDate(false)}
            />
          ) : null}

          <Text style={S.formLabel}>Fornyelses-/utløpsdato</Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setShowExpiryDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Velg fornyelses- eller utløpsdato"
            style={S.datePickerButton}
          >
            <Text
              style={
                fields.expiryDate ? S.datePickerValue : S.datePickerPlaceholder
              }
            >
              {fields.expiryDate || "Velg fornyelses-/utløpsdato"}
            </Text>
            <Ionicons name="calendar-outline" size={21} color={C.green} />
          </Pressable>
          {showExpiryDate ? (
            <DateTimePicker
              value={parseDate(fields.expiryDate) || new Date()}
              mode="date"
              display={Platform.OS === "ios" ? "spinner" : "default"}
              onValueChange={(_, d) => {
                if (d) setField("expiryDate", dateText(d));
              }}
              onDismiss={() => setShowExpiryDate(false)}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
