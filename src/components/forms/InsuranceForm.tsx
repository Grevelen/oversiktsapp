import { useRef, useState, type ReactNode } from "react";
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
import type {
  BudgetType,
  CustomCategories,
  InsuredValueUnit,
  Period,
} from "../../domain/types";
import {
  INSURANCE_PROVIDERS,
  insIcon,
  resolveBudgetType,
} from "../../domain/catalogs";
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

const TOP_INSURANCE_COUNT = 6;

export function InsuranceForm({
  fields,
  setField,
  selectedType,
  setSelectedType,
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
  budgetType = "personal",
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
  personPicker,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  selectedType: string | null;
  setSelectedType: (type: string | null) => void;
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
  budgetType?: BudgetType;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { currency, tr, trCat } = useI18n();
  const nameInputRef = useRef<TextInputInstance>(null);
  const providerInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
  const [showAllTypes, setShowAllTypes] = useState(false);
  const [providerOpen, setProviderOpen] = useState(false);
  const resolvedBudgetType = resolveBudgetType(budgetType);
  const isBusiness = resolvedBudgetType === "business";

  const insuranceTypes = getInsuranceTypes(
    customCategories,
    resolvedBudgetType,
  );
  const customCount = customCategories?.insurance?.length || 0;
  const visibleLimit = TOP_INSURANCE_COUNT + customCount;
  const placeholderType = insuranceTypes.find((t) => isPlaceholderCategory(t));
  const nonPlaceholderTypes = insuranceTypes.filter(
    (t) => !isPlaceholderCategory(t),
  );
  const hasMoreTypes = nonPlaceholderTypes.length > visibleLimit;
  const displayedTypes =
    showAllTypes || !hasMoreTypes
      ? insuranceTypes
      : [
          ...nonPlaceholderTypes.slice(0, visibleLimit),
          ...(placeholderType ? [placeholderType] : []),
        ];
  const hiddenTypeCount = Math.max(0, nonPlaceholderTypes.length - visibleLimit);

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
    { budgetType: resolvedBudgetType },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;

  const activePillLabel = exactMatch
    ? exactMatch.label
    : selectedType || "Annen forsikring";
  const activePillIsPlaceholder = isPlaceholderCategory(activePillLabel);

  return (
    <>
      <Text style={[S.formLabel, { marginTop: 2 }]}>
        {isBusiness
          ? tr("Type bedriftsforsikring", "Business insurance type")
          : tr("Type forsikring", "Insurance type")}
      </Text>

      {!selectedType ? (
        <>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {tr(
              "Velg forsikringstype først, så tilpasses felter og selskap automatisk.",
              "Choose an insurance type first to tailor fields and provider.",
            )}
          </Text>
          <View style={S.categoryGrid}>
            {displayedTypes.map((t) => {
              const isPlaceholder = isPlaceholderCategory(t);
              return (
                <Pressable
                  key={t}
                  onPress={() => {
                    setSelectedType(t);
                    setCustomInsuranceSelected(isPlaceholder);
                    setField("name", isPlaceholder ? "" : trCat(t));
                    if (isPlaceholder) {
                      setTimeout(() => nameInputRef.current?.focus(), 60);
                    } else if (!fields.monthly) {
                      setTimeout(() => amountInputRef.current?.focus(), 60);
                    } else {
                      Keyboard.dismiss();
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
                      name={
                        isPlaceholder
                          ? "ellipsis-horizontal-outline"
                          : insIcon(t)
                      }
                      size={17}
                      color={C.green}
                    />
                  </View>
                  <Text style={S.categoryChoiceText}>{trCat(t)}</Text>
                </Pressable>
              );
            })}
          </View>
          {hasMoreTypes ? (
            <Pressable
              onPress={() => setShowAllTypes((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: showAllTypes }}
              style={({ pressed }) => [
                S.categoryBackBottom,
                { marginTop: 2, marginBottom: 6 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons
                name={showAllTypes ? "chevron-up" : "chevron-down"}
                size={15}
                color={C.green}
              />
              <Text style={S.categoryBackText}>
                {showAllTypes
                  ? tr("Vis færre typer", "Show fewer types")
                  : tr(
                      `Vis alle typer (+${hiddenTypeCount})`,
                      `Show all types (+${hiddenTypeCount})`,
                    )}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <>
          <View style={S.categorySelectedRow}>
            <Pressable
              onPress={() => {
                setSelectedType(null);
                setCustomInsuranceSelected(false);
                setField("name", "");
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              accessibilityHint={tr(
                "Trykk for å vise alle forsikringstyper",
                "Tap to show all insurance types",
              )}
              style={({ pressed }) => [
                S.categoryChoice,
                S.categoryChoiceOn,
                pressed && S.pressedSoft,
              ]}
            >
              <View style={[S.categoryIcon, S.categoryIconOn]}>
                <Ionicons
                  name={
                    activePillIsPlaceholder
                      ? "ellipsis-horizontal-outline"
                      : insIcon(activePillLabel)
                  }
                  size={17}
                  color={C.white}
                />
              </View>
              <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                {trCat(activePillLabel)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSelectedType(null);
                setCustomInsuranceSelected(false);
                setField("name", "");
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

          <Text style={[S.formLabel, { marginTop: 6 }]}>
            {isBusiness
              ? tr("Navn på bedriftsforsikring", "Business insurance name")
              : tr("Navn på forsikring", "Insurance name")}
          </Text>
          <TextInput
            ref={nameInputRef}
            key="category-input"
            value={fields.name || ""}
            onChangeText={(v) => {
              const nextState = matchCategoryInput(
                "insurance",
                v,
                customCategories,
                { budgetType: resolvedBudgetType },
              );
              setCustomInsuranceSelected(nextState.status === "custom");
              if (nextState.status === "matched") {
                setSelectedType(nextState.match.label);
              }
              setField("name", v);
            }}
            onFocus={onInputFocus}
            returnKeyType={fields.monthly ? "done" : "next"}
            onSubmitEditing={() => {
              if (!fields.monthly) amountInputRef.current?.focus();
            }}
            placeholder={
              isBusiness
                ? tr(
                    "F.eks. Yrkesskadeforsikring eller Ansvarsforsikring",
                    "E.g. Liability or Workers' comp insurance",
                  )
                : tr(
                    "F.eks. Bilforsikring eller Husforsikring",
                    "E.g. Car insurance or Home insurance",
                  )
            }
            placeholderTextColor={C.muted}
            style={S.input}
          />

          <TextSuggestions
            query={fields.name || ""}
            groups={suggestionGroups}
            suggestions={suggestions}
            onSelect={({ label }) => {
              setSelectedType(label);
              setCustomInsuranceSelected(false);
              setField("name", trCat(label));
              if (!fields.monthly) {
                amountInputRef.current?.focus();
              } else {
                Keyboard.dismiss();
              }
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
                      setSelectedType(label);
                      setCustomInsuranceSelected(false);
                    }
                  : undefined
              }
            />
          ) : null}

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
            {tr("Forsikringsselskap", "Insurance provider")}
          </Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setProviderOpen((v) => !v);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: providerOpen }}
            style={({ pressed }) => [
              S.extraToggle,
              { marginTop: 0, marginBottom: providerOpen ? 10 : 8 },
              pressed && S.pressedSubtle,
            ]}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                flex: 1,
              }}
            >
              <View style={S.categoryIcon}>
                <Ionicons name="business-outline" size={16} color={C.green} />
              </View>
              <Text
                numberOfLines={1}
                style={[
                  S.extraToggleText,
                  {
                    color: fields.provider ? C.ink : C.sub,
                    fontWeight: fields.provider ? "700" : "500",
                  },
                ]}
              >
                {fields.provider ||
                  tr("Velg selskap (valgfritt)", "Choose provider (optional)")}
              </Text>
            </View>
            <Ionicons
              name={providerOpen ? "chevron-up" : "chevron-down"}
              size={17}
              color={C.green}
            />
          </Pressable>

          {providerOpen ? (
            <View style={[S.personInfoCard, { marginTop: 0, marginBottom: 10 }]}>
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
                          setTimeout(() => providerInputRef.current?.focus(), 60);
                        } else {
                          setProviderOpen(false);
                          if (!fields.monthly) {
                            amountInputRef.current?.focus();
                          } else {
                            Keyboard.dismiss();
                          }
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
                        style={[
                          S.suggestionText,
                          selected && S.suggestionTextOn,
                        ]}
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
                returnKeyType="done"
                onSubmitEditing={() => setProviderOpen(false)}
                placeholder={tr(
                  "Eller skriv inn eget selskap",
                  "Or type another provider",
                )}
                placeholderTextColor={C.muted}
                style={[S.input, { marginTop: 6, marginBottom: 0 }]}
              />
            </View>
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
              <TextInput
                value={fields.note || ""}
                onChangeText={(v) => setField("note", v)}
                onFocus={onInputFocus}
                returnKeyType="done"
                placeholder={tr("Notat (valgfritt)", "Note (optional)")}
                placeholderTextColor={C.muted}
                style={S.input}
              />
              {resolvedBudgetType !== "business" ||
              Boolean(fields.bonus?.trim()) ||
              (fields.name || "").toLowerCase().includes("bil") ||
              (fields.name || "").toLowerCase().includes("vehicle") ? (
                <View
                  style={[
                    S.input,
                    {
                      flexDirection: "row",
                      alignItems: "center",
                      paddingVertical: 0,
                      paddingRight: 14,
                    },
                  ]}
                >
                  <TextInput
                    value={fields.bonus || ""}
                    onChangeText={(v) =>
                      setField("bonus", v.replace(/%/g, "").trimStart())
                    }
                    onFocus={onInputFocus}
                    keyboardType="decimal-pad"
                    returnKeyType="done"
                    placeholder={tr(
                      "Bonus (f.eks. 75)",
                      "No-claims bonus (e.g. 75)",
                    )}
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
                      color: fields.bonus?.trim() ? C.green : C.muted,
                      marginLeft: 8,
                    }}
                  >
                    %
                  </Text>
                </View>
              ) : null}
              <TextInput
                value={fields.coverageType || ""}
                onChangeText={(v) => setField("coverageType", v)}
                onFocus={onInputFocus}
                returnKeyType="done"
                placeholder={tr("Dekningstype", "Coverage type")}
                placeholderTextColor={C.muted}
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
                placeholderTextColor={C.muted}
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
                        style={[
                          S.chipText,
                          insuredValueUnit === v && S.chipTextOn,
                        ]}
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
                placeholderTextColor={C.muted}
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
      )}
    </>
  );
}
