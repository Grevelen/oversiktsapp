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
import type { CustomCategories, Period } from "../../domain/types";
import { subscriptionGroupIcon } from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
} from "../../domain/categoryMatcher";
import {
  groupDigits,
  kr,
  num,
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { CustomCategoryBanner } from "./CustomCategoryBanner";
import { FormDateField } from "./FormDateField";

export function SubscriptionForm({
  fields,
  setField,
  mergeFields,
  subscriptionGroup,
  setSubscriptionGroup,
  subscriptionPeriod,
  setSubscriptionPeriod,
  moreOpen,
  setMoreOpen,
  showDate,
  setShowDate,
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
  onTargetFocus,
  personPicker,
}: {
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  mergeFields: (patch: Record<string, string>) => void;
  subscriptionGroup: string | null;
  setSubscriptionGroup: (group: string | null) => void;
  subscriptionPeriod: Period;
  setSubscriptionPeriod: (period: Period) => void;
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onTargetFocus?: (target: unknown) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const nameInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
  const noteInputRef = useRef<TextInputInstance>(null);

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
      <Text style={S.formLabel}>{tr("Kategori", "Category")}</Text>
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
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.categoryChoice,
                  pressed && S.pressedSubtle,
                ]}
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
              accessibilityRole="button"
              style={({ pressed }) => [
                S.categoryBack,
                pressed && S.pressedSubtle,
              ]}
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
                        const placeholder = isPlaceholderCategory(t);
                        setField("name", placeholder ? "" : t);
                        if (placeholder) {
                          nameInputRef.current?.focus();
                        } else if (!fields.monthly) {
                          amountInputRef.current?.focus();
                        }
                      }}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      style={({ pressed }) => [
                        S.expenseOption,
                        isSelected && S.expenseOptionOn,
                        pressed && S.pressedSubtle,
                      ]}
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
        ref={nameInputRef}
        key="category-input"
        value={fields.name || ""}
        onChangeText={handleNameChange}
        onFocus={onInputFocus}
        returnKeyType="next"
        onSubmitEditing={() => amountInputRef.current?.focus()}
        placeholder={tr(
          "Velg over eller skriv inn her",
          "Choose above or type here",
        )}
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
          if (!fields.monthly) amountInputRef.current?.focus();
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

      <Text style={S.formLabel}>{tr("Betalingsperiode", "Billing period")}</Text>
      <View style={S.chips}>
        {(
          [
            ["month", tr("Per måned", "Per month")],
            ["quarter", tr("Per kvartal", "Per quarter")],
            ["year", tr("Per år", "Per year")],
          ] as const
        ).map(([v, l]) => (
          <Pressable
            key={v}
            onPress={() => setSubscriptionPeriod(v)}
            accessibilityRole="button"
            accessibilityState={{ selected: subscriptionPeriod === v }}
            style={({ pressed }) => [
              S.chip,
              subscriptionPeriod === v && S.chipOn,
              pressed && S.pressedSubtle,
            ]}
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
        ref={amountInputRef}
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
        returnKeyType="done"
        style={S.input}
      />

      {num(fields.monthly) > 0 &&
      (subscriptionPeriod === "quarter" || subscriptionPeriod === "year") ? (
        <Text style={S.periodPreviewText}>
          = {kr(Math.round(periodToMonthly(num(fields.monthly), subscriptionPeriod)))}/
          {tr("mnd", "mo")}
        </Text>
      ) : null}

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

          <FormDateField
            label={tr(
              "Neste betaling / fornyelse",
              "Next billing / renewal",
            )}
            value={fields.date}
            placeholder={tr("Velg dato", "Choose date")}
            accessibilityLabel={tr(
              "Velg neste betaling eller fornyelse",
              "Choose next billing or renewal date",
            )}
            open={showDate}
            onOpen={() => setShowDate(true)}
            onClose={() => setShowDate(false)}
            onChange={(d) => setField("date", d)}
          />
        </>
      ) : null}
    </>
  );
}
