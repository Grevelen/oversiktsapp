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
  periodToMonthly,
} from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { CustomCategoryBanner } from "./CustomCategoryBanner";
import { FormDateField } from "./FormDateField";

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
  moreOpen,
  setMoreOpen,
  showDate,
  setShowDate,
  customCategories,
  onSaveCustomCategory,
  onInputFocus,
  personPicker,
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
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (kind: CustomCategoryKind, label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat } = useI18n();
  const autoOpenedRef = useRef(false);
  const nameInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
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
      <Text style={S.formLabel}>{tr("Utgiftstype", "Expense type")}</Text>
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
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.categoryChoice,
                  pressed && S.pressedSubtle,
                ]}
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
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      S.categoryBack,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons name="chevron-back" size={18} color={C.green} />
                    <Text style={S.categoryBackText}>
                      {tr(
                        "Alle abonnementskategorier",
                        "All subscription categories",
                      )}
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
                            const placeholder = isPlaceholderCategory(t);
                            mergeFields({
                              name: placeholder ? "" : t,
                              category: "Abonnement",
                            });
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
                        const placeholder = isPlaceholderCategory(t);
                        mergeFields({
                          name: placeholder ? "" : t,
                          category: expenseGroup,
                        });
                        if (placeholder) {
                          nameInputRef.current?.focus();
                        } else if (!fields.monthly && t !== "Boliglån") {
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
                })}
              </View>
            )}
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
          if (!fields.monthly && label !== "Boliglån") {
            amountInputRef.current?.focus();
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
          <Text style={S.formLabel}>
            {tr("Forsikringsselskap", "Insurance provider")}
          </Text>
          <View style={S.suggestionWrap}>
            {INSURANCE_PROVIDERS.map((t) => {
              const isOther = t === "Annet selskap";
              const selected = !isOther && fields.provider === t;
              return (
                <Pressable
                  key={t}
                  onPress={() => setField("provider", isOther ? "" : t)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    S.suggestionChip,
                    selected && S.suggestionChipOn,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text
                    style={[
                      S.suggestionText,
                      selected && S.suggestionTextOn,
                    ]}
                  >
                    {isOther ? tr("Annet selskap", "Other provider") : t}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={fields.provider || ""}
            onChangeText={(v) => setField("provider", v)}
            onFocus={onInputFocus}
            returnKeyType="done"
            placeholder={tr(
              "Velg over eller skriv inn her",
              "Choose above or type here",
            )}
            style={S.input}
          />
        </>
      ) : null}

      {isMortgage ? (
        <View style={S.mortgageBox}>
          <Text style={S.formLabel}>
            {tr("Fordel boliglånet", "Split mortgage payment")}
          </Text>
          <TextInput
            value={fields.interest || ""}
            onChangeText={(v) => setField("interest", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Renter per måned", "Interest per month")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />
          <TextInput
            value={fields.principal || ""}
            onChangeText={(v) => setField("principal", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={tr("Avdrag per måned", "Principal per month")}
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />
          {num(fields.interest) + num(fields.principal) > 0 ? (
            <Text style={S.mortgageTotal}>
              {tr("Total termin", "Total payment")}:{" "}
              {kr(num(fields.interest) + num(fields.principal))}/
              {tr("mnd", "mo")}
            </Text>
          ) : null}
        </View>
      ) : null}

      {!isMortgage ? (
        <>
          <Text style={S.formLabel}>
            {tr("Kostnaden gjelder", "Frequency")}
          </Text>
          <View style={S.chips}>
            {(
              [
                ["month", tr("Per måned", "Per month")],
                ["quarter", tr("Per kvartal", "Per quarter")],
                ["year", tr("Per år", "Per year")],
                ["once", tr("Enkeltpost", "One-time")],
              ] as const
            ).map(([v, l]) => (
              <Pressable
                key={v}
                onPress={() => setExpensePeriod(v)}
                accessibilityRole="button"
                accessibilityState={{ selected: expensePeriod === v }}
                style={({ pressed }) => [
                  S.chip,
                  expensePeriod === v && S.chipOn,
                  pressed && S.pressedSubtle,
                ]}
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
            ref={amountInputRef}
            value={fields.monthly || ""}
            onChangeText={(v) => setField("monthly", groupDigits(v))}
            onFocus={onInputFocus}
            placeholder={
              expensePeriod === "once"
                ? tr("Kostnad (enkeltpost)", "Amount (one-time)")
                : expensePeriod === "quarter"
                  ? tr("Kostnad per kvartal", "Cost per quarter")
                  : expensePeriod === "year"
                    ? tr("Kostnad per år", "Cost per year")
                    : tr("Kostnad per måned", "Cost per month")
            }
            keyboardType="decimal-pad"
            returnKeyType="done"
            style={S.input}
          />
          {num(fields.monthly) > 0 &&
          (expensePeriod === "quarter" || expensePeriod === "year") ? (
            <Text style={S.periodPreviewText}>
              = {kr(Math.round(periodToMonthly(num(fields.monthly), expensePeriod)))}/
              {tr("mnd", "mo")}
            </Text>
          ) : null}
          {expensePeriod === "once" ? (
            <FormDateField
              label={tr(
                "Dato (gjelder for den måneden)",
                "Date (applies to that month)",
              )}
              value={fields.date}
              placeholder={dateText(new Date())}
              accessibilityLabel={tr(
                "Velg dato for enkeltpost",
                "Choose date for one-time item",
              )}
              open={showDate}
              onOpen={() => setShowDate(true)}
              onClose={() => setShowDate(false)}
              onChange={(d) => setField("date", d)}
            />
          ) : null}
        </>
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
        <TextInput
          value={fields.note || ""}
          onChangeText={(v) => setField("note", v)}
          onFocus={onInputFocus}
          returnKeyType="done"
          placeholder={tr("Notat (valgfritt)", "Note (optional)")}
          style={S.input}
        />
      ) : null}
    </>
  );
}
