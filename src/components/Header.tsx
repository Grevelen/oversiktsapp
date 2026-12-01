import { useState } from "react";
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type {
  ActiveWorkspace,
  CloudSyncStatus,
  Icon,
  Person,
  PersonFilter,
  Tab,
} from "../domain/types";
import type { FamilyWorkspaceSummary } from "../hooks/useCloudSync";
import { isDepartment } from "../domain/peopleEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { PeriodControl, SheetHandle } from "./Common";

export function Header({
  title,
  annual,
  togglePeriod,
  onboardingComplete = true,
  people,
  personFilter,
  onChangePersonFilter,
  activeWorkspace,
  households,
  switchingWorkspace,
  onSelectWorkspace,
  onManageFamily,
  onOpenAbout,
  cloudSyncStatus,
  personalCloudEnabled,
  signedIn,
  onCloudPress,
}: {
  title: Tab;
  annual: boolean;
  togglePeriod: () => void;
  onboardingComplete?: boolean;
  people: Person[];
  personFilter: PersonFilter;
  onChangePersonFilter: (next: PersonFilter) => void;
  activeWorkspace: ActiveWorkspace;
  households: FamilyWorkspaceSummary[];
  switchingWorkspace: boolean;
  onSelectWorkspace: (next: ActiveWorkspace) => Promise<void>;
  onManageFamily: () => void;
  onOpenAbout: () => void;
  cloudSyncStatus: CloudSyncStatus;
  personalCloudEnabled: boolean;
  signedIn: boolean;
  onCloudPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { tr, trTab } = useI18n();
  const [scopeOpen, setScopeOpen] = useState(false);

  const hasDepartments = people.some((p) => isDepartment(p));
  const hasPeople = people.some((p) => !isDepartment(p));
  const peopleSectionHeading =
    hasDepartments && hasPeople
      ? tr("PERSONER OG AVDELINGER", "PEOPLE & DEPARTMENTS")
      : hasDepartments
        ? tr("AVDELINGER", "DEPARTMENTS")
        : tr("PERSONER", "PEOPLE");

  const handleSelectWorkspace = async (next: ActiveWorkspace) => {
    setScopeOpen(false);
    try {
      await onSelectWorkspace(next);
    } catch (error) {
      Alert.alert(
        tr("Kunne ikke bytte budsjett", "Could not switch budget"),
        error instanceof Error
          ? error.message
          : tr(
              "Sjekk internettforbindelsen og prøv igjen.",
              "Check your internet connection and try again.",
            ),
      );
    }
  };

  const cloudLabel = !signedIn
    ? tr("Lagret lokalt", "Saved locally")
    : !personalCloudEnabled
      ? tr("Kobler til", "Connecting")
      : cloudSyncStatus === "loading"
        ? tr("Henter", "Fetching")
        : cloudSyncStatus === "uploading"
          ? tr("Laster opp", "Uploading")
          : cloudSyncStatus === "error"
            ? tr("Feil", "Error")
            : tr("Oppdatert", "Synced");

  const cloudIcon: Icon = !signedIn
    ? "phone-portrait-outline"
    : !personalCloudEnabled
      ? "cloud-outline"
      : cloudSyncStatus === "loading"
        ? "sync-outline"
        : cloudSyncStatus === "uploading"
          ? "cloud-upload-outline"
          : cloudSyncStatus === "error"
            ? "cloud-offline-outline"
            : "cloud-done-outline";

  const selectedPerson =
    personFilter !== "all" && personFilter !== "shared"
      ? people.find((p) => p.id === personFilter) || null
      : null;

  const isFiltered =
    personFilter !== "all" || activeWorkspace.kind === "household";

  const workspaceLabel =
    activeWorkspace.kind === "household"
      ? activeWorkspace.name
      : tr("Mitt budsjett", "My budget");

  const scopeLabel = (() => {
    const personPart =
      people.length === 0
        ? tr("Mitt budsjett", "My budget")
        : personFilter === "all"
          ? tr("Alle", "All")
          : personFilter === "shared"
            ? tr("Felles", "Shared")
            : selectedPerson?.name || tr("Alle", "All");

    if (activeWorkspace.kind === "household") {
      return people.length === 0 || personFilter === "all"
        ? activeWorkspace.name
        : `${activeWorkspace.name} • ${personPart}`;
    }
    return personPart;
  })();

  const scopeIcon: Icon =
    activeWorkspace.kind === "household"
      ? "home-outline"
      : people.length === 0
        ? "person-outline"
        : personFilter === "shared"
          ? "home-outline"
          : "people-outline";

  return (
    <>
      <View style={S.header}>
        <View style={S.headerTopRow}>
          <View style={S.brandTitle}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              style={S.title}
            >
              {trTab(title)}
            </Text>
          </View>
          <View style={S.headerActions}>
            {onboardingComplete ? (
              <PeriodControl
                annual={annual}
                toggle={togglePeriod}
                variant="header"
              />
            ) : null}
            <Pressable
              onPress={onCloudPress}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={tr(
                `Lagringsstatus: ${cloudLabel}`,
                `Storage status: ${cloudLabel}`,
              )}
              accessibilityHint={tr(
                "Viser informasjon om lokal lagring og skysynkronisering",
                "Shows information about local storage and cloud sync",
              )}
              style={({ pressed }) => [
                S.headerCloudStatus,
                cloudSyncStatus === "error" && S.headerCloudStatusError,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons
                name={cloudIcon}
                size={18}
                color={cloudSyncStatus === "error" ? C.red : C.green}
              />
            </Pressable>
            <Pressable
              onPress={onOpenAbout}
              hitSlop={4}
              accessibilityRole="button"
              accessibilityLabel={tr(
                "Meny og innstillinger",
                "Menu and settings",
              )}
              accessibilityHint={tr(
                "Åpner menyen for statistikk, konto, budsjetter, språk og innstillinger",
                "Opens the menu for statistics, account, budgets, language, and settings",
              )}
              style={({ pressed }) => [S.avatar, pressed && S.pressedSoft]}
            >
              <Ionicons name="menu-outline" size={21} color={C.green} />
            </Pressable>
          </View>
        </View>

        {onboardingComplete ? (
          <View style={S.headerContextRow}>
            {people.length === 0 ? (
              <Pressable
                onPress={() => setScopeOpen(true)}
                hitSlop={{ top: 4, bottom: 6, left: 4, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Aktivt budsjett: ${scopeLabel}`,
                  `Active budget: ${scopeLabel}`,
                )}
                accessibilityHint={tr(
                  "Bytt budsjett eller administrer personer og avdelinger",
                  "Switch budget or manage people and departments",
                )}
                style={({ pressed }) => [
                  S.headerScopePill,
                  isFiltered && S.headerScopePillFiltered,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons
                  name={scopeIcon}
                  size={13}
                  color={isFiltered ? C.green : C.sub}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    S.headerScopeText,
                    isFiltered && S.headerScopeTextFiltered,
                  ]}
                >
                  {scopeLabel}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={13}
                  color={isFiltered ? C.green : C.muted}
                />
              </Pressable>
            ) : (
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  flex: 1,
                }}
              >
                {activeWorkspace.kind === "household" ||
                (signedIn && households.length > 0) ? (
                  <Pressable
                    onPress={() => setScopeOpen(true)}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      `Budsjett: ${workspaceLabel}`,
                      `Budget: ${workspaceLabel}`,
                    )}
                    style={({ pressed }) => [
                      S.headerScopePill,
                      activeWorkspace.kind === "household" &&
                        S.headerScopePillFiltered,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons
                      name={
                        activeWorkspace.kind === "household"
                          ? "layers-outline"
                          : "person-outline"
                      }
                      size={13}
                      color={
                        activeWorkspace.kind === "household" ? C.green : C.sub
                      }
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        S.headerScopeText,
                        activeWorkspace.kind === "household" &&
                          S.headerScopeTextFiltered,
                      ]}
                    >
                      {workspaceLabel}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={
                        activeWorkspace.kind === "household"
                          ? C.green
                          : C.muted
                      }
                    />
                  </Pressable>
                ) : null}

                <ScrollView
                  horizontal
                  style={{ flex: 1 }}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={S.headerPeopleScroll}
                >
                  <Pressable
                    onPress={() => onChangePersonFilter("all")}
                    accessibilityRole="button"
                    accessibilityState={{ selected: personFilter === "all" }}
                    style={({ pressed }) => [
                      S.headerQuickChip,
                      personFilter === "all" && S.headerQuickChipOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Text
                      style={[
                        S.headerQuickChipText,
                        personFilter === "all" && S.headerQuickChipTextOn,
                      ]}
                    >
                      {tr("Felles", "All")}
                    </Text>
                  </Pressable>

                  {people.map((person) => {
                    const active = personFilter === person.id;
                    const dept = isDepartment(person);
                    return (
                      <Pressable
                        key={person.id}
                        onPress={() => onChangePersonFilter(person.id)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          S.headerQuickChip,
                          active && S.headerQuickChipOn,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        {dept ? (
                          <Ionicons
                            name="briefcase-outline"
                            size={11}
                            color={active ? C.white : person.color}
                          />
                        ) : (
                          <View
                            style={[
                              S.headerScopeDot,
                              { backgroundColor: person.color },
                              active && S.personDotActive,
                            ]}
                          />
                        )}
                        <Text
                          numberOfLines={1}
                          style={[
                            S.headerQuickChipText,
                            active && S.headerQuickChipTextOn,
                          ]}
                        >
                          {person.name}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {personFilter === "shared" ? (
                    <Pressable
                      onPress={() => onChangePersonFilter("all")}
                      accessibilityRole="button"
                      accessibilityState={{ selected: true }}
                      style={({ pressed }) => [
                        S.headerQuickChip,
                        S.headerQuickChipOn,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Text
                        style={[
                          S.headerQuickChipText,
                          S.headerQuickChipTextOn,
                        ]}
                      >
                        {tr("Kun fellesposter", "Shared only")}
                      </Text>
                    </Pressable>
                  ) : null}
                </ScrollView>

                {!(
                  activeWorkspace.kind === "household" ||
                  (signedIn && households.length > 0)
                ) ? (
                  <Pressable
                    onPress={() => setScopeOpen(true)}
                    hitSlop={4}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      "Administrer budsjetter",
                      "Manage budgets",
                    )}
                    style={({ pressed }) => [
                      S.headerQuickChip,
                      { paddingHorizontal: 8 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="options-outline"
                      size={14}
                      color={C.green}
                    />
                  </Pressable>
                ) : null}
              </View>
            )}
          </View>
        ) : null}
      </View>

      <Modal
        visible={scopeOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setScopeOpen(false)}
      >
        <View style={S.sortModalRoot}>
          <Pressable
            style={S.sortBackdrop}
            onPress={() => setScopeOpen(false)}
          />
          <View
            style={[
              S.sortSheet,
              { paddingBottom: Math.max(24, insets.bottom + 14) },
            ]}
          >
            <SheetHandle />
            <View style={S.sortSheetHead}>
              <Text style={S.sortSheetTitle}>
                {tr("Budsjett og visning", "Budget & view")}
              </Text>
              <Pressable
                onPress={() => setScopeOpen(false)}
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

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 420 }}
            >
              {signedIn && households.length > 0 ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={S.scopeSectionLabel}>
                    {tr("BUDSJETTER", "BUDGETS")}
                  </Text>
                  <Pressable
                    onPress={() =>
                      void handleSelectWorkspace({ kind: "personal" })
                    }
                    disabled={switchingWorkspace}
                    accessibilityRole="button"
                    accessibilityState={{
                      selected: activeWorkspace.kind === "personal",
                    }}
                    style={({ pressed }) => [
                      S.sortOption,
                      activeWorkspace.kind === "personal" && S.sortOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="person-outline"
                        size={17}
                        color={
                          activeWorkspace.kind === "personal"
                            ? C.green
                            : C.sub
                        }
                      />
                      <Text
                        style={[
                          S.sortOptionText,
                          activeWorkspace.kind === "personal" &&
                            S.sortOptionTextOn,
                        ]}
                      >
                        {tr("Mitt budsjett", "My budget")}
                      </Text>
                    </View>
                    {activeWorkspace.kind === "personal" ? (
                      <Ionicons name="checkmark" size={19} color={C.green} />
                    ) : null}
                  </Pressable>

                  {households.map((h) => {
                    const active =
                      activeWorkspace.kind === "household" &&
                      activeWorkspace.householdId === h.id;
                    return (
                      <Pressable
                        key={h.id}
                        onPress={() =>
                          void handleSelectWorkspace({
                            kind: "household",
                            householdId: h.id,
                            name: h.name,
                          })
                        }
                        disabled={switchingWorkspace}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          S.sortOption,
                          active && S.sortOptionOn,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <View style={S.scopeOptionLeft}>
                          <Ionicons
                            name="layers-outline"
                            size={17}
                            color={active ? C.green : C.sub}
                          />
                          <Text
                            style={[
                              S.sortOptionText,
                              active && S.sortOptionTextOn,
                            ]}
                          >
                            {h.name}
                          </Text>
                        </View>
                        {active ? (
                          <Ionicons
                            name="checkmark"
                            size={19}
                            color={C.green}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}

              {people.length === 0 ? (
                <View style={{ marginBottom: 4 }}>
                  <View style={[S.sortOption, S.sortOptionOn]}>
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="person-outline"
                        size={17}
                        color={C.green}
                      />
                      <View style={S.flex}>
                        <Text style={[S.sortOptionText, S.sortOptionTextOn]}>
                          {workspaceLabel}
                        </Text>
                        <Text style={S.scopeOptionSub}>
                          {tr(
                            "Legg til personer eller avdelinger under Budsjetter for å filtrere oversikten.",
                            "Add people or departments under Budgets to filter the overview.",
                          )}
                        </Text>
                      </View>
                    </View>
                    <Ionicons name="checkmark" size={19} color={C.green} />
                  </View>
                </View>
              ) : (
                <View>
                  <Text style={S.scopeSectionLabel}>
                    {peopleSectionHeading}
                  </Text>
                  <Pressable
                    onPress={() => {
                      onChangePersonFilter("all");
                      setScopeOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: personFilter === "all" }}
                    style={({ pressed }) => [
                      S.sortOption,
                      personFilter === "all" && S.sortOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="people-outline"
                        size={17}
                        color={personFilter === "all" ? C.green : C.sub}
                      />
                      <View style={S.flex}>
                        <Text
                          style={[
                            S.sortOptionText,
                            personFilter === "all" && S.sortOptionTextOn,
                          ]}
                        >
                          {tr("Felles", "All")}
                        </Text>
                        <Text style={S.scopeOptionSub}>
                          {tr(
                            "Hele budsjettet samlet",
                            "Entire budget combined",
                          )}
                        </Text>
                      </View>
                    </View>
                    {personFilter === "all" ? (
                      <Ionicons name="checkmark" size={19} color={C.green} />
                    ) : null}
                  </Pressable>

                  {people.map((person) => {
                    const active = personFilter === person.id;
                    const dept = isDepartment(person);
                    return (
                      <Pressable
                        key={person.id}
                        onPress={() => {
                          onChangePersonFilter(person.id);
                          setScopeOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          S.sortOption,
                          active && S.sortOptionOn,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <View style={S.scopeOptionLeft}>
                          {dept ? (
                            <Ionicons
                              name="briefcase-outline"
                              size={16}
                              color={person.color}
                            />
                          ) : (
                            <View
                              style={[
                                S.headerScopeDot,
                                {
                                  width: 12,
                                  height: 12,
                                  borderRadius: 6,
                                  backgroundColor: person.color,
                                },
                              ]}
                            />
                          )}
                          <View style={S.flex}>
                            <Text
                              style={[
                                S.sortOptionText,
                                active && S.sortOptionTextOn,
                              ]}
                            >
                              {person.name}
                            </Text>
                            <Text style={S.scopeOptionSub}>
                              {dept
                                ? tr(
                                    "Poster for avdelingen + felles",
                                    "Department items + shared",
                                  )
                                : tr(
                                    "Egne poster + alle felles poster",
                                    "Own items + all shared items",
                                  )}
                            </Text>
                          </View>
                        </View>
                        {active ? (
                          <Ionicons
                            name="checkmark"
                            size={19}
                            color={C.green}
                          />
                        ) : null}
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => {
                      onChangePersonFilter("shared");
                      setScopeOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: personFilter === "shared" }}
                    style={({ pressed }) => [
                      S.sortOption,
                      personFilter === "shared" && S.sortOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="layers-outline"
                        size={17}
                        color={personFilter === "shared" ? C.green : C.sub}
                      />
                      <View style={S.flex}>
                        <Text
                          style={[
                            S.sortOptionText,
                            personFilter === "shared" && S.sortOptionTextOn,
                          ]}
                        >
                          {tr("Kun felles", "Shared only")}
                        </Text>
                        <Text style={S.scopeOptionSub}>
                          {tr(
                            "Poster markert som felles",
                            "Items marked as shared",
                          )}
                        </Text>
                      </View>
                    </View>
                    {personFilter === "shared" ? (
                      <Ionicons name="checkmark" size={19} color={C.green} />
                    ) : null}
                  </Pressable>
                </View>
              )}
            </ScrollView>

            <Pressable
              onPress={() => {
                setScopeOpen(false);
                if (Platform.OS === "ios") {
                  setTimeout(onManageFamily, 260);
                } else {
                  onManageFamily();
                }
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.sheetSecondaryAction,
                pressed && S.pressedSoft,
              ]}
            >
              <Ionicons name="layers-outline" size={16} color={C.green} />
              <Text style={S.sheetSecondaryActionText}>
                {tr("Administrer budsjetter", "Manage budgets")}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
