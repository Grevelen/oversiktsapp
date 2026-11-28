import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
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
  AppData,
  BudgetItem,
  BudgetRow,
  CustomCategoryKind,
  FormKind,
  Goal,
  Insurance,
  Person,
  Subscription,
  Tab,
} from "../src/domain/types";
import { calculateBudget } from "../src/domain/budgetEngine";
import { getVisibleInsights } from "../src/domain/insightsEngine";
import { removePersonFromData } from "../src/domain/peopleEngine";
import { addCustomCategory } from "../src/domain/categoryMatcher";
import { uid, toMonthKey, dateText } from "../src/domain/formatters";
import { getSession, onAuthStateChange } from "../src/services/authService";
import { useAppStorage } from "../src/hooks/useAppStorage";
import { useCloudSync } from "../src/hooks/useCloudSync";
import { C } from "../src/theme/colors";
import { S } from "../src/theme/styles";

import { Header } from "../src/components/Header";
import { NavBar } from "../src/components/NavBar";
import { CloudStatusModal } from "../src/components/CloudStatusModal";
import { MoreMenuModal } from "../src/components/MoreMenuModal";
import { StatisticsModal } from "../src/components/StatisticsModal";
import {
  ItemFormModal,
  type FormInitialValue,
} from "../src/components/forms/ItemFormModal";

import { OverviewScreen } from "../src/screens/OverviewScreen";
import { BudgetScreen } from "../src/screens/BudgetScreen";
import { InsuranceScreen } from "../src/screens/InsuranceScreen";
import { SubscriptionsScreen } from "../src/screens/SubscriptionsScreen";
import { SavingsScreen } from "../src/screens/SavingsScreen";

export default function App() {
  const [tab, setTab] = useState<Tab>("Oversikt");
  const [activeMonthKey, setActiveMonthKey] = useState<string>(() =>
    toMonthKey(),
  );
  const [form, setForm] = useState<FormKind>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [duplicateDraft, setDuplicateDraft] = useState<BudgetItem | null>(null);
  const [undo, setUndo] = useState<{ data: AppData; label: string } | null>(
    null,
  );
  const [aboutOpen, setAboutOpen] = useState(false);
  const [menuInitialSection, setMenuInitialSection] = useState<
    "menu" | "account" | "people"
  >("menu");
  const [statsOpen, setStatsOpen] = useState(false);
  const [annualView, setAnnualView] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudStatusOpen, setCloudStatusOpen] = useState(false);

  const { data, setData, ready, clearLocalStorage } = useAppStorage();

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

  const handleCloudConflict = useCallback((overwrittenLocal: AppData) => {
    setUndo({
      data: JSON.parse(JSON.stringify(overwrittenLocal)),
      label: "Oppdatert fra skyen (lokal endring erstattet)",
    });
  }, []);

  const {
    personalCloudEnabled,
    cloudSyncStatus,
    lastCloudSyncAt,
    refreshing,
    refreshPersonalCloud,
    activatePersonalCloud,
    pullToRefresh,
    disconnectCloudState,
  } = useCloudSync({
    ready,
    session,
    data,
    setData,
    onConflictOverwrite: handleCloudConflict,
  });

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), 5000);
    return () => clearTimeout(timer);
  }, [undo]);

  const budget = useMemo(
    () => calculateBudget(data, activeMonthKey),
    [data, activeMonthKey],
  );
  const insights = useMemo(
    () => getVisibleInsights(data, budget),
    [data, budget],
  );

  const dismissInsight = (id: string) =>
    setData((d) => ({
      ...d,
      dismissedInsights: [...(d.dismissedInsights || []), id],
    }));

  const resetInsights = () =>
    setData((d) => ({ ...d, dismissedInsights: [] }));

  const resetUiState = useCallback(() => {
    setTab("Oversikt");
    setForm(null);
    setEditId(null);
    setUndo(null);
  }, []);

  const handleAccountDeleted = useCallback(async () => {
    disconnectCloudState();
    await clearLocalStorage();
    resetUiState();
  }, [disconnectCloudState, clearLocalStorage, resetUiState]);

  const resetAppData = () =>
    Alert.alert(
      "Nullstill appdata?",
      personalCloudEnabled
        ? "Dette sletter alle registrerte data i Overs (både lokalt og i Min sky) og starter førstegangsoppsettet på nytt."
        : "Dette sletter alle registrerte data i Overs på denne enheten og starter førstegangsoppsettet på nytt.",
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Nullstill",
          style: "destructive",
          onPress: async () => {
            await clearLocalStorage();
            resetUiState();
          },
        },
      ],
    );

  const openAdd = (kind: Exclude<FormKind, null>) => {
    setEditId(null);
    setDuplicateDraft(null);
    setForm(kind);
  };

  const openEdit = (kind: Exclude<FormKind, null>, id: string) => {
    setDuplicateDraft(null);
    setEditId(id);
    setForm(kind);
  };

  const closeForm = () => {
    setForm(null);
    setEditId(null);
    setDuplicateDraft(null);
  };

  const duplicateIncome = (id: string) => {
    const item = data.incomes.find((x) => x.id === id);
    if (!item) return;
    setEditId(null);
    setDuplicateDraft({
      ...item,
      date: dateText(new Date()),
      monthKey: toMonthKey(),
    });
    setForm("income");
  };

  const duplicateExpense = (row: BudgetRow) => {
    const item = data.expenses.find((x) => x.id === row.id);
    if (!item) return;
    setEditId(null);
    setDuplicateDraft({
      ...item,
      date: dateText(new Date()),
      monthKey: toMonthKey(),
    });
    setForm("expense");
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

  const snapshot = (label: string) =>
    setUndo({ data: JSON.parse(JSON.stringify(data)), label });

  const remove = (
    kind: "insurance" | "subscription" | "goal",
    id: string,
    title: string,
  ) =>
    Alert.alert("Fjern post?", title, [
      { text: "Avbryt", style: "cancel" },
      {
        text: "Fjern",
        style: "destructive",
        onPress: () => {
          snapshot(`${title} ble slettet`);
          setData((d) =>
            kind === "insurance"
              ? { ...d, insurance: d.insurance.filter((x) => x.id !== id) }
              : kind === "subscription"
                ? {
                    ...d,
                    subscriptions: d.subscriptions.filter((x) => x.id !== id),
                  }
                : { ...d, goals: d.goals.filter((x) => x.id !== id) },
          );
        },
      },
    ]);

  const deleteIncome = (id: string) => {
    const item = data.incomes.find((x) => x.id === id);
    if (!item) return;
    Alert.alert("Fjern post?", item.category, [
      { text: "Avbryt", style: "cancel" },
      {
        text: "Fjern",
        style: "destructive",
        onPress: () => {
          snapshot(`${item.category} ble slettet`);
          setData((d) => ({
            ...d,
            incomes: d.incomes.filter((x) => x.id !== id),
          }));
        },
      },
    ]);
  };

  const deleteBudget = (row: BudgetRow) => {
    if (row.source === "insurance") {
      return remove("insurance", row.sourceId!, row.name);
    }
    if (row.source === "subscription") {
      return remove("subscription", row.sourceId!, row.name);
    }
    if (row.source === "saving") {
      return remove("goal", row.sourceId!, row.name);
    }
    Alert.alert("Fjern post?", row.name, [
      { text: "Avbryt", style: "cancel" },
      {
        text: "Fjern",
        style: "destructive",
        onPress: () => {
          snapshot(`${row.name} ble slettet`);
          setData((d) => ({
            ...d,
            expenses: d.expenses.filter((x) => x.id !== row.id),
          }));
        },
      },
    ]);
  };

  const editIncome = (id: string) => openEdit("income", id);

  const editExpense = (row: BudgetRow) => {
    if (row.source === "insurance") return openEdit("insurance", row.sourceId!);
    if (row.source === "subscription") {
      return openEdit("subscription", row.sourceId!);
    }
    if (row.source === "saving") return openEdit("goal", row.sourceId!);
    openEdit("expense", row.id);
  };

  const saveIncome = (x: Omit<BudgetItem, "id">) => {
    setData((d) => ({
      ...d,
      incomes: editId
        ? d.incomes.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.incomes, { ...x, id: uid("in") }],
    }));
    closeForm();
  };

  const saveExpense = (x: Omit<BudgetItem, "id">) => {
    setData((d) => {
      if (!editId && x.registeredPeriod !== "once" && x.category === "Forsikringer") {
        return {
          ...d,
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
      if (!editId && x.registeredPeriod !== "once" && x.category === "Abonnement") {
        return {
          ...d,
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
    closeForm();
  };

  const saveInsurance = (x: Omit<Insurance, "id">) => {
    setData((d) => ({
      ...d,
      insurance: editId
        ? d.insurance.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.insurance, { ...x, id: uid("i") }],
    }));
    closeForm();
  };

  const saveSubscription = (x: Omit<Subscription, "id">) => {
    setData((d) => ({
      ...d,
      subscriptions: editId
        ? d.subscriptions.map((v) =>
            v.id === editId ? { ...x, id: editId } : v,
          )
        : [...d.subscriptions, { ...x, id: uid("s") }],
    }));
    closeForm();
  };

  const saveGoal = (x: Omit<Goal, "id">) => {
    setData((d) => ({
      ...d,
      goals: editId
        ? d.goals.map((v) => (v.id === editId ? { ...x, id: editId } : v))
        : [...d.goals, { ...x, id: uid("g") }],
    }));
    closeForm();
  };

  const addPerson = (person: Person) =>
    setData((d) => ({ ...d, people: [...d.people, person] }));

  const updatePerson = (person: Person) =>
    setData((d) => ({
      ...d,
      people: d.people.map((p) => (p.id === person.id ? person : p)),
    }));

  const deletePerson = (personId: string) =>
    setData((d) => removePersonFromData(d, personId));

  const saveCustomCategory = useCallback(
    (kind: CustomCategoryKind, label: string) => {
      setData((d) => ({
        ...d,
        customCategories: addCustomCategory(d.customCategories, kind, label),
      }));
    },
    [setData],
  );

  const togglePeriod = () => setAnnualView((v) => !v);

  return (
    <SafeAreaView style={S.safe}>
      <StatusBar style="dark" />
      <View style={S.page}>
        <Header
          title={tab}
          onReset={resetAppData}
          onOpenAbout={() => {
            setMenuInitialSection("menu");
            setAboutOpen(true);
          }}
          cloudSyncStatus={cloudSyncStatus}
          personalCloudEnabled={personalCloudEnabled}
          onCloudPress={() => setCloudStatusOpen(true)}
        />
        <ScrollView
          contentContainerStyle={S.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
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
          {tab === "Oversikt" && (
            <OverviewScreen
              annual={annualView}
              togglePeriod={togglePeriod}
              monthKey={activeMonthKey}
              onChangeMonth={setActiveMonthKey}
              data={data}
              setData={setData}
              budget={budget}
              insights={insights}
              dismissedCount={(data.dismissedInsights || []).length}
              onDismiss={dismissInsight}
              onReset={resetInsights}
              openBudget={() => setTab("Budsjett")}
              openStatistics={() => setStatsOpen(true)}
              go={setTab}
            />
          )}
          {tab === "Budsjett" && (
            <BudgetScreen
              annual={annualView}
              togglePeriod={togglePeriod}
              monthKey={activeMonthKey}
              onChangeMonth={setActiveMonthKey}
              data={data}
              budget={budget}
              addIncome={() => openAdd("income")}
              addExpense={() => openAdd("expense")}
              go={setTab}
              deleteIncome={deleteIncome}
              deleteExpense={deleteBudget}
              editIncome={editIncome}
              editExpense={editExpense}
              duplicateIncome={duplicateIncome}
              duplicateExpense={duplicateExpense}
            />
          )}
          {tab === "Forsikringer" && (
            <InsuranceScreen
              annual={annualView}
              togglePeriod={togglePeriod}
              items={data.insurance}
              people={data.people}
              add={() => openAdd("insurance")}
              del={(id, title) => remove("insurance", id, title)}
              edit={(id) => openEdit("insurance", id)}
            />
          )}
          {tab === "Sparing" && (
            <SavingsScreen
              annual={annualView}
              togglePeriod={togglePeriod}
              goals={data.goals}
              people={data.people}
              add={() => openAdd("goal")}
              del={(id, title) => remove("goal", id, title)}
              edit={(id) => openEdit("goal", id)}
              update={(id, amount) =>
                setData((d) => ({
                  ...d,
                  goals: d.goals.map((g) =>
                    g.id === id
                      ? { ...g, saved: Math.max(0, g.saved + amount) }
                      : g,
                  ),
                }))
              }
            />
          )}
          {tab === "Abonnement" && (
            <SubscriptionsScreen
              annual={annualView}
              togglePeriod={togglePeriod}
              items={data.subscriptions}
              people={data.people}
              add={() => openAdd("subscription")}
              del={(id, title) => remove("subscription", id, title)}
              edit={(id) => openEdit("subscription", id)}
            />
          )}
        </ScrollView>

        <NavBar active={tab} go={setTab} />

        <CloudStatusModal
          visible={cloudStatusOpen}
          close={() => setCloudStatusOpen(false)}
          status={cloudSyncStatus}
          enabled={personalCloudEnabled}
          lastSyncAt={lastCloudSyncAt}
          syncing={refreshing}
          onSync={pullToRefresh}
          openAccount={() => {
            setCloudStatusOpen(false);
            setMenuInitialSection("account");
            setAboutOpen(true);
          }}
        />

        <MoreMenuModal
          visible={aboutOpen}
          close={() => {
            setAboutOpen(false);
            setMenuInitialSection("menu");
          }}
          initialSection={menuInitialSection}
          onOpenStatistics={() => setStatsOpen(true)}
          onReset={resetAppData}
          onAccountDeleted={handleAccountDeleted}
          session={session}
          onSessionChange={setSession}
          authReady={authReady}
          localData={data}
          personalCloudEnabled={personalCloudEnabled}
          cloudSyncStatus={cloudSyncStatus}
          onEnablePersonalCloud={activatePersonalCloud}
          onRefreshPersonalCloud={refreshPersonalCloud}
          onAddPerson={addPerson}
          onUpdatePerson={updatePerson}
          onDeletePerson={deletePerson}
        />

        <StatisticsModal
          visible={statsOpen}
          close={() => setStatsOpen(false)}
          data={data}
          monthKey={activeMonthKey}
          onChangeMonth={setActiveMonthKey}
          annual={annualView}
          togglePeriod={togglePeriod}
          onOpenPeople={() => {
            setMenuInitialSection("people");
            setAboutOpen(true);
          }}
        />

        <ItemFormModal
          kind={form}
          initial={initialForm}
          editing={!!editId}
          activeMonthKey={activeMonthKey}
          people={data.people}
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
          <View style={S.undoBar}>
            <Text style={S.undoText}>{undo.label}</Text>
            <Pressable
              onPress={() => {
                setData(undo.data);
                setUndo(null);
              }}
              style={S.undoButton}
            >
              <Text style={S.undoButtonText}>Angre</Text>
            </Pressable>
            <Pressable onPress={() => setUndo(null)}>
              <Ionicons name="close" size={18} color={C.white} />
            </Pressable>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}
