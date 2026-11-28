import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Period } from "../../domain/types";
import { INCOME_TYPES } from "../../domain/catalogs";
import { groupDigits } from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { TextSuggestions } from "../Common";

export function IncomeForm({
  fields,
  setField,
  incomeGroup,
  setIncomeGroup,
  incomePeriod,
  setIncomePeriod,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  incomeGroup: string | null;
  setIncomeGroup: (group: string | null) => void;
  incomePeriod: Period;
  setIncomePeriod: (period: Period) => void;
}) {
  const periodChoices =
    fields.category === "Lønn"
      ? ([
          ["month", "Månedslønn"],
          ["year", "Årslønn"],
        ] as const)
      : ([
          ["month", "Per måned"],
          ["quarter", "Per kvartal"],
          ["year", "Per år"],
        ] as const);

  return (
    <>
      <Text style={S.formLabel}>Inntektstype</Text>
      <TextInput
        value={fields.category || ""}
        onChangeText={(v) => setField("category", v)}
        placeholder="Skriv egen tekst eller velg kategori under"
        style={S.input}
      />
      {!incomeGroup ? (
        <View style={S.categoryGrid}>
          {INCOME_TYPES.map(([group]) => (
            <Pressable
              key={group}
              onPress={() => setIncomeGroup(group)}
              style={S.categoryChoice}
            >
              <Text style={S.categoryChoiceText}>{group}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => setIncomeGroup(null)}
            style={S.categoryBack}
          >
            <Ionicons name="chevron-back" size={18} color={C.green} />
            <Text style={S.categoryBackText}>Alle kategorier</Text>
          </Pressable>
          <Text style={S.expenseSelectedTitle}>{incomeGroup}</Text>
          <View style={S.expenseOptionList}>
            {(
              INCOME_TYPES.find(([g]) => g === incomeGroup)?.[1] || []
            ).map((t) => (
              <Pressable
                key={t}
                onPress={() => {
                  setField("category", /^Annen|^Annet/i.test(t) ? "" : t);
                  if (t === "Lønn" && incomePeriod === "quarter") {
                    setIncomePeriod("month");
                  }
                }}
                style={[
                  S.expenseOption,
                  fields.category === t && S.expenseOptionOn,
                ]}
              >
                <Text
                  style={[
                    S.expenseOptionText,
                    fields.category === t && S.expenseOptionTextOn,
                  ]}
                >
                  {t}
                </Text>
                {fields.category === t ? (
                  <Ionicons name="checkmark" size={20} color={C.white} />
                ) : null}
              </Pressable>
            ))}
          </View>
        </>
      )}

      <TextSuggestions
        query={fields.category || ""}
        groups={INCOME_TYPES}
        onSelect={({ group, label }) => {
          setIncomeGroup(group);
          setField("category", label);
        }}
      />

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
        placeholder={
          incomePeriod === "year"
            ? fields.category === "Lønn"
              ? "Beløp utbetalt per år"
              : "Beløp per år"
            : incomePeriod === "quarter"
              ? "Beløp per kvartal"
              : fields.category === "Lønn"
                ? "Beløp utbetalt per måned"
                : "Beløp per måned"
        }
        keyboardType="decimal-pad"
        style={S.input}
      />

      <TextInput
        value={fields.origin || ""}
        onChangeText={(v) => setField("origin", v)}
        placeholder="Utbetaler eller kilde (valgfritt)"
        style={S.input}
      />

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        placeholder="Notat (valgfritt)"
        style={S.input}
      />
    </>
  );
}
