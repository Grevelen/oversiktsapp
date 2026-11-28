import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { SortMode, Subscription } from "../domain/types";
import { countText, kr, periodLabel } from "../domain/formatters";
import { subIcon } from "../domain/catalogs";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { FactRow, Section, SortControl, Summary } from "../components/Common";
import { GestureBudgetLine } from "../components/GestureBudgetLine";

export function SubscriptionsScreen({
  annual,
  togglePeriod,
  items,
  add,
  del,
  edit,
}: {
  annual: boolean;
  togglePeriod: () => void;
  items: Subscription[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const [selected, setSelected] = useState<Subscription | null>(null);
  const [sort, setSort] = useState<SortMode>("cost-desc");

  const monthlyTotal = items.reduce((a, b) => a + b.monthly, 0);
  const secondarySummary = annual
    ? `${kr(Math.round(monthlyTotal))}/mnd • ${countText(items.length, "aktivt abonnement", "aktive abonnement")}`
    : `${kr(Math.round(monthlyTotal * 12))}/år • ${countText(items.length, "aktivt abonnement", "aktive abonnement")}`;

  return (
    <>
      <Summary
        annual={annual}
        togglePeriod={togglePeriod}
        kicker="LØPENDE ABONNEMENT"
        monthlyAmount={monthlyTotal}
        detail={secondarySummary}
      />
      <Section title="Mine abonnement" action="Legg til" onPress={add} />
      <SortControl value={sort} setValue={setSort} />
      {[...items]
        .sort((a, b) =>
          sort === "category-asc"
            ? a.category.localeCompare(b.category, "nb")
            : sort === "category-desc"
              ? b.category.localeCompare(a.category, "nb")
              : sort === "cost-asc"
                ? a.monthly - b.monthly
                : b.monthly - a.monthly,
        )
        .map((x) => (
          <GestureBudgetLine
            key={x.id}
            icon={subIcon(`${x.name} ${x.category}`)}
            name={x.name}
            sub={x.note ? `${x.category} • ${x.note}` : x.category}
            value={x.monthly * (annual ? 12 : 1)}
            period={annual ? "år" : "mnd"}
            onPress={() => setSelected(x)}
            onEdit={() => edit(x.id)}
            onDelete={() => del(x.id, x.name)}
          />
        ))}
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
