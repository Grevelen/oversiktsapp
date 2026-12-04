import { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
  type TextInputInstance,
} from "react-native";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import * as AppleAuthentication from "expo-apple-authentication";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import type { Session } from "@supabase/supabase-js";
import type {
  ActiveWorkspace,
  AppData,
  AppLocale,
  BudgetType,
  CloudSyncStatus,
  CurrencyCode,
  Icon,
  Person,
  PersonKind,
} from "../domain/types";
import type { FamilyWorkspaceSummary } from "../hooks/useCloudSync";
import {
  LOCAL_DEFAULT_BUDGET_ID,
  workspaceForLocalBudget,
  type LocalBudgetSummary,
} from "../domain/migrations";
import { resolveBudgetType } from "../domain/catalogs";
import {
  buildBudgetInviteMessage,
  buildGmailAppUrl,
  buildGmailWebUrl,
  buildMailtoUrl,
} from "../domain/inviteMessage";
import { copyTextWithFallback } from "../services/importFileService";
import {
  buildCsvExport,
  buildJsonExportPayload,
  type ExportBudgetEntry,
} from "../domain/exportEngine";
import {
  CURRENCY_OPTIONS,
  countText,
  getCurrencyMeta,
  uid,
} from "../domain/formatters";
import {
  PERSON_COLORS,
  addPersonWithAutoSelf,
  countItemsForPerson,
  isDepartment,
  nextPersonColor,
  removePersonFromData,
} from "../domain/peopleEngine";
import { useI18n } from "../i18n";
import { cloudStorageInfoText } from "../i18n/cloudCopy";
import { SheetHandle } from "./Common";
import { InfoSectionHeader, InfoTipButton } from "./InfoTip";
import {
  useFormAutoScroll,
  useKeyboardVisible,
} from "../hooks/useKeyboardAvoidance";
import {
  deleteCurrentAccount,
  getAuthProviderIcon,
  getAuthProviderLabel,
  getEditableDisplayName,
  getUserDisplayName,
  getUserInitial,
  sendEmailOtp,
  signInWithApple,
  signInWithGoogle,
  signOut,
  updateUserDisplayName,
  verifyEmailOtp,
} from "../services/authService";
import {
  createGroupInviteCode,
  getAccountDeletionBlockers,
  getGroupMembers,
  removeGroupMember,
  transferHouseholdOwnership,
  type AccountDeletionBlocker,
  type GroupMember,
} from "../services/householdService";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const GOOGLE_G_LOGO = require("../../assets/images/google-g.png");

export type MoreMenuSection =
  | "menu"
  | "account"
  | "family"
  | "preferences"
  | "privacy"
  | "about";

type TextPromptState =
  | {
      kind: "rename-group";
      householdId: string;
      initialValue: string;
    }
  | {
      kind: "rename-local";
      budgetId: string;
      initialValue: string;
    }
  | {
      kind: "join-group";
      initialValue: string;
    }
  | null;

export function MoreMenuModal({
  visible,
  close,
  initialSection = "menu",
  initialOpenPeople = false,
  selfName,
  joinCodeIntent = null,
  prefilledJoinCode = null,
  onClearJoinCodeIntent,
  onOpenStatistics,
  onOpenImport,
  onReset,
  onAccountDeleted,
  session,
  onSessionChange,
  authReady,
  localData,
  activeWorkspace,
  households,
  localBudgets = [],
  switchingWorkspace,
  onRefreshHouseholds,
  onSwitchWorkspace,
  onLoadBudgetData,
  onMutateBudgetData,
  onRenameLocalBudget,
  onDeleteLocalBudget,
  onChangeActiveBudgetType,
  onCreateFamily,
  onJoinFamily,
  onRenameFamily,
  onLeaveFamily,
  onDeleteFamily,
  personalCloudEnabled,
  cloudSyncStatus,
  onEnablePersonalCloud,
  onRefreshPersonalCloud,
  onAddPerson,
  onUpdatePerson,
  onDeletePerson,
  onChangeLocale,
  onChangeCurrency,
}: {
  visible: boolean;
  close: () => void;
  initialSection?: MoreMenuSection;
  initialOpenPeople?: boolean;
  selfName?: string;
  joinCodeIntent?: "join-now" | "after-login" | null;
  prefilledJoinCode?: string | null;
  onClearJoinCodeIntent?: () => void;
  onOpenStatistics: () => void;
  onOpenImport: () => void;
  onReset: () => void;
  onAccountDeleted: () => Promise<void>;
  session: Session | null;
  onSessionChange: (next: Session | null) => void;
  authReady: boolean;
  localData: AppData;
  activeWorkspace: ActiveWorkspace;
  households: FamilyWorkspaceSummary[];
  localBudgets?: LocalBudgetSummary[];
  switchingWorkspace: boolean;
  onRefreshHouseholds: () => Promise<FamilyWorkspaceSummary[]>;
  onSwitchWorkspace: (next: ActiveWorkspace) => Promise<void>;
  onLoadBudgetData?: (budgetId: string) => Promise<AppData>;
  onMutateBudgetData?: (
    budgetId: string,
    mutator: (prev: AppData) => AppData,
  ) => Promise<AppData>;
  onRenameLocalBudget?: (budgetId: string, nextName: string) => void | Promise<void>;
  onDeleteLocalBudget?: (budgetId: string) => Promise<void>;
  onChangeActiveBudgetType?: (nextType: BudgetType) => void;
  onCreateFamily: (
    name: string,
    seedMode: "current" | "empty",
    budgetType?: BudgetType,
  ) => Promise<string>;
  onJoinFamily: (code: string) => Promise<{ householdId: string; name: string }>;
  onRenameFamily: (householdId: string, nextName: string) => Promise<void>;
  onLeaveFamily: (householdId: string) => Promise<void>;
  onDeleteFamily: (householdId: string) => Promise<void>;
  personalCloudEnabled: boolean;
  cloudSyncStatus: CloudSyncStatus;
  onEnablePersonalCloud: () => Promise<void>;
  onRefreshPersonalCloud: () => Promise<{
    itemCount: number;
    revision: number;
  } | null>;
  onAddPerson: (person: Person) => void;
  onUpdatePerson: (person: Person) => void;
  onDeletePerson: (personId: string) => void;
  onChangeLocale: (next: AppLocale) => void;
  onChangeCurrency: (next: CurrencyCode) => void;
}) {
  const { insets, modalHorizontalInsets, wideSheetContainerStyle } =
    useResponsiveLayout();
  const { tr, locale, currency } = useI18n();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const personInputRef = useRef<TextInputInstance>(null);
  const { keyboardVisible } = useKeyboardVisible(visible);
  const { handleScroll, onInputFocus } = useFormAutoScroll(scrollRef, visible);

  const [section, setSection] = useState<MoreMenuSection>(initialSection);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMethodBusy, setAuthMethodBusy] = useState<
    null | "apple" | "google" | "email" | "profile" | "logout" | "delete"
  >(null);
  const [authError, setAuthError] = useState("");
  const [authNotice, setAuthNotice] = useState("");
  const [deletionBlockers, setDeletionBlockers] = useState<
    AccountDeletionBlocker[]
  >([]);
  const [deletionBlockerBusy, setDeletionBlockerBusy] = useState(false);
  const [emailAuthOpen, setEmailAuthOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [editingProfileName, setEditingProfileName] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState("");
  const [householdBusy, setHouseholdBusy] = useState(false);
  const [householdName, setHouseholdName] = useState("");
  const [newBudgetType, setNewBudgetType] = useState<BudgetType>("personal");
  const [showCreateBudgetForm, setShowCreateBudgetForm] = useState(false);
  const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(null);
  const [budgetsInfoOpen, setBudgetsInfoOpen] = useState(false);
  const [householdError, setHouseholdError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [membersHouseholdId, setMembersHouseholdId] = useState<string | null>(
    null,
  );
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [inviteHouseholdId, setInviteHouseholdId] = useState<string | null>(
    null,
  );
  const [inviteCode, setInviteCode] = useState("");
  const [inviteRecipientEmail, setInviteRecipientEmail] = useState("");
  const [inviteCopied, setInviteCopied] = useState(false);
  const [promptState, setPromptState] = useState<TextPromptState>(null);
  const [promptValue, setPromptValue] = useState("");
  const closeAfterJoinRef = useRef(false);

  // People & departments inline per-budget editor state
  const [peopleBudgetId, setPeopleBudgetId] = useState<string | null>(null);
  const [budgetDataMap, setBudgetDataMap] = useState<Record<string, AppData>>(
    {},
  );
  const [loadingPeopleBudgetId, setLoadingPeopleBudgetId] = useState<
    string | null
  >(null);
  const [personName, setPersonName] = useState("");
  const [personKind, setPersonKind] = useState<PersonKind>("person");
  const [personColor, setPersonColor] = useState<string>(PERSON_COLORS[0]);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personError, setPersonError] = useState("");

  const appVersion = Constants.expoConfig?.version || tr("Ukjent", "Unknown");

  const userDisplayName = getUserDisplayName(session);
  const editableDisplayName = getEditableDisplayName(session);
  const inviterDisplayName =
    editableDisplayName.trim() || session?.user.email?.trim() || "";
  const effectiveSelfName = selfName?.trim() || tr("Meg", "Me");
  const localBudgetTitle =
    localData.budgetName?.trim() || tr("Privat", "Personal");
  const activeBudgetId =
    activeWorkspace.kind === "household"
      ? activeWorkspace.householdId
      : activeWorkspace.kind === "local"
        ? activeWorkspace.localId
        : LOCAL_DEFAULT_BUDGET_ID;
  const activeBudgetName =
    activeWorkspace.kind === "household"
      ? activeWorkspace.name
      : activeWorkspace.kind === "local"
        ? activeWorkspace.name
        : localBudgetTitle;
  const userInitial = getUserInitial(session);
  const providerLabel = getAuthProviderLabel(session);
  const providerIcon = getAuthProviderIcon(session);
  const isGoogleProvider = session?.user.app_metadata?.provider === "google";

  const getBudgetDataById = (budgetId: string): AppData | null => {
    if (budgetId === activeBudgetId) return localData;
    return budgetDataMap[budgetId] || null;
  };

  const closeBudgetDetail = () => {
    Keyboard.dismiss();
    setSelectedBudgetId(null);
    setPeopleBudgetId(null);
    setEditingPersonId(null);
    setPersonName("");
    setPersonError("");
    setInviteHouseholdId(null);
    setInviteCode("");
    setInviteRecipientEmail("");
    setInviteCopied(false);
    setMembersHouseholdId(null);
    setGroupMembers([]);
    setHouseholdError("");
    setSyncMessage("");
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const openBudgetDetail = (budgetId: string) => {
    Keyboard.dismiss();
    setSelectedBudgetId(budgetId);
    setBudgetsInfoOpen(false);
    setShowCreateBudgetForm(false);
    setPeopleBudgetId(null);
    setEditingPersonId(null);
    setPersonName("");
    setPersonError("");
    setInviteHouseholdId(null);
    setInviteCode("");
    setInviteRecipientEmail("");
    setInviteCopied(false);
    setMembersHouseholdId(null);
    setGroupMembers([]);
    setHouseholdError("");
    setSyncMessage("");
    scrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  const navigateSection = (next: MoreMenuSection) => {
    Keyboard.dismiss();
    setEditingProfileName(false);
    setAuthError("");
    setAuthNotice("");
    setDeletionBlockers([]);
    setHouseholdError("");
    setSyncMessage("");
    setPersonError("");
    setSelectedBudgetId(null);
    setBudgetsInfoOpen(false);
    setSection(next);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setPromptState(null);
    closeAfterJoinRef.current = false;
    onClearJoinCodeIntent?.();
    close();
  };

  const onClearJoinCodeIntentRef = useRef(onClearJoinCodeIntent);
  onClearJoinCodeIntentRef.current = onClearJoinCodeIntent;
  const onLoadBudgetDataRef = useRef(onLoadBudgetData);
  onLoadBudgetDataRef.current = onLoadBudgetData;
  const activeBudgetIdRef = useRef(activeBudgetId);
  activeBudgetIdRef.current = activeBudgetId;
  const sessionUserId = session?.user.id ?? null;

  useEffect(() => {
    if (visible) {
      setSection(initialSection);
      if (initialSection === "family" && initialOpenPeople) {
        setSelectedBudgetId(activeBudgetIdRef.current);
        setPeopleBudgetId(activeBudgetIdRef.current);
      } else {
        setSelectedBudgetId(null);
      }
    } else {
      Keyboard.dismiss();
      setSection("menu");
      setPromptState(null);
      closeAfterJoinRef.current = false;
      setShowCreateBudgetForm(false);
      setSelectedBudgetId(null);
      setBudgetsInfoOpen(false);
      setNewBudgetType("personal");
      setInviteRecipientEmail("");
      setInviteCopied(false);
      setPeopleBudgetId(null);
      setEditingPersonId(null);
      setPersonName("");
      setPersonKind("person");
      setPersonError("");
      setEmailAuthOpen(false);
      setEmailInput("");
      setOtpCode("");
      setOtpSent(false);
      setEditingProfileName(false);
      setProfileNameInput("");
      setAuthError("");
      setAuthNotice("");
    }
  }, [visible, initialSection, initialOpenPeople]);

  useEffect(() => {
    if (
      visible &&
      sessionUserId &&
      (joinCodeIntent === "join-now" || joinCodeIntent === "after-login")
    ) {
      const code = (prefilledJoinCode || "").replace(/\D/g, "").slice(0, 8);
      closeAfterJoinRef.current = true;
      setSection("family");
      setPromptValue(code);
      setPromptState({ kind: "join-group", initialValue: code });
      onClearJoinCodeIntentRef.current?.();
    }
  }, [visible, sessionUserId, joinCodeIntent, prefilledJoinCode]);

  useEffect(() => {
    if (session) {
      setEmailAuthOpen(false);
      setEmailInput("");
      setOtpCode("");
      setOtpSent(false);
      setEditingProfileName(false);
      setProfileNameInput(getEditableDisplayName(session));
      setAuthError("");
      setAuthNotice("");
    } else {
      setEditingProfileName(false);
      setProfileNameInput("");
      setBudgetDataMap({});
    }
  }, [session?.user.id]);

  // Preload people/data for inactive budgets when viewing the Budgets section so person tags render on all cards.
  useEffect(() => {
    if (!visible || section !== "family") return;
    const loader = onLoadBudgetDataRef.current;
    if (!loader) return;
    let cancelled = false;
    const inactiveIds = sessionUserId
      ? households
          .filter((h) => h.id !== activeBudgetId)
          .map((h) => h.id)
      : localBudgets
          .filter((b) => b.id !== activeBudgetId)
          .map((b) => b.id);
    if (inactiveIds.length === 0) return;

    Promise.all(
      inactiveIds.map(async (id) => {
        try {
          const loaded = await loader(id);
          return [id, loaded] as const;
        } catch {
          return null;
        }
      }),
    ).then((results) => {
      if (cancelled) return;
      setBudgetDataMap((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const entry of results) {
          if (entry) {
            next[entry[0]] = entry[1];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [visible, section, sessionUserId, households, localBudgets, activeBudgetId]);

  const activePeopleList =
    (peopleBudgetId ? getBudgetDataById(peopleBudgetId)?.people : undefined) ||
    localData.people;

  useEffect(() => {
    if (!editingPersonId) {
      setPersonColor(nextPersonColor(activePeopleList));
    }
  }, [activePeopleList.length, editingPersonId, peopleBudgetId]);

  const refreshHouseholdsList = useCallback(async () => {
    if (!sessionUserId) return;
    setHouseholdError("");
    try {
      await onRefreshHouseholds();
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke hente budsjetter.", "Could not load budgets."),
      );
    }
  }, [sessionUserId, onRefreshHouseholds, tr]);

  useEffect(() => {
    if (visible && sessionUserId) {
      void refreshHouseholdsList();
    }
    if (!sessionUserId) {
      setHouseholdName("");
      setMembersHouseholdId(null);
      setGroupMembers([]);
      setInviteHouseholdId(null);
      setInviteCode("");
      setSyncMessage("");
    }
  }, [visible, sessionUserId, refreshHouseholdsList]);

  const logOut = async () => {
    setAuthBusy(true);
    setAuthMethodBusy("logout");
    setAuthError("");
    setAuthNotice("");
    try {
      await signOut();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr(
              "Utloggingen kunne ikke fullføres.",
              "Could not complete sign-out.",
            ),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const confirmLogOut = () => {
    Alert.alert(
      tr("Logg ut?", "Sign out?"),
      tr(
        "Du blir logget ut av Overs-kontoen på denne enheten. Lokale data beholdes på enheten.",
        "You will be signed out of your Overs account on this device. Local data remains on the device.",
      ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Logg ut", "Sign out"),
          onPress: () => void logOut(),
        },
      ],
    );
  };

  const confirmTransferOwnership = (
    householdId: string,
    householdName: string,
    member: GroupMember,
    options?: { fromDeletionFlow?: boolean },
  ) => {
    const memberLabel =
      member.display_name?.trim() ||
      member.email?.trim() ||
      tr("dette medlemmet", "this member");
    Alert.alert(
      tr("Overføre eierskap?", "Transfer ownership?"),
      tr(
        `Vil du gjøre ${memberLabel} til eier av «${householdName}»? Du blir vanlig medlem.`,
        `Make ${memberLabel} the owner of “${householdName}”? You will become a regular member.`,
      ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Gjør til eier", "Make owner"),
          onPress: async () => {
            if (options?.fromDeletionFlow) {
              setDeletionBlockerBusy(true);
              setAuthError("");
              setAuthNotice("");
            } else {
              setHouseholdBusy(true);
              setHouseholdError("");
              setSyncMessage("");
            }
            try {
              await transferHouseholdOwnership(householdId, member.user_id);
              await onRefreshHouseholds();
              if (options?.fromDeletionFlow && session) {
                const remaining = await getAccountDeletionBlockers(
                  session.user.id,
                );
                setDeletionBlockers(remaining);
                setAuthNotice(
                  remaining.length === 0
                    ? tr(
                        `Eierskap for «${householdName}» ble overført til ${memberLabel}. Du kan nå slette kontoen din.`,
                        `Ownership of “${householdName}” was transferred to ${memberLabel}. You can now delete your account.`,
                      )
                    : tr(
                        `Eierskap for «${householdName}» ble overført til ${memberLabel}.`,
                        `Ownership of “${householdName}” was transferred to ${memberLabel}.`,
                      ),
                );
              } else {
                setGroupMembers(await getGroupMembers(householdId));
                setSyncMessage(
                  tr(
                    `Eierskap ble overført til ${memberLabel}.`,
                    `Ownership was transferred to ${memberLabel}.`,
                  ),
                );
              }
            } catch (error) {
              const msg =
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke overføre eierskap.",
                      "Could not transfer ownership.",
                    );
              if (options?.fromDeletionFlow) {
                setAuthError(msg);
              } else {
                setHouseholdError(msg);
              }
            } finally {
              if (options?.fromDeletionFlow) {
                setDeletionBlockerBusy(false);
              } else {
                setHouseholdBusy(false);
              }
            }
          },
        },
      ],
    );
  };

  const confirmDeleteBlockingBudget = (
    householdId: string,
    householdName: string,
  ) => {
    Alert.alert(
      tr("Slett delt budsjett?", "Delete shared budget?"),
      tr(
        `«${householdName}» slettes permanent for alle inviterte medlemmer. Dette kan ikke angres.`,
        `“${householdName}” will be permanently deleted for all invited members. This cannot be undone.`,
      ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Slett budsjett", "Delete budget"),
          style: "destructive",
          onPress: async () => {
            setDeletionBlockerBusy(true);
            setAuthError("");
            setAuthNotice("");
            try {
              await onDeleteFamily(householdId);
              if (session) {
                const remaining = await getAccountDeletionBlockers(
                  session.user.id,
                );
                setDeletionBlockers(remaining);
                setAuthNotice(
                  remaining.length === 0
                    ? tr(
                        `«${householdName}» ble slettet. Du kan nå slette kontoen din.`,
                        `“${householdName}” was deleted. You can now delete your account.`,
                      )
                    : tr(
                        `«${householdName}» ble slettet.`,
                        `“${householdName}” was deleted.`,
                      ),
                );
              }
            } catch (error) {
              setAuthError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke slette budsjettet.",
                      "Could not delete budget.",
                    ),
              );
            } finally {
              setDeletionBlockerBusy(false);
            }
          },
        },
      ],
    );
  };

  const confirmAccountDeletion = async () => {
    if (!session || authBusy || deletionBlockerBusy) return;
    setAuthBusy(true);
    setAuthMethodBusy("delete");
    setAuthError("");
    setAuthNotice("");
    try {
      const blockers = await getAccountDeletionBlockers(session.user.id);
      if (blockers.length > 0) {
        setDeletionBlockers(blockers);
        setTimeout(() => {
          scrollRef.current?.scrollToEnd({ animated: true });
        }, 80);
        return;
      }
      setDeletionBlockers([]);
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr(
              "Kunne ikke kontrollere delte budsjetter før sletting.",
              "Could not check shared budgets before deletion.",
            ),
      );
      return;
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }

    Alert.alert(
      tr("Slett konto permanent?", "Delete account permanently?"),
      tr(
        "Private skydata, profil og tilgang til delte budsjetter slettes permanent. Lokale data på andre enheter slettes ikke automatisk.",
        "Private cloud data, profile, and access to shared budgets are permanently deleted. Local data on other devices is not automatically deleted.",
      ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Slett konto", "Delete account"),
          style: "destructive",
          onPress: async () => {
            setAuthBusy(true);
            setAuthMethodBusy("delete");
            setAuthError("");
            setAuthNotice("");
            try {
              await deleteCurrentAccount(session);
              await onAccountDeleted();
              close();
            } catch (error) {
              setAuthError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kontoen kunne ikke slettes.",
                      "Could not delete account.",
                    ),
              );
            } finally {
              setAuthBusy(false);
              setAuthMethodBusy(null);
            }
          },
        },
      ],
    );
  };

  const handleSaveProfileName = async () => {
    if (!session || authBusy) return;
    const trimmed = profileNameInput.trim();
    if (!trimmed) {
      setAuthError(tr("Skriv inn et navn.", "Enter a name."));
      return;
    }
    if (trimmed === editableDisplayName) {
      Keyboard.dismiss();
      setEditingProfileName(false);
      setAuthError("");
      return;
    }
    Keyboard.dismiss();
    setAuthBusy(true);
    setAuthMethodBusy("profile");
    setAuthError("");
    setAuthNotice("");
    try {
      const { displayName, session: updatedSession } =
        await updateUserDisplayName(trimmed);
      if (updatedSession) {
        onSessionChange(updatedSession);
      }
      setGroupMembers((prev) =>
        prev.map((m) =>
          m.user_id === session.user.id
            ? { ...m, display_name: displayName }
            : m,
        ),
      );
      setProfileNameInput(displayName);
      setEditingProfileName(false);
      setAuthNotice(tr("Visningsnavn lagret.", "Display name saved."));
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr(
              "Visningsnavnet kunne ikke lagres.",
              "Could not save display name.",
            ),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const enablePersonalCloud = async () => {
    setHouseholdBusy(true);
    setHouseholdError("");
    try {
      await onEnablePersonalCloud();
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr(
              "Kunne ikke aktivere skylagring.",
              "Could not enable cloud storage.",
            ),
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const generateGroupCode = async (householdId: string) => {
    if (inviteHouseholdId === householdId && inviteCode) {
      setInviteHouseholdId(null);
      setInviteCode("");
      setInviteRecipientEmail("");
      setInviteCopied(false);
      return;
    }
    setHouseholdBusy(true);
    setHouseholdError("");
    setPeopleBudgetId(null);
    setMembersHouseholdId(null);
    setGroupMembers([]);
    setInviteRecipientEmail("");
    setInviteCopied(false);
    try {
      const code = await createGroupInviteCode(householdId);
      setInviteHouseholdId(householdId);
      setInviteCode(code);
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke lage invitasjonskode.", "Could not create invite code."),
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const handleChangeBudgetType = async (
    budgetId: string,
    nextType: BudgetType,
  ) => {
    if (householdBusy) return;
    if (budgetId === activeBudgetId) {
      onChangeActiveBudgetType?.(nextType);
      return;
    }
    if (!onMutateBudgetData) return;
    setHouseholdBusy(true);
    setHouseholdError("");
    try {
      const updated = await onMutateBudgetData(budgetId, (prev) => ({
        ...prev,
        budgetType: nextType,
      }));
      setBudgetDataMap((prev) => ({ ...prev, [budgetId]: updated }));
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr(
              "Kunne ikke endre budsjettype.",
              "Could not change budget type.",
            ),
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const openInviteMail = async (budgetName: string) => {
    const msg = buildBudgetInviteMessage({
      budgetName,
      inviterName: inviterDisplayName,
      rawCode: inviteCode,
      locale,
    });
    const url = buildMailtoUrl({
      to: inviteRecipientEmail,
      subject: msg.subject,
      body: msg.body,
    });
    try {
      await Linking.openURL(url);
    } catch {
      await Share.share({ title: msg.subject, message: msg.body });
    }
  };

  const openInviteGmail = async (budgetName: string) => {
    const msg = buildBudgetInviteMessage({
      budgetName,
      inviterName: inviterDisplayName,
      rawCode: inviteCode,
      locale,
    });
    try {
      await Linking.openURL(
        buildGmailAppUrl({
          to: inviteRecipientEmail,
          subject: msg.subject,
          body: msg.body,
        }),
      );
    } catch {
      try {
        await Linking.openURL(
          buildGmailWebUrl({
            to: inviteRecipientEmail,
            subject: msg.subject,
            body: msg.body,
          }),
        );
      } catch {
        await Share.share({ title: msg.subject, message: msg.body });
      }
    }
  };

  const shareInviteMessage = async (budgetName: string) => {
    const msg = buildBudgetInviteMessage({
      budgetName,
      inviterName: inviterDisplayName,
      rawCode: inviteCode,
      locale,
    });
    await Share.share({ title: msg.subject, message: msg.body });
  };

  const copyInviteMessage = async (budgetName: string) => {
    const msg = buildBudgetInviteMessage({
      budgetName,
      inviterName: inviterDisplayName,
      rawCode: inviteCode,
      locale,
    });
    const outcome = await copyTextWithFallback(msg.body, msg.subject);
    if (outcome === "copied") {
      setInviteCopied(true);
      setTimeout(() => setInviteCopied(false), 2200);
    }
  };

  const refreshGroupMembers = async (householdId: string) => {
    if (membersHouseholdId === householdId && groupMembers.length > 0) {
      setMembersHouseholdId(null);
      setGroupMembers([]);
      return;
    }
    setHouseholdError("");
    setPeopleBudgetId(null);
    setInviteHouseholdId(null);
    setInviteCode("");
    try {
      setMembersHouseholdId(householdId);
      setGroupMembers(await getGroupMembers(householdId));
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke hente medlemmer.", "Could not load members."),
      );
    }
  };

  const togglePeoplePanel = async (budgetId: string) => {
    setPersonError("");
    setEditingPersonId(null);
    setPersonName("");
    const existingData = getBudgetDataById(budgetId);
    setPersonKind(
      resolveBudgetType(existingData?.budgetType) === "business"
        ? "department"
        : "person",
    );
    if (peopleBudgetId === budgetId) {
      setPeopleBudgetId(null);
      return;
    }
    setInviteHouseholdId(null);
    setInviteCode("");
    setMembersHouseholdId(null);
    setGroupMembers([]);
    setPeopleBudgetId(budgetId);

    if (budgetId !== activeBudgetId && onLoadBudgetData) {
      setLoadingPeopleBudgetId(budgetId);
      try {
        const loaded = await onLoadBudgetData(budgetId);
        setBudgetDataMap((prev) => ({ ...prev, [budgetId]: loaded }));
        setPersonColor(nextPersonColor(loaded.people));
        setPersonKind(
          resolveBudgetType(loaded.budgetType) === "business"
            ? "department"
            : "person",
        );
      } catch (error) {
        setPersonError(
          error instanceof Error
            ? error.message
            : tr(
                "Kunne ikke laste personer for budsjettet.",
                "Could not load people for this budget.",
              ),
        );
      } finally {
        setLoadingPeopleBudgetId(null);
      }
    } else {
      const currentPeople = getBudgetDataById(budgetId)?.people || [];
      setPersonColor(nextPersonColor(currentPeople));
    }
  };

  const handleSwitchWorkspace = async (next: ActiveWorkspace) => {
    if (switchingWorkspace || householdBusy) return;
    setHouseholdBusy(true);
    setHouseholdError("");
    setSyncMessage("");
    try {
      await onSwitchWorkspace(next);
      setSyncMessage(
        next.kind === "household"
          ? tr(
              `Åpnet «${next.name}». Endringer synkroniseres automatisk.`,
              `Opened “${next.name}”. Changes sync automatically.`,
            )
          : next.kind === "local"
            ? tr(`Åpnet «${next.name}».`, `Opened “${next.name}”.`)
            : tr("Budsjettet er åpnet.", "Budget opened."),
      );
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke bytte budsjett.", "Could not switch budget."),
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const handleImportForBudget = async (budgetItem: {
    id: string;
    name: string;
    isActive: boolean;
    isCloud: boolean;
  }) => {
    if (switchingWorkspace || householdBusy) return;
    if (!budgetItem.isActive) {
      setHouseholdBusy(true);
      setHouseholdError("");
      setSyncMessage("");
      try {
        await onSwitchWorkspace(
          budgetItem.isCloud
            ? {
                kind: "household",
                householdId: budgetItem.id,
                name: budgetItem.name,
              }
            : workspaceForLocalBudget({
                id: budgetItem.id,
                name: budgetItem.name,
              }),
        );
      } catch (error) {
        setHouseholdError(
          error instanceof Error
            ? error.message
            : tr("Kunne ikke åpne budsjettet.", "Could not open budget."),
        );
        return;
      } finally {
        setHouseholdBusy(false);
      }
    }
    handleClose();
    if (Platform.OS === "ios") {
      setTimeout(onOpenImport, 220);
    } else {
      onOpenImport();
    }
  };

  const openRenamePrompt = (householdId: string, currentName: string) => {
    setPromptValue(currentName);
    setPromptState({
      kind: "rename-group",
      householdId,
      initialValue: currentName,
    });
  };

  const openRenameLocalPrompt = (budgetId: string, currentName: string) => {
    setPromptValue(currentName);
    setPromptState({
      kind: "rename-local",
      budgetId,
      initialValue: currentName,
    });
  };

  const openJoinPrompt = () => {
    setPromptValue("");
    setPromptState({ kind: "join-group", initialValue: "" });
  };

  const submitPrompt = async () => {
    if (!promptState) return;
    if (promptState.kind === "rename-local") {
      const name = promptValue.trim();
      setPromptState(null);
      if (!name || name === promptState.initialValue) return;
      await onRenameLocalBudget?.(promptState.budgetId, name);
      return;
    }
    if (promptState.kind === "rename-group") {
      const name = promptValue.trim();
      setPromptState(null);
      if (!name || name === promptState.initialValue) return;
      setHouseholdBusy(true);
      setHouseholdError("");
      try {
        await onRenameFamily(promptState.householdId, name);
      } catch (error) {
        setHouseholdError(
          error instanceof Error
            ? error.message
            : tr("Navnet kunne ikke endres.", "Could not rename budget."),
        );
      } finally {
        setHouseholdBusy(false);
      }
      return;
    }

    const code = promptValue.replace(/\D/g, "").slice(0, 8);
    if (code.length !== 8) {
      setHouseholdError(
        tr(
          "Invitasjonskoden må bestå av 8 sifre.",
          "The invite code must be 8 digits.",
        ),
      );
      setPromptState(null);
      return;
    }
    setPromptState(null);
    Alert.alert(
      tr("Bli med i delt budsjett?", "Join shared budget?"),
      tr(
        "Hvis koden er gyldig får du tilgang til det delte budsjettet. Dine andre budsjetter forblir separate.",
        "If the code is valid, you will get access to the shared budget. Your other budgets stay separate.",
      ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Bli med", "Join"),
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            setSyncMessage("");
            try {
              const joined = await onJoinFamily(code);
              if (closeAfterJoinRef.current) {
                closeAfterJoinRef.current = false;
                handleClose();
                return;
              }
              setSyncMessage(
                tr(
                  `Du er nå med i «${joined.name}» og ser det delte budsjettet.`,
                  `You joined “${joined.name}” and are now viewing the shared budget.`,
                ),
              );
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Invitasjonskoden er ugyldig eller utløpt.",
                      "The invite code is invalid or expired.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
      ],
    );
  };

  const confirmLeaveFamily = (householdId: string, name: string) => {
    const isLast = households.length <= 1;
    Alert.alert(
      tr("Forlat budsjett?", "Leave budget?"),
      isLast
        ? tr(
            `Du mister tilgangen til «${name}», og et nytt tomt budsjett opprettes for deg.`,
            `You will lose access to “${name}”, and a new empty budget will be created for you.`,
          )
        : tr(
            `Du mister tilgangen til «${name}».`,
            `You will lose access to “${name}”.`,
          ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Forlat", "Leave"),
          style: "destructive",
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await onLeaveFamily(householdId);
              if (membersHouseholdId === householdId) {
                setMembersHouseholdId(null);
                setGroupMembers([]);
              }
              if (inviteHouseholdId === householdId) {
                setInviteHouseholdId(null);
                setInviteCode("");
              }
              if (peopleBudgetId === householdId) {
                setPeopleBudgetId(null);
              }
              if (selectedBudgetId === householdId) {
                setSelectedBudgetId(null);
              }
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke forlate budsjettet.",
                      "Could not leave budget.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
      ],
    );
  };

  const confirmDeleteGroup = (householdId: string, name: string) => {
    const isLast = households.length <= 1;
    Alert.alert(
      tr("Slett budsjett?", "Delete budget?"),
      isLast
        ? tr(
            `«${name}» og alle skydata for dette budsjettet blir permanent slettet, og et nytt tomt budsjett opprettes.`,
            `“${name}” and all cloud data for this budget will be permanently deleted, and a new empty budget will be created.`,
          )
        : tr(
            `«${name}» og alle skydata for dette budsjettet blir permanent slettet. Andre budsjetter påvirkes ikke.`,
            `“${name}” and all cloud data for this budget will be permanently deleted. Other budgets are not affected.`,
          ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Slett", "Delete"),
          style: "destructive",
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await onDeleteFamily(householdId);
              if (membersHouseholdId === householdId) {
                setMembersHouseholdId(null);
                setGroupMembers([]);
              }
              if (inviteHouseholdId === householdId) {
                setInviteHouseholdId(null);
                setInviteCode("");
              }
              if (peopleBudgetId === householdId) {
                setPeopleBudgetId(null);
              }
              if (selectedBudgetId === householdId) {
                setSelectedBudgetId(null);
              }
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke slette budsjettet.",
                      "Could not delete budget.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
      ],
    );
  };

  const confirmDeleteLocalBudget = (budgetId: string, name: string) => {
    const isLast = localBudgets.length <= 1;
    Alert.alert(
      tr("Slett budsjett?", "Delete budget?"),
      isLast
        ? tr(
            `«${name}» slettes fra denne enheten, og et nytt tomt budsjett opprettes.`,
            `“${name}” will be deleted from this device, and a new empty budget will be created.`,
          )
        : tr(
            `«${name}» og alle poster i dette budsjettet slettes fra denne enheten. Andre budsjetter påvirkes ikke.`,
            `“${name}” and all entries in this budget will be deleted from this device. Other budgets are not affected.`,
          ),
      [
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
        {
          text: tr("Slett", "Delete"),
          style: "destructive",
          onPress: async () => {
            if (!onDeleteLocalBudget) return;
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await onDeleteLocalBudget(budgetId);
              if (peopleBudgetId === budgetId) {
                setPeopleBudgetId(null);
              }
              if (selectedBudgetId === budgetId) {
                setSelectedBudgetId(null);
              }
              setBudgetDataMap((prev) => {
                if (!(budgetId in prev)) return prev;
                const next = { ...prev };
                delete next[budgetId];
                return next;
              });
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke slette budsjettet.",
                      "Could not delete budget.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
      ],
    );
  };

  const createNewHousehold = () => {
    const name = householdName.trim();
    if (!name) {
      setHouseholdError(
        tr(
          "Skriv inn et navn på budsjettet.",
          "Enter a name for the budget.",
        ),
      );
      return;
    }
    Alert.alert(
      tr("Opprett nytt budsjett", "Create new budget"),
      tr(
        "Vil du starte med tomt budsjettark, eller ta med postene du har nå? Ditt eksisterende budsjett beholdes separat uansett.",
        "Would you like to start with an empty budget sheet, or include your current entries? Your existing budget stays separate either way.",
      ),
      [
        {
          text: tr("Start tomt", "Start empty"),
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            setSyncMessage("");
            try {
              const createdType = newBudgetType;
              await onCreateFamily(name, "empty", createdType);
              setHouseholdName("");
              setNewBudgetType("personal");
              setShowCreateBudgetForm(false);
              if (createdType === "business") {
                handleClose();
                return;
              }
              setSyncMessage(
                session
                  ? tr(
                      `«${name}» er opprettet og aktivt. Du kan også invitere andre med kode eller e-post.`,
                      `“${name}” is created and active. You can also invite others with a code or email.`,
                    )
                  : tr(
                      `«${name}» er opprettet og lagret lokalt på denne enheten.`,
                      `“${name}” is created and saved locally on this device.`,
                    ),
              );
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke opprette budsjettet.",
                      "Could not create budget.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
        {
          text: tr("Ta med nåværende budsjett", "Include current budget"),
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            setSyncMessage("");
            try {
              await onCreateFamily(name, "current", newBudgetType);
              setHouseholdName("");
              setNewBudgetType("personal");
              setShowCreateBudgetForm(false);
              setSyncMessage(
                session
                  ? tr(
                      `«${name}» er opprettet med budsjettet ditt. Du kan også invitere andre med kode eller e-post.`,
                      `“${name}” is created with your budget. You can also invite others with a code or email.`,
                    )
                  : tr(
                      `«${name}» er opprettet med budsjettet ditt og lagret lokalt.`,
                      `“${name}” is created with your budget and saved locally.`,
                    ),
              );
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke opprette budsjettet.",
                      "Could not create budget.",
                    ),
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
        { text: tr("Avbryt", "Cancel"), style: "cancel" },
      ],
    );
  };

  const startAppleLogin = async () => {
    setAuthBusy(true);
    setAuthMethodBusy("apple");
    setAuthError("");
    setAuthNotice("");
    try {
      await signInWithApple();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr(
              "Innloggingen kunne ikke fullføres.",
              "Could not complete sign-in.",
            ),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const startGoogleLogin = async () => {
    setAuthBusy(true);
    setAuthMethodBusy("google");
    setAuthError("");
    setAuthNotice("");
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr(
              "Google-innloggingen kunne ikke fullføres.",
              "Could not complete Google sign-in.",
            ),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const handleSendEmailOtp = async () => {
    Keyboard.dismiss();
    setAuthBusy(true);
    setAuthMethodBusy("email");
    setAuthError("");
    setAuthNotice("");
    try {
      await sendEmailOtp(emailInput);
      setOtpSent(true);
      setOtpCode("");
      const normalized = emailInput.trim().toLowerCase();
      setAuthNotice(
        tr(
          `Engangskode sendt til ${normalized}.`,
          `One-time code sent to ${normalized}.`,
        ),
      );
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke sende engangskode.", "Could not send one-time code."),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const handleVerifyEmailOtp = async () => {
    Keyboard.dismiss();
    setAuthBusy(true);
    setAuthMethodBusy("email");
    setAuthError("");
    setAuthNotice("");
    try {
      await verifyEmailOtp(emailInput, otpCode);
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : tr("Koden er ugyldig eller utløpt.", "The code is invalid or expired."),
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const exportMyData = async () => {
    try {
      const budgetEntries: ExportBudgetEntry[] = [];
      for (const item of unifiedBudgetItems) {
        let entryData: AppData | null = item.isActive
          ? localData
          : budgetDataMap[item.id] ?? null;
        if (!entryData && onLoadBudgetData) {
          try {
            entryData = await onLoadBudgetData(item.id);
          } catch {
            entryData = null;
          }
        }
        if (entryData) {
          budgetEntries.push({
            id: item.id,
            name: item.name,
            storage: item.isCloud ? "cloud" : "local",
            role: item.role,
            data: entryData,
          });
        }
      }
      const payload = buildJsonExportPayload({
        account: session
          ? {
              name: userDisplayName,
              email: session.user.email || null,
            }
          : null,
        activeBudgetId,
        activeData: localData,
        budgets: budgetEntries,
      });
      await Share.share({
        title: tr("Mine data fra Overs (JSON)", "My Overs data (JSON)"),
        message: JSON.stringify(payload, null, 2),
      });
    } catch (error) {
      Alert.alert(
        tr("Eksport feilet", "Export failed"),
        error instanceof Error
          ? error.message
          : tr("Dataene kunne ikke eksporteres.", "Could not export data."),
      );
    }
  };

  const exportMyDataCsv = async () => {
    try {
      const csv = buildCsvExport(localData, activeBudgetName, locale);
      await Share.share({
        title: tr(
          `Overs – ${activeBudgetName} (CSV)`,
          `Overs – ${activeBudgetName} (CSV)`,
        ),
        message: csv,
      });
    } catch (error) {
      Alert.alert(
        tr("Eksport feilet", "Export failed"),
        error instanceof Error
          ? error.message
          : tr(
              "Regnearket kunne ikke eksporteres.",
              "Could not export spreadsheet.",
            ),
      );
    }
  };

  const openFeedbackEmail = async () => {
    const email = "hei@oversfinance.no";
    const subject = tr(
      `Tilbakemelding Overs ${appVersion}`,
      `Feedback Overs ${appVersion}`,
    );
    const mailtoUrl = buildMailtoUrl({ to: email, subject, body: "" });
    try {
      const canMail = await Linking.canOpenURL(mailtoUrl);
      if (canMail) {
        await Linking.openURL(mailtoUrl);
        return;
      }
    } catch {
      // Fall through to Gmail / copy fallback.
    }
    Alert.alert(
      tr("Send tilbakemelding", "Send feedback"),
      tr(
        `Fant ingen standard e-postapp på enheten. Send gjerne e-post til ${email}, eller åpne i Gmail.`,
        `No default mail app was found on this device. Email us at ${email}, or open in Gmail.`,
      ),
      [
        {
          text: tr("Kopier e-post", "Copy email"),
          onPress: () => {
            void copyTextWithFallback(
              email,
              tr("E-post til Overs", "Overs email"),
            );
          },
        },
        {
          text: "Gmail",
          onPress: () => {
            const gmailApp = buildGmailAppUrl({ to: email, subject, body: "" });
            const gmailWeb = buildGmailWebUrl({ to: email, subject, body: "" });
            void Linking.canOpenURL(gmailApp)
              .then((ok) => Linking.openURL(ok ? gmailApp : gmailWeb))
              .catch(() => Linking.openURL(gmailWeb));
          },
        },
        { text: tr("Lukk", "Close"), style: "cancel" },
      ],
    );
  };

  const savePersonForBudget = async (budgetId: string) => {
    const targetData = getBudgetDataById(budgetId);
    if (!targetData) return;
    const trimmed = personName.trim();
    if (!trimmed) {
      setPersonError(tr("Skriv inn et navn.", "Enter a name."));
      return;
    }
    const duplicate = targetData.people.find(
      (p) =>
        p.id !== editingPersonId &&
        p.name.toLocaleLowerCase("nb-NO") === trimmed.toLocaleLowerCase("nb-NO"),
    );
    if (duplicate) {
      setPersonError(
        tr(
          "Det finnes allerede en med dette navnet.",
          "An entry with this name already exists.",
        ),
      );
      return;
    }
    setPersonError("");
    const effectiveKind =
      resolveBudgetType(targetData.budgetType) === "business"
        ? personKind
        : "person";

    const isActiveTarget = budgetId === activeBudgetId;
    if (isActiveTarget) {
      if (editingPersonId) {
        const existing = targetData.people.find(
          (p) => p.id === editingPersonId,
        );
        if (existing) {
          onUpdatePerson({
            ...existing,
            name: trimmed,
            color: personColor,
            kind: effectiveKind,
          });
        }
        setEditingPersonId(null);
      } else {
        onAddPerson({
          id: uid("p"),
          name: trimmed,
          color: personColor,
          kind: effectiveKind,
        });
      }
      setPersonName("");
      setPersonKind("person");
      return;
    }

    if (!onMutateBudgetData) return;
    setHouseholdBusy(true);
    try {
      const updated = await onMutateBudgetData(budgetId, (prev) => {
        if (editingPersonId) {
          return {
            ...prev,
            people: prev.people.map((p) =>
              p.id === editingPersonId
                ? { ...p, name: trimmed, color: personColor, kind: effectiveKind }
                : p,
            ),
          };
        }
        const { people } = addPersonWithAutoSelf(
          prev.people,
          {
            id: uid("p"),
            name: trimmed,
            color: personColor,
            kind: effectiveKind,
          },
          effectiveSelfName,
          uid("p"),
        );
        return { ...prev, people };
      });
      setBudgetDataMap((prev) => ({ ...prev, [budgetId]: updated }));
      setEditingPersonId(null);
      setPersonName("");
      setPersonKind("person");
    } catch (error) {
      setPersonError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke lagre endringen.", "Could not save change."),
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const confirmDeletePersonForBudget = (budgetId: string, person: Person) => {
    const targetData = getBudgetDataById(budgetId);
    const count = targetData ? countItemsForPerson(targetData, person.id) : 0;
    const detail =
      count > 0
        ? tr(
            `${countText(count, "post er", "poster er")} knyttet til ${person.name}. Poster som bare tilhører ${person.name} blir satt til Felles, og delte poster fordeles automatisk på gjenværende.`,
            `${countText(count, "item is", "items are")} assigned to ${person.name}. Items belonging only to ${person.name} become Shared, and split items redistribute across the remaining entries.`,
          )
        : tr(
            `${person.name} fjernes fra dette budsjettet.`,
            `${person.name} will be removed from this budget.`,
          );
    Alert.alert(tr(`Fjern ${person.name}?`, `Remove ${person.name}?`), detail, [
      { text: tr("Avbryt", "Cancel"), style: "cancel" },
      {
        text: tr("Fjern", "Remove"),
        style: "destructive",
        onPress: async () => {
          if (editingPersonId === person.id) {
            setEditingPersonId(null);
            setPersonName("");
            setPersonKind("person");
          }
          if (budgetId === activeBudgetId) {
            onDeletePerson(person.id);
            return;
          }
          if (!onMutateBudgetData) return;
          setHouseholdBusy(true);
          try {
            const updated = await onMutateBudgetData(budgetId, (prev) =>
              removePersonFromData(prev, person.id),
            );
            setBudgetDataMap((prev) => ({ ...prev, [budgetId]: updated }));
          } catch (error) {
            setPersonError(
              error instanceof Error
                ? error.message
                : tr("Kunne ikke fjerne personen.", "Could not remove person."),
            );
          } finally {
            setHouseholdBusy(false);
          }
        },
      },
    ]);
  };

  const sectionTitle: Record<MoreMenuSection, string> = {
    menu: "Overs",
    account: tr("Konto og sky", "Account & cloud"),
    family: tr("Budsjetter", "Budgets"),
    preferences: tr("Språk og valuta", "Language & currency"),
    privacy: tr("Importer og data", "Import & data"),
    about: tr("Om Overs", "About Overs"),
  };

  const familySubtitle = (() => {
    const personCount = localData.people.filter((p) => !isDepartment(p)).length;
    const deptCount = localData.people.filter((p) => isDepartment(p)).length;
    const peopleCountText =
      personCount > 0 && deptCount > 0
        ? `${countText(personCount, tr("person", "person"), tr("personer", "people"))} • ${countText(deptCount, tr("avdeling", "dept"), tr("avdelinger", "depts"))}`
        : deptCount > 0
          ? countText(
              deptCount,
              tr("avdeling", "department"),
              tr("avdelinger", "departments"),
            )
          : personCount > 0
            ? countText(
                personCount,
                tr("person", "person"),
                tr("personer", "people"),
              )
            : "";

    return peopleCountText
      ? `${activeBudgetName} • ${peopleCountText}`
      : activeBudgetName;
  })();

  const currencyMeta = getCurrencyMeta(currency);
  const menuRows: {
    id: Exclude<MoreMenuSection, "menu">;
    icon: Icon;
    title: string;
    subtitle: string;
  }[] = [
    {
      id: "account",
      icon: "person-circle-outline",
      title: tr("Konto og sky", "Account & cloud"),
      subtitle: session
        ? `${userDisplayName} • ${
            activeWorkspace.kind === "household"
              ? activeWorkspace.name
              : personalCloudEnabled
                ? tr("Skysynk aktiv", "Cloud sync active")
                : tr("Kobler til", "Connecting")
          }`
        : tr(
            "Logg inn med Apple, Google eller e-post",
            "Sign in with Apple, Google, or email",
          ),
    },
    {
      id: "family",
      icon: "layers-outline",
      title: tr("Budsjetter", "Budgets"),
      subtitle: familySubtitle,
    },
    {
      id: "preferences",
      icon: "globe-outline",
      title: tr("Språk og valuta", "Language & currency"),
      subtitle: `${locale === "en" ? "English" : "Norsk"} • ${currencyMeta.code} (${currencyMeta.symbol})`,
    },
    {
      id: "privacy",
      icon: "download-outline",
      title: tr("Importer budsjett og data", "Import budget & data"),
      subtitle: tr(
        "Excel, CSV, KI-tabell, eksport og nullstilling",
        "Excel, CSV, AI table, export, and reset",
      ),
    },
    {
      id: "about",
      icon: "information-circle-outline",
      title: tr("Om Overs", "About Overs"),
      subtitle: tr(
        `Personvern, vilkår og versjon ${appVersion}`,
        `Privacy, terms & version ${appVersion}`,
      ),
    },
  ];

  type UnifiedBudgetItem = {
    id: string;
    name: string;
    role: "owner" | "member" | "local";
    isActive: boolean;
    isCloud: boolean;
  };
  const effectiveLocalBudgets: LocalBudgetSummary[] =
    localBudgets.length > 0
      ? localBudgets
      : [{ id: LOCAL_DEFAULT_BUDGET_ID, name: localBudgetTitle }];
  const unifiedBudgetItems: UnifiedBudgetItem[] = session
    ? households.map((h) => ({
        id: h.id,
        name: h.name,
        role: h.role,
        isActive:
          activeWorkspace.kind === "household" &&
          activeWorkspace.householdId === h.id,
        isCloud: true,
      }))
    : effectiveLocalBudgets.map((b) => {
        const isDefault = b.id === LOCAL_DEFAULT_BUDGET_ID;
        const isActive = isDefault
          ? activeWorkspace.kind === "personal"
          : activeWorkspace.kind === "local" &&
            activeWorkspace.localId === b.id;
        const resolvedName =
          (isActive ? localData.budgetName?.trim() : "") ||
          b.name.trim() ||
          tr("Privat", "Personal");
        return {
          id: b.id,
          name: resolvedName,
          role: "local" as const,
          isActive,
          isCloud: false,
        };
      });
  const selectedBudget =
    section === "family" && selectedBudgetId
      ? unifiedBudgetItems.find((b) => b.id === selectedBudgetId) || null
      : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={() => {
        if (promptState) {
          Keyboard.dismiss();
          setPromptState(null);
          return;
        }
        if (section === "family" && selectedBudget) {
          closeBudgetDetail();
          return;
        }
        if (section !== "menu") {
          navigateSection("menu");
        } else {
          handleClose();
        }
      }}
    >
      <View style={S.flex}>
        <KeyboardAvoidingView
          style={[
            S.aboutRoot,
            modalHorizontalInsets,
            { paddingTop: insets.top + 12 },
          ]}
          behavior="padding"
        >
          <Pressable style={S.backdrop} onPress={handleClose} />
          <View
            style={[
              S.aboutSheet,
              wideSheetContainerStyle,
              {
                maxHeight: keyboardVisible ? "100%" : "86%",
                paddingBottom: keyboardVisible
                  ? 12
                  : Math.max(24, insets.bottom + 12),
              },
            ]}
          >
            <SheetHandle />
            <View style={[S.modalHead, { alignItems: "center" }]}>
              {section === "menu" ? (
                <View style={S.aboutBrand}>
                  <Image
                    source={require("../../assets/images/icon.png")}
                    style={S.aboutBrandLogo}
                  />
                  <Text style={S.aboutBrandTitle}>Overs</Text>
                </View>
              ) : (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    flexShrink: 1,
                    gap: 4,
                  }}
                >
                  <Pressable
                    onPress={() => {
                      if (section === "family" && selectedBudget) {
                        closeBudgetDetail();
                      } else {
                        navigateSection("menu");
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      section === "family" && selectedBudget
                        ? tr("Tilbake til budsjetter", "Back to budgets")
                        : tr("Tilbake til meny", "Back to menu")
                    }
                    style={({ pressed }) => [
                      S.menuBackRow,
                      { flexShrink: 1 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons name="chevron-back" size={20} color={C.green} />
                    <Text
                      numberOfLines={1}
                      style={[S.modalTitle, { flexShrink: 1 }]}
                    >
                      {selectedBudget
                        ? selectedBudget.name
                        : sectionTitle[section]}
                    </Text>
                  </Pressable>
                  {section === "family" && !selectedBudget ? (
                    <InfoTipButton
                      open={budgetsInfoOpen}
                      onPress={() => setBudgetsInfoOpen((v) => !v)}
                      accessibilityLabel={tr(
                        "Informasjon om budsjetter",
                        "Information about budgets",
                      )}
                    />
                  ) : null}
                </View>
              )}
              <View style={S.modalHeadActions}>
                {keyboardVisible ? (
                  <Pressable
                    onPress={() => Keyboard.dismiss()}
                    accessibilityRole="button"
                    accessibilityLabel={tr("Skjul tastatur", "Hide keyboard")}
                    style={({ pressed }) => [
                      S.keyboardDoneChip,
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Text style={S.keyboardDoneText}>
                      {tr("Ferdig", "Done")}
                    </Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={handleClose}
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
            </View>

            <ScrollView
              ref={scrollRef}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={
                Platform.OS === "ios" ? "interactive" : "on-drag"
              }
              automaticallyAdjustKeyboardInsets={false}
              contentContainerStyle={S.aboutScroll}
              onScroll={handleScroll}
              scrollEventThrottle={16}
            >
              {section === "menu" ? (
                <View style={{ paddingTop: 4 }}>
                  {menuRows.map((row) => (
                    <Pressable
                      key={row.id}
                      onPress={() => navigateSection(row.id)}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        S.menuRow,
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <View style={S.menuRowIcon}>
                        <Ionicons name={row.icon} size={21} color={C.green} />
                      </View>
                      <View style={S.flex}>
                        <Text style={S.menuRowTitle}>{row.title}</Text>
                        <Text style={S.menuRowSub}>{row.subtitle}</Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={C.green}
                      />
                    </Pressable>
                  ))}
                </View>
              ) : null}

            {section === "account" ? (
              <View style={S.aboutSection}>
                {session ? (
                  <Text style={S.aboutTitle}>{tr("Konto", "Account")}</Text>
                ) : (
                  <InfoSectionHeader
                    title={tr("Konto", "Account")}
                    containerStyle={{ marginBottom: 4 }}
                    infoTitle={tr(
                      "Hva som lagres i skyen",
                      "What is stored in the cloud",
                    )}
                    infoText={cloudStorageInfoText(locale, "signed-out")}
                    infoAccessibilityLabel={tr(
                      "Informasjon om konto og skylagring",
                      "Information about account and cloud storage",
                    )}
                  />
                )}
                {!authReady ? (
                  <Text style={S.aboutText}>
                    {tr("Kontrollerer innlogging …", "Checking sign-in …")}
                  </Text>
                ) : session ? (
                  <>
                    <View style={S.profileCard}>
                      <View style={S.profileHeader}>
                        <View style={S.profileAvatar}>
                          <Text style={S.profileAvatarText}>{userInitial}</Text>
                        </View>
                        <View style={S.flex}>
                          <Text numberOfLines={1} style={S.profileName}>
                            {userDisplayName}
                          </Text>
                          <Text numberOfLines={1} style={S.profileEmail}>
                            {editableDisplayName
                              ? session.user.email ||
                                tr("Innlogget konto", "Signed-in account")
                              : tr(
                                  "Ingen visningsnavn satt ennå",
                                  "No display name set yet",
                                )}
                          </Text>
                        </View>
                        <View style={S.profileProviderBadge}>
                          {isGoogleProvider ? (
                            <Image
                              source={GOOGLE_G_LOGO}
                              style={S.googleLogoBadge}
                              resizeMode="contain"
                            />
                          ) : (
                            <Ionicons
                              name={providerIcon}
                              size={13}
                              color={C.green}
                            />
                          )}
                          <Text style={S.profileProviderText}>
                            {providerLabel}
                          </Text>
                        </View>
                      </View>

                      <View style={S.profileDivider} />

                      {editingProfileName ? (
                        <View style={S.profileEditor}>
                          <Text style={S.profileEditorLabel}>
                            {tr("Visningsnavn", "Display name")}
                          </Text>
                          <Text style={S.profileEditorHint}>
                            {tr(
                              "Vises i menyen og for andre medlemmer i delte budsjetter.",
                              "Shown in the menu and to other members in shared budgets.",
                            )}
                          </Text>
                          <TextInput
                            value={profileNameInput}
                            onChangeText={(v) => {
                              setProfileNameInput(v);
                              if (authError) setAuthError("");
                            }}
                            onFocus={onInputFocus}
                            placeholder={tr(
                              "F.eks. Ola Nordmann",
                              "e.g. Alex Taylor",
                            )}
                            autoCapitalize="words"
                            maxLength={80}
                            returnKeyType="done"
                            onSubmitEditing={() => void handleSaveProfileName()}
                            style={[S.input, { marginTop: 2, marginBottom: 2 }]}
                          />
                          <View style={S.profileEditorActions}>
                            <Pressable
                              onPress={() => {
                                Keyboard.dismiss();
                                setEditingProfileName(false);
                                setProfileNameInput(editableDisplayName);
                                setAuthError("");
                              }}
                              disabled={authBusy}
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
                              onPress={() => void handleSaveProfileName()}
                              disabled={
                                authBusy ||
                                !profileNameInput.trim() ||
                                profileNameInput.trim() === editableDisplayName
                              }
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                S.primary,
                                { flex: 1, marginTop: 0 },
                                (authBusy ||
                                  !profileNameInput.trim() ||
                                  profileNameInput.trim() ===
                                    editableDisplayName) && { opacity: 0.6 },
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "profile"
                                  ? tr("Lagrer …", "Saving …")
                                  : tr("Lagre", "Save")}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => {
                            setProfileNameInput(editableDisplayName);
                            setEditingProfileName(true);
                            setAuthError("");
                            setAuthNotice("");
                          }}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.profileEditToggle,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <View style={S.profileEditToggleLeft}>
                            <Ionicons
                              name="pencil-outline"
                              size={15}
                              color={C.green}
                            />
                            <Text style={S.profileEditToggleText}>
                              {editableDisplayName
                                ? tr("Endre visningsnavn", "Edit display name")
                                : tr("Legg til visningsnavn", "Add display name")}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={C.green}
                          />
                        </Pressable>
                      )}

                      {authNotice ? (
                        <Text style={S.inlineNoticeText}>{authNotice}</Text>
                      ) : null}
                      {authError ? (
                        <Text style={S.inlineErrorText}>{authError}</Text>
                      ) : null}
                    </View>

                    <View style={S.cloudCard}>
                      <InfoSectionHeader
                        title={
                          activeWorkspace.kind === "household"
                            ? activeWorkspace.name
                            : tr("Skysynkronisering", "Cloud sync")
                        }
                        infoTitle={tr(
                          "Hva som lagres i skyen",
                          "What is stored in the cloud",
                        )}
                        infoText={cloudStorageInfoText(
                          locale,
                          activeWorkspace.kind === "household"
                            ? "household"
                            : "personal",
                        )}
                        infoAccessibilityLabel={tr(
                          "Informasjon om hva som lagres i skyen",
                          "Information about what is stored in the cloud",
                        )}
                      />
                      {personalCloudEnabled ? (
                        <Pressable
                          onPress={async () => {
                            setHouseholdBusy(true);
                            setHouseholdError("");
                            try {
                              const result = await onRefreshPersonalCloud();
                              if (result) {
                                Alert.alert(
                                  tr("Synkronisering fullført", "Sync complete"),
                                  tr(
                                    `${result.itemCount} registreringer er oppdatert fra skyen.`,
                                    `${result.itemCount} entries updated from the cloud.`,
                                  ),
                                  [{ text: "OK" }],
                                );
                              }
                            } catch (error) {
                              setHouseholdError(
                                error instanceof Error
                                  ? error.message
                                  : tr(
                                      "Kunne ikke hente nyeste data.",
                                      "Could not fetch latest data.",
                                    ),
                              );
                            } finally {
                              setHouseholdBusy(false);
                            }
                          }}
                          disabled={
                            householdBusy ||
                            cloudSyncStatus === "loading" ||
                            cloudSyncStatus === "uploading"
                          }
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.cloudActionButton,
                            pressed && S.pressedSoft,
                          ]}
                        >
                          <Ionicons
                            name="sync-outline"
                            size={17}
                            color={C.green}
                          />
                          <Text style={S.reviewedButtonText}>
                            {tr("Synkroniser nå", "Sync now")}
                          </Text>
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={enablePersonalCloud}
                          disabled={
                            householdBusy ||
                            cloudSyncStatus === "loading" ||
                            cloudSyncStatus === "uploading"
                          }
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.cloudActionButton,
                            pressed && S.pressedSoft,
                          ]}
                        >
                          <Ionicons
                            name="refresh-outline"
                            size={17}
                            color={C.green}
                          />
                          <Text style={S.reviewedButtonText}>
                            {tr("Prøv igjen", "Try again")}
                          </Text>
                        </Pressable>
                      )}
                      <Text style={S.cloudStatusText}>
                        {cloudSyncStatus === "loading" ||
                        cloudSyncStatus === "uploading"
                          ? tr("Synkroniserer …", "Syncing …")
                          : cloudSyncStatus === "synced"
                            ? tr("Oppdatert nå", "Up to date")
                            : cloudSyncStatus === "error"
                              ? tr("Kunne ikke synkronisere", "Could not sync")
                              : tr("Ikke aktivert", "Not enabled")}
                      </Text>
                    </View>

                    {deletionBlockers.length > 0 ? (
                      <View
                        style={{
                          backgroundColor: C.surface,
                          borderRadius: 16,
                          borderWidth: 1,
                          borderColor: "rgba(181, 61, 47, 0.28)",
                          padding: 14,
                          marginTop: 12,
                          gap: 12,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "flex-start",
                            justifyContent: "space-between",
                            gap: 10,
                          }}
                        >
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={[S.cardTitle, { color: C.red }]}>
                              {deletionBlockers.length === 1
                                ? tr(
                                    "Du administrerer et delt budsjett",
                                    "You own a shared budget",
                                  )
                                : tr(
                                    "Du administrerer delte budsjetter",
                                    "You own shared budgets",
                                  )}
                            </Text>
                            <Text style={S.cardSub}>
                              {tr(
                                "Overfør eierskapet til et valgfritt medlem eller slett budsjettet før du sletter kontoen. Apple-innloggingen din kobles ikke fra før alt er klart.",
                                "Transfer ownership to a member of your choice or delete the budget before deleting your account. Your Apple sign-in will not be revoked until everything is ready.",
                              )}
                            </Text>
                          </View>
                          <Pressable
                            onPress={() => setDeletionBlockers([])}
                            disabled={deletionBlockerBusy}
                            hitSlop={8}
                            accessibilityRole="button"
                            accessibilityLabel={tr("Lukk", "Close")}
                          >
                            <Ionicons name="close" size={18} color={C.muted} />
                          </Pressable>
                        </View>

                        {deletionBlockers.map((blocker) => (
                          <View
                            key={blocker.householdId}
                            style={{
                              backgroundColor: C.bg,
                              borderRadius: 12,
                              padding: 12,
                              gap: 8,
                            }}
                          >
                            <Text style={S.cardTitle}>
                              {blocker.householdName}
                            </Text>
                            {blocker.otherMembers.map((member) => (
                              <View
                                key={member.user_id}
                                style={{
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 8,
                                  paddingVertical: 4,
                                }}
                              >
                                <Text
                                  style={[S.cardSub, { flex: 1, color: C.ink }]}
                                  numberOfLines={1}
                                >
                                  {member.display_name ||
                                    member.email ||
                                    tr("Medlem", "Member")}
                                </Text>
                                <Pressable
                                  onPress={() =>
                                    confirmTransferOwnership(
                                      blocker.householdId,
                                      blocker.householdName,
                                      member,
                                      { fromDeletionFlow: true },
                                    )
                                  }
                                  disabled={deletionBlockerBusy}
                                  accessibilityRole="button"
                                  style={({ pressed }) => [
                                    {
                                      backgroundColor: C.pale,
                                      borderRadius: 10,
                                      paddingHorizontal: 10,
                                      paddingVertical: 6,
                                    },
                                    deletionBlockerBusy && { opacity: 0.6 },
                                    pressed && S.pressedSoft,
                                  ]}
                                >
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      fontWeight: "600",
                                      color: C.green,
                                    }}
                                  >
                                    {tr("Gjør til eier", "Make owner")}
                                  </Text>
                                </Pressable>
                              </View>
                            ))}

                            <Pressable
                              onPress={() =>
                                confirmDeleteBlockingBudget(
                                  blocker.householdId,
                                  blocker.householdName,
                                )
                              }
                              disabled={deletionBlockerBusy}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                {
                                  flexDirection: "row",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  gap: 6,
                                  backgroundColor: "rgba(181, 61, 47, 0.08)",
                                  borderRadius: 10,
                                  paddingVertical: 8,
                                  marginTop: 2,
                                },
                                deletionBlockerBusy && { opacity: 0.6 },
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Ionicons
                                name="trash-outline"
                                size={15}
                                color={C.red}
                              />
                              <Text
                                style={{
                                  fontSize: 13,
                                  fontWeight: "600",
                                  color: C.red,
                                }}
                              >
                                {tr("Slett budsjett", "Delete budget")}
                              </Text>
                            </Pressable>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    <View style={S.accountActionsStack}>
                      <Pressable
                        onPress={confirmLogOut}
                        disabled={authBusy || deletionBlockerBusy}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.accountLogoutButton,
                          authBusy &&
                            authMethodBusy !== "logout" && { opacity: 0.6 },
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <Ionicons
                          name="log-out-outline"
                          size={18}
                          color={C.ink}
                        />
                        <Text style={S.accountLogoutButtonText}>
                          {authMethodBusy === "logout"
                            ? tr("Logger ut …", "Signing out …")
                            : tr("Logg ut", "Sign out")}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => void confirmAccountDeletion()}
                        disabled={
                          authBusy ||
                          deletionBlockerBusy ||
                          deletionBlockers.length > 0
                        }
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.aboutReset,
                          { marginTop: 0 },
                          ((authBusy && authMethodBusy !== "delete") ||
                            deletionBlockerBusy ||
                            deletionBlockers.length > 0) && { opacity: 0.5 },
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={C.red}
                        />
                        <Text style={S.aboutResetText}>
                          {authMethodBusy === "delete"
                            ? tr("Sletter konto …", "Deleting account …")
                            : tr("Slett konto", "Delete account")}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    {joinCodeIntent === "after-login" ? (
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          gap: 10,
                          backgroundColor: C.pale,
                          borderRadius: 12,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          marginTop: 6,
                        }}
                      >
                        <Ionicons
                          name="keypad-outline"
                          size={18}
                          color={C.green}
                        />
                        <Text
                          style={[
                            S.aboutText,
                            { flex: 1, marginBottom: 0, color: C.dark },
                          ]}
                        >
                          {tr(
                            "Logg inn for å taste inn invitasjonskoden og bli med i det delte budsjettet.",
                            "Sign in to enter the invite code and join the shared budget.",
                          )}
                        </Text>
                      </View>
                    ) : null}
                    {Platform.OS === "ios" ? (
                      <AppleAuthentication.AppleAuthenticationButton
                        buttonType={
                          AppleAuthentication.AppleAuthenticationButtonType
                            .CONTINUE
                        }
                        buttonStyle={
                          AppleAuthentication.AppleAuthenticationButtonStyle
                            .BLACK
                        }
                        cornerRadius={14}
                        style={{
                          width: "100%",
                          height: 48,
                          marginTop: 12,
                          opacity:
                            authBusy && authMethodBusy !== "apple" ? 0.6 : 1,
                        }}
                        onPress={() => {
                          if (!authBusy) void startAppleLogin();
                        }}
                      />
                    ) : null}

                    <Pressable
                      onPress={startGoogleLogin}
                      disabled={authBusy}
                      accessibilityRole="button"
                      accessibilityLabel={tr(
                        "Fortsett med Google",
                        "Continue with Google",
                      )}
                      style={({ pressed }) => [
                        S.authGoogleButton,
                        Platform.OS !== "ios" && { marginTop: 12 },
                        authBusy &&
                          authMethodBusy !== "google" && { opacity: 0.6 },
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Image
                        source={GOOGLE_G_LOGO}
                        style={S.googleLogoIcon}
                        resizeMode="contain"
                      />
                      <Text style={S.authGoogleButtonText}>
                        {authMethodBusy === "google"
                          ? tr("Åpner Google …", "Opening Google …")
                          : tr("Fortsett med Google", "Continue with Google")}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => {
                        setEmailAuthOpen((open) => !open);
                        setAuthError("");
                        setAuthNotice("");
                      }}
                      disabled={authBusy}
                      accessibilityRole="button"
                      accessibilityLabel={tr(
                        "Fortsett med e-post",
                        "Continue with email",
                      )}
                      style={({ pressed }) => [
                        S.authEmailToggle,
                        authBusy &&
                          authMethodBusy !== "email" && { opacity: 0.6 },
                        pressed && S.pressedSubtle,
                      ]}
                    >
                      <Ionicons name="mail-outline" size={19} color={C.green} />
                      <Text style={S.authEmailToggleText}>
                        {tr("Fortsett med e-post", "Continue with email")}
                      </Text>
                    </Pressable>

                    {emailAuthOpen ? (
                      <View style={S.authEmailCard}>
                        {!otpSent ? (
                          <>
                            <Text style={S.aboutText}>
                              {tr(
                                "Vi sender en 6-sifret engangskode på e-post.",
                                "We will email you a 6-digit one-time code.",
                              )}
                            </Text>
                            <TextInput
                              value={emailInput}
                              onChangeText={(v) => {
                                setEmailInput(v);
                                if (authError) setAuthError("");
                              }}
                              onFocus={onInputFocus}
                              placeholder={tr(
                                "navn@eksempel.no",
                                "name@example.com",
                              )}
                              keyboardType="email-address"
                              autoCapitalize="none"
                              autoCorrect={false}
                              autoComplete="email"
                              textContentType="emailAddress"
                              returnKeyType="send"
                              onSubmitEditing={() => void handleSendEmailOtp()}
                              style={[S.input, { marginTop: 4, marginBottom: 4 }]}
                            />
                            <Pressable
                              onPress={() => void handleSendEmailOtp()}
                              disabled={authBusy}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                S.primary,
                                { marginTop: 4 },
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "email"
                                  ? tr("Sender kode …", "Sending code …")
                                  : tr("Send engangskode", "Send one-time code")}
                              </Text>
                            </Pressable>
                          </>
                        ) : (
                          <>
                            <Text style={S.aboutText}>
                              {tr(
                                `Skriv inn den 6-sifrede koden vi sendte til ${emailInput.trim().toLowerCase()}.`,
                                `Enter the 6-digit code we sent to ${emailInput.trim().toLowerCase()}.`,
                              )}
                            </Text>
                            <TextInput
                              value={otpCode}
                              onChangeText={(v) => {
                                setOtpCode(v.replace(/\D/g, "").slice(0, 6));
                                if (authError) setAuthError("");
                              }}
                              onFocus={onInputFocus}
                              placeholder={tr("6-sifret kode", "6-digit code")}
                              keyboardType="number-pad"
                              textContentType="oneTimeCode"
                              autoComplete="one-time-code"
                              maxLength={6}
                              returnKeyType="done"
                              onSubmitEditing={() => void handleVerifyEmailOtp()}
                              style={[S.input, S.otpInput]}
                            />
                            <Pressable
                              onPress={() => void handleVerifyEmailOtp()}
                              disabled={authBusy || otpCode.length < 6}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                S.primary,
                                { marginTop: 4 },
                                otpCode.length < 6 && { opacity: 0.6 },
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "email"
                                  ? tr("Bekrefter …", "Verifying …")
                                  : tr("Bekreft kode", "Verify code")}
                              </Text>
                            </Pressable>
                            <View style={S.otpFooterRow}>
                              <Pressable
                                onPress={() => void handleSendEmailOtp()}
                                disabled={authBusy}
                                accessibilityRole="button"
                                style={({ pressed }) =>
                                  pressed && S.pressedSubtle
                                }
                              >
                                <Text style={S.link}>
                                  {tr("Send ny kode", "Resend code")}
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  setOtpSent(false);
                                  setOtpCode("");
                                  setAuthError("");
                                  setAuthNotice("");
                                }}
                                disabled={authBusy}
                                accessibilityRole="button"
                                style={({ pressed }) =>
                                  pressed && S.pressedSubtle
                                }
                              >
                                <Text style={S.link}>
                                  {tr("Endre e-post", "Change email")}
                                </Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                      </View>
                    ) : null}

                    <Text
                      style={[
                        S.cardSub,
                        { marginTop: 12, lineHeight: 18 },
                      ]}
                    >
                      {tr(
                        "Ved å logge inn godtar du ",
                        "By signing in, you agree to the ",
                      )}
                      <Text
                        onPress={() =>
                          void Linking.openURL(
                            locale === "en"
                              ? "https://oversfinance.no/en/terms"
                              : "https://oversfinance.no/terms",
                          )
                        }
                        style={{
                          color: C.green,
                          fontWeight: "600",
                          textDecorationLine: "underline",
                        }}
                      >
                        {tr("brukervilkårene", "Terms of Use")}
                      </Text>
                      {tr(
                        " og bekrefter at du har lest ",
                        " and acknowledge the ",
                      )}
                      <Text
                        onPress={() =>
                          void Linking.openURL(
                            locale === "en"
                              ? "https://oversfinance.no/en/privacy"
                              : "https://oversfinance.no/privacy",
                          )
                        }
                        style={{
                          color: C.green,
                          fontWeight: "600",
                          textDecorationLine: "underline",
                        }}
                      >
                        {tr("personvernerklæringen", "Privacy Policy")}
                      </Text>
                      {tr(
                        ", inkludert at valgfrie poster du selv registrerer (som helse- eller fagforeningskategorier) lagres i skyen med ditt samtykke.",
                        ", including cloud storage of optional entries you record (such as health or union categories) with your consent.",
                      )}
                    </Text>
                  </>
                )}
                {!session && authNotice ? (
                  <Text style={[S.inlineNoticeText, { marginTop: 10 }]}>
                    {authNotice}
                  </Text>
                ) : null}
                {!session && authError ? (
                  <Text style={[S.inlineErrorText, { marginTop: 10 }]}>
                    {authError}
                  </Text>
                ) : null}
                {householdError ? (
                  <Text style={[S.inlineErrorText, { marginTop: 10 }]}>
                    {householdError}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {section === "family" ? (
              <View style={{ paddingTop: 4 }}>
                {!selectedBudget ? (
                  <>
                    {budgetsInfoOpen ? (
                      <View
                        style={[
                          S.personInfoCard,
                          { marginTop: 0, marginBottom: 12 },
                        ]}
                      >
                        <Text style={S.personInfoText}>
                          {!session
                            ? tr(
                                "Du kan opprette og bytte mellom flere lokale budsjetter uten å logge inn. Trykk på et budsjett for å administrere personer, importere poster eller endre innstillinger. Logg inn under «Konto og sky» hvis du vil dele eller synkronisere mellom enheter.",
                                "You can create and switch between multiple local budgets without signing in. Tap a budget to manage people, import entries, or edit settings. Sign in under “Account & cloud” to share or sync across devices.",
                              )
                            : tr(
                                "Trykk på et budsjett for å administrere personer, importering, deling og innstillinger. Trykk «Åpne» for å bytte aktivt budsjett.",
                                "Tap a budget to manage people, importing, sharing, and settings. Tap “Open” to switch active budget.",
                              )}
                        </Text>
                      </View>
                    ) : null}

                    {unifiedBudgetItems.map((budgetItem) => {
                      const budgetData = getBudgetDataById(budgetItem.id);
                      const isBusiness =
                        resolveBudgetType(budgetData?.budgetType) ===
                        "business";
                      const people = budgetData?.people || [];
                      const personCount = people.filter(
                        (p) => !isDepartment(p),
                      ).length;
                      const deptCount = people.filter((p) =>
                        isDepartment(p),
                      ).length;
                      const metaParts = [
                        isBusiness
                          ? tr("Bedrift", "Business")
                          : tr("Privat", "Personal"),
                        budgetItem.role === "local"
                          ? tr("Lagret lokalt", "Saved locally")
                          : budgetItem.role === "owner"
                            ? tr("Eier", "Owner")
                            : tr("Medlem", "Member"),
                      ];
                      if (personCount > 0) {
                        metaParts.push(
                          countText(
                            personCount,
                            tr("person", "person"),
                            tr("personer", "people"),
                          ),
                        );
                      }
                      if (deptCount > 0) {
                        metaParts.push(
                          countText(
                            deptCount,
                            tr("avdeling", "department"),
                            tr("avdelinger", "departments"),
                          ),
                        );
                      }

                      return (
                        <Pressable
                          key={budgetItem.id}
                          onPress={() => openBudgetDetail(budgetItem.id)}
                          accessibilityRole="button"
                          accessibilityLabel={tr(
                            `Administrer budsjettet ${budgetItem.name}`,
                            `Manage budget ${budgetItem.name}`,
                          )}
                          style={({ pressed }) => [
                            S.budgetListCard,
                            budgetItem.isActive && S.budgetListCardActive,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <View
                            style={[
                              S.menuRowIcon,
                              budgetItem.isActive && {
                                backgroundColor: C.surface,
                              },
                            ]}
                          >
                            <Ionicons
                              name={
                                isBusiness
                                  ? "briefcase-outline"
                                  : "layers-outline"
                              }
                              size={20}
                              color={C.green}
                            />
                          </View>
                          <View style={S.flex}>
                            <View style={S.budgetTitleRow}>
                              <Text
                                numberOfLines={1}
                                style={[S.menuRowTitle, { flexShrink: 1 }]}
                              >
                                {budgetItem.name}
                              </Text>
                              {budgetItem.isActive ? (
                                <View style={S.budgetActiveBadge}>
                                  <Text style={S.budgetActiveBadgeText}>
                                    {tr("Aktiv", "Active")}
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text numberOfLines={1} style={S.menuRowSub}>
                              {metaParts.join(" • ")}
                            </Text>
                          </View>
                          {!budgetItem.isActive ? (
                            <Pressable
                              onPress={(e) => {
                                e.stopPropagation();
                                void handleSwitchWorkspace(
                                  budgetItem.isCloud
                                    ? {
                                        kind: "household",
                                        householdId: budgetItem.id,
                                        name: budgetItem.name,
                                      }
                                    : workspaceForLocalBudget({
                                        id: budgetItem.id,
                                        name: budgetItem.name,
                                      }),
                                );
                              }}
                              disabled={switchingWorkspace || householdBusy}
                              accessibilityRole="button"
                              accessibilityLabel={tr(
                                `Åpne ${budgetItem.name}`,
                                `Open ${budgetItem.name}`,
                              )}
                              style={({ pressed }) => [
                                S.budgetOpenChip,
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Text style={S.budgetOpenChipText}>
                                {tr("Åpne", "Open")}
                              </Text>
                            </Pressable>
                          ) : null}
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={C.green}
                          />
                        </Pressable>
                      );
                    })}

                    <View style={{ marginTop: 4 }}>
                      {(session && households.length === 0) ||
                      showCreateBudgetForm ? (
                        <View
                          style={[
                            S.aboutSection,
                            { marginBottom: 10 },
                          ]}
                        >
                          <Text style={[S.aboutTitle, { marginBottom: 10 }]}>
                            {tr("Nytt budsjett", "New budget")}
                          </Text>
                          <View style={[S.chips, { marginBottom: 8 }]}>
                            {(
                              [
                                {
                                  type: "personal" as const,
                                  icon: "person-outline" as const,
                                  label: tr(
                                    "Privat / familie",
                                    "Personal / family",
                                  ),
                                },
                                {
                                  type: "business" as const,
                                  icon: "briefcase-outline" as const,
                                  label: tr("Bedrift", "Business"),
                                },
                              ] as const
                            ).map((opt) => {
                              const active = newBudgetType === opt.type;
                              return (
                                <Pressable
                                  key={opt.type}
                                  onPress={() => setNewBudgetType(opt.type)}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: active }}
                                  style={({ pressed }) => [
                                    S.chip,
                                    {
                                      flexDirection: "row",
                                      alignItems: "center",
                                      gap: 5,
                                    },
                                    active && S.chipOn,
                                    pressed && S.pressedSubtle,
                                  ]}
                                >
                                  <Ionicons
                                    name={opt.icon}
                                    size={13}
                                    color={active ? C.white : C.green}
                                  />
                                  <Text
                                    style={[
                                      S.chipText,
                                      active && S.chipTextOn,
                                    ]}
                                  >
                                    {opt.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                          <TextInput
                            value={householdName}
                            onChangeText={setHouseholdName}
                            onFocus={onInputFocus}
                            returnKeyType="done"
                            onSubmitEditing={createNewHousehold}
                            placeholder={
                              newBudgetType === "business"
                                ? tr(
                                    "Navn på budsjett (f.eks. Bedrift AS eller Prosjekt)",
                                    "Budget name (e.g. Company Ltd or Project)",
                                  )
                                : tr(
                                    "Navn på budsjett (f.eks. Familien, Olsen eller Ola)",
                                    "Budget name (e.g. Family, Olsen, or Alex)",
                                  )
                            }
                            style={[S.input, { marginTop: 2 }]}
                            autoCapitalize="words"
                          />
                          <View style={{ flexDirection: "row", gap: 8 }}>
                            {!session || households.length > 0 ? (
                              <Pressable
                                onPress={() => {
                                  setShowCreateBudgetForm(false);
                                  setHouseholdName("");
                                  setNewBudgetType("personal");
                                  setHouseholdError("");
                                }}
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
                            ) : null}
                            <Pressable
                              onPress={createNewHousehold}
                              disabled={householdBusy || switchingWorkspace}
                              accessibilityRole="button"
                              style={({ pressed }) => [
                                S.primary,
                                { flex: 1, marginTop: 4 },
                                pressed && S.pressedSoft,
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {householdBusy
                                  ? tr("Oppretter …", "Creating …")
                                  : tr("Opprett budsjett", "Create budget")}
                              </Text>
                            </Pressable>
                          </View>
                        </View>
                      ) : (
                        <Pressable
                          onPress={() => {
                            setHouseholdError("");
                            setShowCreateBudgetForm(true);
                          }}
                          disabled={householdBusy || switchingWorkspace}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.menuRow,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <View style={S.menuRowIcon}>
                            <Ionicons
                              name="add-outline"
                              size={22}
                              color={C.green}
                            />
                          </View>
                          <View style={S.flex}>
                            <Text style={S.menuRowTitle}>
                              {tr(
                                "Opprett nytt budsjett",
                                "Create new budget",
                              )}
                            </Text>
                            <Text style={S.menuRowSub}>
                              {tr(
                                "Eget ark for familie, privat eller bedrift",
                                "Separate sheet for family, personal, or business",
                              )}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={C.green}
                          />
                        </Pressable>
                      )}

                      {session ? (
                        <Pressable
                          onPress={openJoinPrompt}
                          disabled={householdBusy || switchingWorkspace}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.menuRow,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <View style={S.menuRowIcon}>
                            <Ionicons
                              name="keypad-outline"
                              size={20}
                              color={C.green}
                            />
                          </View>
                          <View style={S.flex}>
                            <Text style={S.menuRowTitle}>
                              {tr(
                                "Bli med med invitasjonskode",
                                "Join with invite code",
                              )}
                            </Text>
                            <Text style={S.menuRowSub}>
                              {tr(
                                "Skriv inn 8-sifret kode fra en annen bruker",
                                "Enter an 8-digit code from another user",
                              )}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={C.green}
                          />
                        </Pressable>
                      ) : (
                        <Pressable
                          onPress={() => navigateSection("account")}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            S.menuRow,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <View style={S.menuRowIcon}>
                            <Ionicons
                              name="cloud-outline"
                              size={20}
                              color={C.green}
                            />
                          </View>
                          <View style={S.flex}>
                            <Text style={S.menuRowTitle}>
                              {tr(
                                "Deling og skysynkronisering",
                                "Sharing & cloud sync",
                              )}
                            </Text>
                            <Text style={S.menuRowSub}>
                              {tr(
                                "Logg inn under Konto og sky for å dele eller synkronisere",
                                "Sign in under Account & cloud to share or sync",
                              )}
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={18}
                            color={C.green}
                          />
                        </Pressable>
                      )}
                    </View>

                    {syncMessage ? (
                      <Text style={[S.inlineNoticeText, { marginTop: 4 }]}>
                        {syncMessage}
                      </Text>
                    ) : null}
                    {householdError ? (
                      <Text style={[S.inlineErrorText, { marginTop: 6 }]}>
                        {householdError}
                      </Text>
                    ) : null}
                  </>
                ) : (
                  (() => {
                    const budgetItem = selectedBudget;
                    const budgetData = getBudgetDataById(budgetItem.id);
                    const budgetType = resolveBudgetType(
                      budgetData?.budgetType,
                    );
                    const isBusiness = budgetType === "business";
                    const budgetPeople = budgetData?.people || [];
                    const showPeople = peopleBudgetId === budgetItem.id;
                    const loadingPeople =
                      loadingPeopleBudgetId === budgetItem.id;
                    const showInvite =
                      budgetItem.isCloud &&
                      inviteHouseholdId === budgetItem.id &&
                      Boolean(inviteCode);
                    const showMembers =
                      budgetItem.isCloud &&
                      membersHouseholdId === budgetItem.id &&
                      groupMembers.length > 0;
                    const peopleSummary =
                      budgetPeople.length > 0
                        ? budgetPeople.map((p) => p.name).join(", ")
                        : isBusiness
                          ? tr(
                              "Legg til avdelinger eller personer",
                              "Add departments or people",
                            )
                          : tr("Legg til personer", "Add people");

                    return (
                      <View>
                        {!budgetItem.isActive ? (
                          <Pressable
                            onPress={() =>
                              void handleSwitchWorkspace(
                                budgetItem.isCloud
                                  ? {
                                      kind: "household",
                                      householdId: budgetItem.id,
                                      name: budgetItem.name,
                                    }
                                  : workspaceForLocalBudget({
                                      id: budgetItem.id,
                                      name: budgetItem.name,
                                    }),
                              )
                            }
                            disabled={switchingWorkspace || householdBusy}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              S.primary,
                              {
                                marginTop: 0,
                                marginBottom: 14,
                                flexDirection: "row",
                                gap: 8,
                              },
                              pressed && S.pressedSoft,
                            ]}
                          >
                            <Ionicons
                              name="enter-outline"
                              size={17}
                              color={C.white}
                            />
                            <Text style={S.primaryText}>
                              {tr(
                                "Åpne dette budsjettet",
                                "Open this budget",
                              )}
                            </Text>
                          </Pressable>
                        ) : null}

                        <Text style={S.budgetDetailSectionLabel}>
                          {tr("Innhold og personer", "Content & people")}
                        </Text>
                        <View style={S.budgetDetailGroup}>
                          <Pressable
                            onPress={() =>
                              void togglePeoplePanel(budgetItem.id)
                            }
                            disabled={householdBusy}
                            accessibilityRole="button"
                            accessibilityState={{ expanded: showPeople }}
                            style={({ pressed }) => [
                              S.budgetDetailRow,
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <View style={S.menuRowIcon}>
                              <Ionicons
                                name="person-outline"
                                size={20}
                                color={C.green}
                              />
                            </View>
                            <View style={S.flex}>
                              <Text style={S.menuRowTitle}>
                                {(() => {
                                  const label = isBusiness
                                    ? tr(
                                        "Personer og avdelinger",
                                        "People & departments",
                                      )
                                    : tr("Personer", "People");
                                  return budgetPeople.length > 0
                                    ? `${label} (${budgetPeople.length})`
                                    : label;
                                })()}
                              </Text>
                              <Text numberOfLines={1} style={S.menuRowSub}>
                                {peopleSummary}
                              </Text>
                            </View>
                            <Ionicons
                              name={
                                showPeople ? "chevron-up" : "chevron-down"
                              }
                              size={18}
                              color={C.green}
                            />
                          </Pressable>

                          {showPeople ? (
                            <View style={S.budgetDetailExpanded}>
                                    <Text style={S.groupCardKicker}>
                                      {editingPersonId
                                        ? isBusiness
                                          ? tr(
                                              "REDIGER PERSON / AVDELING",
                                              "EDIT PERSON / DEPARTMENT",
                                            )
                                          : tr("REDIGER PERSON", "EDIT PERSON")
                                        : isBusiness
                                          ? tr(
                                              "PERSONER OG AVDELINGER",
                                              "PEOPLE & DEPARTMENTS",
                                            )
                                          : tr("PERSONER", "PEOPLE")}
                                    </Text>
                                    {loadingPeople ? (
                                      <Text
                                        style={[S.cardSub, { marginTop: 6 }]}
                                      >
                                        {tr("Laster …", "Loading …")}
                                      </Text>
                                    ) : (
                                      <>
                                        {isBusiness ? (
                                          <View
                                            style={[
                                              S.chips,
                                              { marginTop: 8, marginBottom: 4 },
                                            ]}
                                          >
                                            {(
                                              [
                                                {
                                                  kind: "person" as const,
                                                  icon: "person-outline" as const,
                                                  label: tr("Person", "Person"),
                                                },
                                                {
                                                  kind: "department" as const,
                                                  icon: "briefcase-outline" as const,
                                                  label: tr(
                                                    "Avdeling",
                                                    "Department",
                                                  ),
                                                },
                                              ] as const
                                            ).map((opt) => {
                                              const active =
                                                personKind === opt.kind;
                                              return (
                                                <Pressable
                                                  key={opt.kind}
                                                  onPress={() =>
                                                    setPersonKind(opt.kind)
                                                  }
                                                  accessibilityRole="button"
                                                  accessibilityState={{
                                                    selected: active,
                                                  }}
                                                  style={({ pressed }) => [
                                                    S.chip,
                                                    {
                                                      flexDirection: "row",
                                                      alignItems: "center",
                                                      gap: 5,
                                                    },
                                                    active && S.chipOn,
                                                    pressed && S.pressedSubtle,
                                                  ]}
                                                >
                                                  <Ionicons
                                                    name={opt.icon}
                                                    size={13}
                                                    color={
                                                      active ? C.white : C.green
                                                    }
                                                  />
                                                  <Text
                                                    style={[
                                                      S.chipText,
                                                      active && S.chipTextOn,
                                                    ]}
                                                  >
                                                    {opt.label}
                                                  </Text>
                                                </Pressable>
                                              );
                                            })}
                                          </View>
                                        ) : null}
                                        <TextInput
                                          ref={personInputRef}
                                          value={personName}
                                          onChangeText={(v) => {
                                            setPersonName(v);
                                            if (personError) setPersonError("");
                                          }}
                                          onFocus={onInputFocus}
                                          returnKeyType="done"
                                          onSubmitEditing={() =>
                                            void savePersonForBudget(
                                              budgetItem.id,
                                            )
                                          }
                                          placeholder={
                                            isBusiness &&
                                            personKind === "department"
                                              ? tr(
                                                  "Avdeling (f.eks. Drift, Salg eller IT)",
                                                  "Department (e.g. Ops, Sales, or IT)",
                                                )
                                              : tr(
                                                  "Navn (f.eks. Sara, Ola eller Emma)",
                                                  "Name (e.g. Sara, Alex, or Emma)",
                                                )
                                          }
                                          autoCapitalize="words"
                                          style={[
                                            S.input,
                                            { marginTop: 6, marginBottom: 4 },
                                          ]}
                                        />
                                        {budgetPeople.length === 0 &&
                                        !editingPersonId &&
                                        (!isBusiness ||
                                          personKind === "person") ? (
                                          <Text
                                            style={[
                                              S.cardSub,
                                              { marginBottom: 6 },
                                            ]}
                                          >
                                            {tr(
                                              `«${effectiveSelfName}» legges også til automatisk sammen med første person.`,
                                              `“${effectiveSelfName}” will also be added automatically with the first person.`,
                                            )}
                                          </Text>
                                        ) : null}
                                        <View style={S.personColorRow}>
                                          {PERSON_COLORS.map((color) => (
                                            <Pressable
                                              key={color}
                                              onPress={() =>
                                                setPersonColor(color)
                                              }
                                              accessibilityRole="button"
                                              accessibilityLabel={tr(
                                                `Velg farge ${color}`,
                                                `Choose color ${color}`,
                                              )}
                                              style={[
                                                S.personColorSwatch,
                                                { backgroundColor: color },
                                                personColor === color &&
                                                  S.personColorSwatchOn,
                                              ]}
                                            >
                                              {personColor === color ? (
                                                <Ionicons
                                                  name="checkmark"
                                                  size={15}
                                                  color={C.white}
                                                />
                                              ) : null}
                                            </Pressable>
                                          ))}
                                        </View>
                                        {personError ? (
                                          <Text
                                            style={[
                                              S.inlineErrorText,
                                              { marginBottom: 8 },
                                            ]}
                                          >
                                            {personError}
                                          </Text>
                                        ) : null}
                                        <View
                                          style={{
                                            flexDirection: "row",
                                            gap: 8,
                                          }}
                                        >
                                          {editingPersonId ? (
                                            <Pressable
                                              onPress={() => {
                                                setEditingPersonId(null);
                                                setPersonName("");
                                                setPersonKind("person");
                                                setPersonError("");
                                              }}
                                              accessibilityRole="button"
                                              style={({ pressed }) => [
                                                S.secondaryButton,
                                                { flex: 1 },
                                                pressed && S.pressedSubtle,
                                              ]}
                                            >
                                              <Text
                                                style={S.secondaryButtonText}
                                              >
                                                {tr("Avbryt", "Cancel")}
                                              </Text>
                                            </Pressable>
                                          ) : null}
                                          <Pressable
                                            onPress={() =>
                                              void savePersonForBudget(
                                                budgetItem.id,
                                              )
                                            }
                                            disabled={householdBusy}
                                            accessibilityRole="button"
                                            style={({ pressed }) => [
                                              S.primary,
                                              { flex: 1, marginTop: 0 },
                                              pressed && S.pressedSoft,
                                            ]}
                                          >
                                            <Text style={S.primaryText}>
                                              {editingPersonId
                                                ? tr(
                                                    "Lagre endring",
                                                    "Save change",
                                                  )
                                                : isBusiness &&
                                                    personKind === "department"
                                                  ? tr(
                                                      "Legg til avdeling",
                                                      "Add department",
                                                    )
                                                  : tr(
                                                      "Legg til person",
                                                      "Add person",
                                                    )}
                                            </Text>
                                          </Pressable>
                                        </View>

                                        {budgetPeople.length === 0 ? (
                                          <Text
                                            style={[
                                              S.aboutText,
                                              { marginTop: 10 },
                                            ]}
                                          >
                                            {isBusiness
                                              ? tr(
                                                  "Ingen personer eller avdelinger lagt til ennå.",
                                                  "No people or departments added yet.",
                                                )
                                              : tr(
                                                  "Ingen personer lagt til ennå.",
                                                  "No people added yet.",
                                                )}
                                          </Text>
                                        ) : (
                                          <View style={{ marginTop: 10 }}>
                                            {budgetPeople.map((person) => {
                                              const itemCount = budgetData
                                                ? countItemsForPerson(
                                                    budgetData,
                                                    person.id,
                                                  )
                                                : 0;
                                              const dept = isDepartment(person);
                                              return (
                                                <View
                                                  key={person.id}
                                                  style={S.personListCard}
                                                >
                                                  <View
                                                    style={[
                                                      S.personAvatarDot,
                                                      {
                                                        backgroundColor:
                                                          person.color,
                                                      },
                                                    ]}
                                                  >
                                                    {dept ? (
                                                      <Ionicons
                                                        name="briefcase-outline"
                                                        size={16}
                                                        color={C.white}
                                                      />
                                                    ) : (
                                                      <Text
                                                        style={
                                                          S.personAvatarInitial
                                                        }
                                                      >
                                                        {person.name
                                                          .slice(0, 1)
                                                          .toLocaleUpperCase(
                                                            "nb-NO",
                                                          )}
                                                      </Text>
                                                    )}
                                                  </View>
                                                  <View style={S.flex}>
                                                    <Text style={S.cardTitle}>
                                                      {person.name}
                                                    </Text>
                                                    <Text style={S.cardSub}>
                                                      {dept
                                                        ? `${tr("Avdeling", "Department")} • `
                                                        : ""}
                                                      {countText(
                                                        itemCount,
                                                        tr(
                                                          "tilknyttet post",
                                                          "assigned item",
                                                        ),
                                                        tr(
                                                          "tilknyttede poster",
                                                          "assigned items",
                                                        ),
                                                      )}
                                                    </Text>
                                                  </View>
                                                  <Pressable
                                                    onPress={() => {
                                                      setEditingPersonId(
                                                        person.id,
                                                      );
                                                      setPersonName(
                                                        person.name,
                                                      );
                                                      setPersonKind(
                                                        dept
                                                          ? "department"
                                                          : "person",
                                                      );
                                                      setPersonColor(
                                                        person.color,
                                                      );
                                                      setPersonError("");
                                                      setTimeout(() => {
                                                        personInputRef.current?.focus();
                                                      }, 120);
                                                    }}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={tr(
                                                      `Rediger ${person.name}`,
                                                      `Edit ${person.name}`,
                                                    )}
                                                    style={({ pressed }) => [
                                                      S.editMini,
                                                      { marginBottom: 0 },
                                                      pressed && S.pressedSoft,
                                                    ]}
                                                  >
                                                    <Ionicons
                                                      name="pencil-outline"
                                                      size={17}
                                                      color={C.green}
                                                    />
                                                  </Pressable>
                                                  <Pressable
                                                    onPress={() =>
                                                      confirmDeletePersonForBudget(
                                                        budgetItem.id,
                                                        person,
                                                      )
                                                    }
                                                    accessibilityRole="button"
                                                    accessibilityLabel={tr(
                                                      `Fjern ${person.name}`,
                                                      `Remove ${person.name}`,
                                                    )}
                                                    style={({ pressed }) => [
                                                      S.insDeleteAction,
                                                      pressed && S.pressedSoft,
                                                    ]}
                                                  >
                                                    <Ionicons
                                                      name="trash-outline"
                                                      size={17}
                                                      color={C.red}
                                                    />
                                                  </Pressable>
                                                </View>
                                              );
                                            })}
                                          </View>
                                        )}
                                      </>
                                    )}
                                  </View>
                                ) : null}

                          <Pressable
                            onPress={() =>
                              void handleImportForBudget(budgetItem)
                            }
                            disabled={switchingWorkspace || householdBusy}
                            accessibilityRole="button"
                            accessibilityLabel={tr(
                              `Importer poster til ${budgetItem.name}`,
                              `Import items into ${budgetItem.name}`,
                            )}
                            style={({ pressed }) => [
                              S.budgetDetailRow,
                              S.budgetDetailRowDivider,
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <View style={S.menuRowIcon}>
                              <Ionicons
                                name="download-outline"
                                size={20}
                                color={C.green}
                              />
                            </View>
                            <View style={S.flex}>
                              <Text style={S.menuRowTitle}>
                                {tr("Importer budsjett", "Import budget")}
                              </Text>
                              <Text style={S.menuRowSub}>
                                {tr(
                                  "Excel, CSV eller tabell fra KI",
                                  "Excel, CSV, or table from AI",
                                )}
                              </Text>
                            </View>
                            <Ionicons
                              name="chevron-forward"
                              size={18}
                              color={C.green}
                            />
                          </Pressable>
                        </View>

                        {budgetItem.isCloud ? (
                          <>
                            <Text style={S.budgetDetailSectionLabel}>
                              {tr("Deling", "Sharing")}
                            </Text>
                            <View style={S.budgetDetailGroup}>
                              {budgetItem.role === "owner" ? (
                                <>
                                  <Pressable
                                    onPress={() =>
                                      void generateGroupCode(budgetItem.id)
                                    }
                                    disabled={householdBusy}
                                    accessibilityRole="button"
                                    accessibilityState={{
                                      expanded: showInvite,
                                    }}
                                    style={({ pressed }) => [
                                      S.budgetDetailRow,
                                      pressed && S.pressedSubtle,
                                    ]}
                                  >
                                    <View style={S.menuRowIcon}>
                                      <Ionicons
                                        name="person-add-outline"
                                        size={20}
                                        color={C.green}
                                      />
                                    </View>
                                    <View style={S.flex}>
                                      <Text style={S.menuRowTitle}>
                                        {tr(
                                          "Inviter med kode",
                                          "Invite with code",
                                        )}
                                      </Text>
                                      <Text style={S.menuRowSub}>
                                        {tr(
                                          "Del engangskode på e-post eller melding",
                                          "Share one-time code via email or message",
                                        )}
                                      </Text>
                                    </View>
                                    <Ionicons
                                      name={
                                        showInvite
                                          ? "chevron-up"
                                          : "chevron-down"
                                      }
                                      size={18}
                                      color={C.green}
                                    />
                                  </Pressable>

                                  {showInvite ? (
                                    <View style={S.budgetDetailExpanded}>
                                      <View
                                        style={[
                                          S.inviteCodeCard,
                                          { marginTop: 0 },
                                        ]}
                                      >
                                    <Text style={S.inviteCodeLabel}>
                                      {tr("INVITASJONSKODE", "INVITE CODE")}
                                    </Text>
                                    <Text
                                      selectable
                                      style={S.inviteCodeValue}
                                    >
                                      {`${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}`}
                                    </Text>
                                    <Text style={S.aboutText}>
                                      {tr(
                                        "Engangskoden utløper etter 24 timer. Send invitasjonen på e-post, Gmail eller del den direkte — nedlastingslenke til Overs følger med automatisk.",
                                        "One-time code expires after 24 hours. Send the invitation via email, Gmail, or share directly — a download link for Overs is included automatically.",
                                      )}
                                    </Text>
                                    <TextInput
                                      value={inviteRecipientEmail}
                                      onChangeText={setInviteRecipientEmail}
                                      onFocus={onInputFocus}
                                      placeholder={tr(
                                        "Mottakers e-post (valgfritt)",
                                        "Recipient email (optional)",
                                      )}
                                      keyboardType="email-address"
                                      autoCapitalize="none"
                                      autoCorrect={false}
                                      style={[
                                        S.input,
                                        { marginTop: 8, marginBottom: 4 },
                                      ]}
                                    />
                                    <View
                                      style={{
                                        flexDirection: "row",
                                        flexWrap: "wrap",
                                        gap: 8,
                                        marginTop: 6,
                                      }}
                                    >
                                      <Pressable
                                        onPress={() =>
                                          void openInviteMail(budgetItem.name)
                                        }
                                        accessibilityRole="button"
                                        style={({ pressed }) => [
                                          S.groupSyncButton,
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Ionicons
                                          name="mail-outline"
                                          size={15}
                                          color={C.green}
                                        />
                                        <Text style={S.groupActionText}>
                                          {Platform.OS === "ios"
                                            ? tr("Mail / E-post", "Mail / Email")
                                            : tr("E-post", "Email")}
                                        </Text>
                                      </Pressable>
                                      <Pressable
                                        onPress={() =>
                                          void openInviteGmail(budgetItem.name)
                                        }
                                        accessibilityRole="button"
                                        style={({ pressed }) => [
                                          S.groupSyncButton,
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Ionicons
                                          name="logo-google"
                                          size={14}
                                          color={C.green}
                                        />
                                        <Text style={S.groupActionText}>
                                          Gmail
                                        </Text>
                                      </Pressable>
                                      <Pressable
                                        onPress={() =>
                                          void shareInviteMessage(
                                            budgetItem.name,
                                          )
                                        }
                                        accessibilityRole="button"
                                        style={({ pressed }) => [
                                          S.groupSyncButton,
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Ionicons
                                          name="share-outline"
                                          size={15}
                                          color={C.green}
                                        />
                                        <Text style={S.groupActionText}>
                                          {tr("Del", "Share")}
                                        </Text>
                                      </Pressable>
                                      <Pressable
                                        onPress={() =>
                                          void copyInviteMessage(
                                            budgetItem.name,
                                          )
                                        }
                                        accessibilityRole="button"
                                        style={({ pressed }) => [
                                          S.groupSyncButton,
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Ionicons
                                          name={
                                            inviteCopied
                                              ? "checkmark-outline"
                                              : "copy-outline"
                                          }
                                          size={15}
                                          color={C.green}
                                        />
                                        <Text style={S.groupActionText}>
                                          {inviteCopied
                                            ? tr("Kopiert", "Copied")
                                            : tr("Kopier", "Copy")}
                                        </Text>
                                      </Pressable>
                                    </View>
                                      </View>
                                    </View>
                                  ) : null}
                                </>
                              ) : null}

                              <Pressable
                                onPress={() =>
                                  void refreshGroupMembers(budgetItem.id)
                                }
                                accessibilityRole="button"
                                accessibilityState={{ expanded: showMembers }}
                                style={({ pressed }) => [
                                  S.budgetDetailRow,
                                  budgetItem.role === "owner" &&
                                    S.budgetDetailRowDivider,
                                  pressed && S.pressedSubtle,
                                ]}
                              >
                                <View style={S.menuRowIcon}>
                                  <Ionicons
                                    name="people-outline"
                                    size={20}
                                    color={C.green}
                                  />
                                </View>
                                <View style={S.flex}>
                                  <Text style={S.menuRowTitle}>
                                    {tr(
                                      "Kontoer med tilgang",
                                      "Accounts with access",
                                    )}
                                  </Text>
                                  <Text style={S.menuRowSub}>
                                    {tr(
                                      "Se og administrer hvem som deler budsjettet",
                                      "View and manage who shares this budget",
                                    )}
                                  </Text>
                                </View>
                                <Ionicons
                                  name={
                                    showMembers ? "chevron-up" : "chevron-down"
                                  }
                                  size={18}
                                  color={C.green}
                                />
                              </Pressable>

                              {showMembers ? (
                                <View style={S.budgetDetailExpanded}>
                                  {groupMembers.map((member) => (
                                      <View
                                        key={member.user_id}
                                        style={{
                                          flexDirection: "row",
                                          alignItems: "center",
                                          justifyContent: "space-between",
                                          paddingVertical: 5,
                                        }}
                                      >
                                        <View style={{ flex: 1 }}>
                                          <Text style={S.cardTitle}>
                                            {member.display_name ||
                                              member.email ||
                                              tr("Medlem", "Member")}
                                          </Text>
                                          <Text style={S.cardSub}>
                                            {member.role === "owner"
                                              ? tr("Eier", "Owner")
                                              : tr("Medlem", "Member")}
                                          </Text>
                                        </View>
                                        {budgetItem.role === "owner" &&
                                        member.role !== "owner" ? (
                                          <View
                                            style={{
                                              flexDirection: "row",
                                              alignItems: "center",
                                              gap: 8,
                                            }}
                                          >
                                            <Pressable
                                              onPress={() =>
                                                confirmTransferOwnership(
                                                  budgetItem.id,
                                                  budgetItem.name,
                                                  member,
                                                  { fromDeletionFlow: false },
                                                )
                                              }
                                              disabled={householdBusy}
                                              accessibilityRole="button"
                                              accessibilityLabel={tr(
                                                "Gjør til eier",
                                                "Make owner",
                                              )}
                                              style={({ pressed }) => [
                                                {
                                                  backgroundColor: C.pale,
                                                  borderRadius: 10,
                                                  paddingHorizontal: 10,
                                                  paddingVertical: 6,
                                                },
                                                householdBusy && {
                                                  opacity: 0.6,
                                                },
                                                pressed && S.pressedSoft,
                                              ]}
                                            >
                                              <Text
                                                style={{
                                                  fontSize: 12,
                                                  fontWeight: "600",
                                                  color: C.green,
                                                }}
                                              >
                                                {tr(
                                                  "Gjør til eier",
                                                  "Make owner",
                                                )}
                                              </Text>
                                            </Pressable>
                                            <Pressable
                                              onPress={() =>
                                                Alert.alert(
                                                  tr(
                                                    "Fjern medlem?",
                                                    "Remove member?",
                                                  ),
                                                  tr(
                                                    "Medlemmet mister tilgang til dette budsjettet.",
                                                    "This member will lose access to this budget.",
                                                  ),
                                                  [
                                                    {
                                                      text: tr(
                                                        "Avbryt",
                                                        "Cancel",
                                                      ),
                                                      style: "cancel",
                                                    },
                                                    {
                                                      text: tr(
                                                        "Fjern",
                                                        "Remove",
                                                      ),
                                                      style: "destructive",
                                                      onPress: async () => {
                                                        setHouseholdBusy(true);
                                                        setHouseholdError("");
                                                        try {
                                                          await removeGroupMember(
                                                            budgetItem.id,
                                                            member.user_id,
                                                          );
                                                          setGroupMembers(
                                                            await getGroupMembers(
                                                              budgetItem.id,
                                                            ),
                                                          );
                                                        } catch (error) {
                                                          setHouseholdError(
                                                            error instanceof
                                                              Error
                                                              ? error.message
                                                              : tr(
                                                                  "Kunne ikke fjerne medlemmet.",
                                                                  "Could not remove member.",
                                                                ),
                                                          );
                                                        } finally {
                                                          setHouseholdBusy(
                                                            false,
                                                          );
                                                        }
                                                      },
                                                    },
                                                  ],
                                                )
                                              }
                                              disabled={householdBusy}
                                              accessibilityRole="button"
                                              accessibilityLabel={tr(
                                                "Fjern medlem",
                                                "Remove member",
                                              )}
                                              style={({ pressed }) => [
                                                S.insDeleteAction,
                                                pressed && S.pressedSoft,
                                              ]}
                                            >
                                              <Ionicons
                                                name="trash-outline"
                                                size={18}
                                                color={C.red}
                                              />
                                            </Pressable>
                                          </View>
                                        ) : null}
                                      </View>
                                    ))}
                                </View>
                              ) : null}
                            </View>
                          </>
                        ) : null}

                        {budgetItem.role === "owner" ||
                        budgetItem.role === "local" ? (
                          <>
                            <Text style={S.budgetDetailSectionLabel}>
                              {tr("Innstillinger", "Settings")}
                            </Text>
                            <View style={S.budgetDetailGroup}>
                              <Pressable
                                onPress={() =>
                                  budgetItem.isCloud
                                    ? openRenamePrompt(
                                        budgetItem.id,
                                        budgetItem.name,
                                      )
                                    : openRenameLocalPrompt(
                                        budgetItem.id,
                                        budgetItem.name,
                                      )
                                }
                                accessibilityRole="button"
                                style={({ pressed }) => [
                                  S.budgetDetailRow,
                                  pressed && S.pressedSubtle,
                                ]}
                              >
                                <View style={S.menuRowIcon}>
                                  <Ionicons
                                    name="pencil-outline"
                                    size={20}
                                    color={C.green}
                                  />
                                </View>
                                <View style={S.flex}>
                                  <Text style={S.menuRowTitle}>
                                    {tr("Endre navn", "Rename")}
                                  </Text>
                                  <Text numberOfLines={1} style={S.menuRowSub}>
                                    {budgetItem.name}
                                  </Text>
                                </View>
                                <Ionicons
                                  name="chevron-forward"
                                  size={18}
                                  color={C.green}
                                />
                              </Pressable>

                              <View
                                style={[
                                  S.budgetDetailRow,
                                  S.budgetDetailRowDivider,
                                ]}
                              >
                                <View style={S.menuRowIcon}>
                                  <Ionicons
                                    name={
                                      isBusiness
                                        ? "briefcase-outline"
                                        : "layers-outline"
                                    }
                                    size={20}
                                    color={C.green}
                                  />
                                </View>
                                <View style={S.flex}>
                                  <Text style={S.menuRowTitle}>
                                    {tr("Budsjettype", "Budget type")}
                                  </Text>
                                </View>
                                <View style={S.budgetTypeSwitch}>
                                  {(
                                    [
                                      {
                                        type: "personal" as const,
                                        label: tr("Privat", "Personal"),
                                      },
                                      {
                                        type: "business" as const,
                                        label: tr("Bedrift", "Business"),
                                      },
                                    ] as const
                                  ).map((opt) => {
                                    const active = budgetType === opt.type;
                                    return (
                                      <Pressable
                                        key={opt.type}
                                        onPress={() => {
                                          if (!active) {
                                            void handleChangeBudgetType(
                                              budgetItem.id,
                                              opt.type,
                                            );
                                          }
                                        }}
                                        disabled={householdBusy}
                                        accessibilityRole="button"
                                        accessibilityState={{
                                          selected: active,
                                        }}
                                        style={({ pressed }) => [
                                          S.budgetTypeOption,
                                          active && S.budgetTypeOptionOn,
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Text
                                          style={[
                                            S.budgetTypeOptionText,
                                            active && S.budgetTypeOptionTextOn,
                                          ]}
                                        >
                                          {opt.label}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              </View>
                            </View>
                          </>
                        ) : null}

                        {budgetItem.role === "owner" ||
                        (budgetItem.role === "local" && onDeleteLocalBudget) ? (
                          <Pressable
                            onPress={() =>
                              budgetItem.isCloud
                                ? confirmDeleteGroup(
                                    budgetItem.id,
                                    budgetItem.name,
                                  )
                                : confirmDeleteLocalBudget(
                                    budgetItem.id,
                                    budgetItem.name,
                                  )
                            }
                            disabled={householdBusy}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              S.menuRow,
                              { marginTop: 4 },
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <View style={S.budgetDangerIcon}>
                              <Ionicons
                                name="trash-outline"
                                size={20}
                                color={C.red}
                              />
                            </View>
                            <View style={S.flex}>
                              <Text style={S.budgetDangerTitle}>
                                {tr("Slett budsjett", "Delete budget")}
                              </Text>
                              <Text style={S.menuRowSub}>
                                {budgetItem.isCloud
                                  ? tr(
                                      "Fjerner budsjettet og alle skydata permanent",
                                      "Permanently removes this budget and its cloud data",
                                    )
                                  : tr(
                                      "Fjerner budsjettet fra denne enheten",
                                      "Removes this budget from this device",
                                    )}
                              </Text>
                            </View>
                          </Pressable>
                        ) : null}

                        {budgetItem.isCloud && budgetItem.role === "member" ? (
                          <Pressable
                            onPress={() =>
                              confirmLeaveFamily(budgetItem.id, budgetItem.name)
                            }
                            disabled={householdBusy}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              S.menuRow,
                              { marginTop: 4 },
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <View style={S.budgetDangerIcon}>
                              <Ionicons
                                name="exit-outline"
                                size={20}
                                color={C.red}
                              />
                            </View>
                            <View style={S.flex}>
                              <Text style={S.budgetDangerTitle}>
                                {tr("Forlat budsjett", "Leave budget")}
                              </Text>
                              <Text style={S.menuRowSub}>
                                {tr(
                                  "Du mister tilgangen til dette delte budsjettet",
                                  "You will lose access to this shared budget",
                                )}
                              </Text>
                            </View>
                          </Pressable>
                        ) : null}

                        {syncMessage ? (
                          <Text style={[S.inlineNoticeText, { marginTop: 4 }]}>
                            {syncMessage}
                          </Text>
                        ) : null}
                        {householdError ? (
                          <Text style={[S.inlineErrorText, { marginTop: 6 }]}>
                            {householdError}
                          </Text>
                        ) : null}
                      </View>
                    );
                  })()
                )}
              </View>
            ) : null}

            {section === "privacy" ? (
              <>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {tr(
                      "Importer eksisterende budsjett",
                      "Import existing budget",
                    )}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Har du allerede et budsjett i Excel, CSV eller fra en KI-assistent? Last opp filen eller lim inn tabellen rett inn i aktivt budsjett.",
                      "Already have a budget in Excel, CSV, or from an AI assistant? Upload the file or paste the table straight into your active budget.",
                    )}
                  </Text>
                  <Pressable
                    onPress={() => {
                      handleClose();
                      if (Platform.OS === "ios") {
                        setTimeout(onOpenImport, 180);
                      } else {
                        onOpenImport();
                      }
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      "Importer eksisterende budsjett",
                      "Import existing budget",
                    )}
                    style={({ pressed }) => [
                      S.primary,
                      {
                        marginTop: 10,
                        flexDirection: "row",
                        gap: 8,
                      },
                      pressed && S.pressedSoft,
                    ]}
                  >
                    <Ionicons
                      name="download-outline"
                      size={18}
                      color={C.white}
                    />
                    <Text style={S.primaryText}>
                      {tr(
                        "Importer eksisterende budsjett",
                        "Import existing budget",
                      )}
                    </Text>
                  </Pressable>
                </View>

                <View style={S.aboutSection}>
                  <Text style={[S.aboutTitle, { marginBottom: 10 }]}>
                    {tr("Eksport og sikkerhetskopi", "Export & backup")}
                  </Text>
                  <Pressable
                    onPress={() => void exportMyData()}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      "Eksporter alle data (JSON)",
                      "Export all data (JSON)",
                    )}
                    style={({ pressed }) => [
                      S.aboutPrivacyNote,
                      { marginBottom: 10 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons name="share-outline" size={19} color={C.green} />
                    <View style={S.flex}>
                      <Text style={S.aboutPrivacyNoteText}>
                        {tr(
                          "Eksporter alle data (JSON)",
                          "Export all data (JSON)",
                        )}
                      </Text>
                      <Text style={S.cardSub}>
                        {tr(
                          "Komplett sikkerhetskopi av alle budsjetter",
                          "Full backup of all your budgets",
                        )}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={17}
                      color={C.green}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => void exportMyDataCsv()}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      "Eksporter som regneark (CSV)",
                      "Export as spreadsheet (CSV)",
                    )}
                    style={({ pressed }) => [
                      S.aboutPrivacyNote,
                      { marginBottom: 0 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={19}
                      color={C.green}
                    />
                    <View style={S.flex}>
                      <Text style={S.aboutPrivacyNoteText}>
                        {tr(
                          "Eksporter som regneark (CSV)",
                          "Export as spreadsheet (CSV)",
                        )}
                      </Text>
                      <Text style={S.cardSub}>
                        {tr(
                          `Aktivt budsjett («${activeBudgetName}») for Excel og Numbers`,
                          `Active budget (“${activeBudgetName}”) for Excel & Numbers`,
                        )}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={17}
                      color={C.green}
                    />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => {
                    handleClose();
                    onReset();
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.aboutReset,
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Ionicons name="trash-outline" size={18} color={C.red} />
                  <Text style={S.aboutResetText}>
                    {tr("Nullstill appdata", "Reset app data")}
                  </Text>
                </Pressable>
              </>
            ) : null}

            {section === "preferences" ? (
              <>
                <View style={S.aboutSection}>
                  <InfoSectionHeader
                    title={tr("Språk", "Language")}
                    infoText={tr(
                      "Velg språk i Overs. Eksisterende poster og kategorier beholdes når du bytter språk.",
                      "Choose the app language. Existing entries and categories remain unchanged.",
                    )}
                    infoAccessibilityLabel={tr(
                      "Informasjon om språkvalg",
                      "Information about language settings",
                    )}
                  />
                  <View style={S.settingsChipRow}>
                    {(
                      [
                        ["nb", "Norsk"],
                        ["en", "English"],
                      ] as const
                    ).map(([code, label]) => {
                      const active = locale === code;
                      return (
                        <Pressable
                          key={code}
                          onPress={() => onChangeLocale(code)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={({ pressed }) => [
                            S.settingsChip,
                            active && S.settingsChipOn,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <Text
                            style={[
                              S.settingsChipText,
                              active && S.settingsChipTextOn,
                            ]}
                          >
                            {label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={S.aboutSection}>
                  <InfoSectionHeader
                    title={tr("Valuta", "Currency")}
                    infoText={tr(
                      "Velg valuta for visning av beløp i budsjett, sparing og statistikk. Eksisterende tall konverteres ikke automatisk.",
                      "Choose the currency used to display amounts across budget, savings, and statistics. Existing numbers are not automatically converted.",
                    )}
                    infoAccessibilityLabel={tr(
                      "Informasjon om valutavalg",
                      "Information about currency settings",
                    )}
                  />
                  <View style={S.settingsChipRow}>
                    {CURRENCY_OPTIONS.map((opt) => {
                      const active = currency === opt.code;
                      return (
                        <Pressable
                          key={opt.code}
                          onPress={() => onChangeCurrency(opt.code)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={({ pressed }) => [
                            S.settingsChip,
                            active && S.settingsChipOn,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <Text
                            style={[
                              S.settingsChipText,
                              active && S.settingsChipTextOn,
                            ]}
                          >
                            {opt.code} ({opt.symbol})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            ) : null}

            {section === "about" ? (
              <>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {tr("Om Overs", "About Overs")}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Overs hjelper deg å samle og strukturere opplysninger om inntekter, utgifter, sparing, forsikringer og abonnement. Overs gir økonomisk oversikt, ikke økonomiske anbefalinger.",
                      "Overs helps you gather and organize your income, expenses, savings, insurance, and subscriptions. Overs provides financial clarity, not financial advice.",
                    )}
                  </Text>
                </View>

                <View style={S.aboutSection}>
                  <InfoSectionHeader
                    title={tr("Personvern og vilkår", "Privacy & terms")}
                    containerStyle={{ marginBottom: 12 }}
                    infoTitle={tr("Slik lagres dataene", "How data is stored")}
                    infoText={cloudStorageInfoText(locale, "privacy")}
                    infoAccessibilityLabel={tr(
                      "Informasjon om personvern og lagring",
                      "Information about privacy and storage",
                    )}
                  />

                  <Pressable
                    onPress={() =>
                      Linking.openURL(
                        locale === "en"
                          ? "https://oversfinance.no/en/privacy"
                          : "https://oversfinance.no/privacy",
                      )
                    }
                    accessibilityRole="link"
                    accessibilityLabel={tr(
                      "Les personvernerklæringen",
                      "Read the privacy policy",
                    )}
                    style={({ pressed }) => [
                      S.aboutPrivacyNote,
                      { marginBottom: 10 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={19}
                      color={C.green}
                    />
                    <View style={S.flex}>
                      <Text style={S.aboutPrivacyNoteText}>
                        {tr(
                          "Les personvernerklæringen",
                          "Read the privacy policy",
                        )}
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={17} color={C.green} />
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      Linking.openURL(
                        locale === "en"
                          ? "https://oversfinance.no/en/terms"
                          : "https://oversfinance.no/terms",
                      )
                    }
                    accessibilityRole="link"
                    accessibilityLabel={tr(
                      "Les brukervilkårene",
                      "Read the terms of use",
                    )}
                    style={({ pressed }) => [
                      S.aboutPrivacyNote,
                      { marginBottom: 0 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="document-text-outline"
                      size={19}
                      color={C.green}
                    />
                    <View style={S.flex}>
                      <Text style={S.aboutPrivacyNoteText}>
                        {tr("Les brukervilkårene", "Read the terms of use")}
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={17} color={C.green} />
                  </Pressable>
                </View>

                <Pressable
                  onPress={() => void openFeedbackEmail()}
                  accessibilityRole="button"
                  accessibilityLabel={tr(
                    "Send tilbakemelding eller forslag",
                    "Send feedback or suggestions",
                  )}
                  style={({ pressed }) => [
                    S.aboutPrivacyNote,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="mail-outline" size={19} color={C.green} />
                  <View style={S.flex}>
                    <Text style={S.aboutPrivacyNoteText}>
                      {tr(
                        "Send tilbakemelding eller forslag",
                        "Send feedback or suggestions",
                      )}
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={17} color={C.green} />
                </Pressable>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {tr("Appversjon", "App version")}
                  </Text>
                  <Text style={S.aboutText}>Overs {appVersion}</Text>
                </View>
              </>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      {promptState !== null ? (
        <KeyboardAvoidingView
          style={[S.moneyInfoOverlay, { paddingTop: insets.top + 12 }]}
          behavior="padding"
        >
          <Pressable
            style={S.moneyInfoBackdrop}
            onPress={() => {
              Keyboard.dismiss();
              setPromptState(null);
            }}
          />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            bounces={false}
            contentContainerStyle={S.centeredOverlayScroll}
          >
            <View style={S.moneyInfoCard}>
              <Text style={S.moneyInfoTitle}>
                {promptState.kind === "rename-group" ||
                promptState.kind === "rename-local"
                  ? tr("Endre navn på budsjett", "Rename budget")
                  : tr("Bli med i delt budsjett", "Join shared budget")}
              </Text>
              <Text style={S.moneyInfoText}>
                {promptState.kind === "rename-group" ||
                promptState.kind === "rename-local"
                  ? tr(
                      "Skriv inn nytt navn på budsjettet.",
                      "Enter a new name for the budget.",
                    )
                  : tr(
                      "Skriv inn den 8-sifrede invitasjonskoden.",
                      "Enter the 8-digit invite code.",
                    )}
              </Text>
              <TextInput
                value={promptValue}
                onChangeText={(value) =>
                  setPromptValue(
                    promptState.kind === "join-group"
                      ? value.replace(/\D/g, "").slice(0, 8)
                      : value,
                  )
                }
                placeholder={
                  promptState.kind === "rename-group" ||
                  promptState.kind === "rename-local"
                    ? tr("Navn på budsjett", "Budget name")
                    : tr("8 sifre", "8 digits")
                }
                keyboardType={
                  promptState.kind === "join-group" ? "number-pad" : "default"
                }
                returnKeyType="done"
                onSubmitEditing={() => void submitPrompt()}
                autoFocus
                style={[S.input, { marginTop: 4 }]}
              />
              <View style={{ flexDirection: "row", gap: 10 }}>
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setPromptState(null);
                  }}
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
                  onPress={() => void submitPrompt()}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    S.primary,
                    { flex: 1, marginTop: 0 },
                    pressed && S.pressedSoft,
                  ]}
                >
                  <Text style={S.primaryText}>
                    {promptState.kind === "rename-group" ||
                    promptState.kind === "rename-local"
                      ? tr("Lagre", "Save")
                      : tr("Fortsett", "Continue")}
                  </Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
      </View>
    </Modal>
  );
}
