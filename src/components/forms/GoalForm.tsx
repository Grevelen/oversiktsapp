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
import type { GoalCategory } from "../../domain/types";
import { GOAL_CATEGORIES } from "../../domain/catalogs";
import { goalUsesTargetDate } from "../../domain/budgetEngine";
import { dateText, groupDigits, parseDate } from "../../domain/formatters";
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
  return (
    <>
      <Text style={S.formLabel}>Type sparing</Text>
      <View style={S.chips}>
        {GOAL_CATEGORIES.map((x) => (
          <Pressable
            key={x}
            onPress={() => setCategory(x)}
            style={[S.chip, category === x && S.chipOn]}
          >
            <Text style={[S.chipText, category === x && S.chipTextOn]}>
              {x}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder={
          category === "Buffer"
            ? "Navn (f.eks. Bufferkonto)"
            : category === "Fond"
              ? "Navn (f.eks. Globalt indeksfond)"
              : "Navn på sparemål (f.eks. Ferietur)"
        }
        style={S.input}
      />

      <TextInput
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder="Fast månedlig sparing"
        keyboardType="decimal-pad"
        style={S.input}
      />

      <TextInput
        value={fields.target || ""}
        onChangeText={(v) => setField("target", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder="Målbeløp (valgfritt)"
        keyboardType="decimal-pad"
        style={S.input}
      />

      {!goalUsesTargetDate(category) ? (
        <View style={S.goalOptionalNote}>
          <Text style={S.noteText}>
            Målbeløp er valgfritt for {category.toLowerCase()}. All fast sparing
            vises i budsjettet.
          </Text>
        </View>
      ) : null}

      <TextInput
        value={fields.saved || ""}
        onChangeText={(v) => setField("saved", groupDigits(v))}
        onFocus={onInputFocus}
        placeholder="Allerede spart"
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
            accessibilityLabel="Velg måldato"
            style={S.datePickerButton}
          >
            <Text
              style={fields.date ? S.datePickerValue : S.datePickerPlaceholder}
            >
              {fields.date || "Velg måldato"}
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
    </>
  );
}
