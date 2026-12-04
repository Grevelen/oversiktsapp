import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import type { Session } from "@supabase/supabase-js";

import type {
  ActiveWorkspace,
  AppData,
  AppLocale,
  BudgetItem,
  BudgetRow,
  BudgetType,
  CurrencyCode,
  CustomCategoryKind,
  FormKind,
  Goal,
  Icon,
  Insurance,
  ItemGroupScope,
  Person,
  PersonFilter,
  PersonSplit,
  SortMode,
  Subscription,
  Tab,
} from "../src/domain/types";
import {
  LOCAL_DEFAULT_BUDGET_ID,
  countAppDataItems,
  workspaceForLocalBudget,
  workspaceKey,
} from "../src/domain/migrations";
import { normalizeTabForBudgetType } from "../src/domain/catalogs";
import {
  calculateBudget,
  isDebtOrLoanItem,
} from "../src/domain/budgetEngine";
import {
  removeBalanceSnapshot,
  upsertBalanceSnapshot,
} from "../src/domain/savingsHistoryEngine";
import {
  createOrUpdateItemGroup,
  dissolveItemGroup,
  pruneItemGroupsAndOrders,
} from "../src/domain/groupingEngine";
import {
  addPersonWithAutoSelf,
  normalizeSplits,
  removePersonFromData,
} from "../src/domain/peopleEngine";
import {
  getBudgetShareForPerson,
  isAllPersonFilter,
  sanitizePersonFilter,
} from "../src/domain/statisticsEngine";
import { addCustomCategory } from "../src/domain/categoryMatcher";
import { extractJoinCodeFromUrl } from "../src/domain/inviteMessage";
import { applyImportedItems } from "../src/domain/import/importApplier";
import type { ImportDraftItem } from "../src/domain/import/importTypes";
import { applyAgentOperations, type AgentOperation } from "../src/domain/agent";
import {
  countText,
  dateText,
  kr,
  setFormattingPreferences,
  toMonthKey,
  uid,
} from "../src/domain/formatters";
import { I18nProvider } from "../src/i18n";
import { translateCategory } from "../src/i18n/translations";
import {
  getEditableDisplayName,
  getSession,
  onAuthStateChange,
} from "../src/services/authService";
import {
  maybeRequestStoreReview,
  recordActiveAppDay,
} from "../src/services/storeReview";
import { useAppStorage } from "../src/hooks/useAppStorage";
import { useCloudSync } from "../src/hooks/useCloudSync";
import { useResponsiveLayout } from "../src/hooks/useResponsiveLayout";
import { C } from "../src/theme/colors";
import { S } from "../src/theme/styles";

import { Header } from "../src/components/Header";
import {
  DragScrollProvider,
  type ScrollViewHandle,
} from "../src/components/DragScrollContext";
import { NavBar } from "../src/components/NavBar";
import { LiquidGlassView } from "../src/components/LiquidGlass";
import { CloudStatusModal } from "../src/components/CloudStatusModal";
import {
  MoreMenuModal,
  type MoreMenuSection,
} from "../src/components/MoreMenuModal";
import { StatisticsModal } from "../src/components/StatisticsModal";
import { ImportModal } from "../src/components/ImportModal";
import { OnboardingFlow } from "../src/components/OnboardingFlow";
import { QuickAddModal } from "../src/components/QuickAddModal";
import { AgentCommandModal } from "../src/components/AgentCommandModal";
import {
  ItemFormModal,
  type FormInitialValue,
} from "../src/components/forms/ItemFormModal";

import { OverviewScreen } from "../src/screens/OverviewScreen";
import { BudgetScreen } from "../src/screens/BudgetScreen";
import { BusinessRevenueScreen } from "../src/screens/BusinessRevenueScreen";
import {
  BusinessAgreementsScreen,
  type AgreementFilter,
} from "../src/screens/BusinessAgreementsScreen";
import { InsuranceScreen } from "../src/screens/InsuranceScreen";
import { SubscriptionsScreen } from "../src/screens/SubscriptionsScreen";
import { SavingsScreen } from "../src/screens/SavingsScreen";

export default function App() {
  const [tab, setTab] = useState<Tab>("Oversikt");
  const [agreementsFilterRequest, setAgreementsFilterRequest] = useState<{
    filter: AgreementFilter;
    token: number;
  } | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string>(() =>
    toMonthKey(),
  );
  const [form, setForm] = useState<FormKind>(null);
  const [formSessionId, setFormSessionId] = useState(0);
  const savedInFormRef = useRef(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [formFocusLoanSplit, setFormFocusLoanSplit] = useState(false);
  const [duplicateDraft, setDuplicateDraft] = useState<BudgetItem | null>(null);
  const [undo, setUndo] = useState<{
    data: AppData;
    label: string;
    workspaceKey: string;
  } | null>(null);
  const [notice, setNotice] = useState<{
    label: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [menuInitialSection, setMenuInitialSection] =
    useState<MoreMenuSection>("menu");
  const [menuOpenPeople, setMenuOpenPeople] = useState(false);
  const [joinCodeIntent, setJoinCodeIntent] = useState<
    "join-now" | "after-login" | null
  >(null);
  const [prefilledJoinCode, setPrefilledJoinCode] = useState<string | null>(
    null,
  );
  const [statsOpen, setStatsOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [agentCommandOpen, setAgentCommandOpen] = useState(false);
  const [annualView, setAnnualView] = useState(false);
  const [activePersonFilter, setActivePersonFilter] =
    useState<PersonFilter>("all");
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatusOpen, setCloudStatusOpen] = useState(false);
  const [budgetOpenRequest, setBudgetOpenRequest] = useState<{
    section: "income" | "expense" | "debt" | "saving";
    token: number;
  } | null>(null);
  const mainScrollRef = useRef<ScrollViewHandle>(null);
  const [scrollLocked, setScrollLocked] = useState(false);
  const layout = useResponsiveLayout();

  const {
    workspace,
    data,
    localBudgets,
    setData,
    setDataForWorkspace,
    switchWorkspaceLocal,
    getFallbackLocalWorkspace,
    createLocalBudget,
    renameLocalBudgetById,
    deleteLocalBudget,
    readAllLocalBudgetsForMigration,
    markLocalBudgetMigrated,
    readWorkspaceCacheLocal,
    writeWorkspaceCacheLocal,
    updateWorkspaceName,
    removeHouseholdLocalCache,
    purgeAllHouseholdCaches,
    getLocalStorageOwner,
    setLocalStorageOwner,
    ready,
    clearLocalStorage,
    resetToPersonalOnAccountDelete,
  } = useAppStorage();

  const activeWorkspaceKey = workspaceKey(workspace);

  const activeLocale: AppLocale = data.locale === "en" ? "en" : "nb";
  const activeCurrency: CurrencyCode = data.currency || "NOK";
  setFormattingPreferences(activeCurrency, activeLocale);

  const tr = useCallback(
    (nb: string, en: string) => (activeLocale === "en" ? en : nb),
    [activeLocale],
  );

  const selfName = useMemo(() => {
    const raw = getEditableDisplayName(session).trim();
    const first = raw.split(/\s+/)[0] || "";
    return first || tr("Meg", "Me");
  }, [session, tr]);

  const clearJoinCodeIntent = useCallback(() => {
    setJoinCodeIntent(null);
    setPrefilledJoinCode(null);
  }, []);

  const openJoinWithCodeFromOnboarding = useCallback(() => {
    if (session) {
      setMenuInitialSection("family");
      setJoinCodeIntent("join-now");
    } else {
      setMenuInitialSection("account");
      setJoinCodeIntent("after-login");
    }
    setAboutOpen(true);
  }, [session]);

  // Listen for overs://join?code=XXXXXXXX deep links from invite messages.
  useEffect(() => {
    const handleIncomingUrl = (url: string | null | undefined) => {
      const code = extractJoinCodeFromUrl(url);
      if (!code) return;
      setPrefilledJoinCode(code);
      setMenuOpenPeople(false);
      if (session) {
        setMenuInitialSection("family");
        setJoinCodeIntent("join-now");
      } else {
        setMenuInitialSection("account");
        setJoinCodeIntent("after-login");
      }
      setAboutOpen(true);
    };

    Linking.getInitialURL()
      .then((url) => handleIncomingUrl(url))
      .catch(() => {});
    const sub = Linking.addEventListener("url", ({ url }) =>
      handleIncomingUrl(url),
    );
    return () => sub.remove();
  }, [session]);

  const validPersonIds = useMemo(
    () => new Set(data.people.map((p) => p.id)),
    [data.people],
  );

  // Clear undo/notice snackbars immediately when switching workspaces so Undo can never cross-overwrite.
  useEffect(() => {
    setUndo(null);
    setNotice(null);
  }, [activeWorkspaceKey]);

  // Track active days for gentle App Store review eligibility (never prompts before 2+ days & 5+ items).
  useEffect(() => {
    void recordActiveAppDay();
  }, []);

  // Gently prompt for an App Store review after a form closes following a save.
  useEffect(() => {
    if (form !== null || !savedInFormRef.current) return;
    savedInFormRef.current = false;
    const timer = setTimeout(() => {
      void maybeRequestStoreReview(data);
    }, 650);
    return () => clearTimeout(timer);
  }, [form, data]);

  // Reset/sanitize activePersonFilter if people are removed or workspace changes.
  useEffect(() => {
    const sanitized = sanitizePersonFilter(activePersonFilter, validPersonIds);
    if (JSON.stringify(sanitized) !== JSON.stringify(activePersonFilter)) {
      setActivePersonFilter(sanitized);
    }
  }, [validPersonIds, activePersonFilter]);

  useEffect(() => {
    let mounted = true;
    getSession()
      .then((value) => {
        if (mounted) setSession(value);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setAuthReady(true);
      });
    const { data: listener } = onAuthStateChange((value) => {
      if (mounted) {
        setSession(value ? { ...value, user: { ...value.user } } : null);
      }
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleCloudConflict = useCallback(
    (overwrittenLocal: AppData) => {
      setUndo({
        data: JSON.parse(JSON.stringify(overwrittenLocal)),
        label: tr(
          "Oppdatert fra skyen (lokal endring erstattet)",
          "Updated from cloud (local change replaced)",
        ),
        workspaceKey: activeWorkspaceKey,
      });
    },
    [tr, activeWorkspaceKey],
  );

  const handleAccessRevoked = useCallback(
    (householdName: string) => {
      Alert.alert(
        tr("Tilgang fjernet", "Access removed"),
        tr(
          `Du har ikke lenger tilgang til «${householdName}». Overs har byttet til et annet budsjett.`,
          `You no longer have access to “${householdName}”. Overs has switched to another budget.`,
        ),
      );
    },
    [tr],
  );

  const {
    personalCloudEnabled,
    cloudSyncStatus,
    lastCloudSyncAt,
    refreshing,
    switchingWorkspace,
    households,
    refreshHouseholds,
    switchWorkspace,
    loadBudgetPayload,
    mutateOtherWorkspace,
    createAndActivateHousehold,
    joinAndActivateHousehold,
    leaveFamily,
    deleteFamily,
    renameFamily,
    refreshPersonalCloud,
    activatePersonalCloud,
    pullToRefresh,
    disconnectCloudState,
  } = useCloudSync({
    ready,
    authReady,
    session,
    workspace,
    data,
    setDataForWorkspace,
    switchWorkspaceLocal,
    getFallbackLocalWorkspace,
    readAllLocalBudgetsForMigration,
    markLocalBudgetMigrated,
    readWorkspaceCacheLocal,
    writeWorkspaceCacheLocal,
    removeHouseholdLocalCache,
    purgeAllHouseholdCaches,
    getLocalStorageOwner,
    setLocalStorageOwner,
    updateWorkspaceName,
    onConflictOverwrite: handleCloudConflict,
    onAccessRevoked: handleAccessRevoked,
  });

  const availableWorkspaces = useMemo<ActiveWorkspace[]>(() => {
    if (session) {
      const list: ActiveWorkspace[] = households.map((h) => ({
        kind: "household",
        householdId: h.id,
        name: h.name,
      }));
      if (
        workspace.kind === "household" &&
        !list.some(
          (w) =>
            w.kind === "household" && w.householdId === workspace.householdId,
        )
      ) {
        list.push(workspace);
      }
      return list;
    }
    if (localBudgets.length > 0) {
      return localBudgets.map((b) =>
        workspaceForLocalBudget({
          id: b.id,
          name: b.name || tr("Privat", "Personal"),
        }),
      );
    }
    return [{ kind: "personal" }];
  }, [session, households, localBudgets, workspace, tr]);

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const budget = useMemo(
    () => calculateBudget(data, activeMonthKey, activePersonFilter),
    [data, activeMonthKey, activePersonFilter],
  );

  const recentOneTimeExpenses = useMemo(() => {
    const seen = new Set<string>();
    const list: BudgetItem[] = [];
    for (let i = data.expenses.length - 1; i >= 0; i -= 1) {
      const item = data.expenses[i];
      if (item.registeredPeriod !== "once") continue;
      const key = item.name.toLocaleLowerCase("nb-NO").trim();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(item);
      if (list.length >= 3) break;
    }
    return list;
  }, [data.expenses]);

  const requestOpenBudgetSection = useCallback(
    (section: "income" | "expense" | "debt" | "saving") => {
      setTab("Budsjett");
      setBudgetOpenRequest((prev) => ({
        section,
        token: (prev?.token ?? 0) + 1,
      }));
    },
    [],
  );

  const resetUiState = useCallback(() => {
    setTab("Oversikt");
    setForm(null);
    setEditId(null);
    setDuplicateDraft(null);
    setUndo(null);
    setNotice(null);
    setAboutOpen(false);
    setJoinCodeIntent(null);
    setStatsOpen(false);
    setQuickAddOpen(false);
    setAgentCommandOpen(false);
    setCloudStatusOpen(false);
    setActivePersonFilter("all");
  }, []);

  const handleAccountDeleted = useCallback(async () => {
    disconnectCloudState();
    await resetToPersonalOnAccountDelete();
    resetUiState();
  }, [disconnectCloudState, resetToPersonalOnAccountDelete, resetUiState]);

  const resetAppData = () =>
    Alert.alert(
      workspace.kind === "household" || workspace.kind === "local"
        ? tr("Nullstill budsjett?", "Reset budget?")
        : tr("Nullstill appdata?", "Reset app data?"),
      workspace.kind === "household"
        ? tr(
            `Dette sletter alle registrerte data i «${workspace.name}» for alle som har tilgang til budsjettet.`,
            `This deletes all recorded data in “${workspace.name}” for everyone with access to this budget.`,
          )
        : workspace.kind === "local"
          ? tr(
              `Dette sletter alle registrerte data i «${workspace.name}» på denne enheten. Andre budsjetter påvirkes ikke.`,
              `This deletes all recorded data in “${workspace.name}” on this device. Other budgets are not affected.`,
            )
          : personalCloudEnabled
            ? tr(
                "Dette sletter alle registrerte data i Overs (både lokalt og i Min sky) og starter førstegangsoppsettet på nytt.",
                "This deletes all recorded data in Overs (both locally and in My Cloud) and restarts onboarding.",
              )
            : tr(
                "Dette sletter alle registrerte data i Overs på denne enheten og starter førstegangsoppsettet på nytt.",
                "This deletes all recorded data in Overs on this device and restarts onboarding.",
              ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Nullstill", "Reset"),
          style: "destructive",
          onPress: async () => {
            await clearLocalStorage({ preserveOwner: Boolean(session) });
            resetUiState();
          },
        },
      ],
    );

  const openAdd = (kind: Exclude<FormKind, null>) => {
    setEditId(null);
    setFormFocusLoanSplit(false);
    setDuplicateDraft(null);
    setFormSessionId((v) => v + 1);
    setForm(kind);
  };

  const openAddDebt = () => {
    setEditId(null);
    setFormFocusLoanSplit(false);
    setDuplicateDraft({
      id: "draft-debt",
      name: "",
      category: "Gjeld",
      monthly: 0,
      registeredAmount: 0,
      registeredPeriod: "month",
    });
    setFormSessionId((v) => v + 1);
    setForm("expense");
  };

  const openQuickOneTimeExpense = () => {
    setEditId(null);
    setFormFocusLoanSplit(false);
    setDuplicateDraft({
      id: "draft-once",
      name: "",
      category: "",
      monthly: 0,
      registeredAmount: 0,
      registeredPeriod: "once",
      monthKey: activeMonthKey,
      date: undefined,
    });
    setFormSessionId((v) => v + 1);
    setForm("expense");
  };

  const openEdit = (
    kind: Exclude<FormKind, null>,
    id: string,
    opts?: { focusLoanSplit?: boolean },
  ) => {
    setDuplicateDraft(null);
    setFormFocusLoanSplit(Boolean(opts?.focusLoanSplit));
    setEditId(id);
    setFormSessionId((v) => v + 1);
    setForm(kind);
  };

  const closeForm = () => {
    setForm(null);
    setEditId(null);
    setFormFocusLoanSplit(false);
    setDuplicateDraft(null);
  };

  const duplicateIncome = (id: string) => {
    const item = data.incomes.find((x) => x.id === id);
    if (!item) return;
    setEditId(null);
    setDuplicateDraft({
      ...item,
      date: undefined,
      monthKey: activeMonthKey,
    });
    setFormSessionId((v) => v + 1);
    setForm("income");
  };

  const duplicateExpenseItem = (item: BudgetItem) => {
    setEditId(null);
    setDuplicateDraft({
      ...item,
      date: undefined,
      monthKey: activeMonthKey,
    });
    setFormSessionId((v) => v + 1);
    setForm("expense");
  };

  const duplicateExpense = (row: BudgetRow) => {
    const item = data.expenses.find((x) => x.id === row.id);
    if (!item) return;
    duplicateExpenseItem(item);
  };

  const initialForm: FormInitialValue = useMemo(() => {
    if (!form) return undefined;
    if (duplicateDraft) return duplicateDraft;
    if (!editId) return undefined;
    if (form === "income") return data.incomes.find((x) => x.id === editId);
    if (form === "expense") return data.expenses.find((x) => x.id === editId);
    if (form === "insurance")
      return data.insurance.find((x) => x.id === editId);
    if (form === "subscription")
      return data.subscriptions.find((x) => x.id === editId);
    if (form === "goal") return data.goals.find((x) => x.id === editId);
    return undefined;
  }, [form, editId, duplicateDraft, data]);

  const snapshot = (label: string, snapshotData?: AppData) =>
    setUndo({
      data: JSON.parse(JSON.stringify(snapshotData ?? data)),
      label,
      workspaceKey: activeWorkspaceKey,
    });

  const handleConfirmImport = (items: ImportDraftItem[]) => {
    setData((prev) => {
      const result = applyImportedItems(prev, items, activeMonthKey);
      if (result.addedCount === 0) return prev;
      snapshot(
        tr(
          `${countText(result.addedCount, "post", "poster")} importert`,
          `${countText(result.addedCount, "item", "items")} imported`,
        ),
        prev,
      );
      return prev.onboardingComplete
        ? result.data
        : { ...result.data, onboardingComplete: true, dismissedInsights: [] };
    });
  };

  const handleSaveItemGroup = (draft: {
    id?: string;
    scope: ItemGroupScope;
    name: string;
    icon?: Icon;
    itemIds: string[];
  }) => {
    setData((prev) => {
      snapshot(
        draft.id
          ? tr(`Oppdaterte «${draft.name}»`, `Updated “${draft.name}”`)
          : tr(`Knyttet sammen «${draft.name}»`, `Linked “${draft.name}”`),
        prev,
      );
      const nextGroups = createOrUpdateItemGroup(prev.itemGroups, draft);
      const created = draft.id
        ? nextGroups.find((g) => g.scope === draft.scope && g.id === draft.id)
        : [...nextGroups]
            .reverse()
            .find(
              (g) => g.scope === draft.scope && g.name === draft.name.trim(),
            );
      const existingOrder = prev.customSortOrders?.[draft.scope];
      let nextOrders = prev.customSortOrders;
      if (existingOrder?.length && created) {
        const memberSet = new Set(created.itemIds);
        const updatedOrder: string[] = [];
        let inserted = false;
        for (const key of existingOrder) {
          if (key === created.id || memberSet.has(key)) {
            if (!inserted) {
              updatedOrder.push(created.id);
              inserted = true;
            }
          } else {
            updatedOrder.push(key);
          }
        }
        if (!inserted) updatedOrder.push(created.id);
        nextOrders = { ...prev.customSortOrders, [draft.scope]: updatedOrder };
      }
      return pruneItemGroupsAndOrders({
        ...prev,
        itemGroups: nextGroups,
        customSortOrders: nextOrders,
      });
    });
  };

  const handleDissolveItemGroup = (groupId: string) => {
    setData((prev) => {
      const target = (prev.itemGroups || []).find((g) => g.id === groupId);
      if (!target) return prev;
      snapshot(
        tr(`Løste opp «${target.name}»`, `Ungrouped “${target.name}”`),
        prev,
      );
      const nextGroups = dissolveItemGroup(prev.itemGroups, groupId);
      const existingOrder = prev.customSortOrders?.[target.scope];
      let nextOrders = prev.customSortOrders;
      if (existingOrder?.length) {
        const expandedOrder: string[] = [];
        for (const key of existingOrder) {
          if (key === groupId) {
            expandedOrder.push(...target.itemIds);
          } else {
            expandedOrder.push(key);
          }
        }
        nextOrders = {
          ...prev.customSortOrders,
          [target.scope]: expandedOrder,
        };
      }
      return pruneItemGroupsAndOrders({
        ...prev,
        itemGroups: nextGroups,
        customSortOrders: nextOrders,
      });
    });
  };

  const handleChangeSortPreference = (
    scope: ItemGroupScope,
    mode: SortMode,
    seedOrder?: string[],
  ) => {
    setData((prev) => {
      const nextPrefs = { ...(prev.sortPreferences || {}), [scope]: mode };
      const existingOrder = prev.customSortOrders?.[scope];
      const shouldSeed =
        mode === "custom" &&
        seedOrder &&
        seedOrder.length > 0 &&
        (!existingOrder || existingOrder.length === 0);
      return {
        ...prev,
        sortPreferences: nextPrefs,
        customSortOrders: shouldSeed
          ? { ...(prev.customSortOrders || {}), [scope]: seedOrder }
          : prev.customSortOrders,
      };
    });
  };

  const handleUpdateCustomOrder = (
    scope: ItemGroupScope,
    nextOrder: string[],
    activateCustom = false,
  ) => {
    setData((prev) => ({
      ...prev,
      sortPreferences: activateCustom
        ? { ...(prev.sortPreferences || {}), [scope]: "custom" }
        : prev.sortPreferences,
      customSortOrders: {
        ...(prev.customSortOrders || {}),
        [scope]: nextOrder,
      },
    }));
  };

  const organizationProps = {
    itemGroups: data.itemGroups,
    customSortOrders: data.customSortOrders,
    sortPreferences: data.sortPreferences,
    onSaveGroup: handleSaveItemGroup,
    onDissolveGroup: handleDissolveItemGroup,
    onChangeSort: handleChangeSortPreference,
    onUpdateCustomOrder: handleUpdateCustomOrder,
  };

  const notifyIfHiddenByFilter = (splits: BudgetItem["splits"]) => {
    savedInFormRef.current = true;
    if (isAllPersonFilter(activePersonFilter)) return;
    const share = getBudgetShareForPerson(
      splits,
      activePersonFilter,
      validPersonIds,
    );
    if (share === 0) {
      setNotice({
        label: tr("Lagret — vises under Alle", "Saved — visible under All"),
        actionLabel: tr("Vis alle", "Show all"),
        onAction: () => {
          setActivePersonFilter("all");
          setNotice(null);
        },
      });
    }
  };

  const remapSplitsByName = (
    splits: PersonSplit[] | undefined,
    sourcePeople: Person[],
    targetPeople: Person[],
  ): PersonSplit[] | undefined => {
    if (!splits || splits.length === 0 || targetPeople.length === 0) {
      return undefined;
    }
    const sourceById = new Map(
      sourcePeople.map((p) => [p.id, p.name.trim().toLowerCase()]),
    );
    const targetByName = new Map(
      targetPeople.map((p) => [p.name.trim().toLowerCase(), p.id]),
    );
    const mapped: PersonSplit[] = [];
    for (const entry of splits) {
      const name = sourceById.get(entry.personId);
      if (!name) continue;
      const targetId = targetByName.get(name);
      if (targetId) {
        mapped.push({ personId: targetId, share: entry.share });
      }
    }
    if (mapped.length === 0) return undefined;
    return normalizeSplits(
      mapped,
      new Set(targetPeople.map((p) => p.id)),
    );
  };

  const saveToOtherWorkspace = (
    targetWs: ActiveWorkspace,
    mutator: (prev: AppData) => AppData,
    removeFromCurrent: (() => void) | null,
    wasEditing: boolean,
    keepOpen?: boolean,
  ) => {
    const wsName =
      targetWs.kind === "household" || targetWs.kind === "local"
        ? targetWs.name
        : data.budgetName?.trim() || tr("Privat", "Personal");
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
    void mutateOtherWorkspace(targetWs, mutator)
      .then(() => {
        removeFromCurrent?.();
        savedInFormRef.current = true;
        setNotice({
          label: wasEditing
            ? tr(`Flyttet til «${wsName}»`, `Moved to “${wsName}”`)
            : tr(`Lagret i «${wsName}»`, `Saved in “${wsName}”`),
          actionLabel: tr("Åpne", "Open"),
          onAction: () => {
            setNotice(null);
            void switchWorkspace(targetWs);
          },
        });
      })
      .catch((error: unknown) => {
        Alert.alert(
          tr("Kunne ikke flytte posten", "Could not move item"),
          error instanceof Error
            ? error.message
            : tr(
                "Sjekk internettforbindelsen og prøv igjen.",
                "Check your internet connection and try again.",
              ),
        );
      });
  };

  const remove = (
    kind: "insurance" | "subscription" | "goal",
    id: string,
    title: string,
    detailMessage?: string,
  ) => {
    const displayTitle = translateCategory(title, activeLocale);
    Alert.alert(
      tr("Slett post?", "Delete item?"),
      detailMessage || displayTitle,
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Slett", "Delete"),
          style: "destructive",
          onPress: () => {
            setData((d) => {
              snapshot(
                tr(
                  `${displayTitle} ble slettet`,
                  `${displayTitle} was deleted`,
                ),
                d,
              );
              return pruneItemGroupsAndOrders(
                kind === "insurance"
                  ? { ...d, insurance: d.insurance.filter((x) => x.id !== id) }
                  : kind === "subscription"
                    ? {
                        ...d,
                        subscriptions: d.subscriptions.filter(
                          (x) => x.id !== id,
                        ),
                      }
                    : { ...d, goals: d.goals.filter((x) => x.id !== id) },
              );
            });
          },
        },
      ],
    );
  };

  const deleteIncome = (id: string) => {
    const item = data.incomes.find((x) => x.id === id);
    if (!item) return;
    const displayTitle = translateCategory(
      item.origin &&
        item.origin !== "Ikke oppgitt" &&
        item.origin !== "Not specified"
        ? item.origin
        : item.category,
      activeLocale,
    );
    Alert.alert(tr("Slett post?", "Delete item?"), displayTitle, [
      { text: tr("Avbryt", "Cancel"), style: "cancel" },
      {
        text: tr("Slett", "Delete"),
        style: "destructive",
        onPress: () => {
          setData((d) => {
            snapshot(
              tr(`${displayTitle} ble slettet`, `${displayTitle} was deleted`),
              d,
            );
            return pruneItemGroupsAndOrders({
              ...d,
              incomes: d.incomes.filter((x) => x.id !== id),
            });
          });
        },
      },
    ]);
  };

  const deleteBudget = (row: BudgetRow) => {
    const displayTitle = translateCategory(row.name, activeLocale);
    const isBiz = data.budgetType === "business";
    if (row.source === "insurance") {
      return remove(
        "insurance",
        row.sourceId!,
        row.name,
        isBiz
          ? tr(
              `${displayTitle} fjernes både fra Resultat og Avtaler.`,
              `${displayTitle} will be removed from both Result and Agreements.`,
            )
          : tr(
              `${displayTitle} fjernes både fra budsjettet og Forsikringer.`,
              `${displayTitle} will be removed from both Budget and Insurance.`,
            ),
      );
    }
    if (row.source === "subscription") {
      return remove(
        "subscription",
        row.sourceId!,
        row.name,
        isBiz
          ? tr(
              `${displayTitle} fjernes både fra Resultat og Avtaler.`,
              `${displayTitle} will be removed from both Result and Agreements.`,
            )
          : tr(
              `${displayTitle} fjernes både fra budsjettet og Abonnement.`,
              `${displayTitle} will be removed from both Budget and Subscriptions.`,
            ),
      );
    }
    if (row.source === "saving") {
      const linkedGoal = data.goals.find((g) => g.id === row.sourceId);
      const savedHint =
        linkedGoal && linkedGoal.saved > 0
          ? isBiz
            ? tr(
                ` (${kr(Math.round(linkedGoal.saved))} registrert i saldo)`,
                ` (${kr(Math.round(linkedGoal.saved))} recorded as balance)`,
              )
            : tr(
                ` (${kr(Math.round(linkedGoal.saved))} registrert som spart)`,
                ` (${kr(Math.round(linkedGoal.saved))} recorded as saved)`,
              )
          : "";
      return remove(
        "goal",
        row.sourceId!,
        row.name,
        isBiz
          ? tr(
              `Dette sletter hele posten «${displayTitle}»${savedHint} fra Likviditet og Resultat.`,
              `This deletes “${displayTitle}”${savedHint} from Liquidity and Result.`,
            )
          : tr(
              `Dette sletter hele sparemålet «${displayTitle}»${savedHint} fra Sparing og budsjettet.`,
              `This deletes the entire savings goal “${displayTitle}”${savedHint} from Savings and Budget.`,
            ),
      );
    }
    Alert.alert(tr("Slett post?", "Delete item?"), displayTitle, [
      { text: tr("Avbryt", "Cancel"), style: "cancel" },
      {
        text: tr("Slett", "Delete"),
        style: "destructive",
        onPress: () => {
          setData((d) => {
            snapshot(
              tr(`${displayTitle} ble slettet`, `${displayTitle} was deleted`),
              d,
            );
            return pruneItemGroupsAndOrders({
              ...d,
              expenses: d.expenses.filter((x) => x.id !== row.id),
            });
          });
        },
      },
    ]);
  };

  const editIncome = (id: string) => openEdit("income", id);

  const editExpense = (
    row: BudgetRow,
    opts?: { focusLoanSplit?: boolean },
  ) => {
    if (row.source === "insurance") return openEdit("insurance", row.sourceId!);
    if (row.source === "subscription") {
      return openEdit("subscription", row.sourceId!);
    }
    if (row.source === "saving") return openEdit("goal", row.sourceId!);
    openEdit("expense", row.id, opts);
  };

  const saveIncome = (
    x: Omit<BudgetItem, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => {
    if (
      targetWorkspace &&
      workspaceKey(targetWorkspace) !== activeWorkspaceKey
    ) {
      const sourcePeople = data.people;
      const prevEditId = editId;
      saveToOtherWorkspace(
        targetWorkspace,
        (prev) => ({
          ...prev,
          incomes: [
            ...prev.incomes,
            {
              ...x,
              id: uid("in"),
              splits: remapSplitsByName(x.splits, sourcePeople, prev.people),
            },
          ],
        }),
        prevEditId
          ? () =>
              setData((d) => ({
                ...d,
                incomes: d.incomes.filter((v) => v.id !== prevEditId),
              }))
          : null,
        Boolean(prevEditId),
        keepOpen,
      );
      return;
    }

    setData((d) => ({
      ...d,
      incomes: editId
        ? d.incomes.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.incomes, { ...x, id: uid("in") }],
    }));
    notifyIfHiddenByFilter(x.splits);
    if (!editId && (tab === "Budsjett" || tab === "Resultat")) {
      setBudgetOpenRequest((prev) => ({
        section: "income",
        token: (prev?.token ?? 0) + 1,
      }));
    }
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
  };

  const saveExpense = (
    x: Omit<BudgetItem, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => {
    if (
      targetWorkspace &&
      workspaceKey(targetWorkspace) !== activeWorkspaceKey
    ) {
      const sourcePeople = data.people;
      const prevEditId = editId;
      saveToOtherWorkspace(
        targetWorkspace,
        (prev) => {
          const mappedSplits = remapSplitsByName(
            x.splits,
            sourcePeople,
            prev.people,
          );
          if (x.registeredPeriod !== "once" && x.category === "Forsikringer") {
            return {
              ...prev,
              insurance: [
                ...prev.insurance,
                {
                  id: uid("i"),
                  type: x.name || "Forsikring",
                  provider: x.origin || "Ikke registrert",
                  monthly: x.monthly,
                  registeredAmount: x.registeredAmount ?? x.monthly,
                  registeredPeriod: x.registeredPeriod ?? "month",
                  coverage: "",
                  renewal: "",
                  note: x.note,
                  splits: mappedSplits,
                },
              ],
            };
          }
          if (x.registeredPeriod !== "once" && x.category === "Abonnement") {
            return {
              ...prev,
              subscriptions: [
                ...prev.subscriptions,
                {
                  id: uid("s"),
                  name: x.name || "Abonnement",
                  category: x.origin || "Annet",
                  monthly: x.monthly,
                  renewal: "",
                  registeredAmount: x.registeredAmount ?? x.monthly,
                  registeredPeriod: x.registeredPeriod ?? "month",
                  note: x.note,
                  splits: mappedSplits,
                },
              ],
            };
          }
          return {
            ...prev,
            expenses: [
              ...prev.expenses,
              { ...x, id: uid("ex"), splits: mappedSplits },
            ],
          };
        },
        prevEditId
          ? () =>
              setData((d) => ({
                ...d,
                expenses: d.expenses.filter((v) => v.id !== prevEditId),
              }))
          : null,
        Boolean(prevEditId),
        keepOpen,
      );
      return;
    }

    setData((d) => {
      if (x.registeredPeriod !== "once" && x.category === "Forsikringer") {
        return {
          ...d,
          expenses: editId ? d.expenses.filter((v) => v.id !== editId) : d.expenses,
          insurance: [
            ...d.insurance,
            {
              id: uid("i"),
              type: x.name || "Forsikring",
              provider: x.origin || "Ikke registrert",
              monthly: x.monthly,
              registeredAmount: x.registeredAmount ?? x.monthly,
              registeredPeriod: x.registeredPeriod ?? "month",
              coverage: "",
              renewal: "",
              note: x.note,
              splits: x.splits,
            },
          ],
        };
      }
      if (x.registeredPeriod !== "once" && x.category === "Abonnement") {
        return {
          ...d,
          expenses: editId ? d.expenses.filter((v) => v.id !== editId) : d.expenses,
          subscriptions: [
            ...d.subscriptions,
            {
              id: uid("s"),
              name: x.name || "Abonnement",
              category: x.origin || "Annet",
              monthly: x.monthly,
              renewal: "",
              registeredAmount: x.registeredAmount ?? x.monthly,
              registeredPeriod: x.registeredPeriod ?? "month",
              note: x.note,
              splits: x.splits,
            },
          ],
        };
      }
      return {
        ...d,
        expenses: editId
          ? d.expenses.map((v) => (v.id === editId ? { ...x, id: editId } : v))
          : [...d.expenses, { ...x, id: uid("ex") }],
      };
    });
    notifyIfHiddenByFilter(x.splits);
    if (!editId && (tab === "Budsjett" || tab === "Resultat")) {
      setBudgetOpenRequest((prev) => ({
        section: isDebtOrLoanItem(x) ? "debt" : "expense",
        token: (prev?.token ?? 0) + 1,
      }));
    }
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
  };

  const saveInsurance = (
    x: Omit<Insurance, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => {
    if (
      targetWorkspace &&
      workspaceKey(targetWorkspace) !== activeWorkspaceKey
    ) {
      const sourcePeople = data.people;
      const prevEditId = editId;
      saveToOtherWorkspace(
        targetWorkspace,
        (prev) => ({
          ...prev,
          insurance: [
            ...prev.insurance,
            {
              ...x,
              id: uid("i"),
              splits: remapSplitsByName(x.splits, sourcePeople, prev.people),
            },
          ],
        }),
        prevEditId
          ? () =>
              setData((d) => ({
                ...d,
                insurance: d.insurance.filter((v) => v.id !== prevEditId),
              }))
          : null,
        Boolean(prevEditId),
        keepOpen,
      );
      return;
    }

    setData((d) => ({
      ...d,
      insurance: editId
        ? d.insurance.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.insurance, { ...x, id: uid("i") }],
    }));
    notifyIfHiddenByFilter(x.splits);
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
  };

  const saveSubscription = (
    x: Omit<Subscription, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => {
    if (
      targetWorkspace &&
      workspaceKey(targetWorkspace) !== activeWorkspaceKey
    ) {
      const sourcePeople = data.people;
      const prevEditId = editId;
      saveToOtherWorkspace(
        targetWorkspace,
        (prev) => ({
          ...prev,
          subscriptions: [
            ...prev.subscriptions,
            {
              ...x,
              id: uid("s"),
              splits: remapSplitsByName(x.splits, sourcePeople, prev.people),
            },
          ],
        }),
        prevEditId
          ? () =>
              setData((d) => ({
                ...d,
                subscriptions: d.subscriptions.filter((v) => v.id !== prevEditId),
              }))
          : null,
        Boolean(prevEditId),
        keepOpen,
      );
      return;
    }

    setData((d) => ({
      ...d,
      subscriptions: editId
        ? d.subscriptions.map((v) =>
            v.id === editId ? { ...x, id: editId } : v,
          )
        : [...d.subscriptions, { ...x, id: uid("s") }],
    }));
    notifyIfHiddenByFilter(x.splits);
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
  };

  const saveGoal = (
    x: Omit<Goal, "id">,
    keepOpen?: boolean,
    targetWorkspace?: ActiveWorkspace,
  ) => {
    if (
      targetWorkspace &&
      workspaceKey(targetWorkspace) !== activeWorkspaceKey
    ) {
      const sourcePeople = data.people;
      const prevEditId = editId;
      saveToOtherWorkspace(
        targetWorkspace,
        (prev) => ({
          ...prev,
          goals: [
            ...prev.goals,
            {
              ...x,
              id: uid("g"),
              splits: remapSplitsByName(x.splits, sourcePeople, prev.people),
            },
          ],
        }),
        prevEditId
          ? () =>
              setData((d) => ({
                ...d,
                goals: d.goals.filter((v) => v.id !== prevEditId),
              }))
          : null,
        Boolean(prevEditId),
        keepOpen,
      );
      return;
    }

    setData((d) => ({
      ...d,
      goals: editId
        ? d.goals.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.goals, { ...x, id: uid("g") }],
    }));
    notifyIfHiddenByFilter(x.splits);
    if (!editId && (tab === "Budsjett" || tab === "Resultat")) {
      setBudgetOpenRequest((prev) => ({
        section: "saving",
        token: (prev?.token ?? 0) + 1,
      }));
    }
    if (keepOpen) {
      setEditId(null);
      setDuplicateDraft(null);
    } else {
      closeForm();
    }
  };

  const addPerson = (person: Person) =>
    setData((d) => {
      const { people } = addPersonWithAutoSelf(
        d.people,
        person,
        selfName,
        uid("p"),
      );
      return { ...d, people };
    });

  const updatePerson = (person: Person) =>
    setData((d) => ({
      ...d,
      people: d.people.map((p) => (p.id === person.id ? person : p)),
    }));

  const deletePerson = (personId: string) =>
    setData((d) => removePersonFromData(d, personId));

  const reorderPeopleList = (nextPeople: Person[]) =>
    setData((d) => ({
      ...d,
      people: nextPeople,
    }));

  const saveCustomCategory = useCallback(
    (kind: CustomCategoryKind, label: string) => {
      setData((d) => ({
        ...d,
        customCategories: addCustomCategory(
          d.customCategories,
          kind,
          label,
          d.budgetType,
        ),
      }));
    },
    [setData],
  );

  const changeLocale = (nextLocale: AppLocale) => {
    setFormattingPreferences(activeCurrency, nextLocale);
    setData((d) => ({ ...d, locale: nextLocale }));
  };

  const changeCurrency = (nextCurrency: CurrencyCode) => {
    setFormattingPreferences(nextCurrency, activeLocale);
    setData((d) => ({ ...d, currency: nextCurrency }));
  };

  const changeActiveBudgetType = (nextType: BudgetType) => {
    setData((d) => ({
      ...d,
      budgetType: nextType,
    }));
    setTab((prev) => normalizeTabForBudgetType(prev, nextType));
  };

  const completeOnboarding = useCallback(() => {
    setData((d) => ({
      ...d,
      onboardingComplete: true,
      dismissedInsights: [],
    }));
  }, [setData]);

  const effectiveTab: Tab = !data.onboardingComplete
    ? "Oversikt"
    : normalizeTabForBudgetType(tab, data.budgetType);

  const navigateTab = useCallback(
    (next: Tab) => {
      if (data.budgetType === "business") {
        if (next === "Forsikringer") {
          setAgreementsFilterRequest((prev) => ({
            filter: "insurance",
            token: (prev?.token ?? 0) + 1,
          }));
        } else if (next === "Abonnement") {
          setAgreementsFilterRequest((prev) => ({
            filter: "software",
            token: (prev?.token ?? 0) + 1,
          }));
        }
      }
      setTab(normalizeTabForBudgetType(next, data.budgetType));
    },
    [data.budgetType],
  );

  const togglePeriod = () => setAnnualView((v) => !v);

  return (
    <I18nProvider
      locale={activeLocale}
      currency={activeCurrency}
      budgetType={data.budgetType}
    >
      <SafeAreaView
        style={S.safe}
        edges={
          data.onboardingComplete
            ? ["top", "left", "right"]
            : ["top", "right", "bottom", "left"]
        }
      >
        <StatusBar style="dark" />
        <View style={S.page}>
          {!ready ? (
            <View style={S.flex} />
          ) : !data.onboardingComplete ? (
            <OnboardingFlow
              onComplete={completeOnboarding}
              onJoinWithCode={openJoinWithCodeFromOnboarding}
              onOpenImport={() => setImportOpen(true)}
            />
          ) : (
            <>
              <Header
                title={effectiveTab}
                annual={annualView}
                togglePeriod={togglePeriod}
                onboardingComplete={data.onboardingComplete}
                people={data.people}
                personFilter={activePersonFilter}
                onChangePersonFilter={setActivePersonFilter}
                onReorderPeople={reorderPeopleList}
                activeWorkspace={workspace}
                localBudgetName={data.budgetName}
                budgetType={data.budgetType}
                households={households}
                localBudgets={localBudgets}
                switchingWorkspace={switchingWorkspace}
                onSelectWorkspace={switchWorkspace}
                onManageFamily={() => {
                  setMenuOpenPeople(false);
                  setMenuInitialSection("family");
                  setAboutOpen(true);
                }}
                onOpenAbout={() => {
                  setMenuOpenPeople(false);
                  setMenuInitialSection("menu");
                  setAboutOpen(true);
                }}
                cloudSyncStatus={cloudSyncStatus}
                personalCloudEnabled={personalCloudEnabled}
                signedIn={!!session}
                onCloudPress={() => setCloudStatusOpen(true)}
              />
              <DragScrollProvider
                scrollRef={mainScrollRef}
                onLockChange={setScrollLocked}
              >
              <ScrollView
                ref={mainScrollRef}
                scrollEnabled={!scrollLocked}
                contentContainerStyle={[
                  S.scroll,
                  {
                    paddingHorizontal: layout.horizontalPadding,
                    paddingBottom:
                      Math.max(10, layout.insets.bottom) +
                      Math.min(64, layout.navHeight) +
                      28,
                  },
                  layout.contentMaxWidth
                    ? {
                        width: "100%",
                        maxWidth: layout.contentMaxWidth,
                        alignSelf: "center",
                      }
                    : null,
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode={
                  Platform.OS === "ios" ? "interactive" : "on-drag"
                }
                automaticallyAdjustKeyboardInsets
                alwaysBounceVertical
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={pullToRefresh}
                    tintColor={C.green}
                    colors={[C.green]}
                  />
                }
              >
                {effectiveTab === "Oversikt" && (
                  <OverviewScreen
                    annual={annualView}
                    monthKey={activeMonthKey}
                    onChangeMonth={setActiveMonthKey}
                    personFilter={activePersonFilter}
                    data={data}
                    setData={setData}
                    budget={budget}
                    openBudget={() => navigateTab("Budsjett")}
                    openBudgetSection={requestOpenBudgetSection}
                    openStatistics={() => setStatsOpen(true)}
                    openPeople={() => {
                      setMenuOpenPeople(true);
                      setMenuInitialSection("family");
                      setAboutOpen(true);
                    }}
                    openQuickAdd={() => setQuickAddOpen(true)}
                    openAgentCommand={() => setAgentCommandOpen(true)}
                    openAdd={openAdd}
                    onSetGoalMonthly={(id, monthly) => {
                      setData((d) => {
                        const targetGoal = d.goals.find((g) => g.id === id);
                        const goalLabel = targetGoal
                          ? translateCategory(targetGoal.name, activeLocale)
                          : tr("sparing", "savings");
                        const nextMonthly = Math.max(0, monthly);
                        snapshot(
                          tr(
                            `Satte fast sparing på ${goalLabel} til ${kr(nextMonthly)}/mnd`,
                            `Set monthly saving for ${goalLabel} to ${kr(nextMonthly)}/mo`,
                          ),
                          d,
                        );
                        return {
                          ...d,
                          goals: d.goals.map((g) =>
                            g.id === id
                              ? {
                                  ...g,
                                  monthly: nextMonthly,
                                  ...(nextMonthly > 0
                                    ? { holdingOnly: undefined }
                                    : null),
                                }
                              : g,
                          ),
                        };
                      });
                    }}
                    go={navigateTab}
                  />
                )}
            {(effectiveTab === "Budsjett" || effectiveTab === "Resultat") && (
              <BudgetScreen
                annual={annualView}
                monthKey={activeMonthKey}
                onChangeMonth={setActiveMonthKey}
                onToggleAnnual={() => setAnnualView(true)}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                data={data}
                budget={budget}
                organization={organizationProps}
                openSectionRequest={budgetOpenRequest}
                addIncome={() => openAdd("income")}
                addExpense={() => openAdd("expense")}
                addDebt={openAddDebt}
                addGoal={() => openAdd("goal")}
                go={navigateTab}
                deleteIncome={deleteIncome}
                deleteExpense={deleteBudget}
                editIncome={editIncome}
                editExpense={editExpense}
                duplicateIncome={duplicateIncome}
                duplicateExpense={duplicateExpense}
              />
            )}
            {effectiveTab === "Inntekter" && (
              <BusinessRevenueScreen
                annual={annualView}
                monthKey={activeMonthKey}
                onChangeMonth={setActiveMonthKey}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                data={data}
                budget={budget}
                organization={organizationProps}
                addIncome={() => openAdd("income")}
                editIncome={editIncome}
                deleteIncome={deleteIncome}
                duplicateIncome={duplicateIncome}
              />
            )}
            {effectiveTab === "Avtaler" && (
              <BusinessAgreementsScreen
                annual={annualView}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                subscriptions={data.subscriptions}
                insurance={data.insurance}
                people={data.people}
                filterRequest={agreementsFilterRequest}
                addSubscription={() => openAdd("subscription")}
                addInsurance={() => openAdd("insurance")}
                editSubscription={(id) => openEdit("subscription", id)}
                editInsurance={(id) => openEdit("insurance", id)}
                delSubscription={(id, title) =>
                  remove("subscription", id, title)
                }
                delInsurance={(id, title) => remove("insurance", id, title)}
              />
            )}
            {effectiveTab === "Forsikringer" && (
              <InsuranceScreen
                annual={annualView}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                items={data.insurance}
                people={data.people}
                organization={organizationProps}
                add={() => openAdd("insurance")}
                del={(id, title) => remove("insurance", id, title)}
                edit={(id) => openEdit("insurance", id)}
              />
            )}
            {(effectiveTab === "Sparing" || effectiveTab === "Likviditet") && (
              <SavingsScreen
                annual={annualView}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                goals={data.goals}
                people={data.people}
                monthlyOperatingExpense={
                  budget.recurringExpense > 0
                    ? budget.recurringExpense
                    : budget.expense
                }
                monthlySurplus={Math.max(0, Math.round(budget.left))}
                organization={organizationProps}
                add={() => openAdd("goal")}
                del={(id, title) => remove("goal", id, title)}
                edit={(id) => openEdit("goal", id)}
                update={(id, amount) => {
                  setData((d) => {
                    const targetGoal = d.goals.find((g) => g.id === id);
                    const goalLabel = targetGoal
                      ? translateCategory(targetGoal.name, activeLocale)
                      : d.budgetType === "business"
                        ? tr("kontoen", "the account")
                        : tr("sparing", "savings");
                    snapshot(
                      tr(
                        `${kr(amount)} lagt til på ${goalLabel}`,
                        `${kr(amount)} added to ${goalLabel}`,
                      ),
                      d,
                    );
                    const today = dateText(new Date());
                    return {
                      ...d,
                      goals: d.goals.map((g) => {
                        if (g.id !== id) return g;
                        const nextSaved = Math.max(0, g.saved + amount);
                        const updated = upsertBalanceSnapshot(
                          g.balanceHistory,
                          { date: today, amount: nextSaved },
                        );
                        return {
                          ...g,
                          saved: updated.latestSaved,
                          balanceHistory: updated.history,
                        };
                      }),
                    };
                  });
                }}
                onSetMonthly={(id, monthly) => {
                  const nextMonthly = Math.max(0, monthly);
                  setData((d) => {
                    const targetGoal = d.goals.find((g) => g.id === id);
                    const goalLabel = targetGoal
                      ? translateCategory(targetGoal.name, activeLocale)
                      : tr("sparing", "savings");
                    snapshot(
                      nextMonthly === 0
                        ? tr(
                            `Satte sparing på ${goalLabel} på pause`,
                            `Paused monthly saving for ${goalLabel}`,
                          )
                        : tr(
                            `Satte fast sparing på ${goalLabel} til ${kr(nextMonthly)}/mnd`,
                            `Set monthly saving for ${goalLabel} to ${kr(nextMonthly)}/mo`,
                          ),
                      d,
                    );
                    return {
                      ...d,
                      goals: d.goals.map((g) =>
                        g.id === id
                          ? {
                              ...g,
                              monthly: nextMonthly,
                              ...(nextMonthly > 0
                                ? { holdingOnly: undefined }
                                : null),
                            }
                          : g,
                      ),
                    };
                  });
                }}
                onRecordBalance={(id, amount, date) => {
                  setData((d) => {
                    const targetGoal = d.goals.find((g) => g.id === id);
                    const goalLabel = targetGoal
                      ? translateCategory(targetGoal.name, activeLocale)
                      : tr("sparing", "savings");
                    snapshot(
                      tr(
                        `Oppdaterte beholdning på ${goalLabel} (${date})`,
                        `Updated balance for ${goalLabel} (${date})`,
                      ),
                      d,
                    );
                    return {
                      ...d,
                      goals: d.goals.map((g) => {
                        if (g.id !== id) return g;
                        const updated = upsertBalanceSnapshot(
                          g.balanceHistory,
                          { date, amount },
                        );
                        return {
                          ...g,
                          saved: updated.latestSaved,
                          balanceHistory: updated.history,
                        };
                      }),
                    };
                  });
                }}
                onDeleteBalanceSnapshot={(goalId, snapshotId) => {
                  setData((d) => {
                    const targetGoal = d.goals.find((g) => g.id === goalId);
                    if (!targetGoal) return d;
                    const goalLabel = translateCategory(
                      targetGoal.name,
                      activeLocale,
                    );
                    snapshot(
                      tr(
                        `Fjernet historikkpunkt fra ${goalLabel}`,
                        `Removed balance entry from ${goalLabel}`,
                      ),
                      d,
                    );
                    return {
                      ...d,
                      goals: d.goals.map((g) => {
                        if (g.id !== goalId) return g;
                        const updated = removeBalanceSnapshot(
                          g.balanceHistory,
                          snapshotId,
                          g.saved,
                        );
                        return {
                          ...g,
                          saved: updated.latestSaved,
                          balanceHistory: updated.history,
                        };
                      }),
                    };
                  });
                }}
              />
            )}
            {effectiveTab === "Abonnement" && (
              <SubscriptionsScreen
                annual={annualView}
                personFilter={activePersonFilter}
                onResetPersonFilter={() => setActivePersonFilter("all")}
                items={data.subscriptions}
                people={data.people}
                organization={organizationProps}
                add={() => openAdd("subscription")}
                del={(id, title) => remove("subscription", id, title)}
                edit={(id) => openEdit("subscription", id)}
              />
            )}
          </ScrollView>
          </DragScrollProvider>

              <NavBar
                active={effectiveTab}
                budgetType={data.budgetType}
                go={navigateTab}
              />
            </>
          )}

          <CloudStatusModal
            visible={cloudStatusOpen}
            close={() => setCloudStatusOpen(false)}
            status={cloudSyncStatus}
            enabled={personalCloudEnabled}
            signedIn={!!session}
            activeWorkspace={workspace}
            lastSyncAt={lastCloudSyncAt}
            syncing={refreshing}
            onSync={pullToRefresh}
            openAccount={() => {
              setCloudStatusOpen(false);
              setMenuInitialSection("account");
              setAboutOpen(true);
            }}
            openFamily={() => {
              setCloudStatusOpen(false);
              setMenuOpenPeople(false);
              setMenuInitialSection("family");
              setAboutOpen(true);
            }}
          />

          <MoreMenuModal
            visible={aboutOpen}
            close={() => {
              setAboutOpen(false);
              setMenuInitialSection("menu");
              setMenuOpenPeople(false);
              setJoinCodeIntent(null);
              setPrefilledJoinCode(null);
            }}
            initialSection={menuInitialSection}
            initialOpenPeople={menuOpenPeople}
            selfName={selfName}
            joinCodeIntent={joinCodeIntent}
            prefilledJoinCode={prefilledJoinCode}
            onClearJoinCodeIntent={clearJoinCodeIntent}
            onOpenStatistics={() => setStatsOpen(true)}
            onOpenImport={() => setImportOpen(true)}
            onReset={resetAppData}
            onAccountDeleted={handleAccountDeleted}
            session={session}
            onSessionChange={setSession}
            authReady={authReady}
            localData={data}
            activeWorkspace={workspace}
            households={households}
            localBudgets={localBudgets}
            switchingWorkspace={switchingWorkspace}
            onRefreshHouseholds={refreshHouseholds}
            onSwitchWorkspace={switchWorkspace}
            onLoadBudgetData={loadBudgetPayload}
            onMutateBudgetData={(budgetId, mutator) =>
              mutateOtherWorkspace(
                session
                  ? { kind: "household", householdId: budgetId, name: "" }
                  : budgetId === LOCAL_DEFAULT_BUDGET_ID
                    ? { kind: "personal" }
                    : { kind: "local", localId: budgetId, name: "" },
                mutator,
              )
            }
            onRenameLocalBudget={renameLocalBudgetById}
            onDeleteLocalBudget={deleteLocalBudget}
            onChangeActiveBudgetType={changeActiveBudgetType}
            onCreateFamily={
              session ? createAndActivateHousehold : createLocalBudget
            }
            onJoinFamily={joinAndActivateHousehold}
            onRenameFamily={renameFamily}
            onLeaveFamily={leaveFamily}
            onDeleteFamily={deleteFamily}
            personalCloudEnabled={personalCloudEnabled}
            cloudSyncStatus={cloudSyncStatus}
            onEnablePersonalCloud={activatePersonalCloud}
            onRefreshPersonalCloud={refreshPersonalCloud}
            onAddPerson={addPerson}
            onUpdatePerson={updatePerson}
            onDeletePerson={deletePerson}
            onChangeLocale={changeLocale}
            onChangeCurrency={changeCurrency}
          />

          <ImportModal
            visible={importOpen}
            close={() => setImportOpen(false)}
            data={data}
            budgetName={
              workspace.kind === "household" || workspace.kind === "local"
                ? workspace.name
                : data.budgetName?.trim() || tr("Privat", "Personal")
            }
            onConfirmImport={handleConfirmImport}
          />

          <StatisticsModal
            visible={statsOpen}
            close={() => setStatsOpen(false)}
            data={data}
            monthKey={activeMonthKey}
            onChangeMonth={setActiveMonthKey}
            annual={annualView}
            togglePeriod={togglePeriod}
            initialPersonFilter={activePersonFilter}
            onOpenPeople={() => {
              setMenuOpenPeople(true);
              setMenuInitialSection("family");
              setAboutOpen(true);
            }}
            onReorderPeople={reorderPeopleList}
          />

          <QuickAddModal
            visible={quickAddOpen}
            close={() => setQuickAddOpen(false)}
            onSelectKind={openAdd}
            onQuickOneTime={openQuickOneTimeExpense}
            onOpenCommand={() => setAgentCommandOpen(true)}
            recentOneTime={recentOneTimeExpenses}
            onRepeatRecent={duplicateExpenseItem}
          />

          <AgentCommandModal
            visible={agentCommandOpen}
            close={() => setAgentCommandOpen(false)}
            data={data}
            activeMonthKey={activeMonthKey}
            personFilter={activePersonFilter}
            onApplyOperations={(operations: AgentOperation[], undoLabel: string) => {
              setData((current) => {
                const { data: nextData, appliedCount } = applyAgentOperations(
                  current,
                  operations,
                  activeMonthKey,
                );
                if (appliedCount > 0) {
                  snapshot(undoLabel, current);
                }
                return nextData;
              });
            }}
          />

          <ItemFormModal
            kind={form}
            formSessionId={formSessionId}
            initial={initialForm}
            editing={!!editId}
            initialFocusLoanSplit={formFocusLoanSplit}
            activeMonthKey={activeMonthKey}
            activePersonFilter={activePersonFilter}
            activeWorkspace={workspace}
            availableWorkspaces={availableWorkspaces}
            budgetType={data.budgetType}
            onboardingComplete={data.onboardingComplete}
            selfName={selfName}
            people={data.people}
            onAddPerson={addPerson}
            onOpenFamilySetup={() => {
              setMenuOpenPeople(true);
              setMenuInitialSection("family");
              setAboutOpen(true);
            }}
            onOpenStatistics={() => setStatsOpen(true)}
            customCategories={data.customCategories}
            onSaveCustomCategory={saveCustomCategory}
            close={closeForm}
            saveIncome={saveIncome}
            saveExpense={saveExpense}
            saveInsurance={saveInsurance}
            saveSubscription={saveSubscription}
            saveGoal={saveGoal}
          />

          {undo ? (
            <LiquidGlassView
              variant="darkBar"
              style={[
                S.undoBar,
                {
                  bottom:
                    Math.max(10, layout.insets.bottom) +
                    Math.min(64, layout.navHeight) +
                    14,
                },
                layout.navMaxWidth
                  ? {
                      left: undefined,
                      right: undefined,
                      width: Math.min(
                        layout.usableWidth - 32,
                        layout.navMaxWidth,
                      ),
                      alignSelf: "center",
                    }
                  : null,
              ]}
            >
              <Text style={S.undoText}>{undo.label}</Text>
              <Pressable
                onPress={() => {
                  if (undo.workspaceKey === activeWorkspaceKey) {
                    setDataForWorkspace(undo.workspaceKey, undo.data);
                  }
                  setUndo(null);
                }}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.undoButton,
                  pressed && S.pressedSoft,
                ]}
              >
                <Text style={S.undoButtonText}>{tr("Angre", "Undo")}</Text>
              </Pressable>
              <Pressable
                onPress={() => setUndo(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={tr("Lukk", "Close")}
                style={({ pressed }) => pressed && S.pressedSoft}
              >
                <Ionicons name="close" size={18} color={C.white} />
              </Pressable>
            </LiquidGlassView>
          ) : notice ? (
            <LiquidGlassView
              variant="darkBar"
              style={[
                S.undoBar,
                {
                  bottom:
                    Math.max(10, layout.insets.bottom) +
                    Math.min(64, layout.navHeight) +
                    14,
                },
                layout.navMaxWidth
                  ? {
                      left: undefined,
                      right: undefined,
                      width: Math.min(
                        layout.usableWidth - 32,
                        layout.navMaxWidth,
                      ),
                      alignSelf: "center",
                    }
                  : null,
              ]}
            >
              <Text style={S.undoText}>{notice.label}</Text>
              {notice.actionLabel && notice.onAction ? (
                <Pressable
                  onPress={notice.onAction}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.undoButton,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.undoButtonText}>{notice.actionLabel}</Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => setNotice(null)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={tr("Lukk", "Close")}
                style={({ pressed }) => pressed && S.pressedSoft}
              >
                <Ionicons name="close" size={18} color={C.white} />
              </Pressable>
            </LiquidGlassView>
          ) : null}
        </View>
      </SafeAreaView>
    </I18nProvider>
  );
}
