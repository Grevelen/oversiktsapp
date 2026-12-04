import { Modal, Platform, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { BudgetItem, FormKind, Icon } from "../domain/types";
import { kr } from "../domain/formatters";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { SheetHandle } from "./Common";
import { GlassCloseButton } from "./LiquidGlass";

export function QuickAddModal({
  visible,
  close,
  onSelectKind,
  onQuickOneTime,
  onOpenCommand,
  recentOneTime,
  onRepeatRecent,
}: {
  visible: boolean;
  close: () => void;
  onSelectKind: (kind: Exclude<FormKind, null>) => void;
  onQuickOneTime: () => void;
  onOpenCommand?: () => void;
  recentOneTime: BudgetItem[];
  onRepeatRecent: (item: BudgetItem) => void;
}) {
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const { tr, trCat, isBusiness } = useI18n();

  const transitionTo = (fn: () => void) => {
    close();
    if (Platform.OS === "ios") {
      setTimeout(fn, 180);
    } else {
      fn();
    }
  };

  const actions: {
    id: string;
    icon: Icon;
    title: string;
    sub: string;
    onPress: () => void;
  }[] = isBusiness
    ? [
        {
          id: "income",
          icon: "trending-up-outline",
          title: tr("Inntekt / faktura", "Revenue / invoice"),
          sub: tr("Salg, fast avtale eller oppdrag", "Sales, retainer, or invoice"),
          onPress: () => transitionTo(() => onSelectKind("income")),
        },
        {
          id: "expense",
          icon: "card-outline",
          title: tr("Driftskostnad", "Operating cost"),
          sub: tr("Lønn, lokaler, varekjøp m.m.", "Payroll, rent, inventory, etc."),
          onPress: () => transitionTo(() => onSelectKind("expense")),
        },
        {
          id: "once",
          icon: "flash-outline",
          title: tr("Enkeltkjøp", "One-time cost"),
          sub: tr("Engangskostnad i valgt måned", "Single cost this month"),
          onPress: () => transitionTo(onQuickOneTime),
        },
        {
          id: "subscription",
          icon: "layers-outline",
          title: tr("Programvare / avtale", "Software / service"),
          sub: tr("Fiken, M365, sky, telefoni", "Accounting, SaaS, cloud"),
          onPress: () => transitionTo(() => onSelectKind("subscription")),
        },
        {
          id: "goal",
          icon: "wallet-outline",
          title: tr("Skatt, MVA & buffer", "Tax, VAT & reserve"),
          sub: tr("Skattekonto, MVA, driftsbuffer", "Tax account, VAT, buffer"),
          onPress: () => transitionTo(() => onSelectKind("goal")),
        },
        {
          id: "insurance",
          icon: "shield-checkmark-outline",
          title: tr("Bedriftsforsikring", "Business insurance"),
          sub: tr("Yrkesskade, ansvar, bedrift", "Workers' comp, liability"),
          onPress: () => transitionTo(() => onSelectKind("insurance")),
        },
      ]
    : [
        {
          id: "income",
          icon: "cash-outline",
          title: tr("Inntekt", "Income"),
          sub: tr("Lønn, tillegg eller utbetaling", "Salary, bonus, or payout"),
          onPress: () => transitionTo(() => onSelectKind("income")),
        },
        {
          id: "expense",
          icon: "card-outline",
          title: tr("Utgift", "Expense"),
          sub: tr("Bolig, mat, transport m.m.", "Housing, food, transport, etc."),
          onPress: () => transitionTo(() => onSelectKind("expense")),
        },
        {
          id: "insurance",
          icon: "shield-checkmark-outline",
          title: tr("Forsikring", "Insurance"),
          sub: tr("Bil, innbo, reise m.m.", "Car, home, travel, etc."),
          onPress: () => transitionTo(() => onSelectKind("insurance")),
        },
        {
          id: "subscription",
          icon: "repeat-outline",
          title: tr("Abonnement", "Subscription"),
          sub: tr("Strømming, mobil, trening", "Streaming, mobile, gym"),
          onPress: () => transitionTo(() => onSelectKind("subscription")),
        },
        {
          id: "goal",
          icon: "flag-outline",
          title: tr("Sparing", "Savings"),
          sub: tr("Buffer, fond eller sparemål", "Emergency fund, funds, goal"),
          onPress: () => transitionTo(() => onSelectKind("goal")),
        },
        {
          id: "once",
          icon: "flash-outline",
          title: tr("Enkeltpost", "One-time expense"),
          sub: tr("Engangsutgift denne måneden", "Single expense this month"),
          onPress: () => transitionTo(onQuickOneTime),
        },
      ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <View
        style={[
          S.sortModalRoot,
          modalHorizontalInsets,
          { paddingTop: insets.top + 12 },
        ]}
      >
        <Pressable style={S.sortBackdrop} onPress={close} />
        <View
          style={[
            S.sortSheet,
            sheetContainerStyle,
            {
              maxHeight: "90%",
              paddingBottom: Math.max(24, insets.bottom + 14),
            },
          ]}
        >
          <SheetHandle />
          <View style={S.sortSheetHead}>
            <Text style={S.sortSheetTitle}>
              {tr("Hurtigvalg", "Quick add")}
            </Text>
            <GlassCloseButton
              onPress={close}
              accessibilityLabel={tr("Lukk", "Close")}
            />
          </View>

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
          {onOpenCommand ? (
            <Pressable
              onPress={() => transitionTo(onOpenCommand)}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.bentoActionRow,
                {
                  paddingVertical: 13,
                  marginBottom: 12,
                  borderColor: "rgba(11, 107, 80, 0.22)",
                  backgroundColor: C.pale,
                },
                pressed && S.pressedSoft,
              ]}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 11,
                  flex: 1,
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: C.dark,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Ionicons name="terminal-outline" size={17} color={C.white} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    numberOfLines={1}
                    style={[S.insightsToggleText, { color: C.dark }]}
                  >
                    {tr(
                      "Skriv kommando eller simuler hva-hvis",
                      "Type command or run what-if",
                    )}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{ fontSize: 12, color: C.sub, marginTop: 1 }}
                  >
                    {tr(
                      "F.eks. «Strøm 1 800/mnd» eller «Hva hvis lønn +3 000?»",
                      "E.g. “Electricity 1 800/mo” or “What if income +3 000?”",
                    )}
                  </Text>
                </View>
              </View>
              <Ionicons name="chevron-forward" size={17} color={C.green} />
            </Pressable>
          ) : null}

          {recentOneTime.length > 0 ? (
            <View style={S.quickRepeatSection}>
              <Text style={S.quickRepeatLabel}>
                {tr("Gjenta nylig enkeltpost", "Repeat recent one-time")}
              </Text>
              <View style={S.quickRepeatRow}>
                {recentOneTime.slice(0, 3).map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => transitionTo(() => onRepeatRecent(item))}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      S.quickRepeatChip,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons name="refresh-outline" size={14} color={C.green} />
                    <Text numberOfLines={1} style={S.quickRepeatChipText}>
                      {trCat(item.name)} • {kr(Math.round(item.monthly))}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={S.quickAddGrid}>
            {actions.map((a) => (
              <Pressable
                key={a.id}
                onPress={a.onPress}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.quickAddTile,
                  pressed && S.pressedSoft,
                ]}
              >
                <View style={S.quickAddIcon}>
                  <Ionicons name={a.icon} size={20} color={C.green} />
                </View>
                <Text numberOfLines={1} style={S.quickAddTitle}>
                  {a.title}
                </Text>
                <Text numberOfLines={1} style={S.quickAddSub}>
                  {a.sub}
                </Text>
              </Pressable>
            ))}
          </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
