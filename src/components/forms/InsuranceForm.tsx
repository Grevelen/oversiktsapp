import { Keyboard, Platform, Pressable, Text, TextInput, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import type { InsuredValueUnit, Period } from "../../domain/types";
import { INSURANCE_PROVIDERS, INSURANCE_TYPES } from "../../domain/catalogs";
import {
  dateText,
  groupDigits,
  normalizeSearchText,
  parseDate,
} from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { TextSuggestions } from "../Common";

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
}) {
  return (
    <>
      <Text style={S.formLabel}>Type forsikring</Text>
      <TextInput
        value={fields.name || ""}
        onChangeText={(v) => {
          setCustomInsuranceSelected(
            !INSURANCE_TYPES.some(
              (t) =>
                !/^Annen/i.test(t) &&
                normalizeSearchText(t) === normalizeSearchText(v),
            ),
          );
          setField("name", v);
        }}
        placeholder="Skriv egen tekst eller velg kategori under"
        style={S.input}
      />

      <View style={S.suggestionWrap}>
        {INSURANCE_TYPES.map((t) => {
          const isSelected =
            (/^Annen/i.test(t) && customInsuranceSelected) ||
            (!/^Annen/i.test(t) && fields.name === t);
          return (
            <Pressable
              key={t}
              onPress={() => {
                const custom = /^Annen/i.test(t);
                setCustomInsuranceSelected(custom);
                setField("name", custom ? "" : t);
              }}
              style={[S.suggestionChip, isSelected && S.suggestionChipOn]}
            >
              <Text
                style={[S.suggestionText, isSelected && S.suggestionTextOn]}
              >
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextSuggestions
        query={fields.name || ""}
        groups={[["Forsikringer", INSURANCE_TYPES]]}
        onSelect={({ label }) => {
          setCustomInsuranceSelected(false);
          setField("name", label);
        }}
      />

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
        placeholder="Skriv forsikringsselskap"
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

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        placeholder="Notat (vises i oversikten)"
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
            placeholder="Bonus"
            style={S.input}
          />
          <TextInput
            value={fields.coverageType || ""}
            onChangeText={(v) => setField("coverageType", v)}
            placeholder="Dekningstype"
            style={S.input}
          />
          <Text style={S.formLabel}>Forsikringssum</Text>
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
          <TextInput
            value={fields.insuredValue || ""}
            onChangeText={(v) => setField("insuredValue", groupDigits(v))}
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
