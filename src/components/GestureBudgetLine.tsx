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
  onPress,
  onEdit,
  onDelete,
}: {
  icon: Icon;
  name: string;
  sub: string;
  value: number;
  period?: string;
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { tr } = useI18n();
  const x = useRef(new Animated.Value(0)).current;
  const [openSide, setOpenSide] = useState<"edit" | "delete" | null>(null);
  const resolvedPeriod = period ?? tr("mnd", "mo");

  const close = () => {
    setOpenSide(null);
    Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
  };

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) =>
        Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderMove: (_, g) =>
        x.setValue(Math.max(-105, Math.min(105, g.dx))),
      onPanResponderRelease: (_, g) => {
        if (g.dx > 45) {
          setOpenSide("edit");
          Animated.spring(x, { toValue: 96, useNativeDriver: true }).start();
        } else if (g.dx < -45) {
          setOpenSide("delete");
          Animated.spring(x, { toValue: -96, useNativeDriver: true }).start();
        } else {
          close();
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

  const isOneTime = resolvedPeriod === "engang" || resolvedPeriod === "once";

  return (
    <View style={S.gestureWrap}>
      <Pressable onPress={runEdit} style={S.swipeEdit}>
        <Text style={S.swipeActionText}>{tr("Rediger", "Edit")}</Text>
      </Pressable>
      <Pressable onPress={runDelete} style={S.swipeDelete}>
        <Text style={S.swipeActionText}>{tr("Slett", "Delete")}</Text>
      </Pressable>
      <Animated.View
        {...pan.panHandlers}
        style={{ transform: [{ translateX: x }] }}
      >
        <Pressable
          onPress={openSide ? close : onPress}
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
              {isOneTime
                ? tr("enkeltpost", "one-time")
                : `${tr("per", "per")} ${resolvedPeriod}`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.green} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
