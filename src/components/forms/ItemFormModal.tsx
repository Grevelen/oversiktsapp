import { useEffect, useRef, useState } from "react";
import {
  Alert,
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
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../../hooks/useResponsiveLayout";
import { Ionicons } from "@expo/vector-icons";
import type {
  ActiveWorkspace,
  BudgetItem,
  BudgetType,
  CustomCategories,
  CustomCategoryKind,
  FormKind,
  Goal,
  GoalCategory,
  Insurance,
  InsuredValueUnit,
  Period,
  Person,
  PersonFilter,
  PersonSplit,
  Subscription,
} from "../../domain/types";
import { resolveBudgetType } from "../../domain/catalogs";
import { workspaceKey } from "../../domain/migrations";
import { equalSplits, normalizeSplits } from "../../domain/peopleEngine";
import { getSelectedFilterIds } from "../../domain/statisticsEngine";
import { goalUsesTargetDate } from "../../domain/budgetEngine";
import {
  isDefaultLoanSplitName,
  isLoanSplitCapable,
} from "../../domain/debtHelpers";
import {
  isTaxableIncomeCategory,
  upsertBalanceSnapshot,
} from "../../domain/savingsHistoryEngine";
import {
  getExpenseGroups,
  getIncomeGroups,
  getSubscriptionGroups,
  matchCategoryInput,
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
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { SheetHandle } from "../Common";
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
  formSessionId,
  editing,
  initialFocusLoanSplit = false,
  activeMonthKey,
  activePersonFilter,
  activeWorkspace,
  availableWorkspaces,
  onboardingComplete = true,
  budgetType = "personal",
  selfName,
  people,
  onAddPerson,
  onOpenFamilySetup,
  onOpenStatistics,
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
  formSessionId?: number;
  editing: boolean;
  initialFocusLoanSplit?: boolean;
  activeMonthKey: string;
  activePersonFilter?: PersonFilter;
  activeWorkspace?: ActiveWorkspace;
  availableWorkspaces?: ActiveWorkspace[];
  onboardingComplete?: boolean;
  budgetType?: BudgetType;
  selfName?: string;
  people: Person[];
  onAddPerson?: (person: Person) => void;
  onOpenFamilySetup?: () => void;
  onOpenStatistics?: () => void;
  customCategories?: CustomCategories;
  onSaveCustomCategory?: (kind: CustomCategoryKind, label: string) => void;
  close: () => void;
  saveInsurance: (
    x: Omit<Insurance, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => void;
  saveSubscription: (
    x: Omit<Subscription, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => void;
  saveGoal: (
    x: Omit<Goal, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => void;
  saveIncome: (
    x: Omit<BudgetItem, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => void;
  saveExpense: (
    x: Omit<BudgetItem, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => void;
}) {
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const { tr, trCat } = useI18n();
  const bt = resolveBudgetType(budgetType);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const customCategoriesRef = useRef(customCategories);
  customCategoriesRef.current = customCategories;
  const budgetTypeRef = useRef(bt);
  budgetTypeRef.current = bt;
  const initialRef = useRef(initial);
  initialRef.current = initial;
  const trCatRef = useRef(trCat);
  trCatRef.current = trCat;
  const peopleRef = useRef(people);
  peopleRef.current = people;
  const activeWorkspaceRef = useRef(activeWorkspace);
  activeWorkspaceRef.current = activeWorkspace;

  const { keyboardVisible } = useKeyboardVisible(Boolean(kind));
  const {
    handleScroll,
    onInputFocus,
    onTargetFocus,
    recenterFocusedInput,
    scrollToEnd,
  } = useFormAutoScroll(scrollRef, Boolean(kind));

  const [fields, setFields] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");
  const [pickerResetKey, setPickerResetKey] = useState(0);
  const [splits, setSplits] = useState<PersonSplit[]>([]);
  const [selectedWorkspace, setSelectedWorkspace] = useState<
    ActiveWorkspace | undefined
  >(activeWorkspace);
  const [goalCategory, setGoalCategory] = useState<GoalCategory | null>(null);
  const [goalHoldingOnly, setGoalHoldingOnly] = useState(false);
  const [moreDetailsOpen, setMoreDetailsOpen] = useState(false);
  const [expenseGroup, setExpenseGroup] = useState<string | null>(null);
  const [incomeGroup, setIncomeGroup] = useState<string | null>(null);
  const [subscriptionGroup, setSubscriptionGroup] = useState<string | null>(
    null,
  );
  const [selectedInsuranceType, setSelectedInsuranceType] = useState<
    string | null
  >(null);
  const [incomePeriod, setIncomePeriod] = useState<Period>("month");
  const [expensePeriod, setExpensePeriod] = useState<Period>("month");
  const [subscriptionPeriod, setSubscriptionPeriod] = useState<Period>("month");
  const [insurancePeriod, setInsurancePeriod] = useState<Period>("month");
  const [showSubscriptionDate, setShowSubscriptionDate] = useState(false);
  const [showInsuranceStartDate, setShowInsuranceStartDate] = useState(false);
  const [showInsuranceExpiryDate, setShowInsuranceExpiryDate] = useState(false);
  const [showGoalDate, setShowGoalDate] = useState(false);
  const [showGoalBalanceDate, setShowGoalBalanceDate] = useState(false);
  const [showIncomeDate, setShowIncomeDate] = useState(false);
  const [showExpenseDate, setShowExpenseDate] = useState(false);
  const [incomeUseGross, setIncomeUseGross] = useState(false);
  const [expenseLoanSplit, setExpenseLoanSplit] = useState(false);
  const [insuredValueUnit, setInsuredValueUnit] =
    useState<InsuredValueUnit>("kr");
  const [customInsuranceSelected, setCustomInsuranceSelected] = useState(false);

  const setField = (key: string, value: string) => {
    if (formError) setFormError("");
    setFields((prev) => ({ ...prev, [key]: value }));
  };
  const mergeFields = (patch: Record<string, string>) => {
    if (formError) setFormError("");
    setFields((prev) => ({ ...prev, ...patch }));
  };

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

  // Keep splits clean if a person is removed remotely while the form is open.
  useEffect(() => {
    const validIds = new Set(people.map((p) => p.id));
    setSplits((prev) => {
      if (prev.length === 0) return prev;
      const cleaned = normalizeSplits(prev, validIds) || [];
      if (
        cleaned.length === prev.length &&
        cleaned.every(
          (s, idx) =>
            s.personId === prev[idx].personId && s.share === prev[idx].share,
        )
      ) {
        return prev;
      }
      return cleaned;
    });
  }, [people]);

  // Note: initial, customCategories, people, and trCat are read via refs so
  // Realtime cloud updates or saving custom categories never wipe unsaved edits.
  useEffect(() => {
    const i = (initialRef.current || {}) as Partial<
      Insurance & Subscription & Goal & BudgetItem
    >;
    const custom = customCategoriesRef.current;
    const toDisplayCat = trCatRef.current;
    const currentPeople = peopleRef.current;

    const defaultOnceDate = (() => {
      const current = toMonthKey();
      if (activeMonthKey === current) return dateText(new Date());
      const [y, m] = activeMonthKey.split("-").map(Number);
      return dateText(
        new Date(y || new Date().getFullYear(), (m || 1) - 1, 1),
      );
    })();

    if (kind === "insurance") {
      const cleanedBonus = i.bonus
        ? /^\s*\d+([.,]\d+)?\s*%?\s*$/.test(i.bonus)
          ? i.bonus.replace(/%/g, "").trim()
          : i.bonus
        : "";
      setFields({
        name: i.type ? toDisplayCat(i.type) : "",
        provider: i.provider === "Ikke registrert" ? "" : i.provider || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        bonus: cleanedBonus,
        coverageType: i.coverageType || i.coverage || "",
        insuredValue: i.insuredValue || "",
        deductible: i.deductible || "",
        startDate: i.startDate || "",
        expiryDate: i.expiryDate || i.renewal || "",
        note: i.note || "",
      });
    } else if (kind === "subscription") {
      setFields({
        name: i.name ? toDisplayCat(i.name) : "",
        category: i.category || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        date: i.renewal || "",
        note: i.note || "",
      });
    } else if (kind === "goal") {
      const latestSnapDate =
        Array.isArray(i.balanceHistory) && i.balanceHistory.length > 0
          ? i.balanceHistory[i.balanceHistory.length - 1]?.date ||
            dateText(new Date())
          : dateText(new Date());
      setFields({
        name: i.name ? toDisplayCat(i.name) : "",
        subType: i.subType || "",
        monthly: i.monthly ? groupDigits(String(i.monthly)) : "",
        target: i.target ? groupDigits(String(i.target)) : "",
        saved: i.saved ? groupDigits(String(i.saved)) : "",
        date: i.targetDate || "",
        balanceDate: latestSnapDate,
      });
    } else if (kind === "income") {
      setFields({
        category: i.category ? toDisplayCat(i.category) : "",
        origin: i.origin || "",
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        grossAmount: i.grossAmount ? groupDigits(String(i.grossAmount)) : "",
        taxRate:
          i.taxRate !== undefined
            ? String(i.taxRate).replace(".", ",")
            : "",
        date: i.date || defaultOnceDate,
        note: i.note || "",
      });
    } else if (kind === "expense") {
      const expCat = String(i.category || "");
      setFields({
        name: i.name ? toDisplayCat(i.name) : "",
        category: expCat,
        monthly:
          (i.registeredAmount ?? i.monthly)
            ? groupDigits(String(i.registeredAmount ?? i.monthly))
            : "",
        interest: i.interest ? groupDigits(String(i.interest)) : "",
        principal: i.principal ? groupDigits(String(i.principal)) : "",
        provider:
          i.origin &&
          i.origin !== "Ikke registrert" &&
          expCat === "Forsikringer"
            ? i.origin
            : "",
        origin:
          i.origin &&
          i.origin !== "Ikke registrert" &&
          expCat !== "Forsikringer" &&
          expCat !== "Abonnement"
            ? i.origin
            : "",
        date: i.date || defaultOnceDate,
        note: i.note || "",
      });
    } else {
      setFields({});
    }

    const resolvedGoalCategory: GoalCategory | null =
      kind === "goal"
        ? i.category
          ? (i.category as GoalCategory)
          : editing
            ? "Sparemål"
            : null
        : null;
    setGoalCategory(resolvedGoalCategory);
    const isInvGoal =
      resolvedGoalCategory === "Fond" ||
      resolvedGoalCategory === "Aksjer" ||
      resolvedGoalCategory === "Pensjon";
    setGoalHoldingOnly(
      kind === "goal" &&
        budgetTypeRef.current !== "business" &&
        (i.holdingOnly === true ||
          (isInvGoal &&
            (i.monthly ?? 0) <= 0 &&
            (i.saved ?? 0) > 0 &&
            (i.target ?? 0) <= 0)),
    );
    setMoreDetailsOpen(
      kind === "insurance"
        ? Boolean(
            i.bonus ||
              i.coverageType ||
              i.insuredValue ||
              i.deductible ||
              i.startDate ||
              i.expiryDate ||
              i.note,
          )
        : kind === "income"
          ? Boolean(
              (budgetTypeRef.current !== "business" && i.origin) || i.note,
            )
          : kind === "expense"
            ? Boolean(
                i.note ||
                  (i.origin &&
                    String(i.category || "") !== "Forsikringer" &&
                    String(i.category || "") !== "Abonnement"),
              )
            : kind === "subscription"
              ? Boolean(i.note || i.renewal)
              : kind === "goal"
                ? Boolean(
                    i.targetDate ||
                      ((budgetTypeRef.current === "business" || isInvGoal) &&
                        i.target),
                  )
                : false,
    );

    const currentBudgetType = budgetTypeRef.current;
    const validExpenseGroups = new Set(
      getExpenseGroups(custom, currentBudgetType).map(([g]) => g),
    );
    const validSubGroups = new Set(
      getSubscriptionGroups(custom, currentBudgetType).map(([g]) => g),
    );
    const validIncomeGroups = new Set(
      getIncomeGroups(custom, currentBudgetType).map(([g]) => g),
    );

    if (kind === "expense") {
      const expCat = String(i.category || "");
      const preferredSub =
        expCat === "Abonnement" && i.origin ? i.origin : null;
      const matched = i.name
        ? matchCategoryInput("expense", i.name, custom, {
            preferredGroup: expCat || null,
            preferredSubGroup: preferredSub,
            budgetType: currentBudgetType,
          })
        : null;
      const resolvedGroup =
        matched?.status === "matched" && matched.match.group
          ? matched.match.group
          : expCat && validExpenseGroups.has(expCat)
            ? expCat
            : editing || Boolean(i.name)
              ? "Annet"
              : null;
      const resolvedSub =
        matched?.status === "matched" && matched.match.subGroup
          ? matched.match.subGroup
          : resolvedGroup === "Abonnement" &&
              preferredSub &&
              validSubGroups.has(preferredSub)
            ? preferredSub
            : resolvedGroup === "Abonnement" && (editing || Boolean(i.name))
              ? "Annet"
              : null;
      setExpenseGroup(resolvedGroup);
      setSubscriptionGroup(resolvedSub);
    } else {
      setExpenseGroup(null);
      setSubscriptionGroup(
        kind === "subscription"
          ? (() => {
              const matched = i.name
                ? matchCategoryInput("subscription", i.name, custom, {
                    preferredGroup: i.category || null,
                    budgetType: currentBudgetType,
                  })
                : null;
              return matched?.status === "matched" && matched.match.group
                ? matched.match.group
                : i.category && validSubGroups.has(i.category)
                  ? i.category
                  : editing || Boolean(i.name)
                    ? "Annet"
                    : null;
            })()
          : null,
      );
    }

    setIncomeGroup(
      kind === "income"
        ? (() => {
            if (i.category) {
              const matched = matchCategoryInput("income", i.category, custom, {
                budgetType: currentBudgetType,
              });
              if (matched.status === "matched" && matched.match.group) {
                return matched.match.group;
              }
              if (validIncomeGroups.has(i.category)) return i.category;
              return "Annet";
            }
            return editing ? "Annet" : null;
          })()
        : null,
    );

    setSelectedInsuranceType(
      kind === "insurance"
        ? (() => {
            if (i.type) {
              const matched = matchCategoryInput("insurance", i.type, custom, {
                budgetType: currentBudgetType,
              });
              return matched.status === "matched"
                ? matched.match.label
                : "Annen forsikring";
            }
            return editing ? "Annen forsikring" : null;
          })()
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
        ? matchCategoryInput("insurance", i.type || "", custom, {
            budgetType: currentBudgetType,
          }).status === "custom"
        : false,
    );
    setShowSubscriptionDate(false);
    setShowInsuranceStartDate(false);
    setShowInsuranceExpiryDate(false);
    setShowGoalDate(false);
    setShowGoalBalanceDate(false);
    setShowIncomeDate(false);
    setShowExpenseDate(false);
    setIncomeUseGross(
      kind === "income" &&
        Boolean(i.grossAmount && i.grossAmount > 0 && i.taxRate !== undefined),
    );
    setExpenseLoanSplit(
      kind === "expense" &&
        (initialFocusLoanSplit ||
          Boolean((i.interest ?? 0) > 0 || (i.principal ?? 0) > 0) ||
          (!editing &&
            isDefaultLoanSplitName(
              i.name || "",
              currentBudgetType === "business",
            ))),
    );
    setFormError("");
    setSavedNotice("");
    setPickerResetKey((k) => k + 1);
    setSelectedWorkspace(activeWorkspaceRef.current);
    const selectedFilterIds = activePersonFilter
      ? getSelectedFilterIds(activePersonFilter)
      : [];
    const filterIncludesShared = selectedFilterIds.includes("shared");
    const filterPersonIds = selectedFilterIds.filter(
      (id) => id !== "shared" && currentPeople.some((p) => p.id === id),
    );
    const preselectedPerson =
      !editing &&
      !Array.isArray(i.splits) &&
      !filterIncludesShared &&
      filterPersonIds.length > 0
        ? equalSplits(filterPersonIds)
        : [];
    setSplits(Array.isArray(i.splits) ? i.splits : preselectedPerson);
  }, [
    kind,
    formSessionId,
    activeMonthKey,
    editing,
    initialFocusLoanSplit,
    activePersonFilter,
  ]);

  useEffect(() => {
    if (!savedNotice) return;
    const t = setTimeout(() => setSavedNotice(""), 2200);
    return () => clearTimeout(t);
  }, [savedNotice]);

  if (!kind) return null;

  const initialId = (initial as Partial<BudgetItem> | undefined)?.id;
  const isQuickOneTime =
    kind === "expense" &&
    !editing &&
    (!initialId || initialId === "draft-once") &&
    (initial as Partial<BudgetItem> | undefined)?.registeredPeriod === "once";

  const handleClose = () => {
    Keyboard.dismiss();
    close();
  };

  const hasUnsavedContent = Boolean(
    fields.monthly?.trim() ||
      fields.grossAmount?.trim() ||
      fields.interest?.trim() ||
      fields.principal?.trim() ||
      fields.name?.trim() ||
      fields.category?.trim() ||
      fields.provider?.trim() ||
      fields.origin?.trim() ||
      fields.target?.trim() ||
      fields.saved?.trim() ||
      fields.bonus?.trim() ||
      fields.coverageType?.trim() ||
      fields.insuredValue?.trim() ||
      fields.deductible?.trim() ||
      fields.note?.trim(),
  );

  const navigateAway = (action: () => void) => {
    const runAction = () => {
      Keyboard.dismiss();
      close();
      if (Platform.OS === "ios") {
        setTimeout(action, 180);
      } else {
        action();
      }
    };
    if (!hasUnsavedContent) {
      runAction();
      return;
    }
    Alert.alert(
      tr("Gå videre uten å lagre?", "Leave without saving?"),
      tr(
        "Det du har skrevet inn i dette skjemaet blir ikke lagret.",
        "What you have entered in this form will not be saved.",
      ),
      [
        { text: tr("Bli her", "Stay"), style: "cancel" },
        {
          text: tr("Gå videre", "Continue"),
          onPress: runAction,
        },
      ],
    );
  };

  const resetForAnother = (labelSaved: string) => {
    const defaultOnceDate =
      activeMonthKey === toMonthKey()
        ? dateText(new Date())
        : `01.${activeMonthKey.slice(5, 7)}.${activeMonthKey.slice(0, 4)}`;
    // Only income/expense use fields.date as a one-time transaction date.
    // Subscriptions (renewal) and goals (targetDate) must start with an empty date.
    setFields(
      kind === "income" || kind === "expense"
        ? { date: defaultOnceDate }
        : kind === "goal"
          ? { balanceDate: dateText(new Date()) }
          : {},
    );
    setFormError("");
    setSavedNotice(
      tr(`Lagret «${trCat(labelSaved)}»`, `Saved “${trCat(labelSaved)}”`),
    );
    setMoreDetailsOpen(false);
    setGoalCategory(null);
    setGoalHoldingOnly(false);
    setExpenseGroup(null);
    setIncomeGroup(null);
    setSubscriptionGroup(null);
    setSelectedInsuranceType(null);
    setInsuredValueUnit("kr");
    setCustomInsuranceSelected(false);
    setShowSubscriptionDate(false);
    setShowInsuranceStartDate(false);
    setShowInsuranceExpiryDate(false);
    setShowGoalDate(false);
    setShowGoalBalanceDate(false);
    setShowIncomeDate(false);
    setShowExpenseDate(false);
    setIncomeUseGross(false);
    setExpenseLoanSplit(false);
    setPickerResetKey((k) => k + 1);
    const selectedFilterIds = activePersonFilter
      ? getSelectedFilterIds(activePersonFilter)
      : [];
    const filterIncludesShared = selectedFilterIds.includes("shared");
    const filterPersonIds = selectedFilterIds.filter(
      (id) => id !== "shared" && people.some((p) => p.id === id),
    );
    const defaultSplits =
      !filterIncludesShared && filterPersonIds.length > 0
        ? equalSplits(filterPersonIds)
        : [];
    setSplits(defaultSplits);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const submit = (keepOpen = false) => {
    const validIds = new Set(people.map((p) => p.id));
    const normalizedSplits = normalizeSplits(splits, validIds);
    const targetWs = selectedWorkspace;

    if (kind === "insurance") {
      if (!selectedInsuranceType && !fields.name?.trim()) {
        setFormError(
          bt === "business"
            ? tr(
                "Velg type bedriftsforsikring først.",
                "Choose a business insurance type first.",
              )
            : tr("Velg forsikringstype først.", "Choose an insurance type first."),
        );
        return;
      }
      const amount = num(fields.monthly);
      if (amount <= 0) {
        setFormError(
          tr("Skriv inn en premie større enn 0.", "Enter a premium greater than 0."),
        );
        return;
      }
      Keyboard.dismiss();
      const matched = matchCategoryInput(
        "insurance",
        fields.name || "",
        customCategories,
        { budgetType: bt },
      );
      const canonicalType =
        matched.status === "matched"
          ? matched.match.label
          : fields.name?.trim() || "Forsikring";

      saveInsurance(
        {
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
        },
        keepOpen,
        targetWs,
      );
      if (keepOpen) resetForAnother(canonicalType);
      return;
    }

    if (kind === "subscription") {
      if (!subscriptionGroup && !fields.name?.trim()) {
        setFormError(
          bt === "business"
            ? tr(
                "Velg type programvare eller avtale først.",
                "Choose a software or agreement type first.",
              )
            : tr(
                "Velg type abonnement først.",
                "Choose a subscription type first.",
              ),
        );
        return;
      }
      const amount = num(fields.monthly);
      if (amount <= 0) {
        setFormError(
          tr("Skriv inn et beløp større enn 0.", "Enter an amount greater than 0."),
        );
        return;
      }
      Keyboard.dismiss();
      const matched = matchCategoryInput(
        "subscription",
        fields.name || "",
        customCategories,
        { preferredGroup: subscriptionGroup, budgetType: bt },
      );
      const canonicalName =
        matched.status === "matched"
          ? matched.match.label
          : fields.name?.trim() || "Abonnement";
      const canonicalCategory =
        matched.status === "matched" && matched.match.group
          ? matched.match.group
          : fields.category?.trim() || subscriptionGroup || "Annet";

      saveSubscription(
        {
          name: canonicalName,
          category: canonicalCategory,
          monthly: periodToMonthly(amount, subscriptionPeriod),
          renewal: fields.date || "",
          registeredAmount: amount,
          registeredPeriod: subscriptionPeriod,
          note: fields.note?.trim() || "",
          splits: normalizedSplits,
        },
        keepOpen,
        targetWs,
      );
      if (keepOpen) resetForAnother(canonicalName);
      return;
    }

    if (kind === "goal") {
      if (!goalCategory) {
        setFormError(
          bt === "business"
            ? tr(
                "Velg type konto eller avsetning først.",
                "Choose an account or reserve type first.",
              )
            : tr("Velg type sparing først.", "Choose a savings type first."),
        );
        return;
      }
      const isInvCat =
        bt !== "business" &&
        (goalCategory === "Fond" ||
          goalCategory === "Aksjer" ||
          goalCategory === "Pensjon");
      const effectiveHoldingOnly = isInvCat && goalHoldingOnly;
      const monthly = effectiveHoldingOnly ? 0 : num(fields.monthly);
      const target = num(fields.target);
      const saved = num(fields.saved);
      if (monthly <= 0 && target <= 0 && saved <= 0) {
        setFormError(
          effectiveHoldingOnly
            ? tr(
                "Skriv inn dagens beholdning.",
                "Enter your current holding balance.",
              )
            : tr(
                "Skriv inn ønsket mål, dagens beholdning eller månedlig sparing.",
                "Enter a target amount, current balance, or monthly saving.",
              ),
        );
        return;
      }
      Keyboard.dismiss();
      const existingGoal = initial as Goal | undefined;
      const cleanSubType = fields.subType?.trim() || undefined;
      const goalName = fields.name?.trim() || cleanSubType || goalCategory;
      const chosenBalanceDate = fields.balanceDate?.trim() || dateText(new Date());
      const existingHistory = existingGoal?.balanceHistory;
      const existingLatestDate =
        existingHistory && existingHistory.length > 0
          ? existingHistory[existingHistory.length - 1]?.date
          : undefined;
      const savedChanged = !editing || saved !== (existingGoal?.saved ?? 0);
      const balanceDateChanged =
        Boolean(fields.balanceDate?.trim()) &&
        fields.balanceDate?.trim() !== existingLatestDate;

      let nextHistory = existingHistory;
      let nextSaved = saved;
      if (saved > 0 && (savedChanged || (!existingHistory?.length && balanceDateChanged))) {
        const updated = upsertBalanceSnapshot(existingHistory, {
          date: chosenBalanceDate,
          amount: saved,
        });
        nextHistory = updated.history;
        nextSaved = updated.latestSaved;
      }

      saveGoal(
        {
          name: goalName,
          target,
          saved: nextSaved,
          targetDate: goalUsesTargetDate(goalCategory)
            ? fields.date || ""
            : "",
          category: goalCategory,
          ...(cleanSubType ? { subType: cleanSubType } : {}),
          ...(effectiveHoldingOnly ? { holdingOnly: true } : {}),
          monthly,
          imageUri: existingGoal?.imageUri,
          balanceHistory: nextHistory,
          splits: normalizedSplits,
        },
        keepOpen,
        targetWs,
      );
      if (keepOpen) resetForAnother(goalName);
      return;
    }

    if (kind === "income") {
      if (!incomeGroup && !fields.category?.trim()) {
        setFormError(
          bt === "business"
            ? tr(
                "Velg type driftsinntekt først.",
                "Choose a revenue type first.",
              )
            : tr("Velg type inntekt først.", "Choose an income type first."),
        );
        return;
      }
      const amount = num(fields.monthly);
      if (amount <= 0) {
        setFormError(
          tr("Skriv inn et beløp større enn 0.", "Enter an amount greater than 0."),
        );
        return;
      }
      Keyboard.dismiss();
      const matched = matchCategoryInput(
        "income",
        fields.category || "",
        customCategories,
        { preferredGroup: incomeGroup, budgetType: bt },
      );
      const canonicalCategory =
        matched.status === "matched"
          ? matched.match.label
          : fields.category?.trim() ||
            (incomeGroup && incomeGroup !== "Annet" ? incomeGroup : "");
      const chosenDate = fields.date || dateText(new Date());
      const incomeName = canonicalCategory || "Inntekt";
      const parsedGross = num(fields.grossAmount || "");
      const parsedTax = Math.min(100, Math.max(0, num(fields.taxRate || "")));
      const isTaxable =
        bt !== "business" &&
        isTaxableIncomeCategory(canonicalCategory, fields.category);
      const saveGross = isTaxable && incomeUseGross && parsedGross > 0;

      saveIncome(
        {
          name: incomeName,
          category: canonicalCategory || "Annen inntekt",
          monthly: periodToMonthly(amount, incomePeriod),
          registeredAmount: amount,
          registeredPeriod: incomePeriod,
          grossAmount: saveGross ? parsedGross : undefined,
          taxRate: saveGross ? parsedTax : undefined,
          monthKey:
            incomePeriod === "once"
              ? monthKeyFromDateText(chosenDate) || activeMonthKey
              : undefined,
          date: incomePeriod === "once" ? chosenDate : undefined,
          origin: fields.origin?.trim() || undefined,
          note: fields.note?.trim() || undefined,
          splits: normalizedSplits,
        },
        keepOpen,
        targetWs,
      );
      if (keepOpen) resetForAnother(incomeName);
      return;
    }

    if (!expenseGroup && !fields.name?.trim()) {
      setFormError(
        bt === "business"
          ? tr("Velg kostnadskategori først.", "Choose a cost category first.")
          : tr("Velg type utgift først.", "Choose an expense type first."),
      );
      return;
    }
    if (
      expenseGroup === "Abonnement" &&
      !subscriptionGroup &&
      !fields.name?.trim()
    ) {
      setFormError(
        tr(
          "Velg abonnementskategori først.",
          "Choose a subscription category first.",
        ),
      );
      return;
    }

    const rawTyped = fields.name?.trim() || "";
    const matched = rawTyped
      ? matchCategoryInput("expense", rawTyped, customCategories, {
          preferredGroup: expenseGroup,
          preferredSubGroup: subscriptionGroup,
          budgetType: bt,
        })
      : { status: "empty" as const };
    const detectedCategory =
      matched.status === "matched" && matched.match.group
        ? matched.match.group
        : expenseGroup || fields.category?.trim() || "Annet";
    const defaultFallbackName =
      detectedCategory === "Forsikringer"
        ? "Forsikring"
        : detectedCategory === "Abonnement"
          ? "Abonnement"
          : "Utgift";
    const canonicalName =
      matched.status === "matched"
        ? matched.match.label
        : rawTyped || defaultFallbackName;
    const isDetectedLoanSplit =
      expenseLoanSplit && isLoanSplitCapable(canonicalName, detectedCategory);
    const amount = isDetectedLoanSplit
      ? num(fields.interest) + num(fields.principal)
      : num(fields.monthly);
    if (amount <= 0) {
      setFormError(
        isDetectedLoanSplit
          ? tr(
              "Skriv inn renter og/eller avdrag for lånet.",
              "Enter interest and/or principal for the loan.",
            )
          : tr(
              "Skriv inn et beløp større enn 0.",
              "Enter an amount greater than 0.",
            ),
      );
      return;
    }
    Keyboard.dismiss();
    const period: Period = isDetectedLoanSplit ? "month" : expensePeriod;
    const chosenDate = fields.date || dateText(new Date());

    saveExpense(
      {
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
              : fields.origin?.trim() || undefined,
        interest: isDetectedLoanSplit ? num(fields.interest) : undefined,
        principal: isDetectedLoanSplit ? num(fields.principal) : undefined,
        note: fields.note?.trim() || undefined,
        splits: normalizedSplits,
      },
      keepOpen,
      targetWs,
    );
    if (keepOpen) resetForAnother(canonicalName);
  };

  const title =
    bt === "business"
      ? kind === "insurance"
        ? tr("bedriftsforsikring", "business insurance")
        : kind === "subscription"
          ? tr("programvare / avtale", "software / service")
          : kind === "goal"
            ? tr("konto / avsetning", "reserve / account")
            : kind === "income"
              ? tr("driftsinntekt", "operating revenue")
              : tr("driftskostnad", "operating cost")
      : kind === "insurance"
        ? tr("forsikring", "insurance")
        : kind === "subscription"
          ? tr("abonnement", "subscription")
          : kind === "goal"
            ? tr("sparing", "savings")
            : kind === "income"
              ? tr("inntekt", "income")
              : tr("utgift", "expense");

  return (
    <Modal
      visible
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={[
          S.modalWrap,
          modalHorizontalInsets,
          { paddingTop: insets.top + 12 },
        ]}
        behavior="padding"
      >
        <Pressable style={S.backdrop} onPress={handleClose} />
        <View
          style={[
            S.modal,
            sheetContainerStyle,
            {
              maxHeight: keyboardVisible ? "100%" : "90%",
              paddingBottom: keyboardVisible
                ? 10
                : Math.max(20, insets.bottom + 10),
            },
          ]}
        >
          <SheetHandle />
          <View style={[S.modalHead, { alignItems: "center" }]}>
            <Text
              numberOfLines={1}
              style={[S.modalTitle, { flexShrink: 1, marginRight: 8 }]}
            >
              {editing ? tr("Rediger", "Edit") : tr("Legg til", "Add")} {title}
            </Text>
            <View style={S.modalHeadActions}>
              {keyboardVisible ? (
                <Pressable
                  onPress={() => Keyboard.dismiss()}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Skjul tastatur", "Hide keyboard")}
                  style={({ pressed }) => [
                    S.keyboardDoneChip,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.keyboardDoneText}>{tr("Ferdig", "Done")}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={handleClose}
                accessibilityRole="button"
                accessibilityLabel={tr("Lukk", "Close")}
                style={({ pressed }) => [
                  S.closeCircle,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="close" size={21} color={C.ink} />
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
            contentContainerStyle={{ paddingBottom: 20 }}
            onScroll={handleScroll}
            scrollEventThrottle={16}
          >
            {(() => {
              const workspaceOptions =
                availableWorkspaces && availableWorkspaces.length > 1
                  ? availableWorkspaces
                  : null;
              const currentWsKey = activeWorkspace
                ? workspaceKey(activeWorkspace)
                : "personal";
              const chosenWs = selectedWorkspace ?? activeWorkspace;
              const chosenWsKey = chosenWs
                ? workspaceKey(chosenWs)
                : currentWsKey;
              const isMovingWorkspace = Boolean(
                workspaceOptions && chosenWsKey !== currentWsKey,
              );
              const wsLabel = (ws: ActiveWorkspace) =>
                ws.kind === "household" || ws.kind === "local"
                  ? ws.name
                  : tr("Privat", "Personal");

              const workspacePickerNode =
                onboardingComplete && workspaceOptions ? (
                  <View style={{ marginBottom: 14 }}>
                    <Text
                      style={[S.formLabel, { marginTop: 2, marginBottom: 8 }]}
                    >
                      {tr("Budsjett", "Budget")}
                    </Text>
                    <View style={S.chips}>
                      {workspaceOptions.map((ws) => {
                        const key = workspaceKey(ws);
                        const active = key === chosenWsKey;
                        return (
                          <Pressable
                            key={key}
                            onPress={() => setSelectedWorkspace(ws)}
                            accessibilityRole="button"
                            accessibilityState={{ selected: active }}
                            style={({ pressed }) => [
                              S.chip,
                              {
                                flexDirection: "row",
                                alignItems: "center",
                                gap: 6,
                              },
                              active && S.chipOn,
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <Ionicons
                              name="layers-outline"
                              size={14}
                              color={active ? C.white : C.green}
                            />
                            <Text
                              style={[
                                S.chipText,
                                active && S.chipTextOn,
                              ]}
                            >
                              {wsLabel(ws)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {isMovingWorkspace && chosenWs ? (
                      <Text style={[S.cardSub, { marginTop: 6 }]}>
                        {editing
                          ? tr(
                              `Flyttes til «${wsLabel(chosenWs)}» når du lagrer.`,
                              `Will be moved to “${wsLabel(chosenWs)}” when you save.`,
                            )
                          : tr(
                              `Lagres i «${wsLabel(chosenWs)}».`,
                              `Will be saved in “${wsLabel(chosenWs)}”.`,
                            )}
                      </Text>
                    ) : null}
                  </View>
                ) : null;

              const personPickerNode =
                onboardingComplete && !isMovingWorkspace ? (
                  <PersonSplitPicker
                    key={pickerResetKey}
                    people={people}
                    splits={splits}
                    selfName={selfName}
                    onChange={setSplits}
                    onAddPerson={onAddPerson}
                    onInputFocus={onInputFocus}
                    onExpandSplit={() => scrollToEnd(80)}
                    onOpenFamilySetup={
                      onOpenFamilySetup
                        ? () => navigateAway(onOpenFamilySetup)
                        : undefined
                    }
                    onOpenStatistics={
                      onOpenStatistics
                        ? () => navigateAway(onOpenStatistics)
                        : undefined
                    }
                  />
                ) : null;

              const formContent = (() => {
                if (kind === "income") {
                  return (
                    <IncomeForm
                      fields={fields}
                      setField={setField}
                      mergeFields={mergeFields}
                      useGrossTax={incomeUseGross}
                      setUseGrossTax={setIncomeUseGross}
                      incomeGroup={incomeGroup}
                      setIncomeGroup={(next) => {
                        if (formError) setFormError("");
                        setIncomeGroup(next);
                      }}
                      incomePeriod={incomePeriod}
                      setIncomePeriod={setIncomePeriod}
                      moreOpen={moreDetailsOpen}
                      setMoreOpen={setMoreDetailsOpen}
                      showDate={showIncomeDate}
                      setShowDate={setShowIncomeDate}
                      budgetType={bt}
                      customCategories={customCategories}
                      onSaveCustomCategory={
                        onSaveCustomCategory
                          ? (label) => onSaveCustomCategory("income", label)
                          : undefined
                      }
                      onInputFocus={onInputFocus}
                      personPicker={personPickerNode}
                    />
                  );
                }
                if (kind === "expense") {
                  return (
                    <ExpenseForm
                      fields={fields}
                      setField={setField}
                      mergeFields={mergeFields}
                      expenseGroup={expenseGroup}
                      setExpenseGroup={(next) => {
                        if (formError) setFormError("");
                        setExpenseGroup(next);
                      }}
                      subscriptionGroup={subscriptionGroup}
                      setSubscriptionGroup={(next) => {
                        if (formError) setFormError("");
                        setSubscriptionGroup(next);
                      }}
                      expensePeriod={expensePeriod}
                      setExpensePeriod={setExpensePeriod}
                      loanSplitEnabled={expenseLoanSplit}
                      setLoanSplitEnabled={setExpenseLoanSplit}
                      moreOpen={moreDetailsOpen}
                      setMoreOpen={setMoreDetailsOpen}
                      showDate={showExpenseDate}
                      setShowDate={setShowExpenseDate}
                      autoFocusAmount={isQuickOneTime}
                      budgetType={bt}
                      customCategories={customCategories}
                      onSaveCustomCategory={onSaveCustomCategory}
                      onInputFocus={onInputFocus}
                      personPicker={personPickerNode}
                    />
                  );
                }
                if (kind === "insurance") {
                  return (
                    <InsuranceForm
                      fields={fields}
                      setField={setField}
                      selectedType={selectedInsuranceType}
                      setSelectedType={(next) => {
                        if (formError) setFormError("");
                        setSelectedInsuranceType(next);
                      }}
                      insurancePeriod={insurancePeriod}
                      setInsurancePeriod={setInsurancePeriod}
                      moreOpen={moreDetailsOpen}
                      setMoreOpen={setMoreDetailsOpen}
                      insuredValueUnit={insuredValueUnit}
                      setInsuredValueUnit={setInsuredValueUnit}
                      customInsuranceSelected={customInsuranceSelected}
                      setCustomInsuranceSelected={setCustomInsuranceSelected}
                      showStartDate={showInsuranceStartDate}
                      setShowStartDate={setShowInsuranceStartDate}
                      showExpiryDate={showInsuranceExpiryDate}
                      setShowExpiryDate={setShowInsuranceExpiryDate}
                      budgetType={bt}
                      customCategories={customCategories}
                      onSaveCustomCategory={
                        onSaveCustomCategory
                          ? (label) => onSaveCustomCategory("insurance", label)
                          : undefined
                      }
                      onInputFocus={onInputFocus}
                      personPicker={personPickerNode}
                    />
                  );
                }
                if (kind === "subscription") {
                  return (
                    <SubscriptionForm
                      fields={fields}
                      setField={setField}
                      mergeFields={mergeFields}
                      subscriptionGroup={subscriptionGroup}
                      setSubscriptionGroup={(next) => {
                        if (formError) setFormError("");
                        setSubscriptionGroup(next);
                      }}
                      subscriptionPeriod={subscriptionPeriod}
                      setSubscriptionPeriod={setSubscriptionPeriod}
                      moreOpen={moreDetailsOpen}
                      setMoreOpen={setMoreDetailsOpen}
                      showDate={showSubscriptionDate}
                      setShowDate={setShowSubscriptionDate}
                      budgetType={bt}
                      customCategories={customCategories}
                      onSaveCustomCategory={
                        onSaveCustomCategory
                          ? (label) =>
                              onSaveCustomCategory("subscription", label)
                          : undefined
                      }
                      onInputFocus={onInputFocus}
                      onTargetFocus={onTargetFocus}
                      personPicker={personPickerNode}
                    />
                  );
                }
                if (kind === "goal") {
                  return (
                    <GoalForm
                      fields={fields}
                      setField={setField}
                      mergeFields={mergeFields}
                      category={goalCategory}
                      setCategory={(next) => {
                        if (formError) setFormError("");
                        setGoalCategory(next);
                      }}
                      holdingOnly={goalHoldingOnly}
                      setHoldingOnly={setGoalHoldingOnly}
                      moreOpen={moreDetailsOpen}
                      setMoreOpen={setMoreDetailsOpen}
                      showDate={showGoalDate}
                      setShowDate={setShowGoalDate}
                      showBalanceDate={showGoalBalanceDate}
                      setShowBalanceDate={setShowGoalBalanceDate}
                      budgetType={bt}
                      onInputFocus={onInputFocus}
                      personPicker={personPickerNode}
                    />
                  );
                }
                return null;
              })();

              return (
                <>
                  {workspacePickerNode}
                  {formContent}
                </>
              );
            })()}
          </ScrollView>

          <View style={S.formFooterBar}>
            {savedNotice ? (
              <View style={S.formSavedNotice}>
                <Ionicons
                  name="checkmark-circle"
                  size={16}
                  color={C.green}
                />
                <Text style={S.formSavedNoticeText}>{savedNotice}</Text>
              </View>
            ) : null}
            {formError ? (
              <View style={S.formErrorBanner}>
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={C.red}
                />
                <Text style={S.formErrorText}>{formError}</Text>
              </View>
            ) : null}
            <View style={S.formFooterRow}>
              <Pressable
                onPress={() => submit(false)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.primary,
                  { flex: 1, marginTop: 0 },
                  pressed && S.pressedSoft,
                ]}
              >
                <Text style={S.primaryText}>
                  {editing
                    ? tr("Lagre endringer", "Save changes")
                    : tr("Lagre", "Save")}
                </Text>
              </Pressable>
              {!editing ? (
                <Pressable
                  onPress={() => submit(true)}
                  accessibilityRole="button"
                  accessibilityLabel={tr(
                    "Lagre denne posten og legg til en ny",
                    "Save this item and add a new one",
                  )}
                  style={({ pressed }) => [
                    S.formSaveAddAnother,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="add" size={17} color={C.green} />
                  <Text numberOfLines={1} style={S.formSaveAddAnotherText}>
                    {tr("Lagre og ny", "Save & new")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
