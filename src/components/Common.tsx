import { useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Icon, SortMode } from "../domain/types";
import { kr, normalizeSearchText } from "../domain/formatters";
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

  const matches = groups
    .flatMap(([group, labels]) => labels.map((label) => ({ group, label })))
    .filter(
      ({ group, label }) =>
        normalizeSearchText(label) !== normalizedQuery &&
        `${normalizeSearchText(group)} ${normalizeSearchText(label)}`.includes(
          normalizedQuery,
        ),
    )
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
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel="Bytt mellom måned og år"
      style={S.inlinePeriod}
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
}: {
  value: SortMode;
  setValue: (v: SortMode) => void;
}) {
  const [open, setOpen] = useState(false);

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
            {SORT_OPTIONS.map((option) => (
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
      <View style={[S.fill, { width: `${Math.min(100, Math.max(0, val))}%` }]} />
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
