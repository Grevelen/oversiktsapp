import { Pressable, Text, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { BudgetType, Icon, Tab } from "../domain/types";
import { getCatalogTabs } from "../domain/catalogs";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const ACTIVE_TAB_ICONS: Record<Tab, Icon> = {
  Oversikt: "home",
  Budsjett: "document-text",
  Resultat: "document-text",
  Inntekter: "trending-up",
  Avtaler: "layers",
  Likviditet: "wallet",
  Forsikringer: "shield-checkmark",
  Abonnement: "repeat",
  Sparing: "flag",
};

export function NavBar({
  active,
  budgetType,
  go,
}: {
  active: Tab;
  budgetType?: BudgetType;
  go: (tab: Tab) => void;
}) {
  const { trTab, budgetType: ctxBudgetType } = useI18n();
  const tabs = getCatalogTabs(budgetType ?? ctxBudgetType);

  return (
    <View style={S.nav}>
      {tabs.map((item) => {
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
            {item.name === "Budsjett" || item.name === "Resultat" ? (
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
