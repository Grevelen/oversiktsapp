import { useState } from "react";
import {
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Person, PersonSplit } from "../../domain/types";
import { equalSplits } from "../../domain/peopleEngine";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function PersonSplitPicker({
  people,
  splits,
  onChange,
  onInputFocus,
  onExpandSplit,
}: {
  people: Person[];
  splits: PersonSplit[];
  onChange: (next: PersonSplit[]) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onExpandSplit?: () => void;
}) {
  const [customOpen, setCustomOpen] = useState(false);

  if (people.length === 0) return null;

  const selectedIds = splits.map((s) => s.personId);
  const isSharedFelles = splits.length === 0;
  const totalPercent = splits.reduce((acc, s) => acc + s.share, 0);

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

  return (
    <>
      <Text style={S.formLabel}>Tilknyttet person</Text>
      <View style={S.chips}>
        <Pressable
          onPress={() => {
            setCustomOpen(false);
            onChange([]);
          }}
          style={[S.chip, isSharedFelles && S.chipOn]}
        >
          <Text style={[S.chipText, isSharedFelles && S.chipTextOn]}>
            Felles
          </Text>
        </Pressable>
        {people.map((person) => {
          const active = selectedIds.includes(person.id);
          const share = splits.find((s) => s.personId === person.id)?.share;
          return (
            <Pressable
              key={person.id}
              onPress={() => togglePerson(person.id)}
              style={[
                S.chip,
                { flexDirection: "row", alignItems: "center", gap: 6 },
                active && S.chipOn,
              ]}
            >
              <View
                style={[
                  S.personDot,
                  { backgroundColor: active ? C.white : person.color },
                ]}
              />
              <Text style={[S.chipText, active && S.chipTextOn]}>
                {person.name}
                {active && splits.length > 1 ? ` (${share}%)` : ""}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {splits.length >= 2 ? (
        <>
          <Pressable
            onPress={() => {
              const nextOpen = !customOpen;
              setCustomOpen(nextOpen);
              if (nextOpen) onExpandSplit?.();
            }}
            style={S.splitToggleLink}
          >
            <Ionicons
              name={customOpen ? "chevron-up" : "options-outline"}
              size={15}
              color={C.green}
            />
            <Text style={S.splitToggleLinkText}>
              {customOpen ? "Skjul fordeling" : "Tilpass fordeling (%)"}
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
              <View style={[S.splitRow, { marginTop: 2 }]}>
                <Text
                  style={[
                    S.cardSub,
                    totalPercent !== 100 && { color: C.amber },
                  ]}
                >
                  Sum: {totalPercent} %
                  {totalPercent !== 100
                    ? " (justeres automatisk til 100 % ved lagring)"
                    : ""}
                </Text>
                <Pressable
                  onPress={() => onChange(equalSplits(selectedIds))}
                  accessibilityRole="button"
                >
                  <Text style={S.splitToggleLinkText}>Del likt</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </>
  );
}
