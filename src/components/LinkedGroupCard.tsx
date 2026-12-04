import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  CustomSortOrders,
  Icon,
  ItemGroup,
  ItemGroupScope,
  PreferredSortModes,
  SortMode,
} from "../domain/types";
import { countText, kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import { useDragScroll } from "./DragScrollContext";

export type OrganizationProps = {
  itemGroups?: ItemGroup[];
  customSortOrders?: CustomSortOrders;
  sortPreferences?: PreferredSortModes;
  onSaveGroup: (draft: {
    id?: string;
    scope: ItemGroupScope;
    name: string;
    icon?: Icon;
    itemIds: string[];
  }) => void;
  onDissolveGroup: (groupId: string) => void;
  onChangeSort: (
    scope: ItemGroupScope,
    mode: SortMode,
    seedOrder?: string[],
  ) => void;
  onUpdateCustomOrder: (
    scope: ItemGroupScope,
    nextOrder: string[],
    activateCustom?: boolean,
  ) => void;
};

export function LinkedGroupCard({
  name,
  icon,
  memberNames,
  totalAmount,
  period,
  expanded,
  onToggleExpand,
  onEditGroup,
  onDissolveGroup,
  variant = "card",
  isFirst = false,
  accentColor = C.green,
  valueColor,
  children,
}: {
  name: string;
  icon?: Icon;
  memberNames: string[];
  totalAmount: number;
  period: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onEditGroup: () => void;
  onDissolveGroup: () => void;
  variant?: "card" | "ledger";
  isFirst?: boolean;
  accentColor?: string;
  valueColor?: string;
  children: ReactNode;
}) {
  const { tr } = useI18n();
  const { isDragBlockingPress } = useDragScroll();
  const isLedger = variant === "ledger";

  const subtitle = `${countText(
    memberNames.length,
    tr("post", "item"),
    tr("poster", "items"),
  )} • ${memberNames.join(", ")}`;

  return (
    <View
      style={
        isLedger
          ? [
              styles.ledgerGroupWrap,
              !isFirst && styles.ledgerGroupDivider,
              expanded && styles.ledgerGroupExpanded,
            ]
          : [styles.groupCard, expanded && styles.groupCardExpanded]
      }
    >
      <Pressable
        onPress={() => {
          if (isDragBlockingPress()) return;
          onToggleExpand();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          isLedger ? styles.ledgerGroupHeader : styles.groupHeader,
          pressed && S.pressedSubtle,
        ]}
      >
        {!isLedger ? (
          <View style={styles.groupIcon}>
            <Ionicons
              name={icon || "link-outline"}
              size={18}
              color={accentColor}
            />
          </View>
        ) : null}
        <View style={[S.flex, { minWidth: 0 }]}>
          <View style={styles.titleRow}>
            {isLedger ? (
              <Ionicons
                name={icon || "link-outline"}
                size={14}
                color={accentColor}
              />
            ) : null}
            <Text
              style={isLedger ? styles.ledgerGroupTitle : styles.groupTitle}
              numberOfLines={1}
            >
              {name}
            </Text>
          </View>
          <Text
            style={isLedger ? styles.ledgerGroupSub : styles.groupSub}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        </View>
        <View style={styles.amountCol}>
          <Text
            style={[
              isLedger ? styles.ledgerGroupAmount : styles.groupAmount,
              valueColor ? { color: valueColor } : null,
            ]}
          >
            {kr(Math.round(totalAmount))}
          </Text>
          <Text style={isLedger ? styles.ledgerGroupPeriod : styles.groupPeriod}>
            /{period}
          </Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={isLedger ? 15 : 17}
          color={isLedger ? C.sub : accentColor}
        />
      </Pressable>

      {expanded ? (
        <View
          style={
            isLedger ? styles.ledgerExpandedBody : styles.expandedBody
          }
        >
          <View
            style={isLedger ? styles.ledgerMembersWrap : styles.membersWrap}
          >
            {children}
          </View>
          <View
            style={isLedger ? styles.ledgerGroupFooter : styles.groupFooter}
          >
            <Pressable
              onPress={onEditGroup}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.footerAction,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="create-outline" size={14} color={accentColor} />
              <Text
                style={[styles.footerActionText, { color: accentColor }]}
              >
                {tr("Rediger gruppe", "Edit group")}
              </Text>
            </Pressable>
            <Pressable
              onPress={onDissolveGroup}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.footerAction,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="unlink-outline" size={14} color={C.muted} />
              <Text style={styles.footerActionMuted}>
                {tr("Løs opp", "Ungroup")}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create(applyBrandTypography({
  groupCard: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: "rgba(11, 107, 80, 0.24)",
    borderRadius: 18,
    marginBottom: 9,
    overflow: "hidden",
  },
  groupCardExpanded: {
    backgroundColor: C.surfaceStrong,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingVertical: 12,
    paddingHorizontal: 13,
  },
  groupIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.pale,
    alignItems: "center",
    justifyContent: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  groupTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: C.ink,
    flexShrink: 1,
  },
  groupSub: {
    fontSize: 12,
    color: C.sub,
    marginTop: 2,
  },
  amountCol: {
    alignItems: "flex-end",
  },
  groupAmount: {
    fontSize: 14.5,
    fontWeight: "900",
    color: C.ink,
  },
  groupPeriod: {
    fontSize: 11,
    color: C.muted,
    marginTop: 1,
  },
  expandedBody: {
    paddingHorizontal: 10,
    paddingBottom: 10,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
  },
  membersWrap: {
    paddingTop: 6,
  },
  groupFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 6,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
    marginTop: 2,
  },
  footerAction: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  footerActionText: {
    fontSize: 12,
    fontWeight: "800",
    color: C.green,
  },
  footerActionMuted: {
    fontSize: 12,
    fontWeight: "700",
    color: C.muted,
  },
  ledgerGroupWrap: {
    backgroundColor: C.surface,
  },
  ledgerGroupDivider: {
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
  },
  ledgerGroupExpanded: {
    backgroundColor: "#F8FAF8",
  },
  ledgerGroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  ledgerGroupTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: C.ink,
    flexShrink: 1,
  },
  ledgerGroupSub: {
    fontSize: 13,
    color: C.muted,
    marginTop: 2,
  },
  ledgerGroupAmount: {
    fontSize: 15,
    fontWeight: "700",
    color: C.ink,
    fontVariant: ["tabular-nums"],
  },
  ledgerGroupPeriod: {
    fontSize: 12.5,
    color: C.muted,
    marginTop: 1,
  },
  ledgerExpandedBody: {
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
    backgroundColor: "#F8FAF8",
  },
  ledgerMembersWrap: {
    paddingLeft: 12,
  },
  ledgerGroupFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 6,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderTopColor: C.cardHairline,
  },
}));
