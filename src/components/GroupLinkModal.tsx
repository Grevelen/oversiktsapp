import { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon, ItemGroup } from "../domain/types";
import { countText, kr } from "../domain/formatters";
import { GROUP_ICON_CHOICES, suggestGroupName } from "../domain/groupingEngine";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import { SheetHandle } from "./Common";

export type GroupLinkCandidate = {
  id: string;
  title: string;
  subtitle?: string;
  amount: number;
  existingGroupName?: string;
};

export function GroupLinkModal({
  visible,
  close,
  editingGroup,
  candidates,
  annual,
  onSave,
  onDissolve,
}: {
  visible: boolean;
  close: () => void;
  editingGroup: ItemGroup | null;
  candidates: GroupLinkCandidate[];
  annual: boolean;
  onSave: (draft: {
    id?: string;
    name: string;
    icon?: Icon;
    itemIds: string[];
  }) => void;
  onDissolve?: (groupId: string) => void;
}) {
  const { tr } = useI18n();
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [selectedIcon, setSelectedIcon] = useState<Icon>("link-outline");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!visible) return;
    if (editingGroup) {
      setName(editingGroup.name);
      setNameTouched(true);
      setSelectedIcon(editingGroup.icon || "link-outline");
      setSelectedIds(editingGroup.itemIds);
    } else {
      setName("");
      setNameTouched(false);
      setSelectedIcon("link-outline");
      setSelectedIds([]);
    }
  }, [visible, editingGroup]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) => {
      const next = prev.includes(id)
        ? prev.filter((x) => x !== id)
        : [...prev, id];
      if (!nameTouched) {
        const titles = next
          .map((selId) => candidates.find((c) => c.id === selId)?.title || "")
          .filter(Boolean);
        const suggested = suggestGroupName(titles);
        if (suggested) setName(suggested);
      }
      return next;
    });
  };

  const selectedTotal = useMemo(() => {
    const selectedSet = new Set(selectedIds);
    return candidates
      .filter((c) => selectedSet.has(c.id))
      .reduce((sum, c) => sum + c.amount, 0);
  }, [candidates, selectedIds]);

  const canSave = name.trim().length > 0 && selectedIds.length >= 2;

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      id: editingGroup?.id,
      name: name.trim(),
      icon: selectedIcon,
      itemIds: selectedIds,
    });
    close();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <View style={S.flex}>
        <KeyboardAvoidingView
          style={[
            S.aboutRoot,
            modalHorizontalInsets,
            { paddingTop: insets.top + 12 },
          ]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable style={S.backdrop} onPress={close} />
          <View
            style={[
              S.aboutSheet,
              sheetContainerStyle,
              {
                maxHeight: "88%",
                paddingBottom: Math.max(20, insets.bottom + 12),
              },
            ]}
          >
            <SheetHandle />
            <View style={[S.modalHead, { alignItems: "center" }]}>
              <Text style={S.modalTitle}>
                {editingGroup
                  ? tr("Rediger samlegruppe", "Edit linked group")
                  : tr("Knytt poster sammen", "Link items together")}
              </Text>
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

            <Text style={styles.intro}>
              {tr(
                "Velg minst 2 poster som hører sammen. De vises i ett felles kort med samlet sum og kan utvides når som helst.",
                "Select at least 2 related items. They will appear in one combined card with a total and can be expanded anytime.",
              )}
            </Text>

            <Text style={styles.label}>
              {tr("Navn på samlegruppe", "Group name")}
            </Text>
            <TextInput
              value={name}
              onChangeText={(val) => {
                setName(val);
                setNameTouched(true);
              }}
              placeholder={tr("F.eks. Bolig, Bil eller Familie", "E.g. Home, Car, or Family")}
              placeholderTextColor={C.muted}
              style={styles.input}
              returnKeyType="done"
            />

            <Text style={styles.label}>
              {tr("Ikon", "Icon")}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.iconScroll}
              contentContainerStyle={styles.iconRow}
            >
              {GROUP_ICON_CHOICES.map((iconName) => {
                const active = selectedIcon === iconName;
                return (
                  <Pressable
                    key={iconName}
                    onPress={() => setSelectedIcon(iconName)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={tr("Velg gruppeikon", "Select group icon")}
                    style={({ pressed }) => [
                      styles.iconChoice,
                      active && styles.iconChoiceOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name={iconName}
                      size={18}
                      color={active ? C.white : C.green}
                    />
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.listHeaderRow}>
              <Text style={styles.label}>
                {tr("Velg poster", "Choose items")}
              </Text>
              <Text style={styles.selectionSummary}>
                {selectedIds.length > 0
                  ? `${countText(
                      selectedIds.length,
                      tr("valgt", "selected"),
                      tr("valgt", "selected"),
                    )} · ${kr(Math.round(selectedTotal))}/${annual ? tr("år", "yr") : tr("mnd", "mo")}`
                  : tr("Velg minst 2", "Pick at least 2")}
              </Text>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.listScroll}
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              {candidates.map((item) => {
                const checked = selectedIds.includes(item.id);
                const inOtherGroup =
                  item.existingGroupName &&
                  (!editingGroup ||
                    item.existingGroupName !== editingGroup.name);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => toggleId(item.id)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked }}
                    style={({ pressed }) => [
                      styles.row,
                      checked && styles.rowSelected,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View
                      style={[
                        styles.checkbox,
                        checked && styles.checkboxChecked,
                      ]}
                    >
                      {checked ? (
                        <Ionicons name="checkmark" size={14} color={C.white} />
                      ) : null}
                    </View>
                    <View style={S.flex}>
                      <Text style={styles.rowTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      {item.subtitle || inOtherGroup ? (
                        <Text style={styles.rowSub} numberOfLines={1}>
                          {[
                            item.subtitle || null,
                            inOtherGroup
                              ? tr(
                                  `I gruppen «${item.existingGroupName}»`,
                                  `In “${item.existingGroupName}”`,
                                )
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      ) : null}
                    </View>
                    <Text style={styles.rowAmount}>
                      {kr(Math.round(item.amount))}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={styles.footer}>
              <Pressable
                onPress={handleSave}
                disabled={!canSave}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.primary,
                  { marginTop: 0, opacity: canSave ? 1 : 0.45 },
                  pressed && S.pressedSoft,
                ]}
              >
                <Text style={S.primaryText}>
                  {editingGroup
                    ? tr("Lagre samlegruppe", "Save linked group")
                    : tr("Knytt sammen", "Link items")}
                </Text>
              </Pressable>

              {editingGroup && onDissolve ? (
                <Pressable
                  onPress={() => {
                    onDissolve(editingGroup.id);
                    close();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.dissolveBtn,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="unlink-outline" size={16} color={C.red} />
                  <Text style={styles.dissolveText}>
                    {tr("Løs opp samlegruppe", "Ungroup items")}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create(applyBrandTypography({
  intro: {
    fontSize: 12.5,
    lineHeight: 18,
    color: C.sub,
    marginBottom: 12,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: C.sub,
    marginBottom: 5,
  },
  input: {
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14.5,
    color: C.ink,
    marginBottom: 12,
  },
  iconScroll: {
    flexGrow: 0,
    marginBottom: 14,
  },
  iconRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 2,
  },
  iconChoice: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: C.pale,
    borderWidth: 1.25,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  iconChoiceOn: {
    backgroundColor: C.green,
    borderColor: C.green,
  },
  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 4,
  },
  selectionSummary: {
    fontSize: 12,
    fontWeight: "800",
    color: C.green,
  },
  listScroll: {
    maxHeight: 320,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: C.line,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 11,
    marginBottom: 7,
  },
  rowSelected: {
    backgroundColor: C.pale,
    borderColor: C.green,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: C.line,
    backgroundColor: C.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: C.green,
    borderColor: C.green,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: "800",
    color: C.ink,
  },
  rowSub: {
    fontSize: 11.5,
    color: C.sub,
    marginTop: 1,
  },
  rowAmount: {
    fontSize: 13.5,
    fontWeight: "800",
    color: C.ink,
  },
  footer: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
    gap: 8,
  },
  dissolveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
  },
  dissolveText: {
    fontSize: 13,
    fontWeight: "800",
    color: C.red,
  },
}));
