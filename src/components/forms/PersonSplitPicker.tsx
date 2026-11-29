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
import { equalSplits, formatSplitsSummary } from "../../domain/peopleEngine";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function PersonSplitPicker({
  people,
  splits,
  onChange,
  onInputFocus,
  onExpandSplit,
  onOpenFamilySetup,
  onOpenStatistics,
}: {
  people: Person[];
  splits: PersonSplit[];
  onChange: (next: PersonSplit[]) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onExpandSplit?: () => void;
  onOpenFamilySetup?: () => void;
  onOpenStatistics?: () => void;
}) {
  const { tr } = useI18n();
  const [customOpen, setCustomOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  const hasPeople = people.length > 0;
  const selectedIds = splits.map((s) => s.personId);
  const isSharedFelles = splits.length === 0;
  const totalPercent = splits.reduce((acc, s) => acc + s.share, 0);
  const remainingPercent = 100 - totalPercent;

  const statusSummary = !hasPeople
    ? tr("Kun meg", "Just me")
    : isSharedFelles
      ? tr("Felles", "Shared")
      : formatSplitsSummary(splits, people) || tr("Felles", "Shared");

  const toggleInfo = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    const next = !infoOpen;
    setInfoOpen(next);
    if (next) onExpandSplit?.();
  };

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
    <View style={S.personSection}>
      <View style={S.personHeaderRow}>
        <View style={S.personHeaderLeft}>
          <Text style={[S.formLabel, { marginTop: 0, marginBottom: 0 }]}>
            {tr("Tilknyttet", "Assigned to")}
          </Text>
          <Pressable
            onPress={toggleInfo}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityState={{ expanded: infoOpen }}
            accessibilityLabel={tr(
              "Informasjon om tilknytning per person",
              "Information about assigning per person",
            )}
            style={({ pressed }) => [
              S.personHelpBtn,
              infoOpen && S.personHelpBtnOn,
              pressed && S.pressedSubtle,
            ]}
          >
            <Ionicons
              name="help-circle-outline"
              size={18}
              color={infoOpen ? C.green : C.muted}
            />
          </Pressable>
        </View>
        {hasPeople ? (
          <Text numberOfLines={1} style={S.personStatusLabel}>
            {statusSummary}
          </Text>
        ) : null}
      </View>

      {!hasPeople ? (
        <View style={S.chips}>
          <View style={S.personSoloPill}>
            <Ionicons name="person-outline" size={14} color={C.dark} />
            <Text style={S.personSoloPillText}>
              {tr("Kun meg", "Just me")}
            </Text>
          </View>
          {onOpenFamilySetup ? (
            <Pressable
              onPress={onOpenFamilySetup}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.personAddChip,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="add" size={14} color={C.green} />
              <Text style={S.personAddChipText}>
                {tr("Legg til person", "Add person")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : (
        <View style={S.chips}>
          <Pressable
            onPress={() => {
              setCustomOpen(false);
              onChange([]);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: isSharedFelles }}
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
                accessibilityState={{ selected: active }}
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
          {onOpenFamilySetup ? (
            <Pressable
              onPress={onOpenFamilySetup}
              accessibilityRole="button"
              accessibilityLabel={tr(
                "Legg til person i husholdning",
                "Add person to household",
              )}
              style={({ pressed }) => [
                S.personAddChip,
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons name="add" size={14} color={C.green} />
            </Pressable>
          ) : null}
        </View>
      )}

      {infoOpen ? (
        <View style={S.personInfoCard}>
          <Text style={S.personInfoTitle}>
            {hasPeople
              ? tr("Slik fungerer fordeling", "How assignment works")
              : tr("Budsjett per person", "Per-person budgeting")}
          </Text>
          {hasPeople ? (
            <View style={{ gap: 4 }}>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>{tr("Felles", "Shared")}: </Text>
                {tr(
                  "vises i alle budsjettene og som egen linje i Statistikk.",
                  "appears in every budget and as its own line in Statistics.",
                )}
              </Text>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>
                  {tr("Én person", "One person")}:{" "}
                </Text>
                {tr(
                  "vises i personens eget budsjett og fordeling i Statistikk.",
                  "appears in that person's budget and Statistics breakdown.",
                )}
              </Text>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>
                  {tr("Flere personer", "Multiple people")}:{" "}
                </Text>
                {tr(
                  "velg flere navn for lik eller egendefinert prosentfordeling.",
                  "select multiple names for an equal or custom percentage split.",
                )}
              </Text>
            </View>
          ) : (
            <Text style={S.personInfoText}>
              {tr(
                "Bruker du Overs alene, trenger du ikke endre noe — alle poster teller i ditt budsjett. Legger du til partner, barn eller andre i husholdningen, kan du knytte poster per person og se fordeling i Statistikk.",
                "If you use Overs alone, no setup is needed — all items count in your budget. Add a partner, children, or others to your household to assign items per person and view the breakdown in Statistics.",
              )}
            </Text>
          )}
          <View style={S.personInfoActions}>
            {onOpenStatistics ? (
              <Pressable
                onPress={onOpenStatistics}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.familyHintPrimary,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Ionicons name="bar-chart-outline" size={14} color={C.green} />
                <Text style={S.familyHintPrimaryText}>
                  {hasPeople
                    ? tr("Se i Statistikk", "View in Statistics")
                    : tr("Åpne statistikk", "Open statistics")}
                </Text>
              </Pressable>
            ) : null}
            {onOpenFamilySetup ? (
              <Pressable
                onPress={onOpenFamilySetup}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.familyHintDismiss,
                  pressed && S.pressedSubtle,
                ]}
              >
                <Text style={[S.familyHintDismissText, { color: C.green }]}>
                  {hasPeople
                    ? tr("Administrer husholdning", "Manage household")
                    : tr("Sett opp husholdning", "Set up household")}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {hasPeople && splits.length >= 2 ? (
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
              <View
                style={[S.splitRow, { marginTop: 2, flexWrap: "wrap", gap: 8 }]}
              >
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
    </View>
  );
}
