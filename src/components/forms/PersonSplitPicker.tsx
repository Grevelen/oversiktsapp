import { useState } from "react";
import {
  LayoutAnimation,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Person, PersonSplit } from "../../domain/types";
import { fmtPct } from "../../domain/formatters";
import { equalSplits } from "../../domain/peopleEngine";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function PersonSplitPicker({
  people,
  splits,
  onChange,
  onInputFocus,
  onExpandSplit,
  familyPromptDismissed,
  onOpenFamilySetup,
  onDismissFamilyPrompt,
}: {
  people: Person[];
  splits: PersonSplit[];
  onChange: (next: PersonSplit[]) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onExpandSplit?: () => void;
  familyPromptDismissed?: boolean;
  onOpenFamilySetup?: () => void;
  onDismissFamilyPrompt?: () => void;
}) {
  const { tr } = useI18n();
  const [customOpen, setCustomOpen] = useState(false);

  if (people.length === 0) {
    if (familyPromptDismissed) return null;
    return (
      <View style={S.familyHintCard}>
        <View style={S.familyHintRow}>
          <View style={S.familyHintIcon}>
            <Ionicons name="people-outline" size={17} color={C.green} />
          </View>
          <View style={S.flex}>
            <Text style={S.familyHintTitle}>
              {tr("Deler du økonomi med noen?", "Sharing finances with someone?")}
            </Text>
            <Text style={S.familyHintText}>
              {tr(
                "Legg til samboer, barn eller familie for å knytte poster per person.",
                "Add a partner, children, or family to assign items per person.",
              )}
            </Text>
          </View>
        </View>
        <View style={S.familyHintActions}>
          {onOpenFamilySetup ? (
            <Pressable
              onPress={onOpenFamilySetup}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.familyHintPrimary,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="add" size={14} color={C.green} />
              <Text style={S.familyHintPrimaryText}>
                {tr("Sett opp familie", "Set up family")}
              </Text>
            </Pressable>
          ) : null}
          {onDismissFamilyPrompt ? (
            <Pressable
              onPress={() => {
                LayoutAnimation.configureNext(
                  LayoutAnimation.Presets.easeInEaseOut,
                );
                onDismissFamilyPrompt();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.familyHintDismiss,
                pressed && S.pressedSubtle,
              ]}
            >
              <Text style={S.familyHintDismissText}>
                {tr("Kun for meg selv", "Just for myself")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  const selectedIds = splits.map((s) => s.personId);
  const isSharedFelles = splits.length === 0;
  const totalPercent = splits.reduce((acc, s) => acc + s.share, 0);
  const remainingPercent = 100 - totalPercent;

  const togglePerson = (personId: string) => {
    const exists = selectedIds.includes(personId);
    const nextIds = exists
      ? selectedIds.filter((id) => id !== personId)
      : [...selectedIds, personId];
    if (nextIds.length < 2) setCustomOpen(false);
    onChange(equalSplits(nextIds));
  };

  const updateShare = (personId: string, raw: string) => {
    const digits = raw.replace(/[^0-9]/g, "");
    const value = digits ? Math.min(100, Number(digits)) : 0;
    onChange(
      splits.map((s) =>
        s.personId === personId ? { ...s, share: value } : s,
      ),
    );
  };

  const fillRemaining = () => {
    if (splits.length === 0 || remainingPercent <= 0) return;
    const lastIdx = splits.length - 1;
    onChange(
      splits.map((s, idx) =>
        idx === lastIdx
          ? { ...s, share: Math.min(100, s.share + remainingPercent) }
          : s,
      ),
    );
  };

  return (
    <>
      <Text style={S.formLabel}>
        {tr("Tilknyttet person", "Assigned person")}
      </Text>
      <View style={S.chips}>
        <Pressable
          onPress={() => {
            setCustomOpen(false);
            onChange([]);
          }}
          accessibilityRole="button"
          style={({ pressed }) => [
            S.chip,
            isSharedFelles && S.chipOn,
            pressed && S.pressedSubtle,
          ]}
        >
          <Text style={[S.chipText, isSharedFelles && S.chipTextOn]}>
            {tr("Felles", "Shared")}
          </Text>
        </Pressable>
        {people.map((person) => {
          const active = selectedIds.includes(person.id);
          const share = splits.find((s) => s.personId === person.id)?.share;
          return (
            <Pressable
              key={person.id}
              onPress={() => togglePerson(person.id)}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.chip,
                { flexDirection: "row", alignItems: "center", gap: 6 },
                active && S.chipOn,
                pressed && S.pressedSubtle,
              ]}
            >
              <View
                style={[
                  S.personDot,
                  { backgroundColor: person.color },
                  active && S.personDotActive,
                ]}
              />
              <Text style={[S.chipText, active && S.chipTextOn]}>
                {person.name}
                {active && splits.length > 1 && share !== undefined
                  ? ` (${fmtPct(share)})`
                  : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {splits.length >= 2 ? (
        <>
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(
                LayoutAnimation.Presets.easeInEaseOut,
              );
              const nextOpen = !customOpen;
              setCustomOpen(nextOpen);
              if (nextOpen) onExpandSplit?.();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.splitToggleLink,
              pressed && S.pressedSubtle,
            ]}
          >
            <Ionicons
              name={customOpen ? "chevron-up" : "options-outline"}
              size={15}
              color={C.green}
            />
            <Text style={S.splitToggleLinkText}>
              {customOpen
                ? tr("Skjul fordeling", "Hide split")
                : tr("Tilpass fordeling (%)", "Customize split (%)")}
            </Text>
          </Pressable>
          {customOpen ? (
            <View style={S.splitBox}>
              {splits.map((entry) => {
                const person = people.find((p) => p.id === entry.personId);
                if (!person) return null;
                return (
                  <View key={entry.personId} style={S.splitRow}>
                    <View style={S.splitRowLabel}>
                      <View
                        style={[
                          S.personDot,
                          { backgroundColor: person.color },
                        ]}
                      />
                      <Text style={S.cardTitle}>{person.name}</Text>
                    </View>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      <TextInput
                        value={entry.share ? String(entry.share) : ""}
                        onChangeText={(v) => updateShare(entry.personId, v)}
                        onFocus={onInputFocus}
                        selectTextOnFocus
                        maxLength={3}
                        keyboardType="number-pad"
                        placeholder="0"
                        style={S.splitPercentInput}
                      />
                      <Text style={S.cardSub}>%</Text>
                    </View>
                  </View>
                );
              })}
              <View style={[S.splitRow, { marginTop: 2, flexWrap: "wrap", gap: 8 }]}>
                <Text
                  style={[
                    S.cardSub,
                    totalPercent !== 100 && { color: C.amber },
                  ]}
                >
                  {tr("Sum", "Total")}: {fmtPct(totalPercent)}
                  {totalPercent !== 100
                    ? tr(
                        " (justeres ved lagring)",
                        " (auto-adjusted on save)",
                      )
                    : ""}
                </Text>
                <View style={{ flexDirection: "row", gap: 12 }}>
                  {remainingPercent > 0 ? (
                    <Pressable
                      onPress={fillRemaining}
                      accessibilityRole="button"
                      style={({ pressed }) => pressed && S.pressedSubtle}
                    >
                      <Text style={S.splitToggleLinkText}>
                        {tr(
                          `Fyll rest (${fmtPct(remainingPercent)})`,
                          `Fill rest (${fmtPct(remainingPercent)})`,
                        )}
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => onChange(equalSplits(selectedIds))}
                    accessibilityRole="button"
                    style={({ pressed }) => pressed && S.pressedSubtle}
                  >
                    <Text style={S.splitToggleLinkText}>
                      {tr("Del likt", "Split equally")}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );
}
