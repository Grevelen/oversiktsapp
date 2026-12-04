import { useState, type ReactNode } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon, SortMode } from "../domain/types";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import {
  formatMonthLabel,
  getMonthsShort,
  kr,
  normalizeSearchText,
  shiftMonthKey,
  toMonthKey,
} from "../domain/formatters";
import { isPlaceholderCategory } from "../domain/categoryMatcher";
import { SORT_OPTIONS } from "../domain/catalogs";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { LiquidGlassView } from "./LiquidGlass";

export type TextSuggestion = { group: string; label: string };

export function SheetHandle() {
  return <View style={S.sheetHandle} />;
}

export function EmptyState({
  icon,
  title,
  subtitle,
  actionLabel,
  actionIcon = "add",
  onAction,
}: {
  icon: Icon;
  title: string;
  subtitle: string;
  actionLabel?: string;
  actionIcon?: Icon;
  onAction?: () => void;
}) {
  return (
    <View style={S.emptyStateCard}>
      <View style={S.emptyStateIcon}>
        <Ionicons name={icon} size={24} color={C.green} />
      </View>
      <Text style={S.emptyStateTitle}>{title}</Text>
      <Text style={S.emptyStateSub}>{subtitle}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.emptyStateAction,
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name={actionIcon} size={18} color={C.white} />
          <Text style={S.emptyStateActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function getTextSuggestions(
  query: string,
  groups: [string, string[]][],
  trCat: (value: string) => string = (v) => v,
  limit = 6,
): TextSuggestion[] {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length < 1) return [];

  const seen = new Set<string>();
  const scored: { suggestion: TextSuggestion; rank: number; len: number }[] =
    [];

  for (const [group, labels] of groups) {
    const normGroup = `${normalizeSearchText(group)} ${normalizeSearchText(trCat(group))}`;
    for (const label of labels) {
      if (isPlaceholderCategory(label)) continue;
      const normLabel = normalizeSearchText(label);
      const normTranslated = normalizeSearchText(trCat(label));
      if (normLabel === normalizedQuery || normTranslated === normalizedQuery)
        continue;

      const key = `${group}-${normLabel}`;
      if (seen.has(key)) continue;

      let rank = -1;
      if (
        normLabel.startsWith(normalizedQuery) ||
        normTranslated.startsWith(normalizedQuery)
      ) {
        rank = 0;
      } else if (
        normLabel.includes(normalizedQuery) ||
        normTranslated.includes(normalizedQuery)
      ) {
        rank = 1;
      } else if (normGroup.includes(normalizedQuery)) {
        rank = 2;
      }

      if (rank === -1) continue;
      seen.add(key);
      scored.push({ suggestion: { group, label }, rank, len: normLabel.length });
    }
  }

  scored.sort((a, b) => a.rank - b.rank || a.len - b.len);
  return scored.slice(0, limit).map((x) => x.suggestion);
}

export function TextSuggestions({
  query,
  groups,
  suggestions,
  onSelect,
}: {
  query: string;
  groups: [string, string[]][];
  suggestions?: TextSuggestion[];
  onSelect: (suggestion: TextSuggestion) => void;
}) {
  const { tr, trCat } = useI18n();
  const matches = suggestions ?? getTextSuggestions(query, groups, trCat);

  if (!matches.length) return null;

  const labelCounts = new Map<string, number>();
  for (const m of matches) {
    const key = trCat(m.label).toLowerCase();
    labelCounts.set(key, (labelCounts.get(key) || 0) + 1);
  }

  return (
    <View style={S.liveSuggestionsBox}>
      <Text style={S.liveSuggestionsLabel}>
        {matches.length <= 2
          ? tr("Mente du", "Did you mean")
          : tr("Forslag", "Suggestions")}
      </Text>
      <View style={S.liveSuggestionsRow}>
        {matches.map((suggestion) => {
          const baseLabel = trCat(suggestion.label);
          const isDuplicate =
            (labelCounts.get(baseLabel.toLowerCase()) || 0) > 1;
          const displayLabel = isDuplicate
            ? `${baseLabel} (${trCat(suggestion.group)})`
            : baseLabel;
          return (
            <Pressable
              key={`${suggestion.group}-${suggestion.label}`}
              onPress={() => onSelect(suggestion)}
              accessibilityRole="button"
              accessibilityLabel={displayLabel}
              accessibilityHint={tr(
                "Velg foreslått kategori",
                "Select suggested category",
              )}
              style={({ pressed }) => [
                S.liveSuggestionChip,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons
                name="return-down-forward-outline"
                size={14}
                color={C.green}
              />
              <Text style={S.liveSuggestionText}>{displayLabel}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function PeriodControl({
  annual,
  toggle,
}: {
  annual: boolean;
  toggle: () => void;
  variant?: "header";
}) {
  const { tr } = useI18n();

  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation();
        toggle();
      }}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      accessibilityRole="button"
      accessibilityLabel={
        annual
          ? tr("Viser år. Bytt til måned", "Showing year. Switch to month")
          : tr("Viser måned. Bytt til år", "Showing month. Switch to year")
      }
      accessibilityHint={tr(
        "Bytter visning mellom måned og år på alle sider",
        "Toggles display between monthly and annual totals across all tabs",
      )}
      style={({ pressed }) => [pressed && S.pressedSoft]}
    >
      <LiquidGlassView
        variant="control"
        interactive
        style={S.headerPeriodToggle}
      >
        <Text style={S.headerPeriodText} numberOfLines={1}>
          {annual ? tr("År", "Yr") : tr("Mnd", "Mo")}
        </Text>
        <Ionicons name="swap-horizontal-outline" size={12} color={C.green} />
      </LiquidGlassView>
    </Pressable>
  );
}

export function SortControl({
  value,
  setValue,
  showPersonSort = false,
  kind = "cost",
  onLinkItems,
  showSort = true,
  showCustomSort = true,
  editMode = false,
  onToggleEdit,
  inline = false,
}: {
  value: SortMode;
  setValue: (v: SortMode) => void;
  showPersonSort?: boolean;
  kind?: "cost" | "amount";
  onLinkItems?: () => void;
  showSort?: boolean;
  showCustomSort?: boolean;
  editMode?: boolean;
  onToggleEdit?: () => void;
  inline?: boolean;
}) {
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const { tr, trSort } = useI18n();
  const [open, setOpen] = useState(false);
  const options = SORT_OPTIONS.filter((o) => {
    if (!showPersonSort && o.value === "person-asc") return false;
    if (!showCustomSort && o.value === "custom") return false;
    return true;
  });

  if (!onLinkItems && !showSort && !onToggleEdit) return null;

  return (
    <>
      <View style={[S.sortRow, inline && S.sortRowInline]}>
        {onLinkItems ? (
          <Pressable
            onPress={onLinkItems}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={tr("Knytt poster sammen", "Link items together")}
            style={({ pressed }) => [
              S.sortIconButton,
              pressed && S.pressedSoft,
            ]}
          >
            <Ionicons name="link-outline" size={17} color={C.green} />
          </Pressable>
        ) : null}
        {showSort ? (
          <Pressable
            onPress={() => setOpen(true)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`${tr("Sorter", "Sort")}: ${trSort(value, kind)}`}
            style={({ pressed }) => [
              S.sortIconButton,
              pressed && S.pressedSoft,
            ]}
          >
            <Ionicons name="swap-vertical-outline" size={17} color={C.green} />
          </Pressable>
        ) : null}
        {onToggleEdit ? (
          <Pressable
            onPress={onToggleEdit}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityState={{ selected: editMode }}
            accessibilityLabel={
              editMode
                ? tr("Ferdig med redigering", "Done editing")
                : tr("Rediger poster", "Edit items")
            }
            style={({ pressed }) => [
              S.sortIconButton,
              editMode && S.sortIconButtonActive,
              pressed && S.pressedSoft,
            ]}
          >
            <Ionicons
              name={editMode ? "checkmark" : "pencil-outline"}
              size={16}
              color={editMode ? C.white : C.green}
            />
          </Pressable>
        ) : null}
      </View>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
        onRequestClose={() => setOpen(false)}
      >
        <View style={[S.sortModalRoot, modalHorizontalInsets]}>
          <Pressable style={S.sortBackdrop} onPress={() => setOpen(false)} />
          <View
            style={[
              S.sortSheet,
              sheetContainerStyle,
              { paddingBottom: Math.max(24, insets.bottom + 14) },
            ]}
          >
            <SheetHandle />
            <View style={S.sortSheetHead}>
              <Text style={S.sortSheetTitle}>{tr("Sorter", "Sort")}</Text>
              <Pressable
                onPress={() => setOpen(false)}
                accessibilityRole="button"
                accessibilityLabel={tr("Lukk", "Close")}
                style={({ pressed }) => [
                  S.closeCircle,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="close" size={21} color={C.ink} />
              </Pressable>
            </View>
            {options.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  setValue(option.value);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  S.sortOption,
                  value === option.value && S.sortOptionOn,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text
                  style={[
                    S.sortOptionText,
                    value === option.value && S.sortOptionTextOn,
                  ]}
                >
                  {trSort(option.value, kind)}
                </Text>
                {value === option.value ? (
                  <Ionicons name="checkmark" size={19} color={C.green} />
                ) : null}
              </Pressable>
            ))}
            {showCustomSort ? (
              <Text style={S.sortSheetHint}>
                {tr(
                  "Tips: Hold inne på en post for å flytte den, eller slipp den oppå en annen for å knytte dem sammen.",
                  "Tip: Press and hold an item to reorder it, or drop it onto another to link them.",
                )}
              </Text>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

export function MonthMetric({
  icon,
  label,
  value,
  onPress,
  onAdd,
  addLabel,
}: {
  icon: Icon;
  label: string;
  value: string;
  onPress?: () => void;
  onAdd?: () => void;
  addLabel?: string;
}) {
  const { tr } = useI18n();
  const inner = (
    <>
      <View style={S.monthMetricTop}>
        <View style={S.monthMetricIcon}>
          <Ionicons name={icon} size={19} color={C.green} />
        </View>
        {onAdd ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation();
              onAdd();
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={addLabel || tr(`Legg til ${label.toLowerCase()}`, `Add ${label.toLowerCase()}`)}
            style={({ pressed }) => [
              S.monthMetricAddBtn,
              pressed && S.pressedSoft,
            ]}
          >
            <Ionicons name="add" size={17} color={C.green} />
          </Pressable>
        ) : onPress ? (
          <Ionicons name="chevron-forward" size={15} color={C.muted} />
        ) : null}
      </View>
      <Text numberOfLines={1} style={S.monthMetricLabel}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={S.monthMetricValue}
      >
        {value}
      </Text>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        style={({ pressed }) => [S.monthMetric, pressed && S.pressedSoft]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={S.monthMetric}>{inner}</View>;
}

export function Section({
  title,
  action,
  onPress,
  right,
  compact = false,
}: {
  title: string;
  action?: string;
  onPress?: () => void;
  right?: ReactNode;
  compact?: boolean;
}) {
  return (
    <View style={[S.section, compact && S.sectionCompact]}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.82}
        style={[S.sectionTitle, compact && S.sectionTitleCompact]}
      >
        {title}
      </Text>
      {right ? (
        right
      ) : action ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          style={({ pressed }) => [S.add, pressed && S.pressedSoft]}
        >
          <Ionicons name="add" size={18} color={C.green} />
          <Text style={S.addText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Summary({
  annual,
  kicker,
  monthlyAmount,
  detail,
  onAdd,
}: {
  annual: boolean;
  kicker: string;
  monthlyAmount: number;
  detail: string;
  onAdd?: () => void;
}) {
  const { tr } = useI18n();
  const displayAmount = kr(Math.round(monthlyAmount * (annual ? 12 : 1)));
  return (
    <View
      style={[
        S.summary,
        onAdd && {
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        },
      ]}
    >
      <View style={onAdd ? [S.flex, { minWidth: 0, paddingRight: 12 }] : undefined}>
        <Text style={S.kicker}>{kicker}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={S.summaryAmount}
        >
          {displayAmount}
        </Text>
        <Text style={S.summaryText}>{detail}</Text>
      </View>
      {onAdd ? (
        <Pressable
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={tr("Legg til", "Add")}
          style={({ pressed }) => [S.heroAddButton, pressed && S.pressedSoft]}
        >
          <Ionicons name="add" size={26} color={C.white} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function FactRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={S.insFact}>
      <Text style={S.insFactLabel}>{label}</Text>
      <Text style={S.insFactValue}>{value}</Text>
    </View>
  );
}

export function Trash({ onPress }: { onPress: () => void }) {
  const { tr } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={tr("Slett", "Delete")}
      style={({ pressed }) => [S.trash, pressed && S.pressedSoft]}
    >
      <Ionicons name="trash-outline" size={18} color={C.red} />
    </Pressable>
  );
}

export function Progress({ val, color }: { val: number; color?: string }) {
  return (
    <View style={S.track}>
      <View
        style={[
          S.fill,
          {
            width: `${Math.min(100, Math.max(0, val))}%`,
            ...(color ? { backgroundColor: color } : null),
          },
        ]}
      />
    </View>
  );
}

export function Stat({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <Text numberOfLines={1} style={S.statLabel}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
        style={S.statValue}
      >
        {value}
      </Text>
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value}`}
        style={({ pressed }) => [S.flex, pressed && S.pressedSubtle]}
      >
        {inner}
      </Pressable>
    );
  }

  return <View style={S.flex}>{inner}</View>;
}

export function MonthNavigator({
  monthKey,
  onChange,
  annual,
  inModal = false,
}: {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
  annual: boolean;
  inModal?: boolean;
}) {
  const { insets, modalHorizontalInsets, sheetContainerStyle } =
    useResponsiveLayout();
  const { tr, locale } = useI18n();
  const [pickerOpen, setPickerOpen] = useState(false);
  const currentMonthKey = toMonthKey();
  const currentYear = currentMonthKey.slice(0, 4);
  const selectedYear = monthKey.slice(0, 4);
  const selectedYearNum = Number(selectedYear) || new Date().getFullYear();
  const [pickerYear, setPickerYear] = useState(selectedYearNum);

  const isCurrent = annual
    ? selectedYear === currentYear
    : monthKey === currentMonthKey;

  const openPicker = () => {
    setPickerYear(selectedYearNum);
    if (inModal) {
      setPickerOpen((v) => !v);
    } else {
      setPickerOpen(true);
    }
  };

  const closePicker = () => {
    if (inModal) {
    }
    setPickerOpen(false);
  };

  const shortMonths = getMonthsShort(locale);

  const pickerBody = (
    <>
      {!annual ? (
        <>
          <View style={S.monthPickerYearRow}>
            <Pressable
              onPress={() => setPickerYear((y) => y - 1)}
              accessibilityRole="button"
              accessibilityLabel={tr("Forrige år", "Previous year")}
              style={({ pressed }) => [
                S.monthPickerYearBtn,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="chevron-back" size={18} color={C.green} />
            </Pressable>
            <Text style={S.monthPickerYearText}>{pickerYear}</Text>
            <Pressable
              onPress={() => setPickerYear((y) => y + 1)}
              accessibilityRole="button"
              accessibilityLabel={tr("Neste år", "Next year")}
              style={({ pressed }) => [
                S.monthPickerYearBtn,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="chevron-forward" size={18} color={C.green} />
            </Pressable>
          </View>

          <View style={S.monthPickerGrid}>
            {shortMonths.map((label, idx) => {
              const candidateKey = `${pickerYear}-${String(idx + 1).padStart(2, "0")}`;
              const isSelected = candidateKey === monthKey;
              const isTodayMonth =
                candidateKey === currentMonthKey && !isSelected;
              return (
                <Pressable
                  key={candidateKey}
                  onPress={() => {
                    onChange(candidateKey);
                    closePicker();
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  style={({ pressed }) => [
                    S.monthPickerCell,
                    isTodayMonth && S.monthPickerCellToday,
                    isSelected && S.monthPickerCellOn,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Text
                    style={[
                      S.monthPickerCellText,
                      isTodayMonth && S.monthPickerCellTextToday,
                      isSelected && S.monthPickerCellTextOn,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </>
      ) : (
        <>
          <View style={S.monthPickerYearRow}>
            <Pressable
              onPress={() => setPickerYear((y) => y - 9)}
              accessibilityRole="button"
              accessibilityLabel={tr("Tidligere år", "Earlier years")}
              style={({ pressed }) => [
                S.monthPickerYearBtn,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="chevron-back" size={18} color={C.green} />
            </Pressable>
            <Text style={S.monthPickerYearText}>
              {pickerYear - 4}–{pickerYear + 4}
            </Text>
            <Pressable
              onPress={() => setPickerYear((y) => y + 9)}
              accessibilityRole="button"
              accessibilityLabel={tr("Senere år", "Later years")}
              style={({ pressed }) => [
                S.monthPickerYearBtn,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="chevron-forward" size={18} color={C.green} />
            </Pressable>
          </View>

          <View style={S.monthPickerGrid}>
            {Array.from({ length: 9 }, (_, i) => pickerYear - 4 + i).map(
              (y) => {
                const yStr = String(y);
                const isSelected = yStr === selectedYear;
                const isCurrentYr = yStr === currentYear && !isSelected;
                return (
                  <Pressable
                    key={yStr}
                    onPress={() => {
                      onChange(`${yStr}-${monthKey.slice(5, 7)}`);
                      closePicker();
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    style={({ pressed }) => [
                      S.monthPickerCell,
                      isCurrentYr && S.monthPickerCellToday,
                      isSelected && S.monthPickerCellOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text
                      style={[
                        S.monthPickerCellText,
                        isCurrentYr && S.monthPickerCellTextToday,
                        isSelected && S.monthPickerCellTextOn,
                      ]}
                    >
                      {yStr}
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>
        </>
      )}

      {!isCurrent ? (
        <Pressable
          onPress={() => {
            onChange(currentMonthKey);
            closePicker();
          }}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.monthPickerReset,
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name="calendar-outline" size={16} color={C.green} />
          <Text style={S.monthPickerResetText}>
            {annual
              ? tr("Tilbake til inneværende år", "Back to current year")
              : tr(
                  "Tilbake til inneværende måned",
                  "Back to current month",
                )}
          </Text>
        </Pressable>
      ) : null}
    </>
  );

  return (
    <>
      <View style={S.monthNav}>
        <Pressable
          onPress={() => onChange(shiftMonthKey(monthKey, annual ? -12 : -1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={
            annual
              ? tr("Forrige år", "Previous year")
              : tr("Forrige måned", "Previous month")
          }
          style={({ pressed }) => [
            S.monthNavBtn,
            pressed && S.monthNavBtnPressed,
          ]}
        >
          <Ionicons name="chevron-back" size={18} color={C.green} />
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Pressable
            onPress={openPicker}
            hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
            accessibilityRole="button"
            accessibilityState={{ expanded: pickerOpen }}
            accessibilityLabel={
              annual
                ? tr("Velg år", "Choose year")
                : tr("Velg måned og år", "Choose month and year")
            }
            style={({ pressed }) => [
              S.monthNavCenter,
              !isCurrent && S.monthNavCenterShifted,
              pressed && S.monthNavBtnPressed,
            ]}
          >
            <Text style={[S.monthNavText, !isCurrent && S.monthNavTextShifted]}>
              {annual ? selectedYear : formatMonthLabel(monthKey, locale)}
            </Text>
            <Ionicons
              name={inModal && pickerOpen ? "chevron-up" : "chevron-down"}
              size={14}
              color={isCurrent ? C.sub : C.green}
            />
          </Pressable>
          {!isCurrent ? (
            <Pressable
              onPress={() => onChange(currentMonthKey)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={
                annual
                  ? tr("Tilbake til inneværende år", "Back to current year")
                  : tr(
                      "Tilbake til inneværende måned",
                      "Back to current month",
                    )
              }
              style={({ pressed }) => [
                S.monthNavResetBtn,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons
                name="return-up-back-outline"
                size={15}
                color={C.green}
              />
            </Pressable>
          ) : null}
        </View>

        <Pressable
          onPress={() => onChange(shiftMonthKey(monthKey, annual ? 12 : 1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={
            annual
              ? tr("Neste år", "Next year")
              : tr("Neste måned", "Next month")
          }
          style={({ pressed }) => [
            S.monthNavBtn,
            pressed && S.monthNavBtnPressed,
          ]}
        >
          <Ionicons name="chevron-forward" size={18} color={C.green} />
        </Pressable>
      </View>

      {inModal ? (
        pickerOpen ? (
          <View style={[S.personInfoCard, { marginTop: 0, marginBottom: 12 }]}>
            {pickerBody}
          </View>
        ) : null
      ) : (
        <Modal
          visible={pickerOpen}
          transparent
          animationType="slide"
          statusBarTranslucent
          supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
          onRequestClose={closePicker}
        >
          <View style={[S.sortModalRoot, modalHorizontalInsets]}>
            <Pressable style={S.sortBackdrop} onPress={closePicker} />
            <View
              style={[
                S.sortSheet,
                sheetContainerStyle,
                { paddingBottom: Math.max(24, insets.bottom + 14) },
              ]}
            >
              <SheetHandle />
              <View style={S.sortSheetHead}>
                <Text style={S.sortSheetTitle}>
                  {annual
                    ? tr("Velg år", "Choose year")
                    : tr("Velg måned", "Choose month")}
                </Text>
                <Pressable
                  onPress={closePicker}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Lukk", "Close")}
                  style={({ pressed }) => [
                    S.closeCircle,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="close" size={21} color={C.ink} />
                </Pressable>
              </View>
              {pickerBody}
            </View>
          </View>
        </Modal>
      )}
    </>
  );
}
