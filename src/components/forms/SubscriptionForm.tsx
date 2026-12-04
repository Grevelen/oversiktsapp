import { useRef, type ReactNode } from "react";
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
import type { BudgetType, CustomCategories, Period } from "../../domain/types";
import {
  resolveBudgetType,
  subscriptionGroupIcon,
} from "../../domain/catalogs";
import {
  CUSTOM_CATEGORY_GROUP,
  getSubscriptionGroups,
  isPlaceholderCategory,
  matchCategoryInput,
} from "../../domain/categoryMatcher";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { getTextSuggestions, TextSuggestions } from "../Common";
import { AmountHeroField } from "./AmountHeroField";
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
  budgetType = "personal",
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
  budgetType?: BudgetType;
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
  const resolvedBudgetType = resolveBudgetType(budgetType);

  const groups = getSubscriptionGroups(customCategories, resolvedBudgetType);
  const suggestions = getTextSuggestions(fields.name || "", groups, trCat);
  const inputState = matchCategoryInput(
    "subscription",
    fields.name || "",
    customCategories,
    { preferredGroup: subscriptionGroup, budgetType: resolvedBudgetType },
  );
  const exactMatch =
    inputState.status === "matched" ? inputState.match : undefined;

  const isBusiness = resolvedBudgetType === "business";

  const handleNameChange = (v: string) => {
    const nextState = matchCategoryInput(
      "subscription",
      v,
      customCategories,
      { preferredGroup: subscriptionGroup, budgetType: resolvedBudgetType },
    );
    if (nextState.status === "matched" && nextState.match.group) {
      if (subscriptionGroup !== nextState.match.group) {
        autoOpenedRef.current = true;
        setSubscriptionGroup(nextState.match.group);
      }
      mergeFields({ name: v, category: nextState.match.group });
    } else {
      setField("name", v);
    }
  };

  const activeGroupItems = subscriptionGroup
    ? groups.find(([g]) => g === subscriptionGroup)?.[1] || []
    : [];
  const showOptionList =
    activeGroupItems.length > 0 &&
    !activeGroupItems.every((t) => isPlaceholderCategory(t));

  return (
    <>
      <Text style={[S.formLabel, { marginTop: 2 }]}>
        {isBusiness
          ? tr("Type programvare / avtale", "Software / agreement type")
          : tr("Type abonnement", "Subscription type")}
      </Text>

      {!subscriptionGroup ? (
        <>
          <Text style={[S.cardSub, { marginBottom: 10 }]}>
            {isBusiness
              ? tr(
                  "Velg avtaletype først, så tilpasses tjenester og felter automatisk.",
                  "Choose an agreement type first to see services and tailored fields.",
                )
              : tr(
                  "Velg abonnementstype først, så tilpasses tjenester og felter automatisk.",
                  "Choose a subscription type first to see services and tailored fields.",
                )}
          </Text>
          <View style={S.categoryGrid}>
            {groups.map(([group, items]) => (
              <Pressable
                key={group}
                onPress={() => {
                  autoOpenedRef.current = false;
                  setSubscriptionGroup(group);
                  setField("category", group);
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
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setSubscriptionGroup(null);
                setField("category", "");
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
                  name={subscriptionGroupIcon(subscriptionGroup)}
                  size={17}
                  color={C.white}
                />
              </View>
              <Text style={[S.categoryChoiceText, S.categoryChoiceTextOn]}>
                {trCat(subscriptionGroup)}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                autoOpenedRef.current = false;
                setSubscriptionGroup(null);
                setField("category", "");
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

          {showOptionList ? (
            <>
              <Text style={[S.formLabel, { marginTop: 6 }]}>
                {tr("Tjeneste", "Service")}
              </Text>
              <View style={S.expenseOptionList}>
                {activeGroupItems.map((t) => {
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
                        setField("name", placeholder ? "" : trCat(t));
                        if (placeholder) {
                          setTimeout(() => nameInputRef.current?.focus(), 60);
                        } else if (!fields.monthly) {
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

          <TextInput
            ref={nameInputRef}
            key="category-input"
            value={fields.name || ""}
            onChangeText={handleNameChange}
            onFocus={onInputFocus}
            accessibilityLabel={
              isBusiness
                ? tr("Navn på programvare / avtale", "Software / agreement name")
                : tr("Navn på abonnement", "Subscription name")
            }
            returnKeyType={fields.monthly ? "done" : "next"}
            onSubmitEditing={() => {
              if (!fields.monthly) amountInputRef.current?.focus();
            }}
            placeholder={
              isBusiness
                ? tr(
                    "F.eks. Fiken, Microsoft 365 eller Cloudflare",
                    "E.g. Microsoft 365, Accounting, or Hosting",
                  )
                : showOptionList
                  ? tr(
                      "Velg over eller skriv inn her",
                      "Choose above or type here",
                    )
                  : tr("Skriv inn navn", "Enter name")
            }
            placeholderTextColor={C.muted}
            style={[S.input, { marginTop: showOptionList ? 8 : 4 }]}
          />

          <TextSuggestions
            query={fields.name || ""}
            groups={groups}
            suggestions={suggestions}
            onSelect={({ group, label }) => {
              autoOpenedRef.current = false;
              setSubscriptionGroup(group);
              mergeFields({ name: trCat(label), category: group });
              if (!fields.monthly) {
                amountInputRef.current?.focus();
              } else {
                Keyboard.dismiss();
              }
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
                      const keepGroup =
                        subscriptionGroup &&
                        subscriptionGroup !== CUSTOM_CATEGORY_GROUP
                          ? subscriptionGroup
                          : CUSTOM_CATEGORY_GROUP;
                      if (!subscriptionGroup) {
                        setSubscriptionGroup(CUSTOM_CATEGORY_GROUP);
                      }
                      mergeFields({ name: label, category: keepGroup });
                    }
                  : undefined
              }
            />
          ) : null}

          <AmountHeroField
            label={
              isBusiness
                ? tr("Beløp (eks. mva)", "Amount (excl. VAT)")
                : tr("Beløp", "Amount")
            }
            value={fields.monthly || ""}
            onChangeText={(v) => setField("monthly", v)}
            period={subscriptionPeriod}
            periodOptions={[
              ["month", tr("Måned", "Month")],
              ["quarter", tr("Kvartal", "Quarter")],
              ["year", tr("År", "Year")],
            ]}
            onSelectPeriod={setSubscriptionPeriod}
            inputRef={amountInputRef}
            onFocus={onInputFocus}
          />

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
              <Text style={S.formLabel}>
                {tr("Notat (valgfritt)", "Note (optional)")}
              </Text>
              <TextInput
                ref={noteInputRef}
                value={fields.note || ""}
                onChangeText={(v) => setField("note", v)}
                onFocus={onInputFocus}
                onContentSizeChange={() => onTargetFocus?.(noteInputRef.current)}
                placeholder={
                  isBusiness
                    ? tr(
                        "F.eks. antall lisenser, avdeling eller avtalenummer",
                        "E.g. number of seats, department, or contract ID",
                      )
                    : tr(
                        "F.eks. familieabonnement, jobb, student eller annet",
                        "E.g. family plan, work, student, etc.",
                      )
                }
                placeholderTextColor={C.muted}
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
      )}
    </>
  );
}
