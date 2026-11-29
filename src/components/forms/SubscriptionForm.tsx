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
import type { CustomCategories, Period } from "../../domain/types";
import { subscriptionGroupIcon } from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
} from "../../domain/categoryMatcher";
import {
  dateText,
  groupDigits,
  kr,
  num,
  parseDate,
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { CustomCategoryBanner } from "./CustomCategoryBanner";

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
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
  onTargetFocus,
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
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onTargetFocus?: (target: unknown) => void;
}) {
  const { tr, trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const noteInputRef = useRef<TextInputInstance>(null);
  const [moreOpen, setMoreOpen] = useState(
    Boolean(fields.note || fields.date),
  );

  const groups = getSubscriptionGroups(customCategories);
  const suggestions = getTextSuggestions(fields.name || "", groups, trCat);
  const inputState = matchCategoryInput(
    "subscription",
    fields.name || "",
    customCategories,
    { preferredGroup: subscriptionGroup },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;

  const handleNameChange = (v: string) => {
    const nextState = matchCategoryInput(
      "subscription",
      v,
      customCategories,
      { preferredGroup: subscriptionGroup },
    );
    if (nextState.status === "matched" && nextState.match.group) {
      if (subscriptionGroup !== nextState.match.group) {
        autoOpenedRef.current = true;
        setSubscriptionGroup(nextState.match.group);
      }
      mergeFields({ name: v, category: nextState.match.group });
    } else if (autoOpenedRef.current) {
      autoOpenedRef.current = false;
      setSubscriptionGroup(null);
      mergeFields({ name: v, category: "" });
    } else {
      setField("name", v);
    }
  };

  return (
    <>
      <Text style={S.formLabel}>Kategori</Text>
      <View>
        {!subscriptionGroup ? (
          <View style={S.categoryGrid}>
            {groups.map(([group]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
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
                <Text style={S.categoryChoiceText}>{trCat(group)}</Text>
              </Pressable>
            ))}
          </View>
        ) : (
          <>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setSubscriptionGroup(null);
                mergeFields({ category: "", name: "" });
              }}
              style={S.categoryBack}
            >
              <Ionicons name="chevron-back" size={18} color={C.green} />
              <Text style={S.categoryBackText}>
                {tr("Alle kategorier", "All categories")}
              </Text>
            </Pressable>
            <Text style={S.expenseSelectedTitle}>
              {trCat(subscriptionGroup)}
            </Text>
            <View style={S.expenseOptionList}>
              {(groups.find(([g]) => g === subscriptionGroup)?.[1] || []).map(
                (t) => {
                  const isSelected =
                    !isPlaceholderCategory(t) &&
                    exactMatch?.group === subscriptionGroup &&
                    exactMatch?.label === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        autoOpenedRef.current = false;
                        setField("name", isPlaceholderCategory(t) ? "" : t);
                      }}
                      style={[S.expenseOption, isSelected && S.expenseOptionOn]}
                    >
                      <Text
                        style={[
                          S.expenseOptionText,
                          isSelected && S.expenseOptionTextOn,
                        ]}
                      >
                        {trCat(t)}
                      </Text>
                      {isSelected ? (
                        <Ionicons name="checkmark" size={20} color={C.white} />
                      ) : null}
                    </Pressable>
                  );
                },
              )}
            </View>
          </>
        )}
      </View>

      <TextInput
        key="category-input"
        value={fields.name || ""}
        onChangeText={handleNameChange}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Velg over eller skriv inn her"
        style={S.input}
      />

      <TextSuggestions
        query={fields.name || ""}
        groups={groups}
        suggestions={suggestions}
        onSelect={({ group, label }) => {
          autoOpenedRef.current = false;
          setSubscriptionGroup(group);
          mergeFields({ name: label, category: group });
        }}
      />

      {inputState.status === "custom" ? (
        <CustomCategoryBanner
          kind="subscription"
          label={inputState.label}
          canSave={inputState.canSave}
          hasSuggestions={suggestions.length > 0}
          onSave={
            onSaveCustomCategory
              ? (label) => {
                  onSaveCustomCategory(label);
                  autoOpenedRef.current = false;
                  setSubscriptionGroup(CUSTOM_CATEGORY_GROUP);
                  mergeFields({ name: label, category: CUSTOM_CATEGORY_GROUP });
                }
              : undefined
          }
        />
      ) : null}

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
        onFocus={onInputFocus}
        placeholder={
          subscriptionPeriod === "quarter"
            ? tr("Kostnad per kvartal", "Cost per quarter")
            : subscriptionPeriod === "year"
              ? tr("Kostnad per år", "Cost per year")
              : tr("Kostnad per måned", "Cost per month")
        }
        keyboardType="decimal-pad"
        style={S.input}
      />

      {num(fields.monthly) > 0 &&
      (subscriptionPeriod === "quarter" || subscriptionPeriod === "year") ? (
        <Text style={S.periodPreviewText}>
          = {kr(Math.round(periodToMonthly(num(fields.monthly), subscriptionPeriod)))}/
          {tr("mnd", "mo")}
        </Text>
      ) : null}

      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          setMoreOpen((v) => !v);
        }}
        style={S.extraToggle}
      >
        <Text style={S.extraToggleText}>
          {moreOpen
            ? tr("Skjul notat og fornyelse", "Hide note & renewal")
            : tr(
                "Notat og fornyelsesdato (valgfritt)",
                "Note & renewal date (optional)",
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
          <Text style={S.formLabel}>
            {tr("Notat (valgfritt)", "Note (optional)")}
          </Text>
          <TextInput
            ref={noteInputRef}
            value={fields.note || ""}
            onChangeText={(v) => setField("note", v)}
            onFocus={onInputFocus}
            onContentSizeChange={() => onTargetFocus?.(noteInputRef.current)}
            placeholder={tr(
              "F.eks. familieabonnement, jobb, student eller annet",
              "E.g. family plan, work, student, etc.",
            )}
            style={[S.input, S.textArea]}
            multiline
            textAlignVertical="top"
          />

          <Text style={S.formLabel}>
            {tr("Neste betaling / fornyelse", "Next billing / renewal")}
          </Text>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setShowDate(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={tr(
              "Velg neste betaling eller fornyelse",
              "Choose next billing or renewal date",
            )}
            style={S.datePickerButton}
          >
            <Text
              style={fields.date ? S.datePickerValue : S.datePickerPlaceholder}
            >
              {fields.date || tr("Velg dato", "Choose date")}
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
  );
}
