import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Insurance, Person, PersonFilter, SortMode } from "../domain/types";
import { countText, kr, periodLabel } from "../domain/formatters";
import { insIcon } from "../domain/catalogs";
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

export function InsuranceScreen({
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
  items: Insurance[];
  people: Person[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const { tr, trCat, locale, currency } = useI18n();
  const [selected, setSelected] = useState<Insurance | null>(null);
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
        kicker={tr("SAMLET FORSIKRING", "TOTAL INSURANCE")}
        monthlyAmount={monthlyTotal}
        detail={countText(
          filteredItems.length,
          tr("registrert avtale", "recorded policy"),
          tr("registrerte avtaler", "recorded policies"),
        )}
      />
      <Section
        title={tr("Mine forsikringer", "My insurance")}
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
          icon="shield-checkmark-outline"
          title={
            items.length === 0
              ? tr("Ingen forsikringer ennå", "No insurance policies yet")
              : tr("Ingen treff på valgt person", "No policies for this person")
          }
          subtitle={
            items.length === 0
              ? tr(
                  "Samle bil-, innbo-, reise- og personforsikringer her for full oversikt over årskostnaden.",
                  "Gather your car, home, travel, and personal policies here to track annual costs.",
                )
              : tr(
                  "Velg «Alle» over eller knytt en forsikring til denne personen.",
                  "Select “All” above or assign a policy to this person.",
                )
          }
          actionLabel={
            items.length === 0
              ? tr("Legg til forsikring", "Add insurance")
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
                ? trCat(a.item.type).localeCompare(
                    trCat(b.item.type),
                    locale === "en" ? "en" : "nb",
                  )
                : sort === "category-desc"
                  ? trCat(b.item.type).localeCompare(
                      trCat(a.item.type),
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
              x.provider,
              shareHint || peopleTag || null,
              x.note || null,
            ]
              .filter(Boolean)
              .join(" • ");
            return (
              <GestureBudgetLine
                key={x.id}
                icon={insIcon(x.type)}
                name={trCat(x.type)}
                sub={sub}
                value={x.monthly * (share / 100) * mult}
                period={annual ? tr("år", "yr") : tr("mnd", "mo")}
                onPress={() => setSelected(x)}
                onEdit={() => edit(x.id)}
                onDelete={() => del(x.id, x.type)}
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
                      {tr("FORSIKRING", "INSURANCE")}
                    </Text>
                    <Text style={S.modalTitle}>{trCat(selected.type)}</Text>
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
                      name={insIcon(selected.type)}
                      size={22}
                      color={C.green}
                    />
                  </View>
                  <View style={S.flex}>
                    <Text style={S.insEyebrow}>
                      {tr("SELSKAP", "PROVIDER")}
                    </Text>
                    <Text style={S.insProvider}>{selected.provider}</Text>
                  </View>
                </View>
                <View style={S.insPricePanel}>
                  <View>
                    <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                      {tr("PRIS", "PRICE")}
                    </Text>
                    <Text style={S.insPrice}>
                      {kr(Math.round(selected.monthly))}
                      <Text style={S.insPriceUnit}>
                        /{tr("mnd", "mo")}
                      </Text>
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
                    {tr("Premie", "Premium")}
                  </Text>
                  <FactRow
                    label={tr("Registrert beløp", "Recorded amount")}
                    value={`${kr(selected.registeredAmount ?? selected.monthly)} • ${periodLabel(selected.registeredPeriod ?? "month", locale).toLowerCase()}`}
                  />
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Avtalen", "Policy")}
                  </Text>
                  <FactRow
                    label={tr("Dekning", "Coverage")}
                    value={
                      selected.coverage ||
                      selected.coverageType ||
                      tr("Ikke registrert", "Not recorded")
                    }
                  />
                  <FactRow
                    label={tr("Fornyelse", "Renewal")}
                    value={
                      selected.expiryDate ||
                      selected.renewal ||
                      tr("Ikke registrert", "Not recorded")
                    }
                  />
                  <FactRow
                    label={tr("Egenandel", "Deductible")}
                    value={
                      selected.deductible ||
                      tr("Ikke registrert", "Not recorded")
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
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Flere detaljer", "More details")}
                  </Text>
                  <FactRow
                    label={tr("Bonus", "No-claims bonus")}
                    value={
                      selected.bonus || tr("Ikke registrert", "Not recorded")
                    }
                  />
                  <FactRow
                    label={tr("Forsikringssum", "Insured value")}
                    value={
                      selected.insuredValue
                        ? `${selected.insuredValue} ${selected.insuredValueUnit === "G" && currency === "NOK" ? "G" : currency === "NOK" ? "kr" : currency}`
                        : tr("Ikke registrert", "Not recorded")
                    }
                  />
                  <FactRow
                    label={tr("Startdato", "Start date")}
                    value={
                      selected.startDate ||
                      tr("Ikke registrert", "Not recorded")
                    }
                  />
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
                      del(current.id, current.type);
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
