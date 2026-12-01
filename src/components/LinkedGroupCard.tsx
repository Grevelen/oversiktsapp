import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  CustomSortOrders,
  ItemGroup,
  ItemGroupScope,
  PreferredSortModes,
  SortMode,
} from "../domain/types";
import { countText, kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export type OrganizationProps = {
  itemGroups?: ItemGroup[];
  customSortOrders?: CustomSortOrders;
  sortPreferences?: PreferredSortModes;
  onSaveGroup: (draft: {
    id?: string;
    scope: ItemGroupScope;
    name: string;
    itemIds: string[];
  }) => void;
  onDissolveGroup: (groupId: string) => void;
  onChangeSort: (
    scope: ItemGroupScope,
    mode: SortMode,
    seedOrder?: string[],
  ) => void;
  onUpdateCustomOrder: (scope: ItemGroupScope, nextOrder: string[]) => void;
};

export function ReorderControls({
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
}: {
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) {
  const { tr } = useI18n();
  return (
    <View style={styles.reorderCol}>
      <Pressable
        onPress={onMoveUp}
        disabled={!canMoveUp}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={tr("Flytt opp", "Move up")}
        style={({ pressed }) => [
          styles.reorderBtn,
          !canMoveUp && styles.reorderBtnDisabled,
          pressed && canMoveUp && S.pressedSoft,
        ]}
      >
        <Ionicons
          name="chevron-up"
          size={17}
          color={canMoveUp ? C.green : C.line}
        />
      </Pressable>
      <Pressable
        onPress={onMoveDown}
        disabled={!canMoveDown}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityLabel={tr("Flytt ned", "Move down")}
        style={({ pressed }) => [
          styles.reorderBtn,
          !canMoveDown && styles.reorderBtnDisabled,
          pressed && canMoveDown && S.pressedSoft,
        ]}
      >
        <Ionicons
          name="chevron-down"
          size={17}
          color={canMoveDown ? C.green : C.line}
        />
      </Pressable>
    </View>
  );
}

export function ReorderItemWrapper({
  reordering,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  children,
}: {
  reordering: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  children: ReactNode;
}) {
  if (!reordering) return <>{children}</>;
  return (
    <View style={styles.reorderRowWrap}>
      <View style={S.flex}>{children}</View>
      <ReorderControls
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      />
    </View>
  );
}

export function LinkedGroupCard({
  name,
  memberNames,
  totalAmount,
  period,
  expanded,
  onToggleExpand,
  onEditGroup,
  onDissolveGroup,
  reordering = false,
  canMoveUp = false,
  canMoveDown = false,
  onMoveUp,
  onMoveDown,
  children,
}: {
  name: string;
  memberNames: string[];
  totalAmount: number;
  period: string;
  expanded: boolean;
  onToggleExpand: () => void;
  onEditGroup: () => void;
  onDissolveGroup: () => void;
  reordering?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  children: ReactNode;
}) {
  const { tr } = useI18n();

  const subtitle = `${countText(
    memberNames.length,
    tr("post", "item"),
    tr("poster", "items"),
  )} • ${memberNames.join(", ")}`;

  const card = (
    <View style={[styles.groupCard, expanded && styles.groupCardExpanded]}>
      <Pressable
        onPress={onToggleExpand}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          styles.groupHeader,
          pressed && S.pressedSubtle,
        ]}
      >
        <View style={styles.groupIcon}>
          <Ionicons name="link-outline" size={18} color={C.green} />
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

  if (!reordering || !onMoveUp || !onMoveDown) {
    return card;
  }

  return (
    <View style={styles.reorderRowWrap}>
      <View style={S.flex}>{card}</View>
      <ReorderControls
        canMoveUp={canMoveUp}
        canMoveDown={canMoveDown}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  groupCard: {
    backgroundColor: C.surface,
    borderWidth: 1.25,
    borderColor: "rgba(12, 98, 78, 0.28)",
    borderRadius: 17,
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
  reorderRowWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  reorderCol: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    marginBottom: 9,
  },
  reorderBtn: {
    width: 30,
    height: 28,
    borderRadius: 9,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    alignItems: "center",
    justifyContent: "center",
  },
  reorderBtnDisabled: {
    opacity: 0.4,
  },
});
