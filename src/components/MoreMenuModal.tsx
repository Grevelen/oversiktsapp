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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as AppleAuthentication from "expo-apple-authentication";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import type { Session } from "@supabase/supabase-js";
import type {
  ActiveWorkspace,
  AppData,
  AppLocale,
  CloudSyncStatus,
  CurrencyCode,
  Icon,
  Person,
  PersonKind,
} from "../domain/types";
import type { FamilyWorkspaceSummary } from "../hooks/useCloudSync";
import {
  CURRENCY_OPTIONS,
  countText,
  getCurrencyMeta,
  uid,
} from "../domain/formatters";
import {
  PERSON_COLORS,
  countItemsForPerson,
  isDepartment,
  nextPersonColor,
} from "../domain/peopleEngine";
import { useI18n } from "../i18n";
import { cloudStorageInfoText } from "../i18n/cloudCopy";
import { SheetHandle } from "./Common";
import { InfoSectionHeader } from "./InfoTip";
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
  getGroupMembers,
  removeGroupMember,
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
      kind: "join-group";
      initialValue: string;
    }
  | null;

export function MoreMenuModal({
  visible,
  close,
  initialSection = "menu",
  selfName,
  joinCodeIntent = null,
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
  switchingWorkspace,
  onRefreshHouseholds,
  onSwitchWorkspace,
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
  selfName?: string;
  joinCodeIntent?: "join-now" | "after-login" | null;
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
  switchingWorkspace: boolean;
  onRefreshHouseholds: () => Promise<FamilyWorkspaceSummary[]>;
  onSwitchWorkspace: (next: ActiveWorkspace) => Promise<void>;
  onCreateFamily: (
    name: string,
    seedMode: "current" | "empty",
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
  const insets = useSafeAreaInsets();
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
  const [emailAuthOpen, setEmailAuthOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [editingProfileName, setEditingProfileName] = useState(false);
  const [profileNameInput, setProfileNameInput] = useState("");
  const [householdBusy, setHouseholdBusy] = useState(false);
  const [householdName, setHouseholdName] = useState("");
  const [showCreateBudgetForm, setShowCreateBudgetForm] = useState(false);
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
  const [promptState, setPromptState] = useState<TextPromptState>(null);
  const [promptValue, setPromptValue] = useState("");
  const closeAfterJoinRef = useRef(false);

  // People & departments editor state
  const [personName, setPersonName] = useState("");
  const [personKind, setPersonKind] = useState<PersonKind>("person");
  const [personColor, setPersonColor] = useState<string>(PERSON_COLORS[0]);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personError, setPersonError] = useState("");
  const peopleSectionYRef = useRef(0);

  const appVersion = Constants.expoConfig?.version || tr("Ukjent", "Unknown");

  const userDisplayName = getUserDisplayName(session);
  const editableDisplayName = getEditableDisplayName(session);
  const effectiveSelfName = selfName?.trim() || tr("Meg", "Me");
  const activeBudgetName =
    activeWorkspace.kind === "household"
      ? activeWorkspace.name
      : tr("Mitt budsjett", "My budget");
  const userInitial = getUserInitial(session);
  const providerLabel = getAuthProviderLabel(session);
  const providerIcon = getAuthProviderIcon(session);
  const isGoogleProvider = session?.user.app_metadata?.provider === "google";

  const navigateSection = (next: MoreMenuSection) => {
    Keyboard.dismiss();
    setEditingProfileName(false);
    setAuthError("");
    setAuthNotice("");
    setHouseholdError("");
    setSyncMessage("");
    setPersonError("");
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
  const sessionUserId = session?.user.id ?? null;

  useEffect(() => {
    if (visible) {
      setSection(initialSection);
    } else {
      Keyboard.dismiss();
      setSection("menu");
      setPromptState(null);
      closeAfterJoinRef.current = false;
      setShowCreateBudgetForm(false);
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
  }, [visible, initialSection]);

  useEffect(() => {
    if (
      visible &&
      sessionUserId &&
      (joinCodeIntent === "join-now" || joinCodeIntent === "after-login")
    ) {
      closeAfterJoinRef.current = true;
      setSection("family");
      setPromptValue("");
      setPromptState({ kind: "join-group", initialValue: "" });
      onClearJoinCodeIntentRef.current?.();
    }
  }, [visible, sessionUserId, joinCodeIntent]);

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
    }
  }, [session?.user.id]);

  useEffect(() => {
    if (!editingPersonId) {
      setPersonColor(nextPersonColor(localData.people));
    }
  }, [localData.people.length, editingPersonId]);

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

  const confirmAccountDeletion = () => {
    Alert.alert(
      tr("Slett konto permanent?", "Delete account permanently?"),
      tr(
        "Private skydata, profil og tilgang til delte budsjetter slettes permanent. Hvis du eier et delt budsjett med andre medlemmer, må medlemmene fjernes først. Lokale data på andre enheter slettes ikke automatisk.",
        "Private cloud data, profile, and access to shared budgets are permanently deleted. If you own a shared budget with other members, remove them first. Local data on other devices is not automatically deleted.",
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
    setHouseholdBusy(true);
    setHouseholdError("");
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

  const refreshGroupMembers = async (householdId: string) => {
    setHouseholdError("");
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

  const handleSwitchWorkspace = async (next: ActiveWorkspace) => {
    if (switchingWorkspace || householdBusy) return;
    setHouseholdBusy(true);
    setHouseholdError("");
    setSyncMessage("");
    try {
      await onSwitchWorkspace(next);
      setSyncMessage(
        next.kind === "personal"
          ? tr("Byttet til ditt private budsjett.", "Switched to your personal budget.")
          : tr(
              `Åpnet «${next.name}». Endringer synkroniseres automatisk.`,
              `Opened “${next.name}”. Changes sync automatically.`,
            ),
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

  const openRenamePrompt = (householdId: string, currentName: string) => {
    setPromptValue(currentName);
    setPromptState({
      kind: "rename-group",
      householdId,
      initialValue: currentName,
    });
  };

  const openJoinPrompt = () => {
    setPromptValue("");
    setPromptState({ kind: "join-group", initialValue: "" });
  };

  const submitPrompt = async () => {
    if (!promptState) return;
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
        "Hvis koden er gyldig får du tilgang til det delte budsjettet. Ditt eget budsjett forblir separat.",
        "If the code is valid, you will get access to the shared budget. Your own budget stays separate.",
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
    Alert.alert(
      tr("Forlat budsjett?", "Leave budget?"),
      tr(
        `Du mister tilgangen til «${name}» og byttes tilbake til Mitt budsjett.`,
        `You will lose access to “${name}” and return to My budget.`,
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
    Alert.alert(
      tr("Slett budsjett?", "Delete budget?"),
      tr(
        `«${name}» og alle skydata for dette budsjettet blir permanent slettet. Mitt budsjett påvirkes ikke.`,
        `“${name}” and all cloud data for this budget will be permanently deleted. My budget is not affected.`,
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
              await onCreateFamily(name, "empty");
              setHouseholdName("");
              setShowCreateBudgetForm(false);
              setSyncMessage(
                tr(
                  `«${name}» er opprettet og aktivt. Du kan også invitere andre med kode.`,
                  `“${name}” is created and active. You can also invite others with a code.`,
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
              await onCreateFamily(name, "current");
              setHouseholdName("");
              setShowCreateBudgetForm(false);
              setSyncMessage(
                tr(
                  `«${name}» er opprettet med budsjettet ditt. Du kan også invitere andre med kode.`,
                  `“${name}” is created with your budget. You can also invite others with a code.`,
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
      await Share.share({
        title: tr("Mine data fra Overs", "My Overs data"),
        message: JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            account: session
              ? {
                  name: userDisplayName,
                  email: session.user.email || null,
                }
              : null,
            data: localData,
          },
          null,
          2,
        ),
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

  const savePerson = () => {
    const trimmed = personName.trim();
    if (!trimmed) {
      setPersonError(tr("Skriv inn et navn.", "Enter a name."));
      return;
    }
    const duplicate = localData.people.find(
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
    if (editingPersonId) {
      const existing = localData.people.find((p) => p.id === editingPersonId);
      if (existing) {
        onUpdatePerson({
          ...existing,
          name: trimmed,
          color: personColor,
          kind: personKind,
        });
      }
      setEditingPersonId(null);
    } else {
      onAddPerson({
        id: uid("p"),
        name: trimmed,
        color: personColor,
        kind: personKind,
      });
    }
    setPersonName("");
    setPersonKind("person");
  };

  const confirmDeletePerson = (person: Person) => {
    const count = countItemsForPerson(localData, person.id);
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
        onPress: () => {
          if (editingPersonId === person.id) {
            setEditingPersonId(null);
            setPersonName("");
            setPersonKind("person");
          }
          onDeletePerson(person.id);
        },
      },
    ]);
  };

  const firstGroupName = households[0]?.name || "";

  const sectionTitle: Record<MoreMenuSection, string> = {
    menu: "Overs",
    account: tr("Konto og sky", "Account & cloud"),
    family: tr("Budsjetter", "Budgets"),
    preferences: tr("Språk og valuta", "Language & currency"),
    privacy: tr("Data og personvern", "Data & privacy"),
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

    if (activeWorkspace.kind === "household") {
      return peopleCountText
        ? `${activeWorkspace.name} • ${peopleCountText}`
        : activeWorkspace.name;
    }
    if (peopleCountText && firstGroupName) {
      return `${peopleCountText} • ${firstGroupName}`;
    }
    if (peopleCountText) {
      return `${tr("Mitt budsjett", "My budget")} • ${peopleCountText}`;
    }
    if (firstGroupName) return firstGroupName;
    return tr(
      "Flere budsjettark, personer, avdelinger og deling",
      "Multiple budgets, people, departments & sharing",
    );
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
                ? tr("Min sky aktiv", "My Cloud active")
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
      icon: "shield-checkmark-outline",
      title: tr("Data og personvern", "Data & privacy"),
      subtitle: tr(
        "Import, eksport, personvern og nullstilling",
        "Import, export, privacy, and reset",
      ),
    },
    {
      id: "about",
      icon: "information-circle-outline",
      title: tr("Om Overs", "About Overs"),
      subtitle: `${tr("Versjon", "Version")} ${appVersion}`,
    },
  ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={() => {
        if (promptState) {
          Keyboard.dismiss();
          setPromptState(null);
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
          style={[S.aboutRoot, { paddingTop: insets.top + 12 }]}
          behavior="padding"
        >
          <Pressable style={S.backdrop} onPress={handleClose} />
          <View
            style={[
              S.aboutSheet,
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
                <Pressable
                  onPress={() => navigateSection("menu")}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Tilbake til meny", "Back to menu")}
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
                    {sectionTitle[section]}
                  </Text>
                </Pressable>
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
                  <Pressable
                    onPress={() => {
                      handleClose();
                      if (Platform.OS === "ios") {
                        setTimeout(onOpenStatistics, 180);
                      } else {
                        onOpenStatistics();
                      }
                    }}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      S.menuRow,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.menuRowIcon}>
                      <Ionicons
                        name="bar-chart-outline"
                        size={21}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={S.menuRowTitle}>
                        {tr("Statistikk", "Statistics")}
                      </Text>
                      <Text style={S.menuRowSub}>
                        {tr(
                          "Fordeling per kategori, person og avdeling",
                          "Breakdown by category, person & department",
                        )}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={C.green}
                    />
                  </Pressable>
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
                    style={({ pressed }) => [
                      S.menuRow,
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <View style={S.menuRowIcon}>
                      <Ionicons
                        name="cloud-upload-outline"
                        size={21}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={S.menuRowTitle}>
                        {tr("Importer budsjett", "Import budget")}
                      </Text>
                      <Text style={S.menuRowSub}>
                        {tr(
                          "Last opp Excel, CSV eller tabell fra KI",
                          "Upload Excel, CSV, or table from AI",
                        )}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={C.green}
                    />
                  </Pressable>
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
                            : tr("Min sky", "My Cloud")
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

                    <View style={S.accountActionsStack}>
                      <Pressable
                        onPress={confirmLogOut}
                        disabled={authBusy}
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
                        onPress={confirmAccountDeletion}
                        disabled={authBusy}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.aboutReset,
                          { marginTop: 0 },
                          authBusy &&
                            authMethodBusy !== "delete" && { opacity: 0.6 },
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
              <>
                <View style={S.aboutSection}>
                  <InfoSectionHeader
                    title={tr("Budsjetter og deling", "Budgets & sharing")}
                    infoText={
                      !session
                        ? tr(
                            "Logg inn under «Konto og sky» for å opprette flere budsjettark (f.eks. privat, familie eller bedrift) og dele budsjetter med andre.",
                            "Sign in under “Account & cloud” to create multiple budget sheets (e.g. personal, family, or business) and share budgets with others.",
                          )
                        : tr(
                            "Opprett egne budsjettark for f.eks. familie, hytte eller bedrift, eller bli med i et delt budsjett med invitasjonskode. Medlemmer ser og redigerer det delte budsjettet automatisk.",
                            "Create separate budget sheets for family, cabin, or business, or join a shared budget with an invite code. Members view and edit shared budgets automatically.",
                          )
                    }
                    infoAccessibilityLabel={tr(
                      "Informasjon om budsjetter og deling",
                      "Information about budgets and sharing",
                    )}
                  />

                  {!session ? (
                    <Pressable
                      onPress={() => navigateSection("account")}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        S.primary,
                        { marginTop: 10 },
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Text style={S.primaryText}>
                        {tr(
                          "Logg inn for flere budsjetter og deling",
                          "Sign in for multiple budgets & sharing",
                        )}
                      </Text>
                    </Pressable>
                  ) : (
                    <>
                      {households.length > 0 ? (
                        <View style={[S.settingsChipRow, { marginTop: 10 }]}>
                          <Pressable
                            onPress={() =>
                              void handleSwitchWorkspace({ kind: "personal" })
                            }
                            disabled={switchingWorkspace || householdBusy}
                            accessibilityRole="button"
                            accessibilityState={{
                              selected: activeWorkspace.kind === "personal",
                            }}
                            style={({ pressed }) => [
                              S.settingsChip,
                              activeWorkspace.kind === "personal" &&
                                S.settingsChipOn,
                              pressed && S.pressedSubtle,
                            ]}
                          >
                            <Text
                              style={[
                                S.settingsChipText,
                                activeWorkspace.kind === "personal" &&
                                  S.settingsChipTextOn,
                              ]}
                            >
                              {tr("Mitt budsjett", "My budget")}
                            </Text>
                          </Pressable>
                          {households.map((h) => {
                            const active =
                              activeWorkspace.kind === "household" &&
                              activeWorkspace.householdId === h.id;
                            return (
                              <Pressable
                                key={h.id}
                                onPress={() =>
                                  void handleSwitchWorkspace({
                                    kind: "household",
                                    householdId: h.id,
                                    name: h.name,
                                  })
                                }
                                disabled={switchingWorkspace || householdBusy}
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
                                  {h.name}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}

                      {households.length > 0 ? (
                        <View style={{ marginTop: 10, gap: 10 }}>
                          {households.map((household) => {
                            const isActive =
                              activeWorkspace.kind === "household" &&
                              activeWorkspace.householdId === household.id;
                            const showInvite =
                              inviteHouseholdId === household.id &&
                              Boolean(inviteCode);
                            const showMembers =
                              membersHouseholdId === household.id &&
                              groupMembers.length > 0;
                            return (
                              <View
                                key={household.id}
                                style={{
                                  borderWidth: 1,
                                  borderColor: isActive ? C.green : C.line,
                                  backgroundColor: isActive
                                    ? C.pale
                                    : C.surface,
                                  borderRadius: 14,
                                  padding: 12,
                                }}
                              >
                                <View
                                  style={{
                                    flexDirection: "row",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: 8,
                                  }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={S.groupCardKicker}>
                                      {isActive
                                        ? tr("AKTIVT BUDSJETT", "ACTIVE BUDGET")
                                        : tr("BUDSJETT", "BUDGET")}
                                    </Text>
                                    <Text style={S.cardTitle}>
                                      {household.name}
                                    </Text>
                                    <Text style={S.cardSub}>
                                      {household.role === "owner"
                                        ? tr("Eier", "Owner")
                                        : tr("Medlem", "Member")}
                                    </Text>
                                  </View>
                                  {!isActive ? (
                                    <Pressable
                                      onPress={() =>
                                        void handleSwitchWorkspace({
                                          kind: "household",
                                          householdId: household.id,
                                          name: household.name,
                                        })
                                      }
                                      disabled={
                                        switchingWorkspace || householdBusy
                                      }
                                      accessibilityRole="button"
                                      style={({ pressed }) => [
                                        S.groupActionButton,
                                        S.editButtonBorder,
                                        pressed && S.pressedSubtle,
                                      ]}
                                    >
                                      <Ionicons
                                        name="enter-outline"
                                        size={15}
                                        color={C.green}
                                      />
                                      <Text style={S.groupActionText}>
                                        {tr("Åpne", "Open")}
                                      </Text>
                                    </Pressable>
                                  ) : null}
                                </View>

                                <View style={{ marginTop: 10, gap: 8 }}>
                                  <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={S.groupActionRow}
                                  >
                                    {household.role === "owner" ? (
                                      <>
                                        <Pressable
                                          onPress={() =>
                                            void generateGroupCode(household.id)
                                          }
                                          disabled={householdBusy}
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            S.editButtonBorder,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="person-add-outline"
                                            size={15}
                                            color={C.green}
                                          />
                                          <Text style={S.groupActionText}>
                                            {tr("Inviter", "Invite")}
                                          </Text>
                                        </Pressable>
                                        <Pressable
                                          onPress={() =>
                                            void refreshGroupMembers(
                                              household.id,
                                            )
                                          }
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="people-outline"
                                            size={15}
                                            color={C.green}
                                          />
                                          <Text style={S.groupActionText}>
                                            {tr("Kontoer", "Accounts")}
                                          </Text>
                                        </Pressable>
                                        <Pressable
                                          onPress={() =>
                                            openRenamePrompt(
                                              household.id,
                                              household.name,
                                            )
                                          }
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="pencil-outline"
                                            size={15}
                                            color={C.green}
                                          />
                                          <Text style={S.groupActionText}>
                                            {tr("Endre navn", "Rename")}
                                          </Text>
                                        </Pressable>
                                        <Pressable
                                          onPress={() =>
                                            confirmDeleteGroup(
                                              household.id,
                                              household.name,
                                            )
                                          }
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            S.groupActionDelete,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="trash-outline"
                                            size={15}
                                            color={C.red}
                                          />
                                          <Text
                                            style={[
                                              S.groupActionText,
                                              S.groupActionDeleteText,
                                            ]}
                                          >
                                            {tr("Slett", "Delete")}
                                          </Text>
                                        </Pressable>
                                      </>
                                    ) : (
                                      <>
                                        <Pressable
                                          onPress={() =>
                                            void refreshGroupMembers(
                                              household.id,
                                            )
                                          }
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="people-outline"
                                            size={15}
                                            color={C.green}
                                          />
                                          <Text style={S.groupActionText}>
                                            {tr("Kontoer", "Accounts")}
                                          </Text>
                                        </Pressable>
                                        <Pressable
                                          onPress={() =>
                                            confirmLeaveFamily(
                                              household.id,
                                              household.name,
                                            )
                                          }
                                          accessibilityRole="button"
                                          style={({ pressed }) => [
                                            S.groupActionButton,
                                            S.groupActionDelete,
                                            pressed && S.pressedSubtle,
                                          ]}
                                        >
                                          <Ionicons
                                            name="exit-outline"
                                            size={15}
                                            color={C.red}
                                          />
                                          <Text
                                            style={[
                                              S.groupActionText,
                                              S.groupActionDeleteText,
                                            ]}
                                          >
                                            {tr("Forlat", "Leave")}
                                          </Text>
                                        </Pressable>
                                      </>
                                    )}
                                  </ScrollView>

                                  {showInvite ? (
                                    <View style={S.inviteCodeCard}>
                                      <Text style={S.inviteCodeLabel}>
                                        {tr(
                                          "INVITASJONSKODE",
                                          "INVITE CODE",
                                        )}
                                      </Text>
                                      <Text
                                        selectable
                                        style={S.inviteCodeValue}
                                      >
                                        {`${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}`}
                                      </Text>
                                      <Text style={S.aboutText}>
                                        {tr(
                                          "Engangskoden utløper etter 24 timer. Den som blir med får tilgang til dette budsjettet.",
                                          "One-time code expires after 24 hours. Anyone who joins gets access to this budget.",
                                        )}
                                      </Text>
                                      <Pressable
                                        onPress={() =>
                                          void Share.share({
                                            message: tr(
                                              `Bli med i budsjettet «${household.name}» i Overs.\nInvitasjonskode: ${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}\nLast ned Overs: https://apps.apple.com/no/app/id6829312788`,
                                              `Join the budget “${household.name}” in Overs.\nInvite code: ${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}\nDownload Overs: https://apps.apple.com/no/app/id6829312788`,
                                            ),
                                          })
                                        }
                                        accessibilityRole="button"
                                        style={({ pressed }) => [
                                          S.groupSyncButton,
                                          { marginTop: 6 },
                                          pressed && S.pressedSubtle,
                                        ]}
                                      >
                                        <Ionicons
                                          name="share-outline"
                                          size={15}
                                          color={C.green}
                                        />
                                        <Text style={S.groupActionText}>
                                          {tr("Del kode", "Share code")}
                                        </Text>
                                      </Pressable>
                                    </View>
                                  ) : null}

                                  {showMembers
                                    ? groupMembers.map((member) => (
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
                                          {household.role === "owner" &&
                                          member.role !== "owner" ? (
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
                                                            household.id,
                                                            member.user_id,
                                                          );
                                                          await refreshGroupMembers(
                                                            household.id,
                                                          );
                                                        } catch (error) {
                                                          setHouseholdError(
                                                            error instanceof Error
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
                                          ) : null}
                                        </View>
                                      ))
                                    : null}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      ) : null}

                      {households.length === 0 || showCreateBudgetForm ? (
                        <View style={{ marginTop: 10 }}>
                          <TextInput
                            value={householdName}
                            onChangeText={setHouseholdName}
                            onFocus={onInputFocus}
                            returnKeyType="done"
                            onSubmitEditing={createNewHousehold}
                            placeholder={tr(
                              "Navn (f.eks. Familien, Hytta eller Bedrift AS)",
                              "Name (e.g. Family, Cabin, or Business)",
                            )}
                            style={[S.input, { marginTop: 2 }]}
                            autoCapitalize="words"
                          />
                          <View style={{ flexDirection: "row", gap: 8 }}>
                            {households.length > 0 ? (
                              <Pressable
                                onPress={() => {
                                  setShowCreateBudgetForm(false);
                                  setHouseholdName("");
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
                                  : tr(
                                      "Opprett budsjett",
                                      "Create budget",
                                    )}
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
                            S.joinGroupCompactButton,
                            pressed && S.pressedSubtle,
                          ]}
                        >
                          <Ionicons
                            name="add-circle-outline"
                            size={17}
                            color={C.green}
                          />
                          <Text style={S.reviewedButtonText}>
                            {tr(
                              "Opprett nytt budsjett",
                              "Create new budget",
                            )}
                          </Text>
                          <Ionicons
                            name="chevron-forward"
                            size={16}
                            color={C.green}
                          />
                        </Pressable>
                      )}

                      <Pressable
                        onPress={openJoinPrompt}
                        disabled={householdBusy || switchingWorkspace}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.joinGroupCompactButton,
                          pressed && S.pressedSubtle,
                        ]}
                      >
                        <Ionicons
                          name="keypad-outline"
                          size={17}
                          color={C.green}
                        />
                        <Text style={S.reviewedButtonText}>
                          {tr(
                            "Bli med med invitasjonskode",
                            "Join with invite code",
                          )}
                        </Text>
                        <Ionicons
                          name="chevron-forward"
                          size={16}
                          color={C.green}
                        />
                      </Pressable>
                      {syncMessage ? (
                        <Text style={[S.inlineNoticeText, { marginTop: 8 }]}>
                          {syncMessage}
                        </Text>
                      ) : null}
                      {householdError ? (
                        <Text style={[S.inlineErrorText, { marginTop: 10 }]}>
                          {householdError}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>

                <View
                  style={S.aboutSection}
                  onLayout={(e) => {
                    peopleSectionYRef.current = e.nativeEvent.layout.y;
                  }}
                >
                  <InfoSectionHeader
                    title={
                      editingPersonId
                        ? tr(
                            "Rediger person / avdeling",
                            "Edit person / department",
                          )
                        : tr(
                            `Personer og avdelinger i ${activeBudgetName}`,
                            `People & departments in ${activeBudgetName}`,
                          )
                    }
                    infoText={tr(
                      "Legg til personer (f.eks. familie) eller avdelinger (f.eks. drift, salg) i dette budsjettet. Alle poster kan knyttes til én eller flere, og du kan filtrere og se fordeling i Statistikk.",
                      "Add people (e.g. family) or departments (e.g. ops, sales) to this budget. Any item can be assigned to one or more, and you can filter and view breakdowns in Statistics.",
                    )}
                    infoAccessibilityLabel={tr(
                      "Informasjon om personer og avdelinger",
                      "Information about people and departments",
                    )}
                  />
                  <View style={[S.chips, { marginTop: 10, marginBottom: 4 }]}>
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
                          label: tr("Avdeling", "Department"),
                        },
                      ] as const
                    ).map((opt) => {
                      const active = personKind === opt.kind;
                      return (
                        <Pressable
                          key={opt.kind}
                          onPress={() => setPersonKind(opt.kind)}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          style={({ pressed }) => [
                            S.chip,
                            {
                              flexDirection: "row",
                              alignItems: "center",
                              gap: 6,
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
                          <Text style={[S.chipText, active && S.chipTextOn]}>
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <TextInput
                    ref={personInputRef}
                    value={personName}
                    onChangeText={(v) => {
                      setPersonName(v);
                      if (personError) setPersonError("");
                    }}
                    onFocus={onInputFocus}
                    returnKeyType="done"
                    onSubmitEditing={savePerson}
                    placeholder={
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
                    style={[S.input, { marginTop: 6, marginBottom: 4 }]}
                  />
                  {localData.people.length === 0 &&
                  !editingPersonId &&
                  personKind === "person" ? (
                    <Text style={[S.cardSub, { marginBottom: 6 }]}>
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
                        onPress={() => setPersonColor(color)}
                        accessibilityRole="button"
                        accessibilityLabel={tr(
                          `Velg farge ${color}`,
                          `Choose color ${color}`,
                        )}
                        style={[
                          S.personColorSwatch,
                          { backgroundColor: color },
                          personColor === color && S.personColorSwatchOn,
                        ]}
                      >
                        {personColor === color ? (
                          <Ionicons name="checkmark" size={15} color={C.white} />
                        ) : null}
                      </Pressable>
                    ))}
                  </View>
                  {personError ? (
                    <Text style={[S.inlineErrorText, { marginBottom: 8 }]}>
                      {personError}
                    </Text>
                  ) : null}
                  <View style={{ flexDirection: "row", gap: 8 }}>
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
                        <Text style={S.secondaryButtonText}>
                          {tr("Avbryt", "Cancel")}
                        </Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={savePerson}
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        S.primary,
                        { flex: 1, marginTop: 0 },
                        pressed && S.pressedSoft,
                      ]}
                    >
                      <Text style={S.primaryText}>
                        {editingPersonId
                          ? tr("Lagre endring", "Save change")
                          : personKind === "department"
                            ? tr("Legg til avdeling", "Add department")
                            : tr("Legg til person", "Add person")}
                      </Text>
                    </Pressable>
                  </View>

                  {localData.people.length === 0 ? (
                    <Text style={[S.aboutText, { marginTop: 10 }]}>
                      {tr(
                        "Ingen personer eller avdelinger lagt til ennå.",
                        "No people or departments added yet.",
                      )}
                    </Text>
                  ) : (
                    <View style={{ marginTop: 12 }}>
                      {localData.people.map((person) => {
                        const itemCount = countItemsForPerson(
                          localData,
                          person.id,
                        );
                        const dept = isDepartment(person);
                        return (
                          <View key={person.id} style={S.personListCard}>
                            <View
                              style={[
                                S.personAvatarDot,
                                { backgroundColor: person.color },
                              ]}
                            >
                              {dept ? (
                                <Ionicons
                                  name="briefcase-outline"
                                  size={16}
                                  color={C.white}
                                />
                              ) : (
                                <Text style={S.personAvatarInitial}>
                                  {person.name
                                    .slice(0, 1)
                                    .toLocaleUpperCase("nb-NO")}
                                </Text>
                              )}
                            </View>
                            <View style={S.flex}>
                              <Text style={S.cardTitle}>{person.name}</Text>
                              <Text style={S.cardSub}>
                                {dept ? `${tr("Avdeling", "Department")} • ` : ""}
                                {countText(
                                  itemCount,
                                  tr("tilknyttet post", "assigned item"),
                                  tr("tilknyttede poster", "assigned items"),
                                )}
                              </Text>
                            </View>
                            <Pressable
                              onPress={() => {
                                setEditingPersonId(person.id);
                                setPersonName(person.name);
                                setPersonKind(dept ? "department" : "person");
                                setPersonColor(person.color);
                                setPersonError("");
                                scrollRef.current?.scrollTo({
                                  y: Math.max(0, peopleSectionYRef.current - 12),
                                  animated: true,
                                });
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
                              onPress={() => confirmDeletePerson(person)}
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
                </View>
              </>
            ) : null}

            {section === "privacy" ? (
              <>
                <View style={S.aboutSection}>
                  <InfoSectionHeader
                    title={tr("Personvern og lagring", "Privacy & storage")}
                    containerStyle={{ marginBottom: 12 }}
                    infoTitle={tr("Slik lagres dataene", "How data is stored")}
                    infoText={cloudStorageInfoText(locale, "privacy")}
                    infoAccessibilityLabel={tr(
                      "Informasjon om personvern og lagring",
                      "Information about privacy and storage",
                    )}
                  />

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
                      "Importer fra Excel eller CSV",
                      "Import from Excel or CSV",
                    )}
                    style={({ pressed }) => [
                      S.aboutPrivacyNote,
                      { marginBottom: 10 },
                      pressed && S.pressedSubtle,
                    ]}
                  >
                    <Ionicons
                      name="cloud-upload-outline"
                      size={19}
                      color={C.green}
                    />
                    <View style={S.flex}>
                      <Text style={S.aboutPrivacyNoteText}>
                        {tr(
                          "Importer fra Excel eller CSV",
                          "Import from Excel or CSV",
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
                    onPress={exportMyData}
                    accessibilityRole="button"
                    accessibilityLabel={tr(
                      "Eksporter mine data",
                      "Export my data",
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
                        {tr("Eksporter mine data", "Export my data")}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={17}
                      color={C.green}
                    />
                  </Pressable>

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
                <Pressable
                  onPress={() =>
                    void Linking.openURL(
                      `mailto:hei@oversfinance.no?subject=${encodeURIComponent(
                        tr(
                          `Tilbakemelding Overs ${appVersion}`,
                          `Feedback Overs ${appVersion}`,
                        ),
                      )}`,
                    )
                  }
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
                {promptState.kind === "rename-group"
                  ? tr("Endre navn på budsjett", "Rename budget")
                  : tr("Bli med i delt budsjett", "Join shared budget")}
              </Text>
              <Text style={S.moneyInfoText}>
                {promptState.kind === "rename-group"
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
                  promptState.kind === "rename-group"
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
                    {promptState.kind === "rename-group"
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
