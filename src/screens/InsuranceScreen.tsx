import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Insurance, SortMode } from "../domain/types";
import { countText, kr, periodLabel } from "../domain/formatters";
import { insIcon } from "../domain/catalogs";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { FactRow, Section, SortControl, Summary } from "../components/Common";
import { GestureBudgetLine } from "../components/GestureBudgetLine";

export function InsuranceScreen({
  annual,
  togglePeriod,
  items,
  add,
  del,
  edit,
}: {
  annual: boolean;
  togglePeriod: () => void;
  items: Insurance[];
  add: () => void;
  del: (id: string, title: string) => void;
  edit: (id: string) => void;
}) {
  const [selected, setSelected] = useState<Insurance | null>(null);
  const [sort, setSort] = useState<SortMode>("cost-desc");

  const monthlyTotal = items.reduce((a, b) => a + b.monthly, 0);

  return (
    <>
      <Summary
        annual={annual}
        togglePeriod={togglePeriod}
        kicker="SAMLET FORSIKRING"
        monthlyAmount={monthlyTotal}
        detail={countText(
          items.length,
          "registrert avtale",
          "registrerte avtaler",
        )}
      />
      <Section title="Mine forsikringer" action="Legg til" onPress={add} />
      <SortControl value={sort} setValue={setSort} />
      {[...items]
        .sort((a, b) =>
          sort === "category-asc"
            ? a.type.localeCompare(b.type, "nb")
            : sort === "category-desc"
              ? b.type.localeCompare(a.type, "nb")
              : sort === "cost-asc"
                ? a.monthly - b.monthly
                : b.monthly - a.monthly,
        )
        .map((x) => (
          <GestureBudgetLine
            key={x.id}
            icon={insIcon(x.type)}
            name={x.type}
            sub={`${x.provider}${x.note ? ` • ${x.note}` : ""}`}
            value={x.monthly * (annual ? 12 : 1)}
            period={annual ? "år" : "mnd"}
            onPress={() => setSelected(x)}
            onEdit={() => edit(x.id)}
            onDelete={() => del(x.id, x.type)}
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
                    <Text style={S.greenKicker}>FORSIKRING</Text>
                    <Text style={S.modalTitle}>{selected.type}</Text>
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
                      name={insIcon(selected.type)}
                      size={22}
                      color={C.green}
                    />
                  </View>
                  <View>
                    <Text style={S.insEyebrow}>SELSKAP</Text>
                    <Text style={S.insProvider}>{selected.provider}</Text>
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
                  <Text style={S.insSectionTitle}>Premie</Text>
                  <FactRow
                    label="Registrert beløp"
                    value={`${kr(selected.registeredAmount ?? selected.monthly)} • ${periodLabel(selected.registeredPeriod ?? "month").toLowerCase()}`}
                  />
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>Avtalen</Text>
                  <FactRow
                    label="Dekning"
                    value={
                      selected.coverage ||
                      selected.coverageType ||
                      "Ikke registrert"
                    }
                  />
                  <FactRow
                    label="Fornyelse"
                    value={
                      selected.expiryDate ||
                      selected.renewal ||
                      "Ikke registrert"
                    }
                  />
                  <FactRow
                    label="Egenandel"
                    value={selected.deductible || "Ikke registrert"}
                  />
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>Notat</Text>
                  <Text style={S.insNoteText}>
                    {selected.note || "Ikke registrert"}
                  </Text>
                </View>
                <View style={S.insSection}>
                  <Text style={S.insSectionTitle}>Flere detaljer</Text>
                  <FactRow
                    label="Bonus"
                    value={selected.bonus || "Ikke registrert"}
                  />
                  <FactRow
                    label="Forsikringssum"
                    value={
                      selected.insuredValue
                        ? `${selected.insuredValue} ${selected.insuredValueUnit === "G" ? "G" : "kr"}`
                        : "Ikke registrert"
                    }
                  />
                  <FactRow
                    label="Tegningsdato"
                    value={selected.startDate || "Ikke registrert"}
                  />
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
                      del(current.id, current.type);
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
