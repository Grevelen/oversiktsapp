import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon, SortMode } from "../domain/types";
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

export type TextSuggestion = { group: string; label: string };

export function SheetHandle() {
  return <View style={S.sheetHandle} />;
}

export function EmptyState({
  icon,
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  icon: Icon;
  title: string;
  subtitle: string;
  actionLabel?: string;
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
          <Ionicons name="add" size={18} color={C.white} />
          <Text style={S.emptyStateActionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function TextSuggestions({
  query,
  groups,
  onSelect,
}: {
  query: string;
  groups: [string, string[]][];
  onSelect: (suggestion: TextSuggestion) => void;
}) {
  const { trCat } = useI18n();
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length < 1) return null;

  const seen = new Set<string>();
  const matches = groups
    .flatMap(([group, labels]) => labels.map((label) => ({ group, label })))
    .filter(({ group, label }) => {
      if (isPlaceholderCategory(label)) return false;
      const normLabel = normalizeSearchText(label);
      const normTranslated = normalizeSearchText(trCat(label));
      if (normLabel === normalizedQuery || normTranslated === normalizedQuery)
        return false;
      const haystack = `${normalizeSearchText(group)} ${normalizeSearchText(trCat(group))} ${normLabel} ${normTranslated}`;
      if (!haystack.includes(normalizedQuery)) return false;
      const key = `${group}-${normLabel}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8);

  if (!matches.length) return null;

  return (
    <View style={S.suggestionWrap}>
      {matches.map((suggestion) => (
        <Pressable
          key={`${suggestion.group}-${suggestion.label}`}
          onPress={() => onSelect(suggestion)}
          style={({ pressed }) => [
            S.suggestionChip,
            pressed && S.pressedSubtle,
          ]}
        >
          <Text style={S.suggestionText}>{trCat(suggestion.label)}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function PeriodControl({
  annual,
  toggle,
}: {
  annual: boolean;
  toggle: () => void;
}) {
  const { tr } = useI18n();

  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation();
        toggle();
      }}
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 14 }}
      accessibilityRole="button"
      accessibilityLabel={tr(
        "Bytt mellom måned og år",
        "Switch between month and year",
      )}
      accessibilityHint={tr(
        "Bytter visning mellom måned og år",
        "Toggles display between monthly and annual totals",
      )}
      style={({ pressed }) => [
        S.inlinePeriod,
        pressed && S.inlinePeriodPressed,
      ]}
    >
      <Text style={[S.inlinePeriodText, !annual && S.inlinePeriodActive]}>
        {tr("mnd", "mo")}
      </Text>
      <Text style={S.inlinePeriodSlash}>/</Text>
      <Text style={[S.inlinePeriodText, annual && S.inlinePeriodActive]}>
        {tr("år", "yr")}
      </Text>
    </Pressable>
  );
}

export function SortControl({
  value,
  setValue,
  showPersonSort = false,
  kind = "cost",
}: {
  value: SortMode;
  setValue: (v: SortMode) => void;
  showPersonSort?: boolean;
  kind?: "cost" | "amount";
}) {
  const { tr, trSort } = useI18n();
  const [open, setOpen] = useState(false);
  const options = showPersonSort
    ? SORT_OPTIONS
    : SORT_OPTIONS.filter((o) => o.value !== "person-asc");

  return (
    <>
      <View style={S.sortRow}>
        <Pressable
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={tr("Sorter", "Sort")}
          style={({ pressed }) => [S.sortButton, pressed && S.pressedSoft]}
        >
          <Ionicons name="funnel-outline" size={16} color={C.green} />
          <Text style={S.sortButtonText}>{tr("Sorter", "Sort")}</Text>
        </Pressable>
      </View>
      <Modal
        visible={open}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={S.sortModalRoot}>
          <Pressable style={S.sortBackdrop} onPress={() => setOpen(false)} />
          <View style={S.sortSheet}>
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
}: {
  icon: Icon;
  label: string;
  value: string;
  onPress?: () => void;
}) {
  const inner = (
    <>
      <View style={S.monthMetricTop}>
        <View style={S.monthMetricIcon}>
          <Ionicons name={icon} size={19} color={C.green} />
        </View>
        {onPress ? (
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
}: {
  title: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={S.section}>
      <Text style={S.sectionTitle}>{title}</Text>
      {action ? (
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
  togglePeriod,
  kicker,
  monthlyAmount,
  detail,
}: {
  annual: boolean;
  togglePeriod: () => void;
  kicker: string;
  monthlyAmount: number;
  detail: string;
}) {
  const displayAmount = kr(Math.round(monthlyAmount * (annual ? 12 : 1)));
  return (
    <View style={S.summary}>
      <View style={S.inlinePeriodRow}>
        <Text style={S.kicker}>{kicker}</Text>
        <PeriodControl annual={annual} toggle={togglePeriod} />
      </View>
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

export function Progress({ val }: { val: number }) {
  return (
    <View style={S.track}>
      <View
        style={[S.fill, { width: `${Math.min(100, Math.max(0, val))}%` }]}
      />
    </View>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={S.flex}>
      <Text numberOfLines={1} style={S.statLabel}>
        {label}
      </Text>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.72}
        style={S.statValue}
      >
        {value}
      </Text>
    </View>
  );
}

export function MonthNavigator({
  monthKey,
  onChange,
  annual,
}: {
  monthKey: string;
  onChange: (nextMonthKey: string) => void;
  annual: boolean;
}) {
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
    setPickerOpen(true);
  };

  const shortMonths = getMonthsShort(locale);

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

        <Pressable
          onPress={openPicker}
          hitSlop={{ top: 8, bottom: 8, left: 10, right: 10 }}
          accessibilityRole="button"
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
            name="chevron-down"
            size={14}
            color={isCurrent ? C.sub : C.green}
          />
        </Pressable>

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

      <Modal
        visible={pickerOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setPickerOpen(false)}
      >
        <View style={S.sortModalRoot}>
          <Pressable
            style={S.sortBackdrop}
            onPress={() => setPickerOpen(false)}
          />
          <View style={S.sortSheet}>
            <SheetHandle />
            <View style={S.sortSheetHead}>
              <Text style={S.sortSheetTitle}>
                {annual
                  ? tr("Velg år", "Choose year")
                  : tr("Velg måned", "Choose month")}
              </Text>
              <Pressable
                onPress={() => setPickerOpen(false)}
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
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={C.green}
                    />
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
                          setPickerOpen(false);
                        }}
                        accessibilityRole="button"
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
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={C.green}
                    />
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
                            setPickerOpen(false);
                          }}
                          accessibilityRole="button"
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
                  setPickerOpen(false);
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
          </View>
        </View>
      </Modal>
    </>
  );
}
