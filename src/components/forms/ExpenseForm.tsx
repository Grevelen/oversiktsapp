import { useRef } from "react";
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
import type {
  CustomCategories,
  CustomCategoryKind,
  Period,
} from "../../domain/types";
import {
  INSURANCE_PROVIDERS,
  expenseGroupIcon,
  subscriptionGroupIcon,
} from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getExpenseGroups,
  getExpenseSuggestionGroups,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
  normalizeCategoryText,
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
  showDate,
  setShowDate,
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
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
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (kind: CustomCategoryKind, label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
}) {
  const { trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const expenseGroups = getExpenseGroups(customCategories);
  const subscriptionGroups = getSubscriptionGroups(customCategories);
  const suggestionGroups =
    expenseGroup === "Abonnement"
      ? subscriptionGroups
      : getExpenseSuggestionGroups(customCategories);
  const suggestions = getTextSuggestions(
    fields.name || "",
    suggestionGroups,
    trCat,
  );

  const isExpenseGroupLabel = (group: string, label: string): boolean =>
    expenseGroups.some(
      ([g, labels]) => g === group && labels.includes(label),
    );
  const isSubscriptionGroupLabel = (group: string, label: string): boolean =>
    subscriptionGroups.some(
      ([g, labels]) => g === group && labels.includes(label),
    );

  const inputState = matchCategoryInput(
    "expense",
    fields.name || "",
    customCategories,
    {
      preferredGroup: expenseGroup,
      preferredSubGroup: subscriptionGroup,
    },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;
  const isMortgage =
    exactMatch?.label === "Boliglån" ||
    normalizeCategoryText(fields.name || "") === "boliglan";

  const customSaveKind: CustomCategoryKind =
    expenseGroup === "Abonnement"
      ? "subscription"
      : expenseGroup === "Forsikringer"
        ? "insurance"
        : "expense";

  const handleNameChange = (v: string) => {
    const nextState = matchCategoryInput("expense", v, customCategories, {
      preferredGroup: expenseGroup,
      preferredSubGroup: subscriptionGroup,
    });
    if (nextState.status === "matched" && nextState.match.group) {
      const targetGroup = nextState.match.group;
      const targetSub = nextState.match.subGroup ?? null;
      if (expenseGroup !== targetGroup || subscriptionGroup !== targetSub) {
        autoOpenedRef.current = true;
        setExpenseGroup(targetGroup);
        setSubscriptionGroup(targetSub);
      }
      mergeFields({ name: v, category: targetGroup });
    } else if (autoOpenedRef.current) {
      autoOpenedRef.current = false;
      setExpenseGroup(null);
      setSubscriptionGroup(null);
      mergeFields({ name: v, category: "" });
    } else {
      setField("name", v);
    }
  };

  return (
    <>
      <Text style={S.formLabel}>Utgiftstype</Text>
      <View>
        {!expenseGroup ? (
          <View style={S.categoryGrid}>
            {expenseGroups.map(([group]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setExpenseGroup(group);
                }}
                style={S.categoryChoice}
              >
                <View style={S.categoryIcon}>
                  <Ionicons
                    name={expenseGroupIcon(group)}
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
                setExpenseGroup(null);
                setSubscriptionGroup(null);
              }}
              style={S.categoryBack}
            >
              <Ionicons name="chevron-back" size={18} color={C.green} />
              <Text style={S.categoryBackText}>Alle kategorier</Text>
            </Pressable>
            <Text style={S.expenseSelectedTitle}>{trCat(expenseGroup)}</Text>

            {expenseGroup === "Abonnement" ? (
              !subscriptionGroup ? (
                <View style={S.categoryGrid}>
                  {subscriptionGroups.map(([group]) => (
                    <Pressable
                      key={group}
                      onPress={() => {
                        autoOpenedRef.current = false;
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
                      setField("name", "");
                    }}
                    style={S.categoryBack}
                  >
                    <Ionicons name="chevron-back" size={18} color={C.green} />
                    <Text style={S.categoryBackText}>
                      Alle abonnementskategorier
                    </Text>
                  </Pressable>
                  <Text style={S.expenseSelectedTitle}>
                    {trCat(subscriptionGroup)}
                  </Text>
                  <View style={S.expenseOptionList}>
                    {(
                      subscriptionGroups.find(
                        ([g]) => g === subscriptionGroup,
                      )?.[1] || []
                    ).map((t) => {
                      const isSelected =
                        !isPlaceholderCategory(t) &&
                        exactMatch?.group === "Abonnement" &&
                        exactMatch?.subGroup === subscriptionGroup &&
                        exactMatch?.label === t;
                      return (
                        <Pressable
                          key={t}
                          onPress={() => {
                            autoOpenedRef.current = false;
                            mergeFields({
                              name: isPlaceholderCategory(t) ? "" : t,
                              category: "Abonnement",
                            });
                          }}
                          style={[
                            S.expenseOption,
                            isSelected && S.expenseOptionOn,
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
                            <Ionicons
                              name="checkmark"
                              size={20}
                              color={C.white}
                            />
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              )
            ) : (
              <View style={S.expenseOptionList}>
                {(
                  expenseGroups.find(([g]) => g === expenseGroup)?.[1] || []
                ).map((t) => {
                  const isSelected =
                    !isPlaceholderCategory(t) &&
                    exactMatch?.group === expenseGroup &&
                    exactMatch?.label === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        autoOpenedRef.current = false;
                        mergeFields({
                          name: isPlaceholderCategory(t) ? "" : t,
                          category: expenseGroup,
                        });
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
                })}
              </View>
            )}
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
        groups={suggestionGroups}
        suggestions={suggestions}
        onSelect={({ group, label }) => {
          autoOpenedRef.current = false;
          const treatAsSubscription =
            expenseGroup === "Abonnement" ||
            (isSubscriptionGroupLabel(group, label) &&
              !isExpenseGroupLabel(group, label));
          if (treatAsSubscription) {
            setExpenseGroup("Abonnement");
            setSubscriptionGroup(group);
            mergeFields({ name: label, category: "Abonnement" });
          } else {
            setExpenseGroup(group);
            setSubscriptionGroup(null);
            mergeFields({ name: label, category: group });
          }
        }}
      />

      {inputState.status === "custom" ? (
        <CustomCategoryBanner
          kind={customSaveKind}
          label={inputState.label}
          canSave={inputState.canSave}
          hasSuggestions={suggestions.length > 0}
          onSave={
            onSaveCustomCategory
              ? (label) => {
                  onSaveCustomCategory(customSaveKind, label);
                  autoOpenedRef.current = false;
                  if (customSaveKind === "subscription") {
                    setExpenseGroup("Abonnement");
                    setSubscriptionGroup(CUSTOM_CATEGORY_GROUP);
                    mergeFields({ name: label, category: "Abonnement" });
                  } else if (customSaveKind === "insurance") {
                    setExpenseGroup("Forsikringer");
                    mergeFields({ name: label, category: "Forsikringer" });
                  } else {
                    setExpenseGroup(CUSTOM_CATEGORY_GROUP);
                    setSubscriptionGroup(null);
                    mergeFields({ name: label, category: CUSTOM_CATEGORY_GROUP });
                  }
                }
              : undefined
          }
        />
      ) : null}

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
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder="Velg over eller skriv inn her"
            style={S.input}
          />
        </>
      ) : null}

      {isMortgage ? (
        <View style={S.mortgageBox}>
          <Text style={S.formLabel}>Fordel boliglånet</Text>
          <TextInput
            value={fields.interest || ""}
            onChangeText={(v) => setField("interest", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder="Renter per måned"
            keyboardType="decimal-pad"
            style={S.input}
          />
          <TextInput
            value={fields.principal || ""}
            onChangeText={(v) => setField("principal", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder="Avdrag per måned"
            keyboardType="decimal-pad"
            style={S.input}
          />
          {num(fields.interest) + num(fields.principal) > 0 ? (
            <Text style={S.mortgageTotal}>
              Total termin: {kr(num(fields.interest) + num(fields.principal))}/mnd
            </Text>
          ) : null}
        </View>
      ) : null}

      {!isMortgage ? (
        <>
          <Text style={S.formLabel}>Kostnaden gjelder</Text>
          <View style={S.chips}>
            {(
              [
                ["month", "Per måned"],
                ["quarter", "Per kvartal"],
                ["year", "Per år"],
                ["once", "Enkeltpost"],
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
            onFocus={onInputFocus}
            placeholder={
              expensePeriod === "once"
                ? "Kostnad (enkeltpost)"
                : expensePeriod === "quarter"
                  ? "Kostnad per kvartal"
                  : expensePeriod === "year"
                    ? "Kostnad per år"
                    : "Kostnad per måned"
            }
            keyboardType="decimal-pad"
            style={S.input}
          />
          {num(fields.monthly) > 0 &&
          (expensePeriod === "quarter" || expensePeriod === "year") ? (
            <Text style={S.periodPreviewText}>
              = {kr(Math.round(periodToMonthly(num(fields.monthly), expensePeriod)))}/mnd
            </Text>
          ) : null}
          {expensePeriod === "once" ? (
            <>
              <Text style={S.formLabel}>Dato (gjelder for den måneden)</Text>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setShowDate(true);
                }}
                accessibilityRole="button"
                accessibilityLabel="Velg dato for enkeltpost"
                style={S.datePickerButton}
              >
                <Text
                  style={
                    fields.date ? S.datePickerValue : S.datePickerPlaceholder
                  }
                >
                  {fields.date || dateText(new Date())}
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
                        <Text style={S.datePickerDoneText}>Ferdig</Text>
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

      <TextInput
        value={fields.note || ""}
        onChangeText={(v) => setField("note", v)}
        onFocus={onInputFocus}
        returnKeyType="done"
        placeholder="Notat (valgfritt)"
        style={S.input}
      />
    </>
  );
}
