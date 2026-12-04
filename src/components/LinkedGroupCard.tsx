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
  children: ReactNode;
}) {
  const { tr } = useI18n();
  const { isDragBlockingPress } = useDragScroll();

  const subtitle = `${countText(
    memberNames.length,
    tr("post", "item"),
    tr("poster", "items"),
  )} • ${memberNames.join(", ")}`;

  return (
    <View style={[styles.groupCard, expanded && styles.groupCardExpanded]}>
      <Pressable
        onPress={() => {
          if (isDragBlockingPress()) return;
          onToggleExpand();
        }}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          styles.groupHeader,
          pressed && S.pressedSubtle,
        ]}
      >
        <View style={styles.groupIcon}>
          <Ionicons
            name={icon || "link-outline"}
            size={18}
            color={C.green}
          />
        </View>
        <View style={[S.flex, { minWidth: 0 }]}>
          <View style={styles.titleRow}>
            <Text style={styles.groupTitle} numberOfLines={1}>
              {name}
            </Text>
          </View>
          <Text style={styles.groupSub} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        <View style={styles.amountCol}>
          <Text style={styles.groupAmount}>{kr(Math.round(totalAmount))}</Text>
          <Text style={styles.groupPeriod}>/{period}</Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={17}
          color={C.green}
        />
      </Pressable>

      {expanded ? (
        <View style={styles.expandedBody}>
          <View style={styles.membersWrap}>{children}</View>
          <View style={styles.groupFooter}>
            <Pressable
              onPress={onEditGroup}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.footerAction,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="create-outline" size={14} color={C.green} />
              <Text style={styles.footerActionText}>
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
}));
