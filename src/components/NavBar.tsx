import { Pressable, Text, View } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { BudgetType, Icon, Tab } from "../domain/types";
import { getCatalogTabs } from "../domain/catalogs";
import { useResponsiveLayout } from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { LiquidGlassView, useLiquidGlassMode } from "./LiquidGlass";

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
  const { insets, navHeight, navMaxWidth, usableWidth } = useResponsiveLayout();
  const { trTab, budgetType: ctxBudgetType } = useI18n();
  const glassMode = useLiquidGlassMode();
  const tabs = getCatalogTabs(budgetType ?? ctxBudgetType);
  const bottomOffset = Math.max(10, insets.bottom);

  return (
    <View
      pointerEvents="box-none"
      style={[
        S.navFloatingWrap,
        {
          bottom: bottomOffset,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <LiquidGlassView
        variant="nav"
        style={[
          S.nav,
          { height: navHeight },
          navMaxWidth
            ? {
                width: Math.min(usableWidth - 24, navMaxWidth),
                alignSelf: "center",
              }
            : null,
        ]}
      >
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
                isActive &&
                  (glassMode === "native" ? S.navItemOnGlass : S.navItemOn),
                pressed && S.pressedSubtle,
              ]}
            >
              {item.name === "Budsjett" || item.name === "Resultat" ? (
                <MaterialCommunityIcons
                  name={isActive ? "file-table" : "file-table-outline"}
                  size={21}
                  color={isActive ? C.dark : C.muted}
                />
              ) : (
                <Ionicons
                  name={isActive ? ACTIVE_TAB_ICONS[item.name] : item.icon}
                  size={20}
                  color={isActive ? C.dark : C.muted}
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
      </LiquidGlassView>
    </View>
  );
}
