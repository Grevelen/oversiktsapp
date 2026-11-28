import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Tab } from "../domain/types";
import { TABS } from "../domain/catalogs";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function NavBar({
  active,
  go,
}: {
  active: Tab;
  go: (tab: Tab) => void;
}) {
  return (
    <View style={S.nav}>
      {TABS.map((item) => (
        <Pressable
          key={item.name}
          onPress={() => go(item.name)}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === item.name }}
          accessibilityLabel={item.name}
          style={[S.navItem, active === item.name && S.navItemOn]}
        >
          <Ionicons
            name={item.icon}
            size={21}
            color={active === item.name ? C.green : C.muted}
          />
          <Text
            numberOfLines={1}
            style={[S.navText, active === item.name && S.navOn]}
          >
            {item.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
