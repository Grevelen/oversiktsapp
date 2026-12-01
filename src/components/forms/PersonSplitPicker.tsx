import { useState } from "react";
import {
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
  type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Person, PersonKind, PersonSplit } from "../../domain/types";
import { fmtPct, uid } from "../../domain/formatters";
import {
  PERSON_COLORS,
  equalSplits,
  formatSplitsSummary,
  isDepartment,
  nextPersonColor,
} from "../../domain/peopleEngine";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";
import { InfoTipButton } from "../InfoTip";

export function PersonSplitPicker({
  people,
  splits,
  selfName,
  onChange,
  onAddPerson,
  onInputFocus,
  onExpandSplit,
  onOpenFamilySetup,
  onOpenStatistics,
}: {
  people: Person[];
  splits: PersonSplit[];
  selfName?: string;
  onChange: (next: PersonSplit[]) => void;
  onAddPerson?: (person: Person) => void;
  onInputFocus?: (e: NativeSyntheticEvent<unknown>) => void;
  onExpandSplit?: () => void;
  onOpenFamilySetup?: () => void;
  onOpenStatistics?: () => void;
}) {
  const { tr, isBusiness } = useI18n();
  const [customOpen, setCustomOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const [newPersonKind, setNewPersonKind] = useState<PersonKind>(() =>
    isBusiness ? "department" : "person",
  );
  const [newPersonColor, setNewPersonColor] = useState(PERSON_COLORS[0]);
  const [newPersonError, setNewPersonError] = useState("");

  const hasPeople = people.length > 0;
  const selectedIds = splits.map((s) => s.personId);
  const isSharedFelles = splits.length === 0;
  const totalPercent = splits.reduce((acc, s) => acc + s.share, 0);
  const remainingPercent = 100 - totalPercent;
  const effectiveSelfName = selfName?.trim() || tr("Meg", "Me");

  const statusSummary = !hasPeople
    ? isBusiness
      ? tr("Hele bedriften", "Whole business")
      : tr("Kun meg", "Just me")
    : isSharedFelles
      ? tr("Felles", "Shared")
      : formatSplitsSummary(splits, people) || tr("Felles", "Shared");

  const toggleInfo = () => {
    const next = !infoOpen;
    setInfoOpen(next);
    if (next) {
      setAddingPerson(false);
      onExpandSplit?.();
    }
  };

  const openInlineAddPerson = () => {
    setInfoOpen(false);
    setNewPersonName("");
    setNewPersonKind(isBusiness ? "department" : "person");
    setNewPersonColor(nextPersonColor(people));
    setNewPersonError("");
    setAddingPerson(true);
    onExpandSplit?.();
  };

  const cancelInlineAddPerson = () => {
    Keyboard.dismiss();
    setAddingPerson(false);
    setNewPersonName("");
    setNewPersonError("");
  };

  const handleCreatePerson = () => {
    const trimmed = newPersonName.trim();
    if (!trimmed) {
      setNewPersonError(tr("Skriv inn et navn.", "Enter a name."));
      return;
    }
    const duplicate = people.some(
      (p) => p.name.trim().toLowerCase() === trimmed.toLowerCase(),
    );
    if (duplicate) {
      setNewPersonError(
        tr(
          "Det finnes allerede en med dette navnet.",
          "An entry with this name already exists.",
        ),
      );
      return;
    }
    if (!onAddPerson) return;
    const created: Person = {
      id: uid("p"),
      name: trimmed,
      color: newPersonColor,
      kind: newPersonKind,
    };
    onAddPerson(created);
    onChange(equalSplits([...selectedIds, created.id]));
    setAddingPerson(false);
    setNewPersonName("");
    setNewPersonError("");
    Keyboard.dismiss();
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
          <InfoTipButton
            open={infoOpen}
            onPress={toggleInfo}
            accessibilityLabel={tr(
              "Informasjon om tilknytning til person eller avdeling",
              "Information about assigning to a person or department",
            )}
          />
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
            <Ionicons
              name={isBusiness ? "briefcase-outline" : "person-outline"}
              size={14}
              color={C.dark}
            />
            <Text style={S.personSoloPillText}>
              {isBusiness
                ? tr("Hele bedriften", "Whole business")
                : tr("Kun meg", "Just me")}
            </Text>
          </View>
          {onAddPerson ? (
            <Pressable
              onPress={addingPerson ? cancelInlineAddPerson : openInlineAddPerson}
              accessibilityRole="button"
              accessibilityState={{ expanded: addingPerson }}
              style={({ pressed }) => [
                S.personAddChip,
                addingPerson && { borderColor: C.green, backgroundColor: C.pale },
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons
                name={addingPerson ? "close" : "add"}
                size={14}
                color={C.green}
              />
              <Text style={S.personAddChipText}>
                {isBusiness
                  ? tr("Legg til avdeling / person", "Add dept / person")
                  : tr("Legg til person / avdeling", "Add person / dept")}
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
            const dept = isDepartment(person);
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
                {dept ? (
                  <Ionicons
                    name="briefcase-outline"
                    size={12}
                    color={active ? C.white : person.color}
                  />
                ) : (
                  <View
                    style={[
                      S.personDot,
                      { backgroundColor: person.color },
                      active && S.personDotActive,
                    ]}
                  />
                )}
                <Text style={[S.chipText, active && S.chipTextOn]}>
                  {person.name}
                  {active && splits.length > 1 && share !== undefined
                    ? ` (${fmtPct(share)})`
                    : ""}
                </Text>
              </Pressable>
            );
          })}
          {onAddPerson ? (
            <Pressable
              onPress={addingPerson ? cancelInlineAddPerson : openInlineAddPerson}
              accessibilityRole="button"
              accessibilityState={{ expanded: addingPerson }}
              accessibilityLabel={tr(
                "Legg til person eller avdeling",
                "Add person or department",
              )}
              style={({ pressed }) => [
                S.personAddChip,
                addingPerson && { borderColor: C.green, backgroundColor: C.pale },
                pressed && S.pressedSubtle,
              ]}
            >
              <Ionicons
                name={addingPerson ? "close" : "add"}
                size={14}
                color={C.green}
              />
            </Pressable>
          ) : null}
        </View>
      )}

      {addingPerson ? (
        <View style={S.inlinePersonComposer}>
          <Text style={S.inlinePersonComposerTitle}>
            {tr("Legg til i budsjettet", "Add to budget")}
          </Text>
          <View style={S.chips}>
            {(isBusiness
              ? ([
                  {
                    kind: "department" as const,
                    icon: "briefcase-outline" as const,
                    label: tr("Avdeling", "Department"),
                  },
                  {
                    kind: "person" as const,
                    icon: "person-outline" as const,
                    label: tr("Person", "Person"),
                  },
                ] as const)
              : ([
                  {
                    kind: "person" as const,
                    icon: "person-outline" as const,
                    label: tr("Person", "Person"),
                  },
                  {
                    kind: "department" as const,
                    icon: "briefcase-outline" as const,
                    label: tr("Avdeling", "Department"),
                  },
                ] as const)
            ).map((opt) => {
              const active = newPersonKind === opt.kind;
              return (
                <Pressable
                  key={opt.kind}
                  onPress={() => setNewPersonKind(opt.kind)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    S.chip,
                    { flexDirection: "row", alignItems: "center", gap: 6 },
                    active && S.chipOn,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons
                    name={opt.icon}
                    size={13}
                    color={active ? C.white : C.green}
                  />
                  <Text style={[S.chipText, active && S.chipTextOn]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            value={newPersonName}
            onChangeText={(v) => {
              setNewPersonName(v);
              if (newPersonError) setNewPersonError("");
            }}
            onFocus={onInputFocus}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            onSubmitEditing={handleCreatePerson}
            placeholder={
              newPersonKind === "department"
                ? tr(
                    "Avdeling (f.eks. Drift, Salg eller IT)",
                    "Department (e.g. Ops, Sales, or IT)",
                  )
                : tr(
                    "Navn (f.eks. Sara eller Ola)",
                    "Name (e.g. Sara or Alex)",
                  )
            }
            style={[S.input, { marginBottom: 0 }]}
          />
          {!hasPeople && newPersonKind === "person" ? (
            <Text style={S.cardSub}>
              {tr(
                `«${effectiveSelfName}» legges også til automatisk.`,
                `“${effectiveSelfName}” will also be added automatically.`,
              )}
            </Text>
          ) : null}
          <View style={[S.personColorRow, { marginVertical: 2 }]}>
            {PERSON_COLORS.map((color) => (
              <Pressable
                key={color}
                onPress={() => setNewPersonColor(color)}
                accessibilityRole="button"
                accessibilityLabel={tr(`Velg farge ${color}`, `Choose color ${color}`)}
                style={[
                  S.personColorSwatch,
                  { backgroundColor: color },
                  newPersonColor === color && S.personColorSwatchOn,
                ]}
              >
                {newPersonColor === color ? (
                  <Ionicons name="checkmark" size={14} color={C.white} />
                ) : null}
              </Pressable>
            ))}
          </View>
          {newPersonError ? (
            <Text style={S.inlineErrorText}>{newPersonError}</Text>
          ) : null}
          <View style={S.inlinePersonActions}>
            <Pressable
              onPress={cancelInlineAddPerson}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.secondaryButton,
                { flex: 1 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Text style={S.secondaryButtonText}>
                {tr("Avbryt", "Cancel")}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleCreatePerson}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.primarySmall,
                { flex: 1, marginTop: 0 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {tr("Legg til og velg", "Add & select")}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {infoOpen ? (
        <View style={S.personInfoCard}>
          <Text style={S.personInfoTitle}>
            {hasPeople
              ? tr("Slik fungerer fordeling", "How assignment works")
              : tr("Personer og avdelinger", "People & departments")}
          </Text>
          {hasPeople ? (
            <View style={{ gap: 4 }}>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>{tr("Felles", "Shared")}: </Text>
                {tr(
                  "vises for hele budsjettet og som egen linje i Statistikk.",
                  "appears across the whole budget and as its own line in Statistics.",
                )}
              </Text>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>
                  {tr("Én person / avdeling", "One person / dept")}:{" "}
                </Text>
                {tr(
                  "vises i filtrert oversikt og i fordelingen under Statistikk.",
                  "appears in the filtered view and in the Statistics breakdown.",
                )}
              </Text>
              <Text style={S.personInfoText}>
                <Text style={S.statsBold}>
                  {tr("Flere", "Multiple")}:{" "}
                </Text>
                {tr(
                  "velg flere navn for lik eller egendefinert prosentfordeling.",
                  "select multiple entries for an equal or custom percentage split.",
                )}
              </Text>
            </View>
          ) : (
            <Text style={S.personInfoText}>
              {tr(
                "Bruker du Overs alene, trenger du ikke endre noe — alle poster teller i ditt budsjett. Legg til personer (f.eks. familie) eller avdelinger (f.eks. bedrift) for å knytte poster og se fordeling i Statistikk.",
                "If you use Overs alone, no setup is needed — all items count in your budget. Add people (e.g. family) or departments (e.g. business) to assign items and view the breakdown in Statistics.",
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
                    ? tr("Administrer budsjetter", "Manage budgets")
                    : tr("Åpne budsjetter", "Open budgets")}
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
                      {isDepartment(person) ? (
                        <Ionicons
                          name="briefcase-outline"
                          size={13}
                          color={person.color}
                        />
                      ) : (
                        <View
                          style={[
                            S.personDot,
                            { backgroundColor: person.color },
                          ]}
                        />
                      )}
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
