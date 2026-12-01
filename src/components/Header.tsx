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
import {
  isAllPersonFilter,
  isFilterBucketSelected,
  togglePersonFilterBucket,
} from "../domain/statisticsEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { PeriodControl, SheetHandle } from "./Common";
import { DraggablePeopleChips } from "./DraggablePeopleChips";

export function Header({
  title,
  annual,
  togglePeriod,
  onboardingComplete = true,
  people,
  personFilter,
  onChangePersonFilter,
  onReorderPeople,
  activeWorkspace,
  localBudgetName,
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
  onReorderPeople?: (nextPeople: Person[]) => void;
  activeWorkspace: ActiveWorkspace;
  localBudgetName?: string;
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

  const workspaceLabel =
    activeWorkspace.kind === "household"
      ? activeWorkspace.name
      : localBudgetName?.trim() || tr("Privat", "Personal");

  const allSelected = isAllPersonFilter(personFilter);
  const sharedSelected = isFilterBucketSelected(personFilter, "shared");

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
            <View style={S.headerBudgetRow}>
              <Pressable
                onPress={() => setScopeOpen(true)}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Aktivt budsjett: ${workspaceLabel}`,
                  `Active budget: ${workspaceLabel}`,
                )}
                accessibilityHint={tr(
                  "Bytt budsjett eller velg personer og avdelinger",
                  "Switch budget or filter by people and departments",
                )}
                style={({ pressed }) => [
                  S.headerBudgetPill,
                  pressed && S.pressedSoft,
                ]}
              >
                <Ionicons name="layers-outline" size={15} color={C.green} />
                <Text numberOfLines={1} style={S.headerBudgetText}>
                  {workspaceLabel}
                </Text>
                <Ionicons name="chevron-down" size={14} color={C.green} />
              </Pressable>
            </View>

            {people.length > 0 ? (
              <View style={S.headerPeopleRow}>
                <DraggablePeopleChips
                  people={people}
                  value={personFilter}
                  onChange={onChangePersonFilter}
                  onReorderPeople={onReorderPeople}
                  variant="header"
                />
              </View>
            ) : null}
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
              style={{ maxHeight: 440 }}
            >
              {signedIn && households.length > 0 ? (
                <View style={{ marginBottom: 10 }}>
                  <Text style={S.scopeSectionLabel}>
                    {tr("BUDSJETTER", "BUDGETS")}
                  </Text>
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
              ) : (
                <View style={{ marginBottom: 10 }}>
                  <Text style={S.scopeSectionLabel}>
                    {tr("BUDSJETT", "BUDGET")}
                  </Text>
                  <View style={[S.sortOption, S.sortOptionOn]}>
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="layers-outline"
                        size={17}
                        color={C.green}
                      />
                      <View style={S.flex}>
                        <Text style={[S.sortOptionText, S.sortOptionTextOn]}>
                          {workspaceLabel}
                        </Text>
                        {people.length === 0 ? (
                          <Text style={S.scopeOptionSub}>
                            {tr(
                              "Legg til personer eller avdelinger under Budsjetter for å filtrere oversikten.",
                              "Add people or departments under Budgets to filter the overview.",
                            )}
                          </Text>
                        ) : null}
                      </View>
                    </View>
                    <Ionicons name="checkmark" size={19} color={C.green} />
                  </View>
                </View>
              )}

              {people.length === 0 && signedIn && households.length > 0 ? (
                <Text style={[S.scopeOptionSub, { marginBottom: 8 }]}>
                  {tr(
                    "Legg til personer eller avdelinger under Budsjetter for å filtrere oversikten.",
                    "Add people or departments under Budgets to filter the overview.",
                  )}
                </Text>
              ) : null}

              {people.length > 0 ? (
                <View>
                  <Text style={S.scopeSectionLabel}>
                    {`${peopleSectionHeading} · ${tr("VELG ÉN ELLER FLERE", "SELECT ONE OR MORE")}`}
                  </Text>

                  <Pressable
                    onPress={() => {
                      onChangePersonFilter("all");
                      setScopeOpen(false);
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected: allSelected }}
                    style={({ pressed }) => [
                      S.sortOption,
                      allSelected && S.sortOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="people-outline"
                        size={17}
                        color={allSelected ? C.green : C.sub}
                      />
                      <View style={S.flex}>
                        <Text
                          style={[
                            S.sortOptionText,
                            allSelected && S.sortOptionTextOn,
                          ]}
                        >
                          {tr("Alle", "All")}
                        </Text>
                        <Text style={S.scopeOptionSub}>
                          {tr(
                            "Hele budsjettet samlet",
                            "Entire budget combined",
                          )}
                        </Text>
                      </View>
                    </View>
                    {allSelected ? (
                      <Ionicons name="checkmark" size={19} color={C.green} />
                    ) : null}
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      onChangePersonFilter(
                        togglePersonFilterBucket(personFilter, "shared"),
                      )
                    }
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: sharedSelected }}
                    style={({ pressed }) => [
                      S.sortOption,
                      sharedSelected && S.sortOptionOn,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name="layers-outline"
                        size={17}
                        color={sharedSelected ? C.green : C.sub}
                      />
                      <View style={S.flex}>
                        <Text
                          style={[
                            S.sortOptionText,
                            sharedSelected && S.sortOptionTextOn,
                          ]}
                        >
                          {tr("Felles", "Shared")}
                        </Text>
                        <Text style={S.scopeOptionSub}>
                          {tr(
                            "Poster markert som felles",
                            "Items marked as shared",
                          )}
                        </Text>
                      </View>
                    </View>
                    <Ionicons
                      name={
                        sharedSelected
                          ? "checkmark-circle"
                          : "ellipse-outline"
                      }
                      size={20}
                      color={sharedSelected ? C.green : C.muted}
                    />
                  </Pressable>

                  {people.map((person) => {
                    const active = isFilterBucketSelected(
                      personFilter,
                      person.id,
                    );
                    const dept = isDepartment(person);
                    return (
                      <Pressable
                        key={person.id}
                        onPress={() =>
                          onChangePersonFilter(
                            togglePersonFilterBucket(personFilter, person.id),
                          )
                        }
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: active }}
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
                                    "Poster tilknyttet avdelingen",
                                    "Items assigned to this department",
                                  )
                                : tr(
                                    "Kun egne tilknyttede poster",
                                    "Assigned items only",
                                  )}
                            </Text>
                          </View>
                        </View>
                        <Ionicons
                          name={
                            active ? "checkmark-circle" : "ellipse-outline"
                          }
                          size={20}
                          color={active ? C.green : C.muted}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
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
