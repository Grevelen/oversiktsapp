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
import type { GoalCategory } from "../../domain/types";
import { GOAL_CATEGORIES, goalIcon } from "../../domain/catalogs";
import { goalUsesTargetDate } from "../../domain/budgetEngine";
import { groupDigits } from "../../domain/formatters";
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
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trGoalCat } = useI18n();
  const monthlyInputRef = useRef<TextInputInstance>(null);

  return (
    <>
      <AmountHeroField
        label={tr("Månedlig sparing", "Monthly saving")}
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", v)}
        period="month"
        inputRef={monthlyInputRef}
        onFocus={onInputFocus}
        subtext={tr(
          "Inkluderes i budsjettet.",
          "Included in your budget.",
        )}
      />

      <Text style={S.formLabel}>{tr("Type sparing", "Savings type")}</Text>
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

      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        onFocus={onInputFocus}
        returnKeyType={fields.monthly ? "done" : "next"}
        onSubmitEditing={() => {
          if (!fields.monthly) monthlyInputRef.current?.focus();
        }}
        placeholder={
          category === "Buffer"
            ? tr("Navn (f.eks. Bufferkonto)", "Name (e.g. Emergency fund)")
            : category === "Fond"
              ? tr(
                  "Navn (f.eks. Globalt indeksfond)",
                  "Name (e.g. Global index fund)",
                )
              : tr(
                  "Navn på sparemål (f.eks. Ferietur)",
                  "Goal name (e.g. Vacation)",
                )
        }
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
            value={fields.target || ""}
            onChangeText={(v) => setField("target", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Målbeløp (valgfritt)", "Target amount (optional)")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />

          {!goalUsesTargetDate(category) ? (
            <View style={S.goalOptionalNote}>
              <Text style={S.noteText}>
                {tr(
                  `Målbeløp er valgfritt for ${category.toLowerCase()}. All fast sparing vises i budsjettet.`,
                  `Target amount is optional for ${trGoalCat(category).toLowerCase()}. All fixed savings appear in your budget.`,
                )}
              </Text>
            </View>
          ) : null}

          <TextInput
            value={fields.saved || ""}
            onChangeText={(v) => setField("saved", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Allerede spart", "Already saved")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />

          {goalUsesTargetDate(category) ? (
            <FormDateField
              label={tr("Måldato (valgfritt)", "Target date (optional)")}
              value={fields.date}
              placeholder={tr("Velg måldato", "Choose target date")}
              accessibilityLabel={tr("Velg måldato", "Choose target date")}
              open={showDate}
              onOpen={() => setShowDate(true)}
              onClose={() => setShowDate(false)}
              onChange={(d) => setField("date", d)}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
