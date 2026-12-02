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
import { dateText, groupDigits } from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { AmountHeroField } from "./AmountHeroField";
import { FormDateField } from "./FormDateField";

export function GoalForm({
  fields,
  setField,
  category,
  setCategory,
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
  category: GoalCategory;
  setCategory: (category: GoalCategory) => void;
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
  const { tr, trCat, trGoalCat } = useI18n();
  const monthlyInputRef = useRef<TextInputInstance>(null);
  const resolvedBudgetType = resolveBudgetType(budgetType);
  const isBusiness = resolvedBudgetType === "business";
  const suggestions = getCatalogGoalSuggestions(resolvedBudgetType)[category] || [];
  const currentNameLower = (fields.name || "").trim().toLowerCase();

  return (
    <>
      <AmountHeroField
        label={
          isBusiness
            ? tr("Månedlig avsetning", "Monthly transfer")
            : tr("Månedlig sparing", "Monthly saving")
        }
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", v)}
        period="month"
        inputRef={monthlyInputRef}
        onFocus={onInputFocus}
      />
      {isBusiness ? (
        <Text style={[S.cardSub, { marginTop: -4, marginBottom: 8 }]}>
          {tr(
            "Du kan også sette 0 kr/mnd hvis du kun vil følge saldo på en konto eller buffer.",
            "You can also leave monthly transfer at 0 to track an account or reserve balance only.",
          )}
        </Text>
      ) : null}

      <Text style={S.formLabel}>
        {isBusiness
          ? tr("Type konto eller avsetning", "Account or reserve type")
          : tr("Type sparing", "Savings type")}
      </Text>
      <View style={S.categoryGrid}>
        {GOAL_CATEGORIES.map((x) => {
          const active = category === x;
          return (
            <Pressable
              key={x}
              onPress={() => setCategory(x)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                S.categoryChoice,
                active && S.categoryChoiceOn,
                pressed && S.pressedSubtle,
              ]}
            >
              <View style={[S.categoryIcon, active && S.categoryIconOn]}>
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
                  color={active ? C.white : C.green}
                />
              </View>
              <Text
                style={[
                  S.categoryChoiceText,
                  active && S.categoryChoiceTextOn,
                ]}
              >
                {trGoalCat(x)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {suggestions.length > 0 ? (
        <View style={[S.expenseOptionList, { marginTop: 10, marginBottom: 8 }]}>
          {suggestions.map((item) => {
            const displayLabel = trCat(item);
            const selected =
              currentNameLower.length > 0 &&
              (currentNameLower === displayLabel.toLowerCase() ||
                currentNameLower === item.toLowerCase());
            return (
              <Pressable
                key={item}
                onPress={() => {
                  setField("name", displayLabel);
                  if (!fields.monthly) {
                    monthlyInputRef.current?.focus();
                  } else {
                    Keyboard.dismiss();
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
                  <Ionicons name="checkmark" size={14} color={C.white} />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        onFocus={onInputFocus}
        returnKeyType={fields.monthly ? "done" : "next"}
        onSubmitEditing={() => {
          if (!fields.monthly) monthlyInputRef.current?.focus();
        }}
        placeholder={
          resolvedBudgetType === "business"
            ? category === "Buffer"
              ? tr("Navn (f.eks. Driftsbuffer)", "Name (e.g. Operating buffer)")
              : category === "Sparekonto"
                ? tr(
                    "Navn (f.eks. Skattetrekkskonto eller MVA-konto)",
                    "Name (e.g. Tax reserve or VAT account)",
                  )
                : category === "Fond"
                  ? tr(
                      "Navn (f.eks. Overskuddslikviditet)",
                      "Name (e.g. Surplus liquidity fund)",
                    )
                  : category === "Aksjer"
                    ? tr(
                        "Navn (f.eks. Aksjeinvestering)",
                        "Name (e.g. Equity investment)",
                      )
                    : category === "Pensjon"
                      ? tr(
                          "Navn (f.eks. Tjenestepensjon (OTP))",
                          "Name (e.g. Occupational pension)",
                        )
                      : tr(
                          "Navn på sparemål (f.eks. Nytt utstyr)",
                          "Goal name (e.g. New equipment)",
                        )
            : category === "Buffer"
              ? tr("Navn (f.eks. Bufferkonto)", "Name (e.g. Emergency fund)")
              : category === "Sparekonto"
                ? tr(
                    "Navn (f.eks. Høyrentekonto eller BSU)",
                    "Name (e.g. High-yield account or BSU)",
                  )
                : category === "Fond"
                  ? tr(
                      "Navn (f.eks. Globalt indeksfond)",
                      "Name (e.g. Global index fund)",
                    )
                  : category === "Aksjer"
                    ? tr(
                        "Navn (f.eks. Enkeltaksjer eller ETF)",
                        "Name (e.g. Individual stocks or ETF)",
                      )
                    : category === "Pensjon"
                      ? tr(
                          "Navn (f.eks. IPS eller privat pensjon)",
                          "Name (e.g. IPS or private pension)",
                        )
                      : tr(
                          "Navn på sparemål (f.eks. Egenkapital bolig)",
                          "Goal name (e.g. Home down payment)",
                        )
        }
        style={S.input}
      />

      {isBusiness ? (
        <>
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
            value={fields.target || ""}
            onChangeText={(v) => setField("target", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Målbeløp (valgfritt)", "Target amount (optional)")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />

          {!isBusiness ? (
            <>
              <TextInput
                value={fields.saved || ""}
                onChangeText={(v) => setField("saved", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("Allerede spart / nåværende beholdning", "Already saved / current balance")}
                keyboardType="decimal-pad"
                returnKeyType="done"
                style={S.input}
              />
              {fields.saved?.trim() ? (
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
            </>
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
  );
}
