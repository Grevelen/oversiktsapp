import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { FactRow } from "./Common";

export type SelectedBudgetDetail = {
  title: string;
  category: string;
  monthly: number;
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
  annual,
  toggle,
}: {
  selected: SelectedBudgetDetail | null;
  close: () => void;
  annual: boolean;
  toggle: () => void;
}) {
  const { tr, trCat } = useI18n();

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
          <View style={S.budgetDetailCard}>
            <View style={S.modalHead}>
              <View style={S.flex}>
                <Text style={S.greenKicker}>
                  {tr("BUDSJETTPOST", "BUDGET ITEM")}
                </Text>
                <Text style={S.modalTitle}>{selected.title}</Text>
                <Text style={S.cardSub}>{trCat(selected.category)}</Text>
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
            <Pressable
              onPress={selected.isOneTime ? undefined : toggle}
              style={({ pressed }) => [
                S.insPricePanel,
                !selected.isOneTime && pressed && S.pressedSubtle,
              ]}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={S.insPrice}
              >
                {kr(
                  Math.round(
                    selected.monthly *
                      (!selected.isOneTime && annual ? 12 : 1),
                  ),
                )}
                <Text style={S.insPriceUnit}>
                  {selected.isOneTime
                    ? tr(" enkeltpost", " one-time")
                    : annual
                      ? tr("/år", "/yr")
                      : tr("/mnd", "/mo")}
                </Text>
              </Text>
            </Pressable>
            {selected.details.length ? (
              <View style={S.insSection}>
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
                  S.cloudActionButton,
                  { marginTop: 10 },
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="open-outline" size={17} color={C.green} />
                <Text style={S.reviewedButtonText}>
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
                  S.cloudActionButton,
                  { marginTop: 10 },
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="copy-outline" size={17} color={C.green} />
                <Text style={S.reviewedButtonText}>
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
                    <Ionicons name="pencil-outline" size={18} color={C.green} />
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
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
