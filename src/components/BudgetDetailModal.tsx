import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon } from "../domain/types";
import { fmtPct, kr } from "../domain/formatters";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";
import { SheetHandle } from "./Common";
import { GlassCloseButton } from "./LiquidGlass";

export type DetailTone = "income" | "expense" | "debt" | "saving" | "neutral";

export type DetailSection = {
  title?: string;
  rows: { label: string; value: string }[];
};

export type SelectedBudgetDetail = {
  tone?: DetailTone;
  kicker?: string;
  subtitle?: string;
  icon?: Icon;
  title: string;
  category: string;
  monthly: number;
  share?: number;
  isOneTime?: boolean;
  debtSplit?: { interestPct: number; principalPct: number };
  details: { label: string; value: string }[];
  sections?: DetailSection[];
  note?: string;
  footerHint?: string;
  onEdit?: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  onOpenTab?: { label: string; onPress: () => void };
};

const TONE_PALETTE: Record<
  DetailTone,
  { accent: string; tint: string; border: string }
> = {
  income: {
    accent: C.green,
    tint: C.pale,
    border: "rgba(11, 107, 80, 0.24)",
  },
  expense: {
    accent: C.red,
    tint: C.redPale,
    border: "rgba(179, 58, 58, 0.24)",
  },
  debt: {
    accent: C.amber,
    tint: C.amberPale,
    border: "rgba(148, 95, 11, 0.24)",
  },
  saving: {
    accent: C.savingBlue,
    tint: "#E7F2F7",
    border: "rgba(31, 94, 122, 0.24)",
  },
  neutral: {
    accent: C.green,
    tint: C.pale,
    border: "rgba(11, 107, 80, 0.20)",
  },
};

function formatCalmLabel(raw?: string): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const isAllCaps =
    trimmed === trimmed.toUpperCase() && trimmed !== trimmed.toLowerCase();
  if (!isAllCaps) return trimmed;
  const lower = trimmed.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

export function BudgetDetailModal({
  selected,
  annual = false,
  close,
}: {
  selected: SelectedBudgetDetail | null;
  annual?: boolean;
  close: () => void;
}) {
  const { tr, trCat, locale } = useI18n();
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();

  const hasPartialShare =
    selected !== null &&
    typeof selected.share === "number" &&
    selected.share > 0 &&
    selected.share < 100;

  const deferAfterClose = (fn?: () => void) => {
    close();
    if (!fn) return;
    if (Platform.OS === "ios") {
      setTimeout(fn, 180);
    } else {
      fn();
    }
  };

  const tone = TONE_PALETTE[selected?.tone ?? "neutral"];

  const primaryAmount = selected
    ? Math.round(
        selected.isOneTime
          ? selected.monthly
          : selected.monthly * (annual ? 12 : 1),
      )
    : 0;

  const secondaryAmount = selected
    ? Math.round(annual ? selected.monthly : selected.monthly * 12)
    : 0;

  const subtitleText = (() => {
    if (!selected) return "";
    if (selected.subtitle) return selected.subtitle;
    const calmKicker = formatCalmLabel(
      selected.kicker || tr("Budsjettpost", "Budget item"),
    );
    const catLabel = selected.category ? trCat(selected.category) : "";
    if (
      !catLabel ||
      catLabel.toLowerCase() === calmKicker.toLowerCase() ||
      catLabel.toLowerCase() === selected.title.trim().toLowerCase()
    ) {
      return calmKicker;
    }
    return `${calmKicker} · ${catLabel}`;
  })();

  const shareRow =
    selected && hasPartialShare
      ? {
          label: tr("Valgt andel", "Selected share"),
          value: `${fmtPct(selected.share!, locale)} (${kr(
            Math.round(
              selected.monthly *
                (selected.share! / 100) *
                (!selected.isOneTime && annual ? 12 : 1),
            ),
          )}${
            selected.isOneTime
              ? ""
              : annual
                ? `/${tr("år", "yr")}`
                : `/${tr("mnd", "mo")}`
          })`,
        }
      : null;

  const normalizedSections: DetailSection[] = (() => {
    if (!selected) return [];
    if (selected.sections && selected.sections.length > 0) {
      const cleaned = selected.sections.filter((sec) => sec.rows.length > 0);
      if (shareRow && cleaned.length > 0) {
        return [
          { ...cleaned[0], rows: [shareRow, ...cleaned[0].rows] },
          ...cleaned.slice(1),
        ];
      }
      if (shareRow) return [{ rows: [shareRow] }];
      return cleaned;
    }
    const rows = [
      ...(shareRow ? [shareRow] : []),
      ...selected.details,
    ];
    return rows.length > 0 ? [{ rows }] : [];
  })();

  const hasActions = Boolean(selected?.onEdit || selected?.onDelete);

  return (
    <Modal
      visible={!!selected}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <View style={[S.sortModalRoot, modalHorizontalInsets]}>
        <Pressable style={S.sortBackdrop} onPress={close} />
        {selected ? (
          <View style={[DS.sheet, sheetContainerStyle]}>
            <View style={DS.topBar}>
              <SheetHandle />
              <View style={DS.closeRow}>
                <GlassCloseButton
                  onPress={close}
                  accessibilityLabel={tr("Lukk", "Close")}
                />
              </View>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[
                DS.scrollContent,
                !hasActions && {
                  paddingBottom: Math.max(24, insets.bottom + 14),
                },
              ]}
            >
              {/* Centered Wallet Hero */}
              <View style={DS.hero}>
                <View
                  style={[
                    DS.iconTile,
                    {
                      backgroundColor: tone.tint,
                      borderColor: tone.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={selected.icon || "card-outline"}
                    size={22}
                    color={tone.accent}
                  />
                </View>

                <Text style={DS.title}>{selected.title}</Text>
                {subtitleText ? (
                  <Text style={DS.subtitle}>{subtitleText}</Text>
                ) : null}

                <View style={DS.amountRow}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.72}
                    style={DS.amount}
                  >
                    {kr(primaryAmount)}
                  </Text>
                  {!selected.isOneTime ? (
                    <Text style={DS.amountUnit}>
                      /{annual ? tr("år", "yr") : tr("mnd", "mo")}
                    </Text>
                  ) : null}
                </View>

                <Text style={DS.secondaryAmount}>
                  {selected.isOneTime
                    ? tr("Enkeltpost", "One-time item")
                    : annual
                      ? tr(
                          `${kr(secondaryAmount)} per måned`,
                          `${kr(secondaryAmount)} per month`,
                        )
                      : tr(
                          `${kr(secondaryAmount)} per år`,
                          `${kr(secondaryAmount)} per year`,
                        )}
                </Text>

                {selected.debtSplit ? (
                  <View style={DS.debtSplitWrap}>
                    <View style={DS.debtTrack}>
                      {selected.debtSplit.interestPct > 0 ? (
                        <View
                          style={[
                            DS.debtSeg,
                            {
                              flex: selected.debtSplit.interestPct,
                              backgroundColor: C.amber,
                            },
                          ]}
                        />
                      ) : null}
                      {selected.debtSplit.principalPct > 0 ? (
                        <View
                          style={[
                            DS.debtSeg,
                            {
                              flex: selected.debtSplit.principalPct,
                              backgroundColor: C.green,
                            },
                          ]}
                        />
                      ) : null}
                    </View>
                    <View style={DS.debtSplitLabels}>
                      <Text style={[DS.debtSplitLabel, { color: C.amber }]}>
                        {tr("Renter", "Interest")}{" "}
                        {fmtPct(selected.debtSplit.interestPct, locale)}
                      </Text>
                      <Text style={[DS.debtSplitLabel, { color: C.green }]}>
                        {tr("Formue", "Wealth")}{" "}
                        {fmtPct(selected.debtSplit.principalPct, locale)}
                      </Text>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Soft Chalk Detail Sections */}
              {normalizedSections.map((section, secIdx) => (
                <View
                  key={section.title || `sec-${secIdx}`}
                  style={DS.sectionBlock}
                >
                  {section.title ? (
                    <Text style={DS.sectionTitle}>{section.title}</Text>
                  ) : null}
                  <View style={DS.chalkCard}>
                    {section.rows.map((row, rowIdx) => (
                      <View
                        key={`${row.label}-${rowIdx}`}
                        style={[
                          DS.factRow,
                          rowIdx > 0 && DS.factRowDivider,
                        ]}
                      >
                        <Text style={DS.factLabel}>{row.label}</Text>
                        <Text style={DS.factValue}>{row.value}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}

              {selected.note ? (
                <View style={DS.sectionBlock}>
                  <Text style={DS.sectionTitle}>{tr("Notat", "Note")}</Text>
                  <View style={DS.chalkCard}>
                    <Text style={DS.noteText}>{selected.note}</Text>
                  </View>
                </View>
              ) : null}

              {selected.onOpenTab ? (
                <Pressable
                  onPress={() => {
                    const fn = selected.onOpenTab?.onPress;
                    close();
                    fn?.();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    DS.secondaryLink,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="open-outline" size={16} color={C.green} />
                  <Text style={DS.secondaryLinkText}>
                    {selected.onOpenTab.label}
                  </Text>
                </Pressable>
              ) : null}

              {selected.onDuplicate ? (
                <Pressable
                  onPress={() => deferAfterClose(selected.onDuplicate)}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    DS.secondaryLink,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="copy-outline" size={16} color={C.green} />
                  <Text style={DS.secondaryLinkText}>
                    {tr("Gjenta for ny måned", "Repeat for another month")}
                  </Text>
                </Pressable>
              ) : null}

              {selected.footerHint ? (
                <View style={DS.footerHintRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={C.green}
                  />
                  <Text style={DS.footerHintText}>{selected.footerHint}</Text>
                </View>
              ) : null}
            </ScrollView>

            {/* Always-visible compact sticky footer */}
            {hasActions ? (
              <View
                style={[
                  DS.stickyFooter,
                  { paddingBottom: Math.max(16, insets.bottom + 8) },
                ]}
              >
                {selected.onEdit ? (
                  <Pressable
                    onPress={() => deferAfterClose(selected.onEdit)}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Rediger", "Edit")}
                    style={({ pressed }) => [
                      DS.footerBtn,
                      DS.footerEditBtn,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={16}
                      color={C.green}
                    />
                    <Text style={DS.footerEditText}>
                      {tr("Rediger", "Edit")}
                    </Text>
                  </Pressable>
                ) : null}
                {selected.onDelete ? (
                  <Pressable
                    onPress={() => {
                      const fn = selected.onDelete;
                      close();
                      fn?.();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Slett", "Delete")}
                    style={({ pressed }) => [
                      DS.footerBtn,
                      DS.footerDeleteBtn,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons name="trash-outline" size={16} color={C.red} />
                    <Text style={DS.footerDeleteText}>
                      {tr("Slett", "Delete")}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const DS = StyleSheet.create(
  applyBrandTypography({
    sheet: {
      backgroundColor: C.surface,
      borderTopLeftRadius: 28,
      borderTopRightRadius: 28,
      maxHeight: "88%",
      width: "100%",
      overflow: "hidden",
    },
    topBar: {
      paddingTop: 10,
      paddingHorizontal: 18,
    },
    closeRow: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginTop: -4,
    },
    scrollContent: {
      paddingHorizontal: 20,
      paddingBottom: 18,
    },
    hero: {
      alignItems: "center",
      marginTop: -10,
      marginBottom: 18,
    },
    iconTile: {
      width: 48,
      height: 48,
      borderRadius: 16,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 10,
    },
    title: {
      fontSize: 21,
      fontWeight: "800",
      color: C.ink,
      textAlign: "center",
      letterSpacing: -0.4,
    },
    subtitle: {
      fontSize: 13,
      fontWeight: "500",
      color: C.muted,
      textAlign: "center",
      marginTop: 3,
    },
    amountRow: {
      flexDirection: "row",
      alignItems: "baseline",
      justifyContent: "center",
      marginTop: 14,
      gap: 3,
    },
    amount: {
      fontSize: 34,
      fontWeight: "800",
      color: C.ink,
      letterSpacing: -0.9,
      fontVariant: ["tabular-nums"],
    },
    amountUnit: {
      fontSize: 15,
      fontWeight: "600",
      color: C.muted,
    },
    secondaryAmount: {
      fontSize: 13,
      fontWeight: "600",
      color: C.muted,
      marginTop: 3,
      fontVariant: ["tabular-nums"],
    },
    debtSplitWrap: {
      width: "100%",
      marginTop: 14,
      paddingHorizontal: 4,
    },
    debtTrack: {
      height: 6,
      borderRadius: 99,
      backgroundColor: C.track,
      flexDirection: "row",
      overflow: "hidden",
      gap: 2,
    },
    debtSeg: {
      height: "100%",
    },
    debtSplitLabels: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginTop: 6,
    },
    debtSplitLabel: {
      fontSize: 12.5,
      fontWeight: "600",
      fontVariant: ["tabular-nums"],
    },
    sectionBlock: {
      marginBottom: 12,
    },
    sectionTitle: {
      fontSize: 12,
      fontWeight: "700",
      color: C.muted,
      textTransform: "uppercase",
      letterSpacing: 0.4,
      marginBottom: 6,
      paddingHorizontal: 4,
    },
    chalkCard: {
      backgroundColor: C.bg,
      borderRadius: 16,
      paddingHorizontal: 15,
      paddingVertical: 4,
    },
    factRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingVertical: 11,
      gap: 14,
    },
    factRowDivider: {
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
    },
    factLabel: {
      fontSize: 13,
      color: C.sub,
      flexShrink: 0,
    },
    factValue: {
      fontSize: 13.5,
      fontWeight: "600",
      color: C.ink,
      textAlign: "right",
      flex: 1,
      fontVariant: ["tabular-nums"],
    },
    noteText: {
      fontSize: 13.5,
      color: C.ink,
      lineHeight: 20,
      paddingVertical: 10,
    },
    secondaryLink: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
      backgroundColor: C.bg,
      borderRadius: 13,
      paddingVertical: 11,
      paddingHorizontal: 14,
      marginBottom: 8,
    },
    secondaryLinkText: {
      fontSize: 13.5,
      fontWeight: "700",
      color: C.green,
    },
    footerHintRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginTop: 4,
      marginBottom: 2,
    },
    footerHintText: {
      fontSize: 12.5,
      fontWeight: "600",
      color: C.green,
    },
    stickyFooter: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 20,
      paddingTop: 11,
      borderTopWidth: 1,
      borderTopColor: C.cardHairline,
      backgroundColor: C.surface,
    },
    footerBtn: {
      flex: 1,
      height: 40,
      borderRadius: 12,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    footerEditBtn: {
      backgroundColor: C.pale,
    },
    footerEditText: {
      fontSize: 14,
      fontWeight: "700",
      color: C.green,
    },
    footerDeleteBtn: {
      backgroundColor: C.redPale,
    },
    footerDeleteText: {
      fontSize: 14,
      fontWeight: "700",
      color: C.red,
    },
  }),
);
