import { useRef, useState } from "react";
import { Animated, PanResponder, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon } from "../domain/types";
import { kr } from "../domain/formatters";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function GestureBudgetLine({
  icon,
  name,
  sub,
  value,
  period = "mnd",
  onPress,
  onEdit,
  onDelete,
}: {
  icon: Icon;
  name: string;
  sub: string;
  value: number;
  period?: "mnd" | "år" | "engang";
  onPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const [openSide, setOpenSide] = useState<"edit" | "delete" | null>(null);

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

  return (
    <View style={S.gestureWrap}>
      <Pressable onPress={runEdit} style={S.swipeEdit}>
        <Text style={S.swipeActionText}>Rediger</Text>
      </Pressable>
      <Pressable onPress={runDelete} style={S.swipeDelete}>
        <Text style={S.swipeActionText}>Slett</Text>
      </Pressable>
      <Animated.View
        {...pan.panHandlers}
        style={{ transform: [{ translateX: x }] }}
      >
        <Pressable
          onPress={openSide ? close : onPress}
          style={[S.budgetLine, S.swipeForeground]}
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
              {period === "engang" ? "enkeltpost" : `per ${period}`}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={C.green} />
        </Pressable>
      </Animated.View>
    </View>
  );
}
