import { useRef, type ReactNode } from "react";
import {
  Keyboard,
  LayoutAnimation,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  CustomCategories,
  InsuredValueUnit,
  Period,
} from "../../domain/types";
import { INSURANCE_PROVIDERS, insIcon } from "../../domain/catalogs";
import {
  getInsuranceTypes,
  isPlaceholderCategory,
  matchCategoryInput,
} from "../../domain/categoryMatcher";
import { groupDigits } from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { InfoSectionHeader } from "../InfoTip";
import { AmountHeroField } from "./AmountHeroField";
import { CustomCategoryBanner } from "./CustomCategoryBanner";
import { FormDateField } from "./FormDateField";

export function InsuranceForm({
  fields,
  setField,
  insurancePeriod,
  setInsurancePeriod,
  moreOpen,
  setMoreOpen,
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
  personPicker,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  insurancePeriod: Period;
  setInsurancePeriod: (period: Period) => void;
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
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
  personPicker?: ReactNode;
}) {
  const { currency, tr, trCat } = useI18n();
  const nameInputRef = useRef<TextInputInstance>(null);
  const providerInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);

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
      <AmountHeroField
        label={tr("Premie", "Premium")}
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", v)}
        period={insurancePeriod}
        periodOptions={[
          ["month", tr("Måned", "Month")],
          ["quarter", tr("Kvartal", "Quarter")],
          ["year", tr("År", "Year")],
        ]}
        onSelectPeriod={setInsurancePeriod}
        inputRef={amountInputRef}
        onFocus={onInputFocus}
      />

      <Text style={S.formLabel}>
        {tr("Type forsikring", "Insurance type")}
      </Text>
      <View style={S.categoryGrid}>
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
                setField("name", isPlaceholder ? "" : trCat(t));
                if (isPlaceholder) {
                  nameInputRef.current?.focus();
                } else {
                  Keyboard.dismiss();
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              style={({ pressed }) => [
                S.categoryChoice,
                isSelected && S.categoryChoiceOn,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={[S.categoryIcon, isSelected && S.categoryIconOn]}>
                <Ionicons
                  name={
                    isPlaceholder
                      ? "ellipsis-horizontal-outline"
                      : insIcon(t)
                  }
                  size={17}
                  color={isSelected ? C.white : C.green}
                />
              </View>
              <Text
                style={[
                  S.categoryChoiceText,
                  isSelected && S.categoryChoiceTextOn,
                ]}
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
        ref={nameInputRef}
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
        returnKeyType={fields.monthly ? "done" : "next"}
        onSubmitEditing={() => {
          if (!fields.monthly) amountInputRef.current?.focus();
        }}
        placeholder={tr(
          "Velg over eller skriv inn her",
          "Choose above or type here",
        )}
        style={S.input}
      />

      <TextSuggestions
        query={fields.name || ""}
        groups={suggestionGroups}
        suggestions={suggestions}
        onSelect={({ label }) => {
          setCustomInsuranceSelected(false);
          setField("name", trCat(label));
          Keyboard.dismiss();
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

      <Text style={S.formLabel}>
        {tr("Forsikringsselskap", "Insurance provider")}
      </Text>
      <View style={S.suggestionWrap}>
        {INSURANCE_PROVIDERS.map((t) => {
          const isOther = t === "Annet selskap";
          const selected = !isOther && fields.provider === t;
          return (
            <Pressable
              key={t}
              onPress={() => {
                setField("provider", isOther ? "" : t);
                if (isOther) {
                  providerInputRef.current?.focus();
                } else if (!fields.monthly) {
                  amountInputRef.current?.focus();
                } else {
                  Keyboard.dismiss();
                }
              }}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                S.suggestionChip,
                selected && S.suggestionChipOn,
                pressed && S.pressedSubtle,
              ]}
            >
              <Text
                style={[S.suggestionText, selected && S.suggestionTextOn]}
              >
                {isOther ? tr("Annet selskap", "Other provider") : t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        ref={providerInputRef}
        value={fields.provider || ""}
        onChangeText={(v) => setField("provider", v)}
        onFocus={onInputFocus}
        returnKeyType={fields.monthly ? "done" : "next"}
        onSubmitEditing={() => {
          if (!fields.monthly) amountInputRef.current?.focus();
        }}
        placeholder={tr(
          "Velg over eller skriv inn her",
          "Choose above or type here",
        )}
        style={S.input}
      />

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
            value={fields.note || ""}
            onChangeText={(v) => setField("note", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder={tr("Notat (valgfritt)", "Note (optional)")}
            style={S.input}
          />
          <TextInput
            value={fields.bonus || ""}
            onChangeText={(v) => setField("bonus", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder={tr("Bonus", "No-claims bonus")}
            style={S.input}
          />
          <TextInput
            value={fields.coverageType || ""}
            onChangeText={(v) => setField("coverageType", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder={tr("Dekningstype", "Coverage type")}
            style={S.input}
          />
          {currency === "NOK" ? (
            <InfoSectionHeader
              title={tr("Forsikringssum", "Insured value")}
              titleStyle={[S.formLabel, { marginTop: 0, marginBottom: 0 }]}
              containerStyle={{ marginTop: 10, marginBottom: 6 }}
              infoTitle={tr("Kroner eller G", "NOK or G")}
              infoText={tr(
                "1 G er folketrygdens grunnbeløp. Brukes ofte på person-, livs- og uføreforsikringer.",
                "1 G is the Norwegian National Insurance basic amount, commonly used for life and disability policies.",
              )}
              infoAccessibilityLabel={tr(
                "Informasjon om forsikringssum og G",
                "Information about insured value and G",
              )}
            />
          ) : (
            <Text style={S.formLabel}>
              {tr("Forsikringssum", "Insured value")}
            </Text>
          )}
          <TextInput
            value={fields.insuredValue || ""}
            onChangeText={(v) => setField("insuredValue", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={
              currency === "NOK" && insuredValueUnit === "G"
                ? tr("Antall G", "Number of G")
                : currency === "NOK"
                  ? tr("Forsikringssum i kroner", "Insured value (NOK)")
                  : tr(
                      `Forsikringssum (${currency})`,
                      `Insured value (${currency})`,
                    )
            }
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />
          {currency === "NOK" ? (
            <View style={S.chips}>
              {(["kr", "G"] as InsuredValueUnit[]).map((v) => (
                <Pressable
                  key={v}
                  onPress={() => setInsuredValueUnit(v)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: insuredValueUnit === v }}
                  style={({ pressed }) => [
                    S.chip,
                    insuredValueUnit === v && S.chipOn,
                    pressed && S.pressedSubtle,
                  ]}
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
            value={fields.deductible || ""}
            onChangeText={(v) => setField("deductible", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Egenandel", "Deductible")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />

          <FormDateField
            label={tr("Tegningsdato", "Start date")}
            value={fields.startDate}
            placeholder={tr("Velg tegningsdato", "Choose start date")}
            accessibilityLabel={tr("Velg tegningsdato", "Choose start date")}
            open={showStartDate}
            onOpen={() => {
              setShowExpiryDate(false);
              setShowStartDate(true);
            }}
            onClose={() => setShowStartDate(false)}
            onChange={(d) => setField("startDate", d)}
          />

          <FormDateField
            label={tr("Fornyelses-/utløpsdato", "Renewal / expiry date")}
            value={fields.expiryDate}
            placeholder={tr(
              "Velg fornyelses-/utløpsdato",
              "Choose renewal / expiry date",
            )}
            accessibilityLabel={tr(
              "Velg fornyelses- eller utløpsdato",
              "Choose renewal or expiry date",
            )}
            open={showExpiryDate}
            onOpen={() => {
              setShowStartDate(false);
              setShowExpiryDate(true);
            }}
            onClose={() => setShowExpiryDate(false)}
            onChange={(d) => setField("expiryDate", d)}
          />
        </>
      ) : null}
    </>
  );
}
