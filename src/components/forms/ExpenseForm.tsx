import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Period } from "../../domain/types";
import {
  EXPENSE_TYPES,
  INSURANCE_PROVIDERS,
  SUBSCRIPTION_TYPES,
  expenseGroupIcon,
  subscriptionGroupIcon,
} from "../../domain/catalogs";
import { groupDigits, num } from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { TextSuggestions } from "../Common";

export function ExpenseForm({
  fields,
  setField,
  mergeFields,
  expenseGroup,
  setExpenseGroup,
  subscriptionGroup,
  setSubscriptionGroup,
  expensePeriod,
  setExpensePeriod,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  mergeFields: (patch: Record<string, string>) => void;
  expenseGroup: string | null;
  setExpenseGroup: (group: string | null) => void;
  subscriptionGroup: string | null;
  setSubscriptionGroup: (group: string | null) => void;
  expensePeriod: Period;
  setExpensePeriod: (period: Period) => void;
}) {
  return (
    <>
      <Text style={S.formLabel}>Utgiftstype</Text>
      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => setField("name", v)}
        placeholder="Skriv egen tekst eller velg kategori under"
        style={S.input}
      />

      {!expenseGroup ? (
        <View style={S.categoryGrid}>
          {EXPENSE_TYPES.map(([group]) => (
            <Pressable
              key={group}
              onPress={() => setExpenseGroup(group)}
              style={S.categoryChoice}
            >
              <View style={S.categoryIcon}>
                <Ionicons
                  name={expenseGroupIcon(group)}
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
            onPress={() => setExpenseGroup(null)}
            style={S.categoryBack}
          >
            <Ionicons name="chevron-back" size={18} color={C.green} />
            <Text style={S.categoryBackText}>Alle kategorier</Text>
          </Pressable>
          <Text style={S.expenseSelectedTitle}>{expenseGroup}</Text>

          {expenseGroup === "Abonnement" ? (
            !subscriptionGroup ? (
              <View style={S.categoryGrid}>
                {SUBSCRIPTION_TYPES.map(([group]) => (
                  <Pressable
                    key={group}
                    onPress={() => {
                      setSubscriptionGroup(group);
                      mergeFields({ name: "", category: "Abonnement" });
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
                    setField("name", "");
                  }}
                  style={S.categoryBack}
                >
                  <Ionicons name="chevron-back" size={18} color={C.green} />
                  <Text style={S.categoryBackText}>
                    Alle abonnementskategorier
                  </Text>
                </Pressable>
                <Text style={S.expenseSelectedTitle}>{subscriptionGroup}</Text>
                <View style={S.expenseOptionList}>
                  {(
                    SUBSCRIPTION_TYPES.find(
                      ([g]) => g === subscriptionGroup,
                    )?.[1] || []
                  ).map((t) => (
                    <Pressable
                      key={t}
                      onPress={() =>
                        mergeFields({
                          name: /^Annen|^Annet/i.test(t) ? "" : t,
                          category: "Abonnement",
                        })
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
            )
          ) : (
            <View style={S.expenseOptionList}>
              {(
                EXPENSE_TYPES.find(([g]) => g === expenseGroup)?.[1] || []
              ).map((t) => (
                <Pressable
                  key={t}
                  onPress={() =>
                    mergeFields({
                      name: /^Annen|^Annet/i.test(t) ? "" : t,
                      category: expenseGroup,
                    })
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
          )}
        </>
      )}

      {expenseGroup === "Forsikringer" ? (
        <>
          <Text style={S.formLabel}>Forsikringsselskap</Text>
          <View style={S.suggestionWrap}>
            {INSURANCE_PROVIDERS.map((t) => (
              <Pressable
                key={t}
                onPress={() =>
                  setField("provider", t === "Annet selskap" ? "" : t)
                }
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
            placeholder="Skriv forsikringsselskap"
            style={S.input}
          />
        </>
      ) : null}

      {fields.name === "Boliglån" ? (
        <View style={S.mortgageBox}>
          <Text style={S.formLabel}>Fordel boliglånet</Text>
          <TextInput
            value={fields.interest || ""}
            onChangeText={(v) => setField("interest", groupDigits(v))}
            placeholder="Renter per måned"
            keyboardType="decimal-pad"
            style={S.input}
          />
          <TextInput
            value={fields.principal || ""}
            onChangeText={(v) => setField("principal", groupDigits(v))}
            placeholder="Avdrag per måned"
            keyboardType="decimal-pad"
            style={S.input}
          />
          <TextInput
            value={groupDigits(
              String(num(fields.interest) + num(fields.principal)),
            )}
            editable={false}
            placeholder="Total termin per måned"
            style={S.input}
          />
        </View>
      ) : null}

      <TextSuggestions
        query={fields.name || ""}
        groups={EXPENSE_TYPES}
        onSelect={({ group, label }) => {
          setExpenseGroup(group);
          mergeFields({ name: label, category: group });
        }}
      />

      {fields.name !== "Boliglån" ? (
        <>
          <Text style={S.formLabel}>Kostnaden gjelder</Text>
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
                onPress={() => setExpensePeriod(v)}
                style={[S.chip, expensePeriod === v && S.chipOn]}
              >
                <Text
                  style={[S.chipText, expensePeriod === v && S.chipTextOn]}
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
              expensePeriod === "quarter"
                ? "Kostnad per kvartal"
                : expensePeriod === "year"
                  ? "Kostnad per år"
                  : "Kostnad per måned"
            }
            keyboardType="decimal-pad"
            style={S.input}
          />
        </>
      ) : null}

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        placeholder="Notat (valgfritt)"
        style={S.input}
      />
    </>
  );
}
