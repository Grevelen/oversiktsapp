import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon } from "../domain/types";
import { fmtPct, kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { FactRow } from "./Common";

export type SelectedBudgetDetail = {
  kicker?: string;
  icon?: Icon;
  title: string;
  category: string;
  monthly: number;
  share?: number;
  isOneTime?: boolean;
  details: { label: string; value: string }[];
  onEdit?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onOpenTab?: { label: string; onPress: () => void };
};

export function BudgetDetailModal({
  selected,
  close,
}: {
  selected: SelectedBudgetDetail | null;
  close: () => void;
}) {
  const { tr, trCat } = useI18n();

  const hasPartialShare =
    selected !== null &&
    typeof selected.share === "number" &&
    selected.share > 0 &&
    selected.share < 100;

  return (
    <Modal
      visible={!!selected}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={S.insuranceModalRoot}>
        <Pressable style={S.insuranceModalBackdrop} onPress={close} />
        {selected ? (
          <View style={S.insuranceModalCard}>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={S.insuranceModalContent}
            >
              <View style={S.modalHead}>
                <View style={S.flex}>
                  <Text style={S.greenKicker}>
                    {selected.kicker || tr("BUDSJETTPOST", "BUDGET ITEM")}
                  </Text>
                  <Text style={S.modalTitle}>{selected.title}</Text>
                </View>
                <Pressable
                  onPress={close}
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
                    name={selected.icon || "card-outline"}
                    size={22}
                    color={C.green}
                  />
                </View>
                <View style={S.flex}>
                  <Text style={S.insEyebrow}>{tr("KATEGORI", "CATEGORY")}</Text>
                  <Text style={S.insProvider}>{trCat(selected.category)}</Text>
                </View>
              </View>

              <View style={S.insPricePanel}>
                <View style={S.flex}>
                  <Text style={[S.insEyebrow, { color: C.heroMuted }]}>
                    {selected.isOneTime
                      ? tr("ENKELTPOST", "ONE-TIME")
                      : tr("BELØP", "AMOUNT")}
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={S.insPrice}
                  >
                    {kr(Math.round(selected.monthly))}
                    {!selected.isOneTime ? (
                      <Text style={S.insPriceUnit}>/{tr("mnd", "mo")}</Text>
                    ) : null}
                  </Text>
                </View>
                {!selected.isOneTime ? (
                  <View style={S.insAnnual}>
                    <Text style={S.insAnnualLabel}>
                      {tr("Per år", "Per year")}
                    </Text>
                    <Text style={S.insAnnualValue}>
                      {kr(Math.round(selected.monthly * 12))}
                    </Text>
                  </View>
                ) : null}
              </View>

              {hasPartialShare || selected.details.length > 0 ? (
                <View style={S.insSection}>
                  {hasPartialShare ? (
                    <FactRow
                      label={tr("Valgt andel", "Selected share")}
                      value={`${fmtPct(selected.share!)} (${kr(Math.round(selected.monthly * (selected.share! / 100)))}${selected.isOneTime ? "" : `/${tr("mnd", "mo")}`})`}
                    />
                  ) : null}
                  {selected.details.map((x) => (
                    <FactRow key={x.label} label={x.label} value={x.value} />
                  ))}
                </View>
              ) : null}

              <View style={S.insBudgetTag}>
                <Ionicons name="checkmark-circle" size={17} color={C.green} />
                <Text style={S.insBudgetTagText}>
                  {selected.isOneTime
                    ? tr(
                        "Registrert som enkeltpost i budsjettet",
                        "Recorded as a one-time budget item",
                      )
                    : tr("Lagt til i budsjettet", "Included in your budget")}
                </Text>
              </View>

              {selected.onOpenTab ? (
                <Pressable
                  onPress={() => {
                    const fn = selected.onOpenTab?.onPress;
                    close();
                    fn?.();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.sheetSecondaryAction,
                    { marginTop: 0, marginBottom: 10 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="open-outline" size={17} color={C.green} />
                  <Text style={S.sheetSecondaryActionText}>
                    {selected.onOpenTab.label}
                  </Text>
                </Pressable>
              ) : null}

              {selected.onDuplicate ? (
                <Pressable
                  onPress={() => {
                    const fn = selected.onDuplicate;
                    close();
                    fn?.();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.sheetSecondaryAction,
                    { marginTop: 0, marginBottom: 10 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="copy-outline" size={17} color={C.green} />
                  <Text style={S.sheetSecondaryActionText}>
                    {tr("Gjenta for ny måned", "Repeat for another month")}
                  </Text>
                </Pressable>
              ) : null}

              {selected.onEdit || selected.onDelete ? (
                <View style={S.popupActions}>
                  {selected.onEdit ? (
                    <Pressable
                      onPress={() => {
                        const fn = selected.onEdit;
                        close();
                        fn?.();
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={tr("Rediger", "Edit")}
                      style={({ pressed }) => [
                        S.insEditAction,
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Ionicons
                        name="pencil-outline"
                        size={18}
                        color={C.green}
                      />
                      <Text style={S.insEditActionText}>
                        {tr("Rediger", "Edit")}
                      </Text>
                    </Pressable>
                  ) : (
                    <View />
                  )}
                  {selected.onDelete ? (
                    <Pressable
                      onPress={() => {
                        const fn = selected.onDelete;
                        close();
                        fn?.();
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
                  ) : null}
                </View>
              ) : null}
            </ScrollView>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
