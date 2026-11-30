import { Pressable, Text, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { Icon, Tab } from "../domain/types";
import { TABS } from "../domain/catalogs";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const ACTIVE_TAB_ICONS: Record<Tab, Icon> = {
  Oversikt: "home",
  Budsjett: "document-text",
  Forsikringer: "shield-checkmark",
  Abonnement: "repeat",
  Sparing: "flag",
};

export function NavBar({
  active,
  go,
}: {
  active: Tab;
  go: (tab: Tab) => void;
}) {
  const { trTab } = useI18n();

  return (
    <View style={S.nav}>
      {TABS.map((item) => {
        const isActive = active === item.name;
        const label = trTab(item.name);
        return (
          <Pressable
            key={item.name}
            onPress={() => go(item.name)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={label}
            style={({ pressed }) => [
              S.navItem,
              isActive && S.navItemOn,
              pressed && S.pressedSubtle,
            ]}
          >
            {item.name === "Budsjett" ? (
              <MaterialCommunityIcons
                name={isActive ? "file-table" : "file-table-outline"}
                size={22}
                color={isActive ? C.green : C.muted}
              />
            ) : (
              <Ionicons
                name={isActive ? ACTIVE_TAB_ICONS[item.name] : item.icon}
                size={21}
                color={isActive ? C.green : C.muted}
              />
            )}
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
              style={[S.navText, isActive && S.navOn]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
