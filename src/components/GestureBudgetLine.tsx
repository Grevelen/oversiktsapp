import { useRef, useState } from "react";
import { Animated, PanResponder, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon } from "../domain/types";
import { kr } from "../domain/formatters";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function GestureBudgetLine({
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
  const x = useRef(new Animated.Value(0)).current;
  const baseOffsetRef = useRef(0);
  const [openSide, setOpenSide] = useState<"edit" | "delete" | null>(null);
  const resolvedPeriod = period ?? tr("mnd", "mo");

  const snapTo = (target: number, side: "edit" | "delete" | null) => {
    baseOffsetRef.current = target;
    setOpenSide(side);
    Animated.spring(x, { toValue: target, useNativeDriver: true }).start();
  };

  const close = () => snapTo(0, null);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) => {
        const next = Math.max(-105, Math.min(105, baseOffsetRef.current + g.dx));
        x.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const total = baseOffsetRef.current + g.dx;
        if (total > 45) {
          snapTo(96, "edit");
        } else if (total < -45) {
          snapTo(-96, "delete");
        } else {
          snapTo(0, null);
        }
      },
    }),
  ).current;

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

  return (
    <View style={S.gestureWrap}>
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
        <Text style={S.swipeActionText}>{tr("Rediger", "Edit")}</Text>
      </Pressable>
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
        <Text style={S.swipeActionText}>{tr("Slett", "Delete")}</Text>
      </Pressable>
      <Animated.View
        {...pan.panHandlers}
        style={{ transform: [{ translateX: x }] }}
      >
        <Pressable
          onPress={openSide ? close : onPress}
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${kr(Math.round(value))}`}
          style={({ pressed }) => [
            S.budgetLine,
            S.swipeForeground,
            pressed && S.pressedSubtle,
          ]}
        >
          <View style={S.smallIcon}>
            <Ionicons name={icon} size={19} color={C.green} />
          </View>
          <View style={S.flex}>
            <Text style={S.cardTitle}>{name}</Text>
            {sub ? <Text style={S.cardSub}>{sub}</Text> : null}
          </View>
          <View style={S.right}>
            <Text style={S.value}>{kr(Math.round(value))}</Text>
            <Text style={S.per}>
              {oneTime ? tr("enkeltpost", "one-time") : `/${resolvedPeriod}`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.green} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
