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
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { FactRow, Section, SortControl, Summary } from "../components/Common";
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
    ? `${kr(Math.round(monthlyTotal))}/mnd • ${countText(filteredItems.length, "aktivt abonnement", "aktive abonnement")}`
    : `${kr(Math.round(monthlyTotal * 12))}/år • ${countText(filteredItems.length, "aktivt abonnement", "aktive abonnement")}`;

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
        kicker="LØPENDE ABONNEMENT"
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
      />
      <Section title="Mine abonnement" action="Legg til" onPress={add} />
      <SortControl
        value={sort}
        setValue={setSort}
        showPersonSort={people.length > 0}
      />
      {[...filteredItems]
        .sort((a, b) =>
          sort === "person-asc"
            ? getPersonSortKey(a.item.splits, people).localeCompare(
                getPersonSortKey(b.item.splits, people),
                "nb",
              ) || b.item.monthly - a.item.monthly
            : sort === "category-asc"
              ? a.item.category.localeCompare(b.item.category, "nb")
              : sort === "category-desc"
                ? b.item.category.localeCompare(a.item.category, "nb")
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
          const sub = [x.category, shareHint || peopleTag || null, x.note || null]
            .filter(Boolean)
            .join(" • ");
          return (
            <GestureBudgetLine
              key={x.id}
              icon={subIcon(`${x.name} ${x.category}`)}
              name={x.name}
              sub={sub}
              value={x.monthly * (share / 100) * mult}
              period={annual ? "år" : "mnd"}
              onPress={() => setSelected(x)}
              onEdit={() => edit(x.id)}
              onDelete={() => del(x.id, x.name)}
            />
          );
        })}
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
                    <Text style={S.greenKicker}>ABONNEMENT</Text>
                    <Text style={S.modalTitle}>{selected.name}</Text>
                  </View>
                  <Pressable
                    onPress={() => setSelected(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Lukk"
                    style={S.closeCircle}
                  >
                    <Ionicons name="close" size={22} color={C.ink} />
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
                  <View>
                    <Text style={S.insEyebrow}>KATEGORI</Text>
                    <Text style={S.insProvider}>{selected.category}</Text>
                  </View>
                </View>
                <View style={S.insPricePanel}>
                  <View>
                    <Text style={[S.insEyebrow, { color: C.white }]}>PRIS</Text>
                    <Text style={S.insPrice}>
                      {kr(Math.round(selected.monthly))}
                      <Text style={S.insPriceUnit}>/mnd</Text>
                    </Text>
                  </View>
                  <View style={S.insAnnual}>
                    <Text style={S.insAnnualLabel}>Per år</Text>
                    <Text style={S.insAnnualValue}>
                      {kr(Math.round(selected.monthly * 12))}
                    </Text>
                  </View>
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>Betaling</Text>
                  <FactRow
                    label="Registrert beløp"
                    value={`${kr(selected.registeredAmount ?? selected.monthly)} • ${periodLabel(selected.registeredPeriod ?? "month").toLowerCase()}`}
                  />
                  <FactRow
                    label="Neste betaling / fornyelse"
                    value={selected.renewal || "Ikke registrert"}
                  />
                  {formatSplitsSummary(selected.splits, people) ? (
                    <FactRow
                      label="Tilknyttet"
                      value={formatSplitsSummary(selected.splits, people)}
                    />
                  ) : null}
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>Notat</Text>
                  <Text style={S.insNoteText}>
                    {selected.note || "Ikke registrert"}
                  </Text>
                </View>
                <View style={S.insBudgetTag}>
                  <Ionicons name="checkmark-circle" size={17} color={C.green} />
                  <Text style={S.insBudgetTagText}>Lagt til i budsjett</Text>
                </View>
                <View style={S.popupActions}>
                  <Pressable
                    onPress={() => {
                      const id = selected.id;
                      setSelected(null);
                      edit(id);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Rediger"
                    style={S.insEditAction}
                  >
                    <Ionicons name="pencil-outline" size={18} color={C.green} />
                    <Text style={S.insEditActionText}>Rediger</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      const current = selected;
                      setSelected(null);
                      del(current.id, current.name);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Slett"
                    style={S.insDeleteAction}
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
