import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Insurance, Person, PersonFilter, SortMode } from "../domain/types";
import {
  countText,
  fmtPct,
  getCurrencyMeta,
  kr,
  periodLabel,
} from "../domain/formatters";
import { insIcon } from "../domain/catalogs";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getPersonSortKey,
  isSharedItem,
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
import { GestureBudgetLine } from "../components/GestureBudgetLine";

export function InsuranceScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  items,
  people,
  add,
  del,
  edit,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  items: Insurance[];
  people: Person[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const { tr, trCat, locale, currency } = useI18n();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sort, setSort] = useState<SortMode>("cost-desc");

  const selected = useMemo(
    () => (selectedId ? items.find((x) => x.id === selectedId) || null : null),
    [items, selectedId],
  );

  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);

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
          share: getBudgetShareForPerson(
            item.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [items, personFilter, validPersonIds],
  );

  const monthlyTotal = filteredItems.reduce(
    (a, b) => a + b.item.monthly * (b.share / 100),
    0,
  );
  const secondarySummary = annual
    ? `${kr(Math.round(monthlyTotal))}/${tr("mnd", "mo")} • ${countText(filteredItems.length, tr("registrert avtale", "recorded policy"), tr("registrerte avtaler", "recorded policies"))}`
    : `${kr(Math.round(monthlyTotal * 12))}/${tr("år", "yr")} • ${countText(filteredItems.length, tr("registrert avtale", "recorded policy"), tr("registrerte avtaler", "recorded policies"))}`;

  const selectedShare = selected
    ? getBudgetShareForPerson(selected.splits, personFilter, validPersonIds)
    : 100;
  const currencySymbol = getCurrencyMeta(currency).symbol;

  return (
    <>
      <Summary
        annual={annual}
        kicker={tr("SAMLET FORSIKRING", "TOTAL INSURANCE")}
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
      />
      <Section
        title={tr("Mine forsikringer", "My insurance")}
        action={tr("Legg til", "Add")}
        onPress={add}
      />
      {filteredItems.length > 1 ? (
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
              : personFilter === "shared"
                ? tr("Ingen felles forsikringer", "No shared insurance policies")
                : tr(
                    "Ingen forsikringer for valgt person",
                    "No policies for this person",
                  )
          }
          subtitle={
            items.length === 0
              ? tr(
                  "Samle bil-, innbo-, reise- og personforsikringer for oversikt over årskostnaden.",
                  "Gather your car, home, travel, and personal policies to track annual costs.",
                )
              : personFilter === "shared"
                ? tr(
                    "Velg «Felles» i toppteksten eller merk en forsikring som Felles.",
                    "Select “All” in the header or mark a policy as Shared.",
                  )
                : tr(
                    "Velg «Felles» i toppteksten eller knytt en forsikring til denne personen.",
                    "Select “All” in the header or assign a policy to this person.",
                  )
          }
          actionLabel={
            items.length === 0
              ? tr("Legg til forsikring", "Add insurance")
              : tr("Vis felles", "Show all")
          }
          actionIcon={items.length === 0 ? "add" : "people-outline"}
          onAction={items.length === 0 ? add : onResetPersonFilter}
        />
      ) : (
        [...filteredItems]
          .sort((a, b) =>
            sort === "person-asc"
              ? getPersonSortKey(a.item.splits, people).localeCompare(
                  getPersonSortKey(b.item.splits, people),
                  locale === "en" ? "en" : "nb",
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
            const peopleTag =
              formatSplitsSummary(x.splits, people) ||
              (people.length > 0 && isSharedItem(x.splits, validPersonIds)
                ? tr("Felles", "Shared")
                : "");
            const mult = annual ? 12 : 1;
            const shareHint = formatFilteredShareHint(
              share,
              kr(Math.round(x.monthly * mult)),
            );
            const sub = [
              x.provider === "Ikke registrert"
                ? tr("Ikke registrert", "Not recorded")
                : x.provider,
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
                onPress={() => setSelectedId(x.id)}
                onEdit={() => edit(x.id)}
                onDelete={() => del(x.id, trCat(x.type))}
              />
            );
          })
      )}

      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelectedId(null)}
      >
        <View style={S.insuranceModalRoot}>
          <Pressable
            style={S.insuranceModalBackdrop}
            onPress={() => setSelectedId(null)}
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
                    onPress={() => setSelectedId(null)}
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
                    <Text style={S.insProvider}>
                      {selected.provider === "Ikke registrert"
                        ? tr("Ikke registrert", "Not recorded")
                        : selected.provider}
                    </Text>
                  </View>
                </View>
                <View style={S.insPricePanel}>
                  <View style={S.flex}>
                    <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                      {tr("PRIS", "PRICE")}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      style={S.insPrice}
                    >
                      {kr(
                        Math.round(
                          annual ? selected.monthly * 12 : selected.monthly,
                        ),
                      )}
                      <Text style={S.insPriceUnit}>
                        /{annual ? tr("år", "yr") : tr("mnd", "mo")}
                      </Text>
                    </Text>
                  </View>
                  <View style={S.insAnnual}>
                    <Text style={S.insAnnualLabel}>
                      {annual
                        ? tr("Per måned", "Per month")
                        : tr("Per år", "Per year")}
                    </Text>
                    <Text style={S.insAnnualValue}>
                      {kr(
                        Math.round(
                          annual ? selected.monthly : selected.monthly * 12,
                        ),
                      )}
                    </Text>
                  </View>
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Premie", "Premium")}
                  </Text>
                  {selectedShare > 0 && selectedShare < 100 ? (
                    <FactRow
                      label={tr("Valgt andel", "Selected share")}
                      value={`${fmtPct(selectedShare)} (${kr(Math.round(selected.monthly * (selectedShare / 100) * (annual ? 12 : 1)))}/${annual ? tr("år", "yr") : tr("mnd", "mo")})`}
                    />
                  ) : null}
                  <FactRow
                    label={tr("Registrert beløp", "Recorded amount")}
                    value={`${kr(Math.round(selected.registeredAmount ?? selected.monthly))} • ${periodLabel(selected.registeredPeriod ?? "month", locale).toLowerCase()}`}
                  />
                </View>
                {selected.coverage ||
                selected.coverageType ||
                selected.expiryDate ||
                selected.renewal ||
                selected.deductible ||
                people.length > 0 ? (
                  <View style={S.insSection}>
                    <Text style={S.insSectionTitle}>
                      {tr("Avtalen", "Policy")}
                    </Text>
                    {selected.coverage || selected.coverageType ? (
                      <FactRow
                        label={tr("Dekning", "Coverage")}
                        value={selected.coverage || selected.coverageType || ""}
                      />
                    ) : null}
                    {selected.expiryDate || selected.renewal ? (
                      <FactRow
                        label={tr("Fornyelse", "Renewal")}
                        value={selected.expiryDate || selected.renewal || ""}
                      />
                    ) : null}
                    {selected.deductible ? (
                      <FactRow
                        label={tr("Egenandel", "Deductible")}
                        value={selected.deductible}
                      />
                    ) : null}
                    {people.length > 0 ? (
                      <FactRow
                        label={tr("Tilknyttet", "Assigned to")}
                        value={
                          formatSplitsSummary(selected.splits, people) ||
                          tr("Felles", "Shared")
                        }
                      />
                    ) : null}
                  </View>
                ) : null}
                {selected.note ? (
                  <View style={S.insSection}>
                    <Text style={S.insSectionTitle}>{tr("Notat", "Note")}</Text>
                    <Text style={S.insNoteText}>{selected.note}</Text>
                  </View>
                ) : null}
                {selected.bonus ||
                selected.insuredValue ||
                selected.startDate ? (
                  <View style={S.insSection}>
                    <Text style={S.insSectionTitle}>
                      {tr("Flere detaljer", "More details")}
                    </Text>
                    {selected.bonus ? (
                      <FactRow
                        label={tr("Bonus", "No-claims bonus")}
                        value={selected.bonus}
                      />
                    ) : null}
                    {selected.insuredValue ? (
                      <FactRow
                        label={tr("Forsikringssum", "Insured value")}
                        value={`${selected.insuredValue} ${selected.insuredValueUnit === "G" && currency === "NOK" ? "G" : currencySymbol}`}
                      />
                    ) : null}
                    {selected.startDate ? (
                      <FactRow
                        label={tr("Startdato", "Start date")}
                        value={selected.startDate}
                      />
                    ) : null}
                  </View>
                ) : null}
                <View style={S.insBudgetTag}>
                  <Ionicons name="checkmark-circle" size={17} color={C.green} />
                  <Text style={S.insBudgetTagText}>
                    {tr("Lagt til i budsjettet", "Included in your budget")}
                  </Text>
                </View>
              </ScrollView>
              <View style={S.popupStickyFooter}>
                <Pressable
                  onPress={() => {
                    const id = selected.id;
                    setSelectedId(null);
                    if (Platform.OS === "ios") {
                      setTimeout(() => edit(id), 180);
                    } else {
                      edit(id);
                    }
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
                    setSelectedId(null);
                    del(current.id, trCat(current.type));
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
            </View>
          ) : null}
        </View>
      </Modal>
    </>
  );
}
