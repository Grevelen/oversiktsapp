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
import type {
  Insurance,
  Person,
  PersonFilter,
  Subscription,
} from "../domain/types";
import {
  countText,
  dateText,
  fmtPct,
  getCurrencyMeta,
  kr,
  parseDate,
  periodLabel,
} from "../domain/formatters";
import { insIcon, subIcon } from "../domain/catalogs";
import { formatSplitsSummary } from "../domain/peopleEngine";
import {
  findDuplicateSubscriptions,
  formatFilteredShareHint,
  getBudgetShareForPerson,
  getSelectedFilterIds,
  isSharedItem,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { EmptyState, FactRow, Summary } from "../components/Common";
import { GestureBudgetLine } from "../components/GestureBudgetLine";

export type AgreementFilter = "all" | "software" | "insurance" | "renewals";

type SelectedAgreement =
  | { kind: "subscription"; item: Subscription; share: number }
  | { kind: "insurance"; item: Insurance; share: number }
  | null;

function nextRenewalDate(rawDate: string): { date: Date; daysAway: number } | null {
  const parsed = parseDate(rawDate);
  if (!parsed) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let candidate = parsed;
  if (candidate < today) {
    candidate = new Date(
      today.getFullYear(),
      parsed.getMonth(),
      parsed.getDate(),
    );
    if (candidate < today) {
      candidate.setFullYear(today.getFullYear() + 1);
    }
  }
  const daysAway = Math.round(
    (candidate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
  );
  return { date: candidate, daysAway };
}

export function BusinessAgreementsScreen({
  annual,
  personFilter,
  onResetPersonFilter,
  subscriptions,
  insurance,
  people,
  filterRequest,
  addSubscription,
  addInsurance,
  editSubscription,
  editInsurance,
  delSubscription,
  delInsurance,
}: {
  annual: boolean;
  personFilter: PersonFilter;
  onResetPersonFilter: () => void;
  subscriptions: Subscription[];
  insurance: Insurance[];
  people: Person[];
  filterRequest?: { filter: AgreementFilter; token: number } | null;
  addSubscription: () => void;
  addInsurance: () => void;
  editSubscription: (id: string) => void;
  editInsurance: (id: string) => void;
  delSubscription: (id: string, title: string) => void;
  delInsurance: (id: string, title: string) => void;
}) {
  const { tr, trCat, locale, currency } = useI18n();
  const [filter, setFilter] = useState<AgreementFilter>("all");
  const [selectedRef, setSelectedRef] = useState<{
    kind: "subscription" | "insurance";
    id: string;
  } | null>(null);
  const [openSwipeRowId, setOpenSwipeRowId] = useState<string | null>(null);

  useEffect(() => {
    if (!filterRequest) return;
    setFilter(filterRequest.filter);
  }, [filterRequest]);

  useEffect(() => {
    setOpenSwipeRowId(null);
  }, [filter, personFilter, annual]);

  const validPersonIds = useMemo(
    () => new Set(people.map((p) => p.id)),
    [people],
  );

  const filteredSubs = useMemo(
    () =>
      subscriptions
        .map((item) => ({
          item,
          share: getBudgetShareForPerson(
            item.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [subscriptions, personFilter, validPersonIds],
  );

  const filteredIns = useMemo(
    () =>
      insurance
        .map((item) => ({
          item,
          share: getBudgetShareForPerson(
            item.splits,
            personFilter,
            validPersonIds,
          ),
        }))
        .filter((x) => x.share > 0),
    [insurance, personFilter, validPersonIds],
  );

  const mult = annual ? 12 : 1;

  const subsMonthlyTotal = filteredSubs.reduce(
    (acc, x) => acc + x.item.monthly * (x.share / 100),
    0,
  );
  const insMonthlyTotal = filteredIns.reduce(
    (acc, x) => acc + x.item.monthly * (x.share / 100),
    0,
  );
  const combinedMonthlyTotal = subsMonthlyTotal + insMonthlyTotal;

  const duplicates = useMemo(
    () =>
      findDuplicateSubscriptions(
        filteredSubs.map((x) => ({
          ...x.item,
          monthly: x.item.monthly * (x.share / 100),
        })),
        people,
      ),
    [filteredSubs, people],
  );

  const renewalEntries = useMemo(() => {
    const out: {
      key: string;
      kind: "subscription" | "insurance";
      id: string;
      name: string;
      sub: string;
      icon: ReturnType<typeof subIcon>;
      monthly: number;
      daysAway: number;
      nextDateText: string;
      onEdit: () => void;
      onDelete: () => void;
    }[] = [];

    for (const { item, share } of filteredSubs) {
      const next = nextRenewalDate(item.renewal || "");
      if (!next) continue;
      out.push({
        key: `sub-${item.id}`,
        kind: "subscription",
        id: item.id,
        name: trCat(item.name),
        sub: `${dateText(next.date)} • ${
          next.daysAway === 0
            ? tr("I dag", "Today")
            : next.daysAway === 1
              ? tr("I morgen", "Tomorrow")
              : tr(`Om ${next.daysAway} dager`, `In ${next.daysAway} days`)
        }`,
        icon: subIcon(item.name, item.category),
        monthly: item.monthly * (share / 100),
        daysAway: next.daysAway,
        nextDateText: dateText(next.date),
        onEdit: () => editSubscription(item.id),
        onDelete: () => delSubscription(item.id, trCat(item.name)),
      });
    }

    for (const { item, share } of filteredIns) {
      const next = nextRenewalDate(item.renewal || item.expiryDate || "");
      if (!next) continue;
      out.push({
        key: `ins-${item.id}`,
        kind: "insurance",
        id: item.id,
        name: trCat(item.type),
        sub: `${dateText(next.date)} • ${
          next.daysAway === 0
            ? tr("I dag", "Today")
            : next.daysAway === 1
              ? tr("I morgen", "Tomorrow")
              : tr(`Om ${next.daysAway} dager`, `In ${next.daysAway} days`)
        }`,
        icon: insIcon(item.type),
        monthly: item.monthly * (share / 100),
        daysAway: next.daysAway,
        nextDateText: dateText(next.date),
        onEdit: () => editInsurance(item.id),
        onDelete: () => delInsurance(item.id, trCat(item.type)),
      });
    }

    return out.sort((a, b) => a.daysAway - b.daysAway);
  }, [
    filteredSubs,
    filteredIns,
    tr,
    trCat,
    editSubscription,
    delSubscription,
    editInsurance,
    delInsurance,
  ]);

  const totalCount = filteredSubs.length + filteredIns.length;
  const anyUnfilteredItems = subscriptions.length + insurance.length > 0;

  const selected: SelectedAgreement = useMemo(() => {
    if (!selectedRef) return null;
    if (selectedRef.kind === "subscription") {
      const found = filteredSubs.find((x) => x.item.id === selectedRef.id);
      return found
        ? { kind: "subscription", item: found.item, share: found.share }
        : null;
    }
    const found = filteredIns.find((x) => x.item.id === selectedRef.id);
    return found
      ? { kind: "insurance", item: found.item, share: found.share }
      : null;
  }, [selectedRef, filteredSubs, filteredIns]);

  useEffect(() => {
    if (selectedRef && !selected) setSelectedRef(null);
  }, [selectedRef, selected]);

  const visibleMonthlyAmount =
    filter === "software"
      ? subsMonthlyTotal
      : filter === "insurance"
        ? insMonthlyTotal
        : combinedMonthlyTotal;

  const summaryDetail = useMemo(() => {
    if (totalCount === 0) {
      return tr(
        "Samle programvarelisenser, faste tjenester og bedriftsforsikringer",
        "Gather software licenses, recurring services, and business insurance",
      );
    }
    const counterpart = annual
      ? `${kr(Math.round(visibleMonthlyAmount))}/${tr("mnd", "mo")}`
      : `${kr(Math.round(visibleMonthlyAmount * 12))}/${tr("år", "yr")}`;
    return `${counterpart} • ${countText(
      filteredSubs.length,
      tr("tjeneste", "service"),
      tr("tjenester", "services"),
    )} • ${countText(
      filteredIns.length,
      tr("forsikring", "policy"),
      tr("forsikringer", "policies"),
    )}`;
  }, [
    totalCount,
    annual,
    visibleMonthlyAmount,
    filteredSubs.length,
    filteredIns.length,
    tr,
  ]);

  const sortedSubs = useMemo(
    () =>
      [...filteredSubs].sort(
        (a, b) =>
          b.item.monthly * (b.share / 100) - a.item.monthly * (a.share / 100),
      ),
    [filteredSubs],
  );

  const sortedIns = useMemo(
    () =>
      [...filteredIns].sort(
        (a, b) =>
          b.item.monthly * (b.share / 100) - a.item.monthly * (a.share / 100),
      ),
    [filteredIns],
  );

  const renderSubLine = (x: Subscription, share: number) => {
    const peopleTag =
      formatSplitsSummary(x.splits, people) ||
      (people.length > 0 && isSharedItem(x.splits, validPersonIds)
        ? tr("Felles", "Shared")
        : "");
    const shareHint = formatFilteredShareHint(
      share,
      kr(Math.round(x.monthly * mult)),
    );
    const sub = [
      trCat(x.category),
      shareHint || peopleTag || null,
      x.renewal ? `${tr("Fornyes", "Renews")} ${x.renewal}` : null,
      x.note || null,
    ]
      .filter(Boolean)
      .join(" • ");

    return (
      <GestureBudgetLine
        key={`sub-${x.id}`}
        rowId={`sub-${x.id}`}
        openRowId={openSwipeRowId}
        onOpenRow={setOpenSwipeRowId}
        icon={subIcon(x.name, x.category)}
        name={trCat(x.name)}
        sub={sub}
        value={x.monthly * (share / 100) * mult}
        period={annual ? tr("år", "yr") : tr("mnd", "mo")}
        onPress={() => setSelectedRef({ kind: "subscription", id: x.id })}
        onEdit={() => editSubscription(x.id)}
        onDelete={() => delSubscription(x.id, trCat(x.name))}
      />
    );
  };

  const renderInsLine = (x: Insurance, share: number) => {
    const peopleTag =
      formatSplitsSummary(x.splits, people) ||
      (people.length > 0 && isSharedItem(x.splits, validPersonIds)
        ? tr("Felles", "Shared")
        : "");
    const shareHint = formatFilteredShareHint(
      share,
      kr(Math.round(x.monthly * mult)),
    );
    const sub = [
      x.provider === "Ikke registrert"
        ? tr("Bedriftsforsikring", "Business insurance")
        : x.provider,
      shareHint || peopleTag || null,
      x.expiryDate || x.renewal
        ? `${tr("Fornyes", "Renews")} ${x.expiryDate || x.renewal}`
        : null,
      x.note || null,
    ]
      .filter(Boolean)
      .join(" • ");

    return (
      <GestureBudgetLine
        key={`ins-${x.id}`}
        rowId={`ins-${x.id}`}
        openRowId={openSwipeRowId}
        onOpenRow={setOpenSwipeRowId}
        icon={insIcon(x.type)}
        name={trCat(x.type)}
        sub={sub}
        value={x.monthly * (share / 100) * mult}
        period={annual ? tr("år", "yr") : tr("mnd", "mo")}
        onPress={() => setSelectedRef({ kind: "insurance", id: x.id })}
        onEdit={() => editInsurance(x.id)}
        onDelete={() => delInsurance(x.id, trCat(x.type))}
      />
    );
  };

  const currencySymbol = getCurrencyMeta(currency).symbol;

  return (
    <>
      <Summary
        annual={annual}
        kicker={tr(
          "FASTE AVTALER OG LISENSER (EKS. MVA)",
          "RECURRING AGREEMENTS & LICENSES (EXCL. VAT)",
        )}
        monthlyAmount={visibleMonthlyAmount}
        detail={summaryDetail}
      />

      {/* Quick dual-add bar */}
      <View
        style={{
          flexDirection: "row",
          gap: 8,
          marginTop: 12,
          marginBottom: 10,
        }}
      >
        <Pressable
          onPress={addSubscription}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.add,
            {
              flex: 1,
              justifyContent: "center",
              paddingVertical: 10,
            },
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name="add" size={17} color={C.green} />
          <Text numberOfLines={1} style={S.addText}>
            {tr("Programvare / avtale", "Software / service")}
          </Text>
        </Pressable>
        <Pressable
          onPress={addInsurance}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.add,
            {
              flex: 1,
              justifyContent: "center",
              paddingVertical: 10,
            },
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name="shield-checkmark-outline" size={16} color={C.green} />
          <Text numberOfLines={1} style={S.addText}>
            {tr("Forsikring", "Insurance")}
          </Text>
        </Pressable>
      </View>

      {/* Filter chips */}
      {totalCount > 0 ? (
        <View style={[S.chips, { marginBottom: 12 }]}>
          {(
            [
              {
                id: "all" as const,
                label: `${tr("Alle", "All")} (${totalCount})`,
              },
              {
                id: "software" as const,
                label: `${tr("Programvare & IT", "Software & IT")} (${filteredSubs.length})`,
              },
              {
                id: "insurance" as const,
                label: `${tr("Forsikringer", "Insurance")} (${filteredIns.length})`,
              },
              ...(renewalEntries.length > 0
                ? [
                    {
                      id: "renewals" as const,
                      label: `${tr("Fornyelser", "Renewals")} (${renewalEntries.length})`,
                    },
                  ]
                : []),
            ] as const
          ).map((tabOpt) => {
            const active = filter === tabOpt.id;
            return (
              <Pressable
                key={tabOpt.id}
                onPress={() => setFilter(tabOpt.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  S.chip,
                  active && S.chipOn,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={[S.chipText, active && S.chipTextOn]}>
                  {tabOpt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {/* Duplicate license warning */}
      {duplicates.length > 0 && filter !== "insurance" ? (
        <View
          style={[
            S.overviewSheetCallout,
            S.overviewSheetCalloutWarning,
            { marginBottom: 12 },
          ]}
        >
          <Ionicons
            name="copy-outline"
            size={16}
            color={C.amber}
            style={{ marginTop: 1 }}
          />
          <Text
            style={[
              S.overviewSheetCalloutText,
              S.overviewSheetCalloutTextWarning,
            ]}
          >
            {tr(
              `Mulig lisensduplikat: ${duplicates[0].count}× ${duplicates[0].displayName} (${kr(Math.round(duplicates[0].annualTotal))}/år). Sjekk om lisensene kan samles.`,
              `Possible duplicate license: ${duplicates[0].count}× ${duplicates[0].displayName} (${kr(Math.round(duplicates[0].annualTotal))}/yr). Check if seats can be consolidated.`,
            )}
          </Text>
        </View>
      ) : null}

      {totalCount === 0 ? (() => {
        const selectedIds = getSelectedFilterIds(personFilter);
        const isSharedOnly =
          selectedIds.length === 1 && selectedIds[0] === "shared";
        return (
          <EmptyState
            icon="layers-outline"
            title={
              !anyUnfilteredItems
                ? tr("Ingen faste avtaler ennå", "No recurring agreements yet")
                : isSharedOnly
                  ? tr("Ingen felles avtaler", "No shared agreements")
                  : tr(
                      "Ingen avtaler for dette valget",
                      "No agreements for this selection",
                    )
            }
            subtitle={
              !anyUnfilteredItems
                ? tr(
                    "Samle regnskapssystem, programvarelisenser, mobil/internett og bedriftsforsikringer på ett sted.",
                    "Keep accounting tools, SaaS licenses, telecom, and business insurance policies in one place.",
                  )
                : tr(
                    "Velg «Alle» i toppteksten eller knytt en avtale til valgt avdeling.",
                    "Select “All” in the header or assign an agreement to the selected department.",
                  )
            }
            actionLabel={
              !anyUnfilteredItems
                ? tr("Legg til programvare / avtale", "Add software / service")
                : tr("Vis alle", "Show all")
            }
            actionIcon={!anyUnfilteredItems ? "add" : "people-outline"}
            onAction={!anyUnfilteredItems ? addSubscription : onResetPersonFilter}
          />
        );
      })() : filter === "renewals" ? (
        <View>
          {renewalEntries.map((r) => (
            <GestureBudgetLine
              key={r.key}
              rowId={r.key}
              openRowId={openSwipeRowId}
              onOpenRow={setOpenSwipeRowId}
              icon={r.icon}
              name={r.name}
              sub={r.sub}
              value={r.monthly * mult}
              period={annual ? tr("år", "yr") : tr("mnd", "mo")}
              onPress={() => setSelectedRef({ kind: r.kind, id: r.id })}
              onEdit={r.onEdit}
              onDelete={r.onDelete}
            />
          ))}
        </View>
      ) : (
        <View>
          {filter !== "insurance" ? (
            sortedSubs.length > 0 ? (
              <View style={{ marginBottom: filter === "all" && sortedIns.length > 0 ? 14 : 0 }}>
                {filter === "all" ? (
                  <View
                    style={[
                      S.budgetGroupHead,
                      { paddingHorizontal: 2, paddingVertical: 6 },
                    ]}
                  >
                    <Text style={S.groupTitle}>
                      {tr(
                        "Programvare og faste tjenester",
                        "Software & recurring services",
                      )}
                    </Text>
                    <Text style={S.budgetGroupTotal}>
                      {kr(Math.round(subsMonthlyTotal * mult))}/
                      {annual ? tr("år", "yr") : tr("mnd", "mo")}
                    </Text>
                  </View>
                ) : null}
                {sortedSubs.map(({ item, share }) => renderSubLine(item, share))}
              </View>
            ) : filter === "software" ? (
              <EmptyState
                icon="cloud-outline"
                title={tr(
                  "Ingen programvare registrert",
                  "No software recorded",
                )}
                subtitle={tr(
                  "Legg inn regnskapssystem, lisenser, domene, sky eller bedriftsmobil.",
                  "Add accounting software, SaaS tools, hosting, or business mobile plans.",
                )}
                actionLabel={tr("Legg til programvare", "Add software")}
                onAction={addSubscription}
              />
            ) : null
          ) : null}

          {filter !== "software" ? (
            sortedIns.length > 0 ? (
              <View>
                {filter === "all" ? (
                  <View
                    style={[
                      S.budgetGroupHead,
                      { paddingHorizontal: 2, paddingVertical: 6 },
                    ]}
                  >
                    <Text style={S.groupTitle}>
                      {tr("Bedriftsforsikringer", "Business insurance")}
                    </Text>
                    <Text style={S.budgetGroupTotal}>
                      {kr(Math.round(insMonthlyTotal * mult))}/
                      {annual ? tr("år", "yr") : tr("mnd", "mo")}
                    </Text>
                  </View>
                ) : null}
                {sortedIns.map(({ item, share }) => renderInsLine(item, share))}
              </View>
            ) : filter === "insurance" ? (
              <EmptyState
                icon="shield-checkmark-outline"
                title={tr(
                  "Ingen bedriftsforsikringer ennå",
                  "No business insurance yet",
                )}
                subtitle={tr(
                  "Legg inn yrkesskade-, ansvars-, cyber- eller eiendelsforsikring.",
                  "Add workers' compensation, liability, cyber, or property insurance.",
                )}
                actionLabel={tr("Legg til forsikring", "Add insurance")}
                onAction={addInsurance}
              />
            ) : null
          ) : null}
        </View>
      )}

      {/* Detail modal for either Subscription or Insurance */}
      <Modal
        visible={selected !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setSelectedRef(null)}
      >
        <View style={S.insuranceModalRoot}>
          <Pressable
            style={S.insuranceModalBackdrop}
            onPress={() => setSelectedRef(null)}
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
                      {selected.kind === "subscription"
                        ? tr("PROGRAMVARE / AVTALE", "SOFTWARE / SERVICE")
                        : tr("BEDRIFTSFORSIKRING", "BUSINESS INSURANCE")}
                    </Text>
                    <Text style={S.modalTitle}>
                      {selected.kind === "subscription"
                        ? trCat(selected.item.name)
                        : trCat(selected.item.type)}
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => setSelectedRef(null)}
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
                      name={
                        selected.kind === "subscription"
                          ? subIcon(selected.item.name, selected.item.category)
                          : insIcon(selected.item.type)
                      }
                      size={22}
                      color={C.green}
                    />
                  </View>
                  <View style={S.flex}>
                    <Text style={S.insEyebrow}>
                      {selected.kind === "subscription"
                        ? tr("KATEGORI", "CATEGORY")
                        : tr("SELSKAP", "PROVIDER")}
                    </Text>
                    <Text style={S.insProvider}>
                      {selected.kind === "subscription"
                        ? trCat(selected.item.category)
                        : selected.item.provider === "Ikke registrert"
                          ? tr("Ikke registrert", "Not recorded")
                          : selected.item.provider}
                    </Text>
                  </View>
                </View>

                <View style={S.insPricePanel}>
                  <View style={S.flex}>
                    <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                      {tr("KOSTNAD (EKS. MVA)", "COST (EXCL. VAT)")}
                    </Text>
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.75}
                      style={S.insPrice}
                    >
                      {kr(
                        Math.round(
                          annual
                            ? selected.item.monthly * 12
                            : selected.item.monthly,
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
                          annual
                            ? selected.item.monthly
                            : selected.item.monthly * 12,
                        ),
                      )}
                    </Text>
                  </View>
                </View>

                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>
                    {tr("Avtaledetaljer", "Agreement details")}
                  </Text>
                  {selected.share > 0 && selected.share < 100 ? (
                    <FactRow
                      label={tr("Valgt andel", "Selected share")}
                      value={`${fmtPct(selected.share)} (${kr(Math.round(selected.item.monthly * (selected.share / 100) * (annual ? 12 : 1)))}/${annual ? tr("år", "yr") : tr("mnd", "mo")})`}
                    />
                  ) : null}
                  <FactRow
                    label={tr("Registrert beløp", "Recorded amount")}
                    value={`${kr(Math.round(selected.item.registeredAmount ?? selected.item.monthly))} • ${periodLabel(selected.item.registeredPeriod ?? "month", locale).toLowerCase()}`}
                  />
                  {selected.kind === "subscription" && selected.item.renewal ? (
                    <FactRow
                      label={tr(
                        "Neste betaling / fornyelse",
                        "Next billing / renewal",
                      )}
                      value={selected.item.renewal}
                    />
                  ) : null}
                  {selected.kind === "insurance" ? (
                    <>
                      {selected.item.coverage || selected.item.coverageType ? (
                        <FactRow
                          label={tr("Dekning", "Coverage")}
                          value={
                            selected.item.coverage ||
                            selected.item.coverageType ||
                            ""
                          }
                        />
                      ) : null}
                      {selected.item.expiryDate || selected.item.renewal ? (
                        <FactRow
                          label={tr("Fornyelse", "Renewal")}
                          value={
                            selected.item.expiryDate ||
                            selected.item.renewal ||
                            ""
                          }
                        />
                      ) : null}
                      {selected.item.deductible ? (
                        <FactRow
                          label={tr("Egenandel", "Deductible")}
                          value={selected.item.deductible}
                        />
                      ) : null}
                      {selected.item.insuredValue ? (
                        <FactRow
                          label={tr("Forsikringssum", "Insured value")}
                          value={`${selected.item.insuredValue} ${selected.item.insuredValueUnit === "G" && currency === "NOK" ? "G" : currencySymbol}`}
                        />
                      ) : null}
                    </>
                  ) : null}
                  {people.length > 0 ? (
                    <FactRow
                      label={tr("Avdeling / tilknyttet", "Dept / assigned to")}
                      value={
                        formatSplitsSummary(selected.item.splits, people) ||
                        tr("Felles", "Shared")
                      }
                    />
                  ) : null}
                </View>

                {selected.item.note ? (
                  <View style={S.insSection}>
                    <Text style={S.insSectionTitle}>
                      {tr("Notat", "Note")}
                    </Text>
                    <Text style={S.insNoteText}>{selected.item.note}</Text>
                  </View>
                ) : null}

                <View style={S.insBudgetTag}>
                  <Ionicons name="checkmark-circle" size={17} color={C.green} />
                  <Text style={S.insBudgetTagText}>
                    {tr(
                      "Inngår i driftskostnader på Resultat",
                      "Included in operating costs on Result",
                    )}
                  </Text>
                </View>
              </ScrollView>

              <View style={S.popupStickyFooter}>
                <Pressable
                  onPress={() => {
                    const current = selected;
                    setSelectedRef(null);
                    const openEditor = () =>
                      current.kind === "subscription"
                        ? editSubscription(current.item.id)
                        : editInsurance(current.item.id);
                    if (Platform.OS === "ios") {
                      setTimeout(openEditor, 180);
                    } else {
                      openEditor();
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
                    setSelectedRef(null);
                    if (current.kind === "subscription") {
                      delSubscription(
                        current.item.id,
                        trCat(current.item.name),
                      );
                    } else {
                      delInsurance(current.item.id, trCat(current.item.type));
                    }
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
