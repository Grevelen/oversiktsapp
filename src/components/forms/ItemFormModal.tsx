import { useEffect, useRef, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type {
  BudgetItem,
  CustomCategories,
  CustomCategoryKind,
  FormKind,
  Goal,
  GoalCategory,
  Insurance,
  InsuredValueUnit,
  Period,
  Person,
  PersonSplit,
  Subscription,
} from "../../domain/types";
import { normalizeSplits } from "../../domain/peopleEngine";
import {
  getIncomeGroups,
  matchCategoryInput,
  normalizeCategoryText,
} from "../../domain/categoryMatcher";
import {
  dateText,
  groupDigits,
  monthKeyFromDateText,
  num,
  periodToMonthly,
  toMonthKey,
} from "../../domain/formatters";
import {
  useFormAutoScroll,
  useKeyboardVisible,
} from "../../hooks/useKeyboardAvoidance";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { IncomeForm } from "./IncomeForm";
import { ExpenseForm } from "./ExpenseForm";
import { InsuranceForm } from "./InsuranceForm";
import { SubscriptionForm } from "./SubscriptionForm";
import { GoalForm } from "./GoalForm";
import { PersonSplitPicker } from "./PersonSplitPicker";

export type FormInitialValue =
  | Insurance
  | Subscription
  | Goal
  | BudgetItem
  | undefined;

export function ItemFormModal({
  kind,
  initial,
  editing,
  activeMonthKey,
  people,
  customCategories,
  onSaveCustomCategory,
  close,
  saveInsurance,
  saveSubscription,
  saveGoal,
  saveIncome,
  saveExpense,
}: {
  kind: FormKind;
  initial?: FormInitialValue;
  editing: boolean;
  activeMonthKey: string;
  people: Person[];
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (kind: CustomCategoryKind, label: string) => void;
  close: () => void;
  saveInsurance: (x: Omit<Insurance, "id">) => void;
  saveSubscription: (x: Omit<Subscription, "id">) => void;
  saveGoal: (x: Omit<Goal, "id">) => void;
  saveIncome: (x: Omit<BudgetItem, "id">) => void;
  saveExpense: (x: Omit<BudgetItem, "id">) => void;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const customCategoriesRef = useRef(customCategories);
  customCategoriesRef.current = customCategories;

  const { keyboardVisible } = useKeyboardVisible(Boolean(kind));
  const {
    handleScroll,
    onInputFocus,
    onTargetFocus,
    recenterFocusedInput,
    scrollToEnd,
  } = useFormAutoScroll(scrollRef, Boolean(kind));

  const [fields, setFields] = useState<Record<string, string>>({});
  const [splits, setSplits] = useState<PersonSplit[]>([]);
  const [goalCategory, setGoalCategory] = useState<GoalCategory>("Sparemål");
  const [moreInsurance, setMoreInsurance] = useState(false);
  const [expenseGroup, setExpenseGroup] = useState<string | null>(null);
  const [incomeGroup, setIncomeGroup] = useState<string | null>(null);
  const [subscriptionGroup, setSubscriptionGroup] = useState<string | null>(
    null,
  );
  const [incomePeriod, setIncomePeriod] = useState<Period>("month");
  const [expensePeriod, setExpensePeriod] = useState<Period>("month");
  const [subscriptionPeriod, setSubscriptionPeriod] = useState<Period>("month");
  const [insurancePeriod, setInsurancePeriod] = useState<Period>("month");
  const [showSubscriptionDate, setShowSubscriptionDate] = useState(false);
  const [showInsuranceStartDate, setShowInsuranceStartDate] = useState(false);
  const [showInsuranceExpiryDate, setShowInsuranceExpiryDate] = useState(false);
  const [showGoalDate, setShowGoalDate] = useState(false);
  const [showIncomeDate, setShowIncomeDate] = useState(false);
  const [showExpenseDate, setShowExpenseDate] = useState(false);
  const [insuredValueUnit, setInsuredValueUnit] =
    useState<InsuredValueUnit>("kr");
  const [customInsuranceSelected, setCustomInsuranceSelected] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [canScroll, setCanScroll] = useState(false);

  const layoutHeightRef = useRef(0);
  const contentHeightRef = useRef(0);
  const offsetYRef = useRef(0);

  const recomputeScrollFlags = () => {
    const scrollable = contentHeightRef.current > layoutHeightRef.current + 32;
    setCanScroll(scrollable);
    setAtBottom(
      !scrollable ||
        layoutHeightRef.current + offsetYRef.current >=
          contentHeightRef.current - 140,
    );
  };

  const setField = (key: string, value: string) =>
    setFields((prev) => ({ ...prev, [key]: value }));
  const mergeFields = (patch: Record<string, string>) =>
    setFields((prev) => ({ ...prev, ...patch }));

  // Re-center focused input if auto-match expands/collapses bubbles above it while typing.
  useEffect(() => {
    if (keyboardVisible) {
      recenterFocusedInput();
    }
  }, [
    incomeGroup,
    expenseGroup,
    subscriptionGroup,
    keyboardVisible,
    recenterFocusedInput,
  ]);

  // Note: customCategories is intentionally read via ref so saving a custom
  // category while creating/editing never resets form state.
  useEffect(() => {
    const i = (initial || {}) as Partial<
      Insurance & Subscription & Goal & BudgetItem
    >;
    const custom = customCategoriesRef.current;

    const defaultOnceDate = (() => {
      const current = toMonthKey();
      if (activeMonthKey === current) return dateText(new Date());
      const [y, m] = activeMonthKey.split("-").map(Number);
      return dateText(
        new Date(y || new Date().getFullYear(), (m || 1) - 1, 1),
      );
    })();

    if (kind === "insurance") {
      setFields({
        name: i.type || "",
        provider: i.provider || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        bonus: i.bonus || "",
        coverageType: i.coverageType || i.coverage || "",
        insuredValue: i.insuredValue || "",
        deductible: i.deductible || "",
        startDate: i.startDate || "",
        expiryDate: i.expiryDate || i.renewal || "",
        note: i.note || "",
      });
    } else if (kind === "subscription") {
      setFields({
        name: i.name || "",
        category: i.category || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        date: i.renewal || "",
        note: i.note || "",
      });
    } else if (kind === "goal") {
      setFields({
        name: i.name || "",
        monthly: i.monthly ? groupDigits(String(i.monthly)) : "",
        target: i.target ? groupDigits(String(i.target)) : "",
        saved: i.saved ? groupDigits(String(i.saved)) : "",
        date: i.targetDate || "",
      });
    } else if (kind === "income") {
      setFields({
        category: i.category || "",
        origin: i.origin || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        date: i.date || defaultOnceDate,
        note: i.note || "",
      });
    } else if (kind === "expense") {
      setFields({
        name: i.name || "",
        category: i.category || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        interest: i.interest ? groupDigits(String(i.interest)) : "",
        principal: i.principal ? groupDigits(String(i.principal)) : "",
        provider: i.origin || "",
        date: i.date || defaultOnceDate,
        note: i.note || "",
      });
    } else {
      setFields({});
    }

    setGoalCategory(
      kind === "goal" && i.category
        ? (i.category as GoalCategory)
        : "Sparemål",
    );
    setMoreInsurance(
      Boolean(
        i.bonus ||
          i.coverageType ||
          i.insuredValue ||
          i.deductible ||
          i.startDate ||
          i.expiryDate ||
          i.note,
      ),
    );

    if (kind === "expense") {
      const matched = i.name
        ? matchCategoryInput("expense", i.name, custom, {
            preferredGroup: i.category || null,
          })
        : null;
      setExpenseGroup(
        matched?.status === "matched" && matched.match.group
          ? matched.match.group
          : i.category || null,
      );
      setSubscriptionGroup(
        matched?.status === "matched" && matched.match.subGroup
          ? matched.match.subGroup
          : null,
      );
    } else {
      setExpenseGroup(null);
      setSubscriptionGroup(
        kind === "subscription"
          ? (() => {
              const matched = i.name
                ? matchCategoryInput("subscription", i.name, custom, {
                    preferredGroup: i.category || null,
                  })
                : null;
              return matched?.status === "matched" && matched.match.group
                ? matched.match.group
                : i.category || null;
            })()
          : null,
      );
    }

    setIncomeGroup(
      kind === "income" && i.category
        ? getIncomeGroups(custom).find(([, items]) =>
            items.some(
              (item) =>
                normalizeCategoryText(item) ===
                normalizeCategoryText(i.category!),
            ),
          )?.[0] || null
        : null,
    );

    setSubscriptionPeriod(
      kind === "subscription" ? i.registeredPeriod || "month" : "month",
    );
    setInsurancePeriod(
      kind === "insurance" ? i.registeredPeriod || "month" : "month",
    );
    setIncomePeriod(
      kind === "income" ? i.registeredPeriod || "month" : "month",
    );
    setExpensePeriod(
      kind === "expense" ? i.registeredPeriod || "month" : "month",
    );
    setInsuredValueUnit(
      kind === "insurance" ? i.insuredValueUnit || "kr" : "kr",
    );
    setCustomInsuranceSelected(
      kind === "insurance" && Boolean(i.type)
        ? matchCategoryInput("insurance", i.type || "", custom).status ===
            "custom"
        : false,
    );
    setShowSubscriptionDate(false);
    setShowInsuranceStartDate(false);
    setShowInsuranceExpiryDate(false);
    setShowGoalDate(false);
    setShowIncomeDate(false);
    setShowExpenseDate(false);
    setSplits(Array.isArray(i.splits) ? i.splits : []);
    offsetYRef.current = 0;
    setAtBottom(true);
    setCanScroll(false);
  }, [kind, initial, activeMonthKey]);

  if (!kind) return null;

  const handleClose = () => {
    Keyboard.dismiss();
    close();
  };

  const submit = () => {
    Keyboard.dismiss();
    const validIds = new Set(people.map((p) => p.id));
    const normalizedSplits = normalizeSplits(splits, validIds);

    if (kind === "insurance") {
      const amount = num(fields.monthly);
      const matched = matchCategoryInput(
        "insurance",
        fields.name || "",
        customCategories,
      );
      const canonicalType =
        matched.status === "matched"
          ? matched.match.label
          : fields.name?.trim() || "Forsikring";

      saveInsurance({
        type: canonicalType,
        provider: fields.provider?.trim() || "Ikke registrert",
        monthly: periodToMonthly(amount, insurancePeriod),
        registeredAmount: amount,
        registeredPeriod: insurancePeriod,
        coverage: fields.coverageType || "",
        renewal: fields.expiryDate || "",
        bonus: fields.bonus,
        coverageType: fields.coverageType,
        insuredValue: fields.insuredValue,
        insuredValueUnit,
        deductible: fields.deductible,
        startDate: fields.startDate,
        expiryDate: fields.expiryDate,
        note: fields.note?.trim() || undefined,
        splits: normalizedSplits,
      });
      return;
    }

    if (kind === "subscription") {
      const amount = num(fields.monthly);
      const matched = matchCategoryInput(
        "subscription",
        fields.name || "",
        customCategories,
        { preferredGroup: subscriptionGroup },
      );
      const canonicalName =
        matched.status === "matched"
          ? matched.match.label
          : fields.name?.trim() || "Abonnement";
      const canonicalCategory =
        matched.status === "matched" && matched.match.group
          ? matched.match.group
          : fields.category?.trim() || subscriptionGroup || "Annet";

      saveSubscription({
        name: canonicalName,
        category: canonicalCategory,
        monthly: periodToMonthly(amount, subscriptionPeriod),
        renewal: fields.date || "",
        registeredAmount: amount,
        registeredPeriod: subscriptionPeriod,
        note: fields.note?.trim() || "",
        splits: normalizedSplits,
      });
      return;
    }

    if (kind === "goal") {
      const existingGoal = initial as Goal | undefined;
      saveGoal({
        name: fields.name?.trim() || goalCategory,
        target: num(fields.target),
        saved: num(fields.saved),
        targetDate: fields.date || "",
        category: goalCategory,
        monthly: num(fields.monthly),
        imageUri: existingGoal?.imageUri,
        splits: normalizedSplits,
      });
      return;
    }

    if (kind === "income") {
      const amount = num(fields.monthly);
      const matched = matchCategoryInput(
        "income",
        fields.category || "",
        customCategories,
        { preferredGroup: incomeGroup },
      );
      const canonicalCategory =
        matched.status === "matched"
          ? matched.match.label
          : fields.category?.trim() || "";
      const chosenDate = fields.date || dateText(new Date());

      saveIncome({
        name: canonicalCategory || "Inntekt",
        category: canonicalCategory || "Annen inntekt",
        monthly: periodToMonthly(amount, incomePeriod),
        registeredAmount: amount,
        registeredPeriod: incomePeriod,
        monthKey:
          incomePeriod === "once"
            ? monthKeyFromDateText(chosenDate) || activeMonthKey
            : undefined,
        date: incomePeriod === "once" ? chosenDate : undefined,
        origin: fields.origin?.trim() || undefined,
        note: fields.note?.trim() || undefined,
        splits: normalizedSplits,
      });
      return;
    }

    const typed = fields.name?.trim() || "Utgift";
    const matched = matchCategoryInput("expense", typed, customCategories, {
      preferredGroup: expenseGroup,
      preferredSubGroup: subscriptionGroup,
    });
    const canonicalName =
      matched.status === "matched" ? matched.match.label : typed;
    const detectedCategory =
      matched.status === "matched" && matched.match.group
        ? matched.match.group
        : fields.category?.trim() || expenseGroup || "Annet";
    const isDetectedMortgage =
      canonicalName === "Boliglån" ||
      normalizeCategoryText(typed) === "boliglan";
    const amount = isDetectedMortgage
      ? num(fields.interest) + num(fields.principal)
      : num(fields.monthly);
    const period: Period = isDetectedMortgage ? "month" : expensePeriod;
    const chosenDate = fields.date || dateText(new Date());

    saveExpense({
      name: canonicalName,
      category: detectedCategory,
      monthly: periodToMonthly(amount, period),
      registeredAmount: amount,
      registeredPeriod: period,
      monthKey:
        period === "once"
          ? monthKeyFromDateText(chosenDate) || activeMonthKey
          : undefined,
      date: period === "once" ? chosenDate : undefined,
      origin:
        detectedCategory === "Forsikringer"
          ? fields.provider?.trim() || "Ikke registrert"
          : detectedCategory === "Abonnement"
            ? (matched.status === "matched" && matched.match.subGroup) ||
              subscriptionGroup ||
              "Annet"
            : undefined,
      interest: isDetectedMortgage ? num(fields.interest) : undefined,
      principal: isDetectedMortgage ? num(fields.principal) : undefined,
      note: fields.note?.trim() || undefined,
      splits: normalizedSplits,
    });
  };

  const title =
    kind === "insurance"
      ? "forsikring"
      : kind === "subscription"
        ? "abonnement"
        : kind === "goal"
          ? "sparing"
          : kind === "income"
            ? "inntekt"
            : "utgift";

  const showFloatingSave = !keyboardVisible && canScroll && !atBottom;

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[S.modalWrap, { paddingTop: insets.top + 12 }]}
        behavior="padding"
      >
        <Pressable style={S.backdrop} onPress={handleClose} />
        <View
          style={[
            S.modal,
            {
              maxHeight: keyboardVisible ? "100%" : "90%",
              paddingBottom: keyboardVisible
                ? 12
                : Math.max(24, insets.bottom + 12),
            },
          ]}
        >
          <View style={[S.modalHead, { alignItems: "center" }]}>
            <Text
              numberOfLines={1}
              style={[S.modalTitle, { flexShrink: 1, marginRight: 8 }]}
            >
              {editing ? "Rediger" : "Legg til"} {title}
            </Text>
            <View style={S.modalHeadActions}>
              {keyboardVisible ? (
                <>
                  <Pressable
                    onPress={() => Keyboard.dismiss()}
                    accessibilityRole="button"
                    accessibilityLabel="Skjul tastatur"
                    style={S.keyboardDoneChip}
                  >
                    <Text style={S.keyboardDoneText}>Ferdig</Text>
                  </Pressable>
                  <Pressable
                    onPress={submit}
                    accessibilityRole="button"
                    accessibilityLabel="Lagre"
                    style={S.headerSaveChip}
                  >
                    <Ionicons name="checkmark" size={15} color={C.white} />
                    <Text style={S.headerSaveText}>Lagre</Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel="Lukk"
                style={S.closeCircle}
              >
                <Ionicons name="close" size={20} color={C.ink} />
              </Pressable>
            </View>
          </View>

          <ScrollView
            ref={scrollRef}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={
              Platform.OS === "ios" ? "interactive" : "on-drag"
            }
            automaticallyAdjustKeyboardInsets={false}
            contentContainerStyle={[
              S.formScroll,
              { paddingBottom: showFloatingSave ? 96 : 28 },
            ]}
            onLayout={({ nativeEvent }) => {
              layoutHeightRef.current = nativeEvent.layout.height;
              recomputeScrollFlags();
            }}
            onContentSizeChange={(_w, h) => {
              contentHeightRef.current = h;
              recomputeScrollFlags();
            }}
            onScroll={(e) => {
              handleScroll(e);
              offsetYRef.current = e.nativeEvent.contentOffset.y;
              recomputeScrollFlags();
            }}
            scrollEventThrottle={16}
          >
            {kind === "income" ? (
              <IncomeForm
                fields={fields}
                setField={setField}
                incomeGroup={incomeGroup}
                setIncomeGroup={setIncomeGroup}
                incomePeriod={incomePeriod}
                setIncomePeriod={setIncomePeriod}
                showDate={showIncomeDate}
                setShowDate={setShowIncomeDate}
                customCategories={customCategories}
                onSaveCustomCategory={
                  onSaveCustomCategory
                    ? (label) => onSaveCustomCategory("income", label)
                    : undefined
                }
                onInputFocus={onInputFocus}
              />
            ) : null}

            {kind === "expense" ? (
              <ExpenseForm
                fields={fields}
                setField={setField}
                mergeFields={mergeFields}
                expenseGroup={expenseGroup}
                setExpenseGroup={setExpenseGroup}
                subscriptionGroup={subscriptionGroup}
                setSubscriptionGroup={setSubscriptionGroup}
                expensePeriod={expensePeriod}
                setExpensePeriod={setExpensePeriod}
                showDate={showExpenseDate}
                setShowDate={setShowExpenseDate}
                customCategories={customCategories}
                onSaveCustomCategory={onSaveCustomCategory}
                onInputFocus={onInputFocus}
              />
            ) : null}

            {kind === "insurance" ? (
              <InsuranceForm
                fields={fields}
                setField={setField}
                insurancePeriod={insurancePeriod}
                setInsurancePeriod={setInsurancePeriod}
                moreInsurance={moreInsurance}
                setMoreInsurance={setMoreInsurance}
                insuredValueUnit={insuredValueUnit}
                setInsuredValueUnit={setInsuredValueUnit}
                customInsuranceSelected={customInsuranceSelected}
                setCustomInsuranceSelected={setCustomInsuranceSelected}
                showStartDate={showInsuranceStartDate}
                setShowStartDate={setShowInsuranceStartDate}
                showExpiryDate={showInsuranceExpiryDate}
                setShowExpiryDate={setShowInsuranceExpiryDate}
                customCategories={customCategories}
                onSaveCustomCategory={
                  onSaveCustomCategory
                    ? (label) => onSaveCustomCategory("insurance", label)
                    : undefined
                }
                onInputFocus={onInputFocus}
              />
            ) : null}

            {kind === "subscription" ? (
              <SubscriptionForm
                fields={fields}
                setField={setField}
                mergeFields={mergeFields}
                subscriptionGroup={subscriptionGroup}
                setSubscriptionGroup={setSubscriptionGroup}
                subscriptionPeriod={subscriptionPeriod}
                setSubscriptionPeriod={setSubscriptionPeriod}
                showDate={showSubscriptionDate}
                setShowDate={setShowSubscriptionDate}
                customCategories={customCategories}
                onSaveCustomCategory={
                  onSaveCustomCategory
                    ? (label) => onSaveCustomCategory("subscription", label)
                    : undefined
                }
                onInputFocus={onInputFocus}
                onTargetFocus={onTargetFocus}
              />
            ) : null}

            {kind === "goal" ? (
              <GoalForm
                fields={fields}
                setField={setField}
                category={goalCategory}
                setCategory={setGoalCategory}
                showDate={showGoalDate}
                setShowDate={setShowGoalDate}
                onInputFocus={onInputFocus}
              />
            ) : null}

            <PersonSplitPicker
              people={people}
              splits={splits}
              onChange={setSplits}
              onInputFocus={onInputFocus}
              onExpandSplit={() => scrollToEnd(80)}
            />

            <Pressable
              onPress={submit}
              accessibilityRole="button"
              style={S.primary}
            >
              <Text style={S.primaryText}>
                {editing ? "Lagre endringer" : "Lagre"}
              </Text>
            </Pressable>
          </ScrollView>

          {showFloatingSave ? (
            <Pressable
              onPress={submit}
              accessibilityRole="button"
              style={S.floatingSave}
            >
              <Ionicons name="checkmark" size={22} color={C.white} />
              <Text style={S.floatingSaveText}>Lagre</Text>
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
