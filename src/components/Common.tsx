import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon, SortMode } from "../domain/types";
import {
  NORWEGIAN_MONTHS_SHORT,
  formatMonthLabel,
  kr,
  normalizeSearchText,
  shiftMonthKey,
  toMonthKey,
} from "../domain/formatters";
import { isPlaceholderCategory } from "../domain/categoryMatcher";
import { SORT_OPTIONS } from "../domain/catalogs";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export type TextSuggestion = { group: string; label: string };

export function TextSuggestions({
  query,
  groups,
  onSelect,
}: {
  query: string;
  groups: [string, string[]][];
  onSelect: (suggestion: TextSuggestion) => void;
}) {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery.length < 2) return null;

  const seen = new Set<string>();
  const matches = groups
    .flatMap(([group, labels]) => labels.map((label) => ({ group, label })))
    .filter(({ group, label }) => {
      if (isPlaceholderCategory(label)) return false;
      const normLabel = normalizeSearchText(label);
      if (normLabel === normalizedQuery) return false;
      const matchesQuery = `${normalizeSearchText(group)} ${normLabel}`.includes(
        normalizedQuery,
      );
      if (!matchesQuery) return false;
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
          style={S.suggestionChip}
        >
          <Text style={S.suggestionText}>{suggestion.label}</Text>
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
  return (
    <Pressable
      onPress={(e) => {
        e.stopPropagation();
        toggle();
      }}
      hitSlop={{ top: 12, bottom: 12, left: 10, right: 14 }}
      accessibilityRole="button"
      accessibilityLabel="Bytt mellom måned og år"
      accessibilityHint="Bytter visning mellom måned og år"
      style={({ pressed }) => [
        S.inlinePeriod,
        pressed && S.inlinePeriodPressed,
      ]}
    >
      <Text style={[S.inlinePeriodText, !annual && S.inlinePeriodActive]}>
        mnd
      </Text>
      <Text style={S.inlinePeriodSlash}>/</Text>
      <Text style={[S.inlinePeriodText, annual && S.inlinePeriodActive]}>
        år
      </Text>
    </Pressable>
  );
}

export function SortControl({
  value,
  setValue,
  showPersonSort = false,
}: {
  value: SortMode;
  setValue: (v: SortMode) => void;
  showPersonSort?: boolean;
}) {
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
          accessibilityLabel="Sorter"
          style={S.sortButton}
        >
          <Ionicons name="funnel-outline" size={16} color={C.green} />
          <Text style={S.sortButtonText}>Sorter</Text>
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
            <View style={S.sortSheetHead}>
              <Text style={S.sortSheetTitle}>Sorter</Text>
              <Pressable onPress={() => setOpen(false)} style={S.closeCircle}>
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
                style={[S.sortOption, value === option.value && S.sortOptionOn]}
              >
                <Text
                  style={[
                    S.sortOptionText,
                    value === option.value && S.sortOptionTextOn,
                  ]}
                >
                  {option.label}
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
}: {
  icon: Icon;
  label: string;
  value: string;
}) {
  return (
    <View style={S.monthMetric}>
      <View style={S.monthMetricIcon}>
        <Ionicons name={icon} size={19} color={C.green} />
      </View>
      <Text style={S.monthMetricLabel}>{label}</Text>
      <Text style={S.monthMetricValue}>{value}</Text>
    </View>
  );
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
        <Pressable onPress={onPress} style={S.add}>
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
      <Text style={S.summaryAmount}>{displayAmount}</Text>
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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Slett"
      style={S.trash}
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
      <Text style={S.statLabel}>{label}</Text>
      <Text style={S.statValue}>{value}</Text>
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

  return (
    <>
      <View style={S.monthNav}>
        <Pressable
          onPress={() => onChange(shiftMonthKey(monthKey, annual ? -12 : -1))}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={annual ? "Forrige år" : "Forrige måned"}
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
          accessibilityLabel={annual ? "Velg år" : "Velg måned og år"}
          style={({ pressed }) => [
            S.monthNavCenter,
            !isCurrent && S.monthNavCenterShifted,
            pressed && S.monthNavBtnPressed,
          ]}
        >
          <Text style={[S.monthNavText, !isCurrent && S.monthNavTextShifted]}>
            {annual ? selectedYear : formatMonthLabel(monthKey)}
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
          accessibilityLabel={annual ? "Neste år" : "Neste måned"}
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
            <View style={S.sortSheetHead}>
              <Text style={S.sortSheetTitle}>
                {annual ? "Velg år" : "Velg måned"}
              </Text>
              <Pressable
                onPress={() => setPickerOpen(false)}
                accessibilityRole="button"
                accessibilityLabel="Lukk"
                style={S.closeCircle}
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
                    accessibilityLabel="Forrige år"
                    style={S.monthPickerYearBtn}
                  >
                    <Ionicons name="chevron-back" size={18} color={C.green} />
                  </Pressable>
                  <Text style={S.monthPickerYearText}>{pickerYear}</Text>
                  <Pressable
                    onPress={() => setPickerYear((y) => y + 1)}
                    accessibilityRole="button"
                    accessibilityLabel="Neste år"
                    style={S.monthPickerYearBtn}
                  >
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={C.green}
                    />
                  </Pressable>
                </View>

                <View style={S.monthPickerGrid}>
                  {NORWEGIAN_MONTHS_SHORT.map((label, idx) => {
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
                        style={[
                          S.monthPickerCell,
                          isTodayMonth && S.monthPickerCellToday,
                          isSelected && S.monthPickerCellOn,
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
                    accessibilityLabel="Tidligere år"
                    style={S.monthPickerYearBtn}
                  >
                    <Ionicons name="chevron-back" size={18} color={C.green} />
                  </Pressable>
                  <Text style={S.monthPickerYearText}>
                    {pickerYear - 4}–{pickerYear + 4}
                  </Text>
                  <Pressable
                    onPress={() => setPickerYear((y) => y + 9)}
                    accessibilityRole="button"
                    accessibilityLabel="Senere år"
                    style={S.monthPickerYearBtn}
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
                          style={[
                            S.monthPickerCell,
                            isCurrentYr && S.monthPickerCellToday,
                            isSelected && S.monthPickerCellOn,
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
                style={S.monthPickerReset}
              >
                <Ionicons name="calendar-outline" size={16} color={C.green} />
                <Text style={S.monthPickerResetText}>
                  {annual
                    ? "Tilbake til inneværende år"
                    : "Tilbake til inneværende måned"}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}
