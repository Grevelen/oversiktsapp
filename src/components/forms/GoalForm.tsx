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
import type { GoalCategory } from "../../domain/types";
import { GOAL_CATEGORIES } from "../../domain/catalogs";
import { goalUsesTargetDate } from "../../domain/budgetEngine";
import { dateText, groupDigits, parseDate } from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function GoalForm({
  fields,
  setField,
  category,
  setCategory,
  showDate,
  setShowDate,
  onInputFocus,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  category: GoalCategory;
  setCategory: (category: GoalCategory) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
}) {
  const { tr, trGoalCat } = useI18n();
  const monthlyInputRef = useRef<TextInputInstance>(null);
  const [moreOpen, setMoreOpen] = useState(
    Boolean(fields.target || fields.saved || fields.date),
  );

  return (
    <>
      <Text style={S.formLabel}>{tr("Type sparing", "Savings type")}</Text>
      <View style={S.chips}>
        {GOAL_CATEGORIES.map((x) => (
          <Pressable
            key={x}
            onPress={() => setCategory(x)}
            style={({ pressed }) => [
              S.chip,
              category === x && S.chipOn,
              pressed && S.pressedSubtle,
            ]}
          >
            <Text style={[S.chipText, category === x && S.chipTextOn]}>
              {trGoalCat(x)}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        onFocus={onInputFocus}
        returnKeyType="next"
        onSubmitEditing={() => monthlyInputRef.current?.focus()}
        placeholder={
          category === "Buffer"
            ? tr("Navn (f.eks. Bufferkonto)", "Name (e.g. Emergency fund)")
            : category === "Fond"
              ? tr("Navn (f.eks. Globalt indeksfond)", "Name (e.g. Global index fund)")
              : tr("Navn på sparemål (f.eks. Ferietur)", "Goal name (e.g. Vacation)")
        }
        style={S.input}
      />

      <TextInput
        ref={monthlyInputRef}
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder={tr("Fast månedlig sparing", "Fixed monthly saving")}
        keyboardType="decimal-pad"
        style={S.input}
      />

      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setMoreOpen((v) => !v);
        }}
        style={S.extraToggle}
      >
        <Text style={S.extraToggleText}>
          {moreOpen
            ? tr("Skjul målbeløp og saldo", "Hide target & current balance")
            : tr(
                "Målbeløp, saldo og dato (valgfritt)",
                "Target, balance & date (optional)",
              )}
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
            style={S.input}
          />

          {goalUsesTargetDate(category) ? (
            <>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setShowDate(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={tr("Velg måldato", "Choose target date")}
                style={S.datePickerButton}
              >
                <Text
                  style={
                    fields.date ? S.datePickerValue : S.datePickerPlaceholder
                  }
                >
                  {fields.date || tr("Velg måldato", "Choose target date")}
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
        </>
      ) : null}
    </>
  );
}
