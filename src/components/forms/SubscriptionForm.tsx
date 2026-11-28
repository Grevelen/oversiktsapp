import { Keyboard, Platform, Pressable, Text, TextInput, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import type { Period } from "../../domain/types";
import {
  SUBSCRIPTION_TYPES,
  subscriptionGroupIcon,
} from "../../domain/catalogs";
import { dateText, groupDigits, parseDate } from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { TextSuggestions } from "../Common";

export function SubscriptionForm({
  fields,
  setField,
  mergeFields,
  subscriptionGroup,
  setSubscriptionGroup,
  subscriptionPeriod,
  setSubscriptionPeriod,
  showDate,
  setShowDate,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  mergeFields: (patch: Record<string, string>) => void;
  subscriptionGroup: string | null;
  setSubscriptionGroup: (group: string | null) => void;
  subscriptionPeriod: Period;
  setSubscriptionPeriod: (period: Period) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
}) {
  return (
    <>
      <Text style={S.formLabel}>Kategori</Text>
      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        placeholder="Skriv egen tekst eller velg kategori under"
        style={S.input}
      />

      {!subscriptionGroup ? (
        <View style={S.categoryGrid}>
          {SUBSCRIPTION_TYPES.map(([group]) => (
            <Pressable
              key={group}
              onPress={() => {
                setSubscriptionGroup(group);
                mergeFields({ category: group, name: "" });
              }}
              style={S.categoryChoice}
            >
              <View style={S.categoryIcon}>
                <Ionicons
                  name={subscriptionGroupIcon(group)}
                  size={18}
                  color={C.green}
                />
              </View>
              <Text style={S.categoryChoiceText}>{group}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => {
              setSubscriptionGroup(null);
              mergeFields({ category: "", name: "" });
            }}
            style={S.categoryBack}
          >
            <Ionicons name="chevron-back" size={18} color={C.green} />
            <Text style={S.categoryBackText}>Alle kategorier</Text>
          </Pressable>
          <Text style={S.expenseSelectedTitle}>{subscriptionGroup}</Text>
          <View style={S.expenseOptionList}>
            {(
              SUBSCRIPTION_TYPES.find(([g]) => g === subscriptionGroup)?.[1] ||
              []
            ).map((t) => (
              <Pressable
                key={t}
                onPress={() =>
                  setField("name", /^Annen|^Annet/i.test(t) ? "" : t)
                }
                style={[
                  S.expenseOption,
                  fields.name === t && S.expenseOptionOn,
                ]}
              >
                <Text
                  style={[
                    S.expenseOptionText,
                    fields.name === t && S.expenseOptionTextOn,
                  ]}
                >
                  {t}
                </Text>
                {fields.name === t ? (
                  <Ionicons name="checkmark" size={20} color={C.white} />
                ) : null}
              </Pressable>
            ))}
          </View>
        </>
      )}

      <TextSuggestions
        query={fields.name || ""}
        groups={SUBSCRIPTION_TYPES}
        onSelect={({ group, label }) => {
          setSubscriptionGroup(group);
          mergeFields({ name: label, category: group });
        }}
      />

      <Text style={S.formLabel}>Betalingsperiode</Text>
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
            onPress={() => setSubscriptionPeriod(v)}
            style={[S.chip, subscriptionPeriod === v && S.chipOn]}
          >
            <Text
              style={[S.chipText, subscriptionPeriod === v && S.chipTextOn]}
            >
              {l}
            </Text>
          </Pressable>
        ))}
      </View>

      <TextInput
        value={fields.monthly || ""}
        onChangeText={(v) => setField("monthly", groupDigits(v))}
        placeholder={
          subscriptionPeriod === "quarter"
            ? "Kostnad per kvartal"
            : subscriptionPeriod === "year"
              ? "Kostnad per år"
              : "Kostnad per måned"
        }
        keyboardType="decimal-pad"
        style={S.input}
      />

      <Text style={S.formLabel}>Notat (valgfritt)</Text>
      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        placeholder="F.eks. familieabonnement, jobb, student eller annet"
        style={[S.input, S.textArea]}
        multiline
        textAlignVertical="top"
      />

      <Text style={S.formLabel}>Neste betaling / fornyelse</Text>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          setShowDate(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Velg neste betaling eller fornyelse"
        style={S.datePickerButton}
      >
        <Text
          style={fields.date ? S.datePickerValue : S.datePickerPlaceholder}
        >
          {fields.date || "Velg dato"}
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
  );
}
