import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  Person,
  PersonFilter,
  SortMode,
  Subscription,
} from "../domain/types";
import { countText, kr, periodLabel } from "../domain/formatters";
import { subIcon } from "../domain/catalogs";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getPersonSortKey,
  getShareForFilter,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import {
  EmptyState,
  FactRow,
  Section,
  SortControl,
  Summary,
} from "../components/Common";
import { PersonFilterBar } from "../components/PersonFilterBar";
import { GestureBudgetLine } from "../components/GestureBudgetLine";

export function SubscriptionsScreen({
  annual,
  togglePeriod,
  items,
  people,
  add,
  del,
  edit,
}: {
  annual: boolean;
  togglePeriod: () => void;
  items: Subscription[];
  people: Person[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const { tr, trCat, locale } = useI18n();
  const [selected, setSelected] = useState<Subscription | null>(null);
  const [sort, setSort] = useState<SortMode>("cost-desc");
  const [personFilter, setPersonFilter] = useState<PersonFilter>("all");

  useEffect(() => {
    if (
      personFilter !== "all" &&
      personFilter !== "shared" &&
      !people.some((p) => p.id === personFilter)
    ) {
      setPersonFilter("all");
    }
  }, [people, personFilter]);

  useEffect(() => {
    if (people.length === 0 && sort === "person-asc") {
      setSort("cost-desc");
    }
  }, [people.length, sort]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredItems = useMemo(
    () =>
      items
        .map((item) => ({
          item,
          share: getShareForFilter(item.splits, personFilter, validPersonIds),
        }))
        .filter((x) => x.share > 0),
    [items, personFilter, validPersonIds],
  );

  const monthlyTotal = filteredItems.reduce(
    (a, b) => a + b.item.monthly * (b.share / 100),
    0,
  );
  const secondarySummary = annual
    ? `${kr(Math.round(monthlyTotal))}/${tr("mnd", "mo")} • ${countText(filteredItems.length, tr("aktivt abonnement", "active subscription"), tr("aktive abonnement", "active subscriptions"))}`
    : `${kr(Math.round(monthlyTotal * 12))}/${tr("år", "yr")} • ${countText(filteredItems.length, tr("aktivt abonnement", "active subscription"), tr("aktive abonnement", "active subscriptions"))}`;

  return (
    <>
      <PersonFilterBar
        people={people}
        value={personFilter}
        onChange={setPersonFilter}
      />
      <Summary
        annual={annual}
        togglePeriod={togglePeriod}
        kicker={tr("LØPENDE ABONNEMENT", "ACTIVE SUBSCRIPTIONS")}
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
      />
      <Section
        title={tr("Mine abonnement", "My subscriptions")}
        action={tr("Legg til", "Add")}
        onPress={add}
      />
      {filteredItems.length > 0 ? (
        <SortControl
          value={sort}
          setValue={setSort}
          showPersonSort={people.length > 0}
        />
      ) : null}

      {filteredItems.length === 0 ? (
        <EmptyState
          icon="repeat-outline"
          title={
            items.length === 0
              ? tr("Ingen abonnement ennå", "No subscriptions yet")
              : tr(
                  "Ingen treff på valgt person",
                  "No subscriptions for this person",
                )
          }
          subtitle={
            items.length === 0
              ? tr(
                  "Legg inn strømmetjenester, mobil, trening og medlemskap — Overs varsler automatisk om mulige duplikater.",
                  "Add streaming, mobile, gym, and memberships — Overs automatically flags potential duplicates.",
                )
              : tr(
                  "Velg «Alle» over eller knytt et abonnement til denne personen.",
                  "Select “All” above or assign a subscription to this person.",
                )
          }
          actionLabel={
            items.length === 0
              ? tr("Legg til abonnement", "Add subscription")
              : undefined
          }
          onAction={items.length === 0 ? add : undefined}
        />
      ) : (
        [...filteredItems]
          .sort((a, b) =>
            sort === "person-asc"
              ? getPersonSortKey(a.item.splits, people).localeCompare(
                  getPersonSortKey(b.item.splits, people),
                  "nb",
                ) || b.item.monthly - a.item.monthly
              : sort === "category-asc"
                ? trCat(a.item.category).localeCompare(
                    trCat(b.item.category),
                    locale === "en" ? "en" : "nb",
                  )
                : sort === "category-desc"
                  ? trCat(b.item.category).localeCompare(
                      trCat(a.item.category),
                      locale === "en" ? "en" : "nb",
                    )
                  : sort === "cost-asc"
                    ? a.item.monthly * a.share - b.item.monthly * b.share
                    : b.item.monthly * b.share - a.item.monthly * a.share,
          )
          .map(({ item: x, share }) => {
            const peopleTag = formatSplitsSummary(x.splits, people);
            const mult = annual ? 12 : 1;
            const shareHint = formatFilteredShareHint(
              share,
              kr(Math.round(x.monthly * mult)),
            );
            const sub = [
              trCat(x.category),
              shareHint || peopleTag || null,
              x.note || null,
            ]
              .filter(Boolean)
              .join(" • ");
            return (
              <GestureBudgetLine
                key={x.id}
                icon={subIcon(`${x.name} ${x.category}`)}
                name={x.name}
                sub={sub}
                value={x.monthly * (share / 100) * mult}
                period={annual ? tr("år", "yr") : tr("mnd", "mo")}
                onPress={() => setSelected(x)}
                onEdit={() => edit(x.id)}
                onDelete={() => del(x.id, x.name)}
              />
            );
          })
      )}

      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelected(null)}
      >
        <View style={S.insuranceModalRoot}>
          <Pressable
            style={S.insuranceModalBackdrop}
            onPress={() => setSelected(null)}
          />
          {selected ? (
            <View style={S.insuranceModalCard}>
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={S.insuranceModalContent}
              >
                <View style={S.modalHead}>
                  <View style={S.flex}>
                    <Text style={S.greenKicker}>
                      {tr("ABONNEMENT", "SUBSCRIPTION")}
                    </Text>
                    <Text style={S.modalTitle}>{selected.name}</Text>
                  </View>
                  <Pressable
                    onPress={() => setSelected(null)}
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
                <View style={S.insProviderRow}>
                  <View style={S.insProviderIcon}>
                    <Ionicons
                      name={subIcon(`${selected.name} ${selected.category}`)}
                      size={22}
                      color={C.green}
                    />
                  </View>
                  <View style={S.flex}>
                    <Text style={S.insEyebrow}>
                      {tr("KATEGORI", "CATEGORY")}
                    </Text>
                    <Text style={S.insProvider}>
                      {trCat(selected.category)}
                    </Text>
                  </View>
                </View>
                <View style={S.insPricePanel}>
                  <View>
                    <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                      {tr("PRIS", "PRICE")}
                    </Text>
                    <Text style={S.insPrice}>
                      {kr(Math.round(selected.monthly))}
                      <Text style={S.insPriceUnit}>/{tr("mnd", "mo")}</Text>
                    </Text>
                  </View>
                  <View style={S.insAnnual}>
                    <Text style={S.insAnnualLabel}>
                      {tr("Per år", "Per year")}
                    </Text>
                    <Text style={S.insAnnualValue}>
                      {kr(Math.round(selected.monthly * 12))}
                    </Text>
                  </View>
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Betaling", "Billing")}
                  </Text>
                  <FactRow
                    label={tr("Registrert beløp", "Recorded amount")}
                    value={`${kr(selected.registeredAmount ?? selected.monthly)} • ${periodLabel(selected.registeredPeriod ?? "month", locale).toLowerCase()}`}
                  />
                  <FactRow
                    label={tr(
                      "Neste betaling / fornyelse",
                      "Next billing / renewal",
                    )}
                    value={
                      selected.renewal || tr("Ikke registrert", "Not recorded")
                    }
                  />
                  {formatSplitsSummary(selected.splits, people) ? (
                    <FactRow
                      label={tr("Tilknyttet", "Assigned to")}
                      value={formatSplitsSummary(selected.splits, people)}
                    />
                  ) : null}
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>{tr("Notat", "Note")}</Text>
                  <Text style={S.insNoteText}>
                    {selected.note || tr("Ikke registrert", "Not recorded")}
                  </Text>
                </View>
                <View style={S.insBudgetTag}>
                  <Ionicons name="checkmark-circle" size={17} color={C.green} />
                  <Text style={S.insBudgetTagText}>
                    {tr("Lagt til i budsjettet", "Included in your budget")}
                  </Text>
                </View>
                <View style={S.popupActions}>
                  <Pressable
                    onPress={() => {
                      const id = selected.id;
                      setSelected(null);
                      edit(id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Rediger", "Edit")}
                    style={({ pressed }) => [
                      S.insEditAction,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons name="pencil-outline" size={18} color={C.green} />
                    <Text style={S.insEditActionText}>
                      {tr("Rediger", "Edit")}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const current = selected;
                      setSelected(null);
                      del(current.id, current.name);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Slett", "Delete")}
                    style={({ pressed }) => [
                      S.insDeleteAction,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons name="trash-outline" size={20} color={C.red} />
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
