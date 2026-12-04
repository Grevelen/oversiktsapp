import { useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
  type TextInputInstance,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  BudgetType,
  CustomCategories,
  CustomCategoryKind,
  Period,
} from "../../domain/types";
import {
  INSURANCE_PROVIDERS,
  expenseGroupIcon,
  resolveBudgetType,
  subscriptionGroupIcon,
} from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getExpenseGroups,
  getExpenseSuggestionGroups,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
} from "../../domain/categoryMatcher";
import {
  isDefaultLoanSplitName,
  isLoanSplitCapable,
} from "../../domain/debtHelpers";
import { dateText, groupDigits, kr, num } from "../../domain/formatters";
import {
  estimateMonthlyReferenceNok,
  getExpenseReferenceCategory,
} from "../../domain/referenceEstimates";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { AmountHeroField } from "./AmountHeroField";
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
  loanSplitEnabled,
  setLoanSplitEnabled,
  moreOpen,
  setMoreOpen,
  showDate,
  setShowDate,
  autoFocusAmount,
  budgetType = "personal",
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
  loanSplitEnabled: boolean;
  setLoanSplitEnabled: (v: boolean) => void;
  moreOpen: boolean;
  setMoreOpen: (v: boolean) => void;
  showDate: boolean;
  setShowDate: (v: boolean) => void;
  autoFocusAmount?: boolean;
  budgetType?: BudgetType;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (kind: CustomCategoryKind, label: string) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  personPicker?: ReactNode;
}) {
  const { tr, trCat, currency } = useI18n();
  const autoOpenedRef = useRef(false);
  const nameInputRef = useRef<TextInputInstance>(null);
  const amountInputRef = useRef<TextInputInstance>(null);
  const [refHelperOpen, setRefHelperOpen] = useState(false);
  const [refAdults, setRefAdults] = useState(1);
  const [refChildren, setRefChildren] = useState(0);
  const resolvedBudgetType = resolveBudgetType(budgetType);
  const expenseGroups = getExpenseGroups(customCategories, resolvedBudgetType);
  const subscriptionGroups = getSubscriptionGroups(
    customCategories,
    resolvedBudgetType,
  );
  const suggestionGroups =
    expenseGroup === "Abonnement"
      ? subscriptionGroups
      : getExpenseSuggestionGroups(customCategories, resolvedBudgetType);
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
      budgetType: resolvedBudgetType,
    },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;
  const isBusiness = resolvedBudgetType === "business";
  const resolvedLoanName = exactMatch?.label || fields.name || "";
  const canLoanSplit = isLoanSplitCapable(resolvedLoanName, expenseGroup);
  const isLoanSplit = canLoanSplit && loanSplitEnabled;
  const isNonVatBusinessExpense =
    isBusiness &&
    (expenseGroup === "Lønn og personal" || expenseGroup === "Skatt og avgifter");
  const referenceCategory =
    !isBusiness && currency === "NOK" && expensePeriod === "month"
      ? getExpenseReferenceCategory(exactMatch?.label || fields.name || "")
      : null;
  const referenceEstimateNok = referenceCategory
    ? estimateMonthlyReferenceNok(
        referenceCategory,
        refAdults,
        referenceCategory === "childEquipment"
          ? Math.max(1, refChildren)
          : refChildren,
      )
    : null;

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
      budgetType: resolvedBudgetType,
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
      if (isDefaultLoanSplitName(nextState.match.label, isBusiness)) {
        setLoanSplitEnabled(true);
      }
    } else {
      setField("name", v);
    }
  };

  const isSubscriptionSubStep =
    expenseGroup === "Abonnement" && !subscriptionGroup;
  const activeOptionItems =
    expenseGroup === "Abonnement"
      ? subscriptionGroups.find(([g]) => g === subscriptionGroup)?.[1] || []
      : expenseGroups.find(([g]) => g === expenseGroup)?.[1] || [];
  const showOptionList =
    activeOptionItems.length > 0 &&
    !activeOptionItems.every((t) => isPlaceholderCategory(t));

  const nameLabel = isBusiness
    ? tr("Navn på kostnad", "Cost name")
    : expenseGroup === "Abonnement"
      ? tr("Navn på abonnement", "Subscription name")
      : expenseGroup === "Forsikringer"
        ? tr("Navn på forsikring", "Insurance name")
        : tr("Navn på utgift", "Expense name");

  return (
    <>
      <Text style={[S.formLabel, { marginTop: 2 }]}>
        {isBusiness
          ? tr("Kostnadskategori", "Cost category")
          : tr("Type utgift", "Expense type")}
      </Text>

      {!expenseGroup ? (
        <>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {isBusiness
              ? tr(
                  "Velg kostnadskategori først, så tilpasses undermeny og felter automatisk.",
                  "Choose a cost category first to see sub-options and tailored fields.",
                )
              : tr(
                  "Velg utgiftstype først, så tilpasses undermeny og felter automatisk.",
                  "Choose an expense type first to see sub-options and tailored fields.",
                )}
          </Text>
          <View style={S.categoryGrid}>
            {expenseGroups.map(([group, items]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setExpenseGroup(group);
                  setField("category", group);
                  if (
                    group !== "Abonnement" &&
                    items.length > 0 &&
                    items.every((t) => isPlaceholderCategory(t))
                  ) {
                    setTimeout(() => nameInputRef.current?.focus(), 60);
                  }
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
                    size={17}
                    color={C.green}
                  />
                </View>
                <Text style={S.categoryChoiceText}>{trCat(group)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : isSubscriptionSubStep ? (
        <>
          <View style={S.categorySelectedRow}>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setExpenseGroup(null);
                setSubscriptionGroup(null);
                mergeFields({ category: "", provider: "" });
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: true }}
              accessibilityHint={tr(
                "Trykk for å vise alle kategorier",
                "Tap to show all categories",
              )}
              style={({ pressed }) => [
                S.categoryChoice,
                S.categoryChoiceOn,
                pressed && S.pressedSoft,
              ]}
            >
              <View style={[S.categoryIcon, S.categoryIconOn]}>
                <Ionicons
                  name={expenseGroupIcon(expenseGroup)}
                  size={17}
                  color={C.white}
                />
              </View>
              <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                {trCat(expenseGroup)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setExpenseGroup(null);
                setSubscriptionGroup(null);
                mergeFields({ category: "", provider: "" });
              }}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.categoryBackBottom,
                { marginTop: 0, marginBottom: 0 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="chevron-back" size={15} color={C.green} />
              <Text style={S.categoryBackText}>
                {tr("Bytt type", "Change type")}
              </Text>
            </Pressable>
          </View>

          <Text style={[S.formLabel, { marginTop: 6 }]}>
            {isBusiness
              ? tr("Type programvare / avtale", "Software / agreement type")
              : tr("Type abonnement", "Subscription type")}
          </Text>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {tr(
              "Velg abonnementskategori for å se tjenester og felter.",
              "Choose a subscription category to see services and fields.",
            )}
          </Text>
          <View style={S.categoryGrid}>
            {subscriptionGroups.map(([group, items]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setSubscriptionGroup(group);
                  setField("category", "Abonnement");
                  if (
                    group === "Annet" ||
                    items.every((t) => isPlaceholderCategory(t))
                  ) {
                    setTimeout(() => nameInputRef.current?.focus(), 60);
                  }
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
                    size={17}
                    color={C.green}
                  />
                </View>
                <Text style={S.categoryChoiceText}>{trCat(group)}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : (
        <>
          <View style={S.categorySelectedRow}>
            {expenseGroup === "Abonnement" && subscriptionGroup ? (
              <>
                <Pressable
                  onPress={() => {
                    autoOpenedRef.current = false;
                    setSubscriptionGroup(null);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.categoryParentPill,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons
                    name={expenseGroupIcon(expenseGroup)}
                    size={16}
                    color={C.green}
                  />
                  <Text style={S.categoryParentPillText}>
                    {trCat(expenseGroup)}
                  </Text>
                </Pressable>
                <Ionicons name="chevron-forward" size={14} color={C.muted} />
                <Pressable
                  onPress={() => {
                    autoOpenedRef.current = false;
                    setSubscriptionGroup(null);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: true }}
                  style={({ pressed }) => [
                    S.categoryChoice,
                    S.categoryChoiceOn,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <View style={[S.categoryIcon, S.categoryIconOn]}>
                    <Ionicons
                      name={subscriptionGroupIcon(subscriptionGroup)}
                      size={17}
                      color={C.white}
                    />
                  </View>
                  <Text
                    style={[S.categoryChoiceText, S.categoryChoiceTextOn]}
                  >
                    {trCat(subscriptionGroup)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    autoOpenedRef.current = false;
                    setSubscriptionGroup(null);
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.categoryBackBottom,
                    { marginTop: 0, marginBottom: 0 },
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="chevron-back" size={15} color={C.green} />
                  <Text style={S.categoryBackText}>
                    {tr("Bytt type", "Change type")}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <Pressable
                  onPress={() => {
                    autoOpenedRef.current = false;
                    setExpenseGroup(null);
                    setSubscriptionGroup(null);
                    mergeFields({ category: "", provider: "" });
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: true }}
                  accessibilityHint={tr(
                    "Trykk for å vise alle kategorier",
                    "Tap to show all categories",
                  )}
                  style={({ pressed }) => [
                    S.categoryChoice,
                    S.categoryChoiceOn,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <View style={[S.categoryIcon, S.categoryIconOn]}>
                    <Ionicons
                      name={expenseGroupIcon(expenseGroup)}
                      size={17}
                      color={C.white}
                    />
                  </View>
                  <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                    {trCat(expenseGroup)}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    autoOpenedRef.current = false;
                    setExpenseGroup(null);
                    setSubscriptionGroup(null);
                    mergeFields({ category: "", provider: "" });
                  }}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.categoryBackBottom,
                    { marginTop: 0, marginBottom: 0 },
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="chevron-back" size={15} color={C.green} />
                  <Text style={S.categoryBackText}>
                    {tr("Bytt type", "Change type")}
                  </Text>
                </Pressable>
              </>
            )}
          </View>

          {(expenseGroup === "Forsikringer" ||
            expenseGroup === "Abonnement") &&
          expensePeriod !== "once" ? (
            <Text style={[S.cardSub, { marginBottom: 8 }]}>
              {isBusiness
                ? tr(
                    "Lagres automatisk under Avtaler og inngår i resultatbudsjettet.",
                    "Saved automatically under Agreements and included in Result.",
                  )
                : expenseGroup === "Forsikringer"
                  ? tr(
                      "Lagres automatisk i Forsikringer-fanen og inngår i budsjettet.",
                      "Saved automatically in the Insurance tab and included in your budget.",
                    )
                  : tr(
                      "Lagres automatisk i Abonnement-fanen og inngår i budsjettet.",
                      "Saved automatically in the Subscriptions tab and included in your budget.",
                    )}
            </Text>
          ) : null}

          {showOptionList ? (
            <>
              <Text style={[S.formLabel, { marginTop: 6 }]}>
                {expenseGroup === "Abonnement"
                  ? tr("Tjeneste", "Service")
                  : tr("Kategori", "Category")}
              </Text>
              <View style={S.expenseOptionList}>
                {activeOptionItems.map((t) => {
                  const isSelected =
                    !isPlaceholderCategory(t) &&
                    exactMatch?.group === expenseGroup &&
                    (expenseGroup !== "Abonnement" ||
                      exactMatch?.subGroup === subscriptionGroup) &&
                    exactMatch?.label === t;
                  return (
                    <Pressable
                      key={t}
                      onPress={() => {
                        autoOpenedRef.current = false;
                        const placeholder = isPlaceholderCategory(t);
                        mergeFields({
                          name: placeholder ? "" : trCat(t),
                          category: expenseGroup,
                        });
                        if (isDefaultLoanSplitName(t, isBusiness)) {
                          setLoanSplitEnabled(true);
                        } else if (!isLoanSplitCapable(t, expenseGroup)) {
                          setLoanSplitEnabled(false);
                        }
                        if (placeholder) {
                          setTimeout(() => nameInputRef.current?.focus(), 60);
                        } else if (
                          !fields.monthly &&
                          !isDefaultLoanSplitName(t, isBusiness)
                        ) {
                          setTimeout(() => amountInputRef.current?.focus(), 60);
                        } else {
                          Keyboard.dismiss();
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
                        <Ionicons name="checkmark" size={18} color={C.white} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          <Text style={[S.formLabel, { marginTop: 10 }]}>{nameLabel}</Text>
          <TextInput
            ref={nameInputRef}
            key="category-input"
            value={fields.name || ""}
            onChangeText={handleNameChange}
            onFocus={onInputFocus}
            returnKeyType="next"
            onSubmitEditing={() => amountInputRef.current?.focus()}
            placeholder={
              resolvedBudgetType === "business"
                ? tr(
                    "F.eks. Kontorleie, Fiken eller Annonsering",
                    "E.g. Office rent, Software, or Advertising",
                  )
                : tr(
                    "Velg over eller skriv inn her",
                    "Choose above or type here",
                  )
            }
            placeholderTextColor={C.muted}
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
                mergeFields({ name: trCat(label), category: "Abonnement" });
              } else {
                setExpenseGroup(group);
                setSubscriptionGroup(null);
                mergeFields({ name: trCat(label), category: group });
                if (isDefaultLoanSplitName(label, isBusiness)) {
                  setLoanSplitEnabled(true);
                } else if (!isLoanSplitCapable(label, group)) {
                  setLoanSplitEnabled(false);
                }
              }
              if (
                !fields.monthly &&
                !isDefaultLoanSplitName(label, isBusiness)
              ) {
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
                        const keepGroup =
                          expenseGroup && expenseGroup !== CUSTOM_CATEGORY_GROUP
                            ? expenseGroup
                            : CUSTOM_CATEGORY_GROUP;
                        if (!expenseGroup) {
                          setExpenseGroup(CUSTOM_CATEGORY_GROUP);
                        }
                        setSubscriptionGroup(null);
                        mergeFields({ name: label, category: keepGroup });
                      }
                    }
                  : undefined
              }
            />
          ) : null}

          {canLoanSplit ? (
            <View
              style={{
                flexDirection: "row",
                backgroundColor: C.surfaceStrong,
                borderRadius: 12,
                padding: 3,
                marginTop: 10,
                marginBottom: 4,
              }}
            >
              <Pressable
                onPress={() => {
                  const sum = num(fields.interest) + num(fields.principal);
                  if (sum > 0 && !num(fields.monthly)) {
                    setField("monthly", groupDigits(String(Math.round(sum))));
                  }
                  setLoanSplitEnabled(false);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: !loanSplitEnabled }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 9,
                  alignItems: "center",
                  backgroundColor: !loanSplitEnabled ? C.surface : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: !loanSplitEnabled ? "700" : "500",
                    color: !loanSplitEnabled ? C.dark : C.sub,
                  }}
                >
                  {tr("Samlet beløp", "Total payment")}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setLoanSplitEnabled(true)}
                accessibilityRole="button"
                accessibilityState={{ selected: loanSplitEnabled }}
                style={{
                  flex: 1,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 9,
                  alignItems: "center",
                  backgroundColor: loanSplitEnabled ? C.surface : "transparent",
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: loanSplitEnabled ? "700" : "500",
                    color: loanSplitEnabled ? C.dark : C.sub,
                  }}
                >
                  {tr("Renter og avdrag", "Interest & principal")}
                </Text>
              </Pressable>
            </View>
          ) : null}

          {isLoanSplit ? (
            <View style={S.mortgageBox}>
              <Text style={[S.formLabel, { marginTop: 0 }]}>
                {tr(
                  "Fordel renter (kostnad) og avdrag (formue)",
                  "Split interest (cost) and principal (wealth)",
                )}
              </Text>
              <TextInput
                value={fields.interest || ""}
                onChangeText={(v) => setField("interest", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("Renter per måned", "Interest per month")}
                placeholderTextColor={C.muted}
                keyboardType="decimal-pad"
                returnKeyType="done"
                style={S.input}
              />
              <TextInput
                value={fields.principal || ""}
                onChangeText={(v) => setField("principal", groupDigits(v))}
                onFocus={onInputFocus}
                placeholder={tr("Avdrag per måned", "Principal per month")}
                placeholderTextColor={C.muted}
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
          ) : (
            <>
              <AmountHeroField
                label={
                  isBusiness && !isNonVatBusinessExpense
                    ? tr("Beløp (eks. mva)", "Amount (excl. VAT)")
                    : tr("Beløp", "Amount")
                }
                value={fields.monthly || ""}
                onChangeText={(v) => setField("monthly", v)}
                period={expensePeriod}
                periodOptions={[
                  ["month", tr("Måned", "Month")],
                  ["quarter", tr("Kvartal", "Quarter")],
                  ["year", tr("År", "Year")],
                  ["once", tr("Enkeltpost", "One-time")],
                ]}
                onSelectPeriod={setExpensePeriod}
                inputRef={amountInputRef}
                onFocus={onInputFocus}
                autoFocus={autoFocusAmount}
              />
              {referenceCategory && referenceEstimateNok !== null ? (
                <View style={{ marginBottom: 8 }}>
                  <Pressable
                    onPress={() => setRefHelperOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: refHelperOpen }}
                    style={({ pressed }) => [
                      S.extraToggle,
                      { marginTop: 0, marginBottom: refHelperOpen ? 8 : 0 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text style={S.extraToggleText}>
                      {refHelperOpen
                        ? tr(
                            "Skjul veiledende månedsestimat",
                            "Hide reference estimate",
                          )
                        : tr(
                            "Usikker på beløp? Veiledende estimat (Norge)",
                            "Unsure? Norwegian reference estimate",
                          )}
                    </Text>
                    <Ionicons
                      name={refHelperOpen ? "chevron-up" : "chevron-down"}
                      size={16}
                      color={C.green}
                    />
                  </Pressable>
                  {refHelperOpen ? (
                    <View
                      style={[
                        S.personInfoCard,
                        { marginTop: 0, marginBottom: 0, gap: 10 },
                      ]}
                    >
                      <Text style={S.personInfoText}>
                        {tr(
                          "Veiledende norsk husholdningsestimat – juster alltid etter eget forbruk.",
                          "Illustrative Norwegian household estimate — always adjust to your own spending.",
                        )}
                      </Text>
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 8,
                          alignItems: "center",
                        }}
                      >
                        {referenceCategory !== "childEquipment" ? (
                          <View
                            style={{
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <Text style={S.cardSub}>
                              {tr("Voksne:", "Adults:")}
                            </Text>
                            {[1, 2, 3].map((n) => (
                              <Pressable
                                key={`a-${n}`}
                                onPress={() => setRefAdults(n)}
                                accessibilityRole="button"
                                accessibilityState={{
                                  selected: refAdults === n,
                                }}
                                style={[
                                  S.chip,
                                  refAdults === n && S.chipOn,
                                  { paddingHorizontal: 10, paddingVertical: 5 },
                                ]}
                              >
                                <Text
                                  style={[
                                    S.chipText,
                                    refAdults === n && S.chipTextOn,
                                  ]}
                                >
                                  {n}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 6,
                          }}
                        >
                          <Text style={S.cardSub}>{tr("Barn:", "Kids:")}</Text>
                          {(referenceCategory === "childEquipment"
                            ? [1, 2, 3]
                            : [0, 1, 2, 3]
                          ).map((n) => {
                            const effectiveChildren =
                              referenceCategory === "childEquipment"
                                ? Math.max(1, refChildren)
                                : refChildren;
                            const active = effectiveChildren === n;
                            return (
                              <Pressable
                                key={`c-${n}`}
                                onPress={() => setRefChildren(n)}
                                accessibilityRole="button"
                                accessibilityState={{ selected: active }}
                                style={[
                                  S.chip,
                                  active && S.chipOn,
                                  { paddingHorizontal: 10, paddingVertical: 5 },
                                ]}
                              >
                                <Text
                                  style={[S.chipText, active && S.chipTextOn]}
                                >
                                  {n}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </View>
                      <Pressable
                        onPress={() => {
                          setField(
                            "monthly",
                            groupDigits(String(referenceEstimateNok)),
                          );
                          setRefHelperOpen(false);
                        }}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.secondaryButton,
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Text style={S.secondaryButtonText}>
                          {tr(
                            `Bruk veiledende ${kr(referenceEstimateNok)}/mnd`,
                            `Use estimate ${kr(referenceEstimateNok)}/mo`,
                          )}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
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
          )}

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
                placeholderTextColor={C.muted}
                style={S.input}
              />
            </>
          ) : null}

          {personPicker}

          <Pressable
            onPress={() => {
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
              {isBusiness &&
              expenseGroup !== "Forsikringer" &&
              expenseGroup !== "Abonnement" ? (
                <TextInput
                  value={fields.origin || ""}
                  onChangeText={(v) => setField("origin", v)}
                  onFocus={onInputFocus}
                  returnKeyType="done"
                  placeholder={tr(
                    "Leverandør eller mottaker (valgfritt)",
                    "Vendor or recipient (optional)",
                  )}
                  placeholderTextColor={C.muted}
                  style={S.input}
                />
              ) : null}
              <TextInput
                value={fields.note || ""}
                onChangeText={(v) => setField("note", v)}
                onFocus={onInputFocus}
                returnKeyType="done"
                placeholder={tr("Notat (valgfritt)", "Note (optional)")}
                placeholderTextColor={C.muted}
                style={S.input}
              />
            </>
          ) : null}
        </>
      )}
    </>
  );
}
