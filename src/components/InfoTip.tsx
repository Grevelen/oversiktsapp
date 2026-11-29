import { useState, type ReactNode } from "react";
import {
  LayoutAnimation,
  Pressable,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function InfoTipButton({
  open,
  onPress,
  accessibilityLabel,
}: {
  open: boolean;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        S.personHelpBtn,
        open && S.personHelpBtnOn,
        pressed && S.pressedSubtle,
      ]}
    >
      <Ionicons
        name="help-circle-outline"
        size={18}
        color={open ? C.green : C.muted}
      />
    </Pressable>
  );
}

export function InfoSectionHeader({
  title,
  titleStyle,
  containerStyle,
  infoTitle,
  infoText,
  infoAccessibilityLabel,
  right,
  children,
}: {
  title: string;
  titleStyle?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  infoTitle?: string;
  infoText?: string;
  infoAccessibilityLabel: string;
  right?: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((v) => !v);
  };

  return (
    <View style={containerStyle}>
      <View style={S.infoHeaderRow}>
        <View style={S.personHeaderLeft}>
          <Text style={[S.aboutTitle, { marginBottom: 0 }, titleStyle]}>
            {title}
          </Text>
          <InfoTipButton
            open={open}
            onPress={toggle}
            accessibilityLabel={infoAccessibilityLabel}
          />
        </View>
        {right}
      </View>
      {open ? (
        <View style={[S.personInfoCard, { marginTop: 8, marginBottom: 8 }]}>
          {infoTitle ? (
            <Text style={S.personInfoTitle}>{infoTitle}</Text>
          ) : null}
          {infoText ? <Text style={S.personInfoText}>{infoText}</Text> : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}
