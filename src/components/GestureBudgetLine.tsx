import { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon } from "../domain/types";
import { kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import { useDragScroll } from "./DragScrollContext";

const ACTION_WIDTH = 92;
const MAX_PULL = 112;

function rubberBand(raw: number): number {
  const abs = Math.abs(raw);
  if (abs <= ACTION_WIDTH) return raw;
  const extra = abs - ACTION_WIDTH;
  const damped = ACTION_WIDTH + Math.min(MAX_PULL - ACTION_WIDTH, extra * 0.25);
  return raw < 0 ? -damped : damped;
}

export function GestureBudgetLine({
  rowId,
  openRowId,
  onOpenRow,
  editMode = false,
  variant = "card",
  isFirst = false,
  valueColor,
  icon,
  name,
  sub,
  value,
  period,
  isOneTime,
  onPress,
  onEdit,
  onDelete,
}: {
  rowId?: string;
  openRowId?: string | null;
  onOpenRow?: (id: string | null) => void;
  editMode?: boolean;
  variant?: "card" | "ledger";
  isFirst?: boolean;
  valueColor?: string;
  icon: Icon;
  name: string;
  sub: string;
  value: number;
  period?: string;
  isOneTime?: boolean;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { tr } = useI18n();
  const { isDragBlockingPress } = useDragScroll();
  const x = useRef(new Animated.Value(0)).current;
  const baseOffsetRef = useRef(0);
  const openSideRef = useRef<"edit" | "delete" | null>(null);
  const editModeRef = useRef(editMode);
  editModeRef.current = editMode;
  const rowIdRef = useRef(rowId);
  rowIdRef.current = rowId;
  const onOpenRowRef = useRef(onOpenRow);
  onOpenRowRef.current = onOpenRow;

  const [openSide, setOpenSide] = useState<"edit" | "delete" | null>(null);
  const resolvedPeriod = period ?? tr("mnd", "mo");

  const snapTo = (target: number, side: "edit" | "delete" | null) => {
    baseOffsetRef.current = target;
    openSideRef.current = side;
    setOpenSide(side);
    if (side !== null && rowIdRef.current) {
      onOpenRowRef.current?.(rowIdRef.current);
    } else if (side === null && rowIdRef.current) {
      // Only clear if we were the active open row; parent checks match or handles null.
      onOpenRowRef.current?.(null);
    }
    Animated.spring(x, {
      toValue: target,
      damping: 26,
      stiffness: 320,
      mass: 0.85,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  };

  const closeSilently = () => {
    baseOffsetRef.current = 0;
    openSideRef.current = null;
    setOpenSide(null);
    Animated.spring(x, {
      toValue: 0,
      damping: 26,
      stiffness: 320,
      mass: 0.85,
      overshootClamping: true,
      useNativeDriver: true,
    }).start();
  };

  const close = () => snapTo(0, null);

  // Close this row smoothly whenever another row opens or editMode is turned on.
  useEffect(() => {
    if (editMode && openSideRef.current !== null) {
      closeSilently();
      return;
    }
    if (
      rowId &&
      openRowId !== undefined &&
      openRowId !== rowId &&
      openSideRef.current !== null
    ) {
      closeSilently();
    }
  }, [editMode, openRowId, rowId]);

  useEffect(() => {
    return () => {
      x.stopAnimation();
    };
  }, [x]);

  const settle = (dx: number, vx: number) => {
    const start = baseOffsetRef.current;
    const total = start + dx;

    // If currently open, make closing effortless via either distance or a light flick.
    if (start > 0) {
      if (dx < -22 || vx < -0.3) {
        snapTo(0, null);
      } else {
        snapTo(ACTION_WIDTH, "edit");
      }
      return;
    }
    if (start < 0) {
      if (dx > 22 || vx > 0.3) {
        snapTo(0, null);
      } else {
        snapTo(-ACTION_WIDTH, "delete");
      }
      return;
    }

    // Starting from closed: snap strictly to open or closed (never halfway).
    if (total > 42 || (total > 18 && vx > 0.35)) {
      snapTo(ACTION_WIDTH, "edit");
    } else if (total < -42 || (total < -18 && vx < -0.35)) {
      snapTo(-ACTION_WIDTH, "delete");
    } else {
      snapTo(0, null);
    }
  };

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          !editModeRef.current &&
          Math.abs(g.dx) > 10 &&
          Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderGrant: () => {
          x.stopAnimation((val) => {
            baseOffsetRef.current = val;
          });
          if (rowIdRef.current) {
            onOpenRowRef.current?.(rowIdRef.current);
          }
        },
        onPanResponderMove: (_, g) => {
          const next = rubberBand(baseOffsetRef.current + g.dx);
          x.setValue(next);
        },
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          settle(g.dx, g.vx);
        },
        onPanResponderTerminate: (_, g) => {
          // Guarantee the row NEVER stays stuck halfway if the gesture is interrupted.
          settle(g.dx, g.vx);
        },
      }),
    [x],
  );

  const editOpacity = useMemo(
    () =>
      x.interpolate({
        inputRange: [0, 10, 52],
        outputRange: [0, 0.2, 1],
        extrapolate: "clamp",
      }),
    [x],
  );

  const deleteOpacity = useMemo(
    () =>
      x.interpolate({
        inputRange: [-52, -10, 0],
        outputRange: [1, 0.2, 0],
        extrapolate: "clamp",
      }),
    [x],
  );

  const runEdit = () => {
    close();
    onEdit();
  };

  const runDelete = () => {
    close();
    onDelete();
  };

  const oneTime =
    isOneTime ?? (resolvedPeriod === "engang" || resolvedPeriod === "once");
  const isLedger = variant === "ledger";

  return (
    <View
      style={
        isLedger
          ? [LS.ledgerWrap, !isFirst && LS.ledgerDivider]
          : S.gestureWrap
      }
    >
      {!editMode ? (
        <>
          <Animated.View
            pointerEvents={openSide === "edit" ? "auto" : "none"}
            style={[S.swipeEditWrap, { opacity: editOpacity }]}
          >
            <Pressable
              onPress={runEdit}
              accessibilityRole="button"
              accessibilityLabel={`${tr("Rediger", "Edit")} ${name}`}
              accessibilityElementsHidden={openSide !== "edit"}
              importantForAccessibility={
                openSide === "edit" ? "yes" : "no-hide-descendants"
              }
              style={({ pressed }) => [S.swipeEdit, pressed && S.pressedSoft]}
            >
              <Ionicons name="pencil-outline" size={16} color={C.white} />
              <Text style={S.swipeActionText}>{tr("Rediger", "Edit")}</Text>
            </Pressable>
          </Animated.View>
          <Animated.View
            pointerEvents={openSide === "delete" ? "auto" : "none"}
            style={[S.swipeDeleteWrap, { opacity: deleteOpacity }]}
          >
            <Pressable
              onPress={runDelete}
              accessibilityRole="button"
              accessibilityLabel={`${tr("Slett", "Delete")} ${name}`}
              accessibilityElementsHidden={openSide !== "delete"}
              importantForAccessibility={
                openSide === "delete" ? "yes" : "no-hide-descendants"
              }
              style={({ pressed }) => [S.swipeDelete, pressed && S.pressedSoft]}
            >
              <Ionicons name="trash-outline" size={16} color={C.white} />
              <Text style={S.swipeActionText}>{tr("Slett", "Delete")}</Text>
            </Pressable>
          </Animated.View>
        </>
      ) : null}
      <Animated.View
        {...(editMode ? {} : pan.panHandlers)}
        style={{ transform: [{ translateX: x }] }}
      >
        <Pressable
          onPress={() => {
            if (isDragBlockingPress()) return;
            if (editMode) onEdit();
            else if (openSide) close();
            else onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${kr(Math.round(value))}`}
          style={({ pressed }) => [
            isLedger ? LS.ledgerRow : S.budgetLine,
            !isLedger && S.swipeForeground,
            pressed && S.pressedSubtle,
          ]}
        >
          {!isLedger ? (
            <View style={S.smallIcon}>
              <Ionicons name={icon} size={19} color={C.green} />
            </View>
          ) : null}
          <View style={isLedger ? LS.ledgerLeft : S.flex}>
            <Text
              numberOfLines={isLedger ? 1 : undefined}
              style={isLedger ? LS.ledgerTitle : S.cardTitle}
            >
              {name}
            </Text>
            {sub ? (
              <Text
                numberOfLines={isLedger ? 1 : undefined}
                style={isLedger ? LS.ledgerSub : S.cardSub}
              >
                {sub}
              </Text>
            ) : null}
          </View>
          {editMode ? (
            <View style={S.rowEditActions}>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  onEdit();
                }}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`${tr("Rediger", "Edit")} ${name}`}
                style={({ pressed }) => [
                  S.rowEditBtn,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="pencil-outline" size={17} color={C.green} />
              </Pressable>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation();
                  onDelete();
                }}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`${tr("Slett", "Delete")} ${name}`}
                style={({ pressed }) => [
                  S.rowDeleteBtn,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="trash-outline" size={17} color={C.red} />
              </Pressable>
            </View>
          ) : isLedger ? (
            <View style={LS.ledgerRight}>
              <Text
                style={[
                  LS.ledgerValue,
                  valueColor ? { color: valueColor } : null,
                ]}
              >
                {kr(Math.round(value))}
              </Text>
              <Text style={LS.ledgerUnit}>
                {oneTime ? tr("engang", "once") : `/${resolvedPeriod}`}
              </Text>
            </View>
          ) : (
            <>
              <View style={S.right}>
                <Text
                  style={[
                    S.value,
                    valueColor ? { color: valueColor } : null,
                  ]}
                >
                  {kr(Math.round(value))}
                </Text>
                <Text style={S.per}>
                  {oneTime
                    ? tr("enkeltpost", "one-time")
                    : `/${resolvedPeriod}`}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.green} />
            </>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const LS = StyleSheet.create(
  applyBrandTypography({
    ledgerWrap: {
      position: "relative",
      overflow: "hidden",
    },
    ledgerDivider: {
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    ledgerRow: {
      backgroundColor: C.surface,
      paddingHorizontal: 15,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
    },
    ledgerLeft: {
      flex: 1,
      minWidth: 0,
    },
    ledgerTitle: {
      fontSize: 15,
      fontWeight: "600",
      color: C.ink,
    },
    ledgerSub: {
      fontSize: 13,
      color: C.muted,
      marginTop: 2,
    },
    ledgerRight: {
      alignItems: "flex-end",
      flexShrink: 0,
    },
    ledgerValue: {
      fontSize: 15,
      fontWeight: "700",
      color: C.ink,
      fontVariant: ["tabular-nums"],
    },
    ledgerUnit: {
      fontSize: 12.5,
      color: C.muted,
      marginTop: 1,
    },
  }),
);
