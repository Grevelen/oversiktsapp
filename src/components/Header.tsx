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
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { Ionicons } from "@expo/vector-icons";
import type {
  ActiveWorkspace,
  BudgetType,
  CloudSyncStatus,
  Icon,
  Person,
  PersonFilter,
  Tab,
} from "../domain/types";
import type { FamilyWorkspaceSummary } from "../hooks/useCloudSync";
import {
  LOCAL_DEFAULT_BUDGET_ID,
  workspaceForLocalBudget,
  type LocalBudgetSummary,
} from "../domain/migrations";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { PeriodControl, SheetHandle } from "./Common";
import { DraggablePeopleChips } from "./DraggablePeopleChips";
import {
  GlassCloseButton,
  LiquidGlassGroup,
  LiquidGlassView,
} from "./LiquidGlass";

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
  budgetType,
  households,
  localBudgets = [],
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
  budgetType?: BudgetType;
  households: FamilyWorkspaceSummary[];
  localBudgets?: LocalBudgetSummary[];
  switchingWorkspace: boolean;
  onSelectWorkspace: (next: ActiveWorkspace) => Promise<void>;
  onManageFamily: () => void;
  onOpenAbout: () => void;
  cloudSyncStatus: CloudSyncStatus;
  personalCloudEnabled: boolean;
  signedIn: boolean;
  onCloudPress: () => void;
}) {
  const {
    insets,
    isExpanded,
    contentMaxWidth,
    horizontalPadding,
    usableHeight,
    modalHorizontalInsets,
    sheetContainerStyle,
  } = useResponsiveLayout();
  const { tr, trTab } = useI18n();
  const [scopeOpen, setScopeOpen] = useState(false);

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
      : activeWorkspace.kind === "local"
        ? activeWorkspace.name
        : localBudgetName?.trim() || tr("Privat", "Personal");

  return (
    <>
      <View
        style={[
          S.header,
          { paddingHorizontal: horizontalPadding },
          contentMaxWidth
            ? {
                width: "100%",
                maxWidth: contentMaxWidth,
                alignSelf: "center",
              }
            : null,
        ]}
      >
        <View style={S.headerTopRow}>
          <View style={S.headerTitleCluster}>
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.72}
              style={S.title}
            >
              {trTab(title)}
            </Text>
            {onboardingComplete ? (
              <Pressable
                onPress={() => setScopeOpen(true)}
                hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Aktivt budsjett: ${workspaceLabel}`,
                  `Active budget: ${workspaceLabel}`,
                )}
                accessibilityHint={tr(
                  "Bytt budsjettark eller administrer budsjetter",
                  "Switch budget sheet or manage budgets",
                )}
                style={({ pressed }) => [
                  { flexShrink: 1 },
                  pressed && S.pressedSoft,
                ]}
              >
                <LiquidGlassView
                  variant="control"
                  interactive
                  style={[
                    S.headerBudgetPill,
                    isExpanded && { maxWidth: 260 },
                  ]}
                >
                  <Ionicons
                    name={
                      budgetType === "business"
                        ? "briefcase-outline"
                        : "layers-outline"
                    }
                    size={13}
                    color={C.dark}
                  />
                  <Text numberOfLines={1} style={S.headerBudgetText}>
                    {workspaceLabel}
                  </Text>
                  <Ionicons name="chevron-down" size={12} color={C.muted} />
                </LiquidGlassView>
              </Pressable>
            ) : null}
          </View>
          <LiquidGlassGroup spacing={8} style={S.headerActions}>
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
              style={({ pressed }) => [pressed && S.pressedSoft]}
            >
              <LiquidGlassView
                variant={
                  cloudSyncStatus === "error" ? "controlError" : "control"
                }
                interactive
                style={S.headerCloudStatus}
              >
                <Ionicons
                  name={cloudIcon}
                  size={18}
                  color={cloudSyncStatus === "error" ? C.red : C.dark}
                />
              </LiquidGlassView>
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
              style={({ pressed }) => [pressed && S.pressedSoft]}
            >
              <LiquidGlassView
                variant="control"
                interactive
                style={S.avatar}
              >
                <Ionicons name="menu-outline" size={21} color={C.dark} />
              </LiquidGlassView>
            </Pressable>
          </LiquidGlassGroup>
        </View>

        {onboardingComplete && people.length > 0 ? (
          <View style={[S.headerPeopleRow, { marginTop: 6 }]}>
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

      <Modal
        visible={scopeOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
        onRequestClose={() => setScopeOpen(false)}
      >
        <View style={[S.sortModalRoot, modalHorizontalInsets]}>
          <Pressable
            style={S.sortBackdrop}
            onPress={() => setScopeOpen(false)}
          />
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
                {tr("Budsjetter", "Budgets")}
              </Text>
              <GlassCloseButton
                onPress={() => setScopeOpen(false)}
                accessibilityLabel={tr("Lukk", "Close")}
              />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              style={{
                maxHeight: Math.min(380, Math.round(usableHeight * 0.52)),
              }}
            >
              {signedIn && households.length > 0 ? (
                <View style={{ marginBottom: 6 }}>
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
                            name={
                              active && budgetType === "business"
                                ? "briefcase-outline"
                                : "layers-outline"
                            }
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
              ) : localBudgets.length > 0 ? (
                <View style={{ marginBottom: 6 }}>
                  {localBudgets.map((b) => {
                    const isDefault = b.id === LOCAL_DEFAULT_BUDGET_ID;
                    const active = isDefault
                      ? activeWorkspace.kind === "personal"
                      : activeWorkspace.kind === "local" &&
                        activeWorkspace.localId === b.id;
                    const label =
                      (active ? localBudgetName?.trim() : "") ||
                      b.name.trim() ||
                      tr("Privat", "Personal");
                    const targetWs = workspaceForLocalBudget({
                      id: b.id,
                      name: label,
                    });
                    return (
                      <Pressable
                        key={b.id}
                        onPress={() => void handleSelectWorkspace(targetWs)}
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
                            name={
                              active && budgetType === "business"
                                ? "briefcase-outline"
                                : "layers-outline"
                            }
                            size={17}
                            color={active ? C.green : C.sub}
                          />
                          <Text
                            style={[
                              S.sortOptionText,
                              active && S.sortOptionTextOn,
                            ]}
                          >
                            {label}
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
                <View style={{ marginBottom: 6 }}>
                  <View style={[S.sortOption, S.sortOptionOn]}>
                    <View style={S.scopeOptionLeft}>
                      <Ionicons
                        name={
                          budgetType === "business"
                            ? "briefcase-outline"
                            : "layers-outline"
                        }
                        size={17}
                        color={C.green}
                      />
                      <Text style={[S.sortOptionText, S.sortOptionTextOn]}>
                        {workspaceLabel}
                      </Text>
                    </View>
                    <Ionicons name="checkmark" size={19} color={C.green} />
                  </View>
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
