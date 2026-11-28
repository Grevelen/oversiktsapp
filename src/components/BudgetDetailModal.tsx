import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { kr } from "../domain/formatters";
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
  return (
    <Modal
      visible={!!selected}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <View style={S.insuranceModalRoot}>
        <Pressable style={S.insuranceModalBackdrop} onPress={close} />
        {selected ? (
          <View style={S.budgetDetailCard}>
            <View style={S.modalHead}>
              <View style={S.flex}>
                <Text style={S.greenKicker}>BUDSJETTPOST</Text>
                <Text style={S.modalTitle}>{selected.title}</Text>
                <Text style={S.cardSub}>{selected.category}</Text>
              </View>
              <Pressable onPress={close} style={S.closeCircle}>
                <Ionicons name="close" size={22} color={C.ink} />
              </Pressable>
            </View>
            <Pressable
              onPress={selected.isOneTime ? undefined : toggle}
              style={S.insPricePanel}
            >
              <Text style={S.insPrice}>
                {kr(
                  Math.round(
                    selected.monthly *
                      (!selected.isOneTime && annual ? 12 : 1),
                  ),
                )}
                <Text style={S.insPriceUnit}>
                  {selected.isOneTime
                    ? " enkeltpost"
                    : annual
                      ? "/år"
                      : "/mnd"}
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
                  ? "Registrert som enkeltpost i budsjettet"
                  : "Lagt til i budsjett"}
              </Text>
            </View>
            {selected.onDuplicate ? (
              <Pressable
                onPress={() => {
                  const fn = selected.onDuplicate;
                  close();
                  fn?.();
                }}
                accessibilityRole="button"
                style={[S.cloudActionButton, { marginTop: 10 }]}
              >
                <Ionicons name="copy-outline" size={17} color={C.green} />
                <Text style={S.reviewedButtonText}>Gjenta for ny måned</Text>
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
                    accessibilityLabel="Rediger"
                    style={S.insEditAction}
                  >
                    <Ionicons name="pencil-outline" size={18} color={C.green} />
                    <Text style={S.insEditActionText}>Rediger</Text>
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
                    accessibilityLabel="Slett"
                    style={S.insDeleteAction}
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
