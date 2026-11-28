import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  BudgetItem,
  FormKind,
  Goal,
  GoalCategory,
  Insurance,
  InsuredValueUnit,
  Period,
  Subscription,
} from "../../domain/types";
import { EXPENSE_TYPES, INCOME_TYPES } from "../../domain/catalogs";
import { groupDigits, num, periodToMonthly } from "../../domain/formatters";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { IncomeForm } from "./IncomeForm";
import { ExpenseForm } from "./ExpenseForm";
import { InsuranceForm } from "./InsuranceForm";
import { SubscriptionForm } from "./SubscriptionForm";
import { GoalForm } from "./GoalForm";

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
  close: () => void;
  saveInsurance: (x: Omit<Insurance, "id">) => void;
  saveSubscription: (x: Omit<Subscription, "id">) => void;
  saveGoal: (x: Omit<Goal, "id">) => void;
  saveIncome: (x: Omit<BudgetItem, "id">) => void;
  saveExpense: (x: Omit<BudgetItem, "id">) => void;
}) {
  const [fields, setFields] = useState<Record<string, string>>({});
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
  const [insuredValueUnit, setInsuredValueUnit] =
    useState<InsuredValueUnit>("kr");
  const [customInsuranceSelected, setCustomInsuranceSelected] = useState(false);
  const [atBottom, setAtBottom] = useState(false);

  const setField = (key: string, value: string) =>
    setFields((prev) => ({ ...prev, [key]: value }));
  const mergeFields = (patch: Record<string, string>) =>
    setFields((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    const i = (initial || {}) as Partial<
      Insurance & Subscription & Goal & BudgetItem
    >;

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
    setExpenseGroup(kind === "expense" && i.category ? i.category : null);
    setIncomeGroup(
      kind === "income" && i.category
        ? INCOME_TYPES.find(([, items]) => items.includes(i.category!))?.[0] ||
            null
        : null,
    );
    setSubscriptionGroup(
      kind === "subscription" && i.category ? i.category : null,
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
    setCustomInsuranceSelected(false);
    setShowSubscriptionDate(false);
    setShowInsuranceStartDate(false);
    setShowInsuranceExpiryDate(false);
    setShowGoalDate(false);
    setAtBottom(false);
  }, [kind, initial]);

  if (!kind) return null;

  const submit = () => {
    if (kind === "insurance") {
      const amount = num(fields.monthly);
      saveInsurance({
        type: fields.name?.trim() || "Forsikring",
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
      });
      return;
    }

    if (kind === "subscription") {
      const amount = num(fields.monthly);
      saveSubscription({
        name: fields.name?.trim() || "Abonnement",
        category: fields.category?.trim() || "Annet",
        monthly: periodToMonthly(amount, subscriptionPeriod),
        renewal: fields.date || "",
        registeredAmount: amount,
        registeredPeriod: subscriptionPeriod,
        note: fields.note?.trim() || "",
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
      });
      return;
    }

    if (kind === "income") {
      const amount = num(fields.monthly);
      const category = fields.category?.trim();
      saveIncome({
        name: category || "Inntekt",
        category: category || "Annen inntekt",
        monthly: periodToMonthly(amount, incomePeriod),
        registeredAmount: amount,
        registeredPeriod: incomePeriod,
        origin: fields.origin?.trim() || undefined,
        note: fields.note?.trim() || undefined,
      });
      return;
    }

    const typed = fields.name?.trim() || "Utgift";
    const matched = EXPENSE_TYPES.flatMap(([group, items]) =>
      items.map((name) => ({ group, name })),
    ).find(
      (x) =>
        x.name.toLocaleLowerCase("nb-NO") === typed.toLocaleLowerCase("nb-NO"),
    );
    const detectedCategory = matched?.group || fields.category || "Annet";
    const isDetectedMortgage =
      matched?.name === "Boliglån" ||
      typed.toLocaleLowerCase("nb-NO") === "boliglån";
    const amount = isDetectedMortgage
      ? num(fields.interest) + num(fields.principal)
      : num(fields.monthly);
    const period: Period = isDetectedMortgage ? "month" : expensePeriod;

    saveExpense({
      name: matched?.name || typed,
      category: detectedCategory,
      monthly: periodToMonthly(amount, period),
      registeredAmount: amount,
      registeredPeriod: period,
      origin:
        detectedCategory === "Forsikringer"
          ? fields.provider?.trim() || "Ikke registrert"
          : detectedCategory === "Abonnement"
            ? subscriptionGroup || "Annet"
            : undefined,
      interest: isDetectedMortgage ? num(fields.interest) : undefined,
      principal: isDetectedMortgage ? num(fields.principal) : undefined,
      note: fields.note?.trim() || undefined,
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

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={S.modalWrap}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={S.backdrop} onPress={close} />
        <View style={S.modal}>
          <View style={S.modalHead}>
            <Text style={S.modalTitle}>
              {editing ? "Rediger" : "Legg til"} {title}
            </Text>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Lukk"
            >
              <Ionicons name="close" size={24} color={C.ink} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={S.formScroll}
            onScroll={({ nativeEvent }) => {
              const { layoutMeasurement, contentOffset, contentSize } =
                nativeEvent;
              setAtBottom(
                layoutMeasurement.height + contentOffset.y >=
                  contentSize.height - 160,
              );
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
              />
            ) : null}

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

          {!atBottom ? (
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
