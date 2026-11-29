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
  nextPersonColor,
} from "../domain/peopleEngine";
import { useI18n } from "../i18n";
import { SheetHandle } from "./Common";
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
  onOpenStatistics,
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
  onOpenStatistics: () => void;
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

  // People editor state
  const [personName, setPersonName] = useState("");
  const [personColor, setPersonColor] = useState<string>(PERSON_COLORS[0]);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personError, setPersonError] = useState("");

  const appVersion = Constants.expoConfig?.version || tr("Ukjent", "Unknown");

  const userDisplayName = getUserDisplayName(session);
  const editableDisplayName = getEditableDisplayName(session);
  const userInitial = getUserInitial(session);
  const providerLabel = getAuthProviderLabel(session);
  const providerIcon = getAuthProviderIcon(session);
  const isGoogleProvider = session?.user.app_metadata?.provider === "google";

  const navigateSection = (next: MoreMenuSection) => {
    Keyboard.dismiss();
    setEditingProfileName(false);
    setSection(next);
  };

  const handleClose = () => {
    Keyboard.dismiss();
    setPromptState(null);
    close();
  };

  useEffect(() => {
    if (visible) {
      setSection(initialSection);
    } else {
      Keyboard.dismiss();
      setSection("menu");
      setPromptState(null);
      setEditingPersonId(null);
      setPersonName("");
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

  const sessionUserId = session?.user.id ?? null;

  const refreshHouseholdsList = useCallback(async () => {
    if (!sessionUserId) return;
    setHouseholdError("");
    try {
      await onRefreshHouseholds();
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : tr("Kunne ikke hente familier.", "Could not load families."),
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
        "Private skydata, profil og familiemedlemskap slettes permanent. Hvis du eier en familie med andre medlemmer, må medlemmene fjernes først. Lokale data på andre enheter slettes ikke automatisk.",
        "Private cloud data, profile, and family memberships are permanently deleted. If you own a shared family with other members, remove them first. Local data on other devices is not automatically deleted.",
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
              await deleteCurrentAccount();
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
            : tr("Navnet kunne ikke endres.", "Could not rename family."),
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
      tr("Bli med i økonomisk familie?", "Join financial family?"),
      tr(
        "Hvis koden er gyldig får du tilgang til familiens budsjetter per person. Ditt eget private budsjett beholdes trygt separat.",
        "If the code is valid, you will get access to the family's budgets per person. Your personal budget stays safely separate.",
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
              setSyncMessage(
                tr(
                  `Du er nå med i «${joined.name}» og ser familiens budsjetter.`,
                  `You joined “${joined.name}” and are now viewing the family's budgets.`,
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
      tr("Forlat økonomisk familie?", "Leave financial family?"),
      tr(
        `Du mister tilgangen til «${name}» og byttes tilbake til ditt private budsjett.`,
        `You will lose access to “${name}” and return to your personal budget.`,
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
                  : tr("Kunne ikke forlate familien.", "Could not leave family."),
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
      tr("Slett økonomisk familie?", "Delete financial family?"),
      tr(
        `«${name}» og alle delte skydata for denne familien blir permanent slettet. Ditt private budsjett slettes ikke.`,
        `“${name}” and all shared cloud data for this family will be permanently deleted. Your personal budget is not affected.`,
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
                  : tr("Kunne ikke slette familien.", "Could not delete family."),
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
          "Skriv inn et navn på den økonomiske familien.",
          "Enter a name for the financial family.",
        ),
      );
      return;
    }
    Alert.alert(
      tr("Opprett økonomisk familie", "Create financial family"),
      tr(
        "Vil du ta med personene og postene du har nå inn i den delte familien, eller starte med tomt budsjett? Ditt private budsjett beholdes uansett separat.",
        "Would you like to include your current people and entries in the shared family, or start with an empty budget? Your personal budget stays separate either way.",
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
              setSyncMessage(
                tr(
                  `«${name}» er opprettet og aktiv. Inviter medlemmer med kode.`,
                  `“${name}” is created and active. Invite members with a code.`,
                ),
              );
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke opprette familien.",
                      "Could not create family.",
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
              setSyncMessage(
                tr(
                  `«${name}» er opprettet med budsjettet ditt. Inviter medlemmer for felles tilgang.`,
                  `“${name}” is created with your budget. Invite members for shared access.`,
                ),
              );
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : tr(
                      "Kunne ikke opprette familien.",
                      "Could not create family.",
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
      setAuthError(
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
          "Det finnes allerede en person med dette navnet.",
          "A person with this name already exists.",
        ),
      );
      return;
    }
    setPersonError("");
    if (editingPersonId) {
      const existing = localData.people.find((p) => p.id === editingPersonId);
      if (existing) {
        onUpdatePerson({ ...existing, name: trimmed, color: personColor });
      }
      setEditingPersonId(null);
    } else {
      onAddPerson({
        id: uid("p"),
        name: trimmed,
        color: personColor,
      });
    }
    setPersonName("");
  };

  const confirmDeletePerson = (person: Person) => {
    const count = countItemsForPerson(localData, person.id);
    const detail =
      count > 0
        ? tr(
            `${countText(count, "post er", "poster er")} knyttet til ${person.name}. Poster som bare tilhører ${person.name} blir satt til Felles, og delte poster fordeles automatisk på gjenværende personer.`,
            `${countText(count, "item is", "items are")} assigned to ${person.name}. Items belonging only to ${person.name} become Shared, and split items redistribute across the remaining people.`,
          )
        : tr(
            `${person.name} fjernes fra den økonomiske familien.`,
            `${person.name} will be removed from the financial family.`,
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
    family: tr("Økonomisk familie", "Financial family"),
    preferences: tr("Språk og valuta", "Language & currency"),
    privacy: tr("Data og personvern", "Data & privacy"),
    about: tr("Om Overs", "About Overs"),
  };

  const familySubtitle = (() => {
    const peopleCountText = localData.people.length
      ? countText(
          localData.people.length,
          tr("person", "person"),
          tr("personer", "people"),
        )
      : "";
    if (activeWorkspace.kind === "household") {
      return peopleCountText
        ? `${activeWorkspace.name} • ${peopleCountText}`
        : `${activeWorkspace.name} • ${tr("Delt budsjett aktivt", "Shared budget active")}`;
    }
    if (peopleCountText && firstGroupName) {
      return `${peopleCountText} • ${firstGroupName}`;
    }
    if (peopleCountText) {
      return countText(
        localData.people.length,
        tr("person i budsjettet", "person in budget"),
        tr("personer i budsjettet", "people in budget"),
      );
    }
    if (firstGroupName) return firstGroupName;
    return tr(
      "Personer, egne budsjetter og deling med familie",
      "People, individual budgets, and family sharing",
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
      icon: "people-outline",
      title: tr("Økonomisk familie", "Financial family"),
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
        "Eksport, personvernerklæring og nullstilling",
        "Export, privacy policy, and reset",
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
                      onOpenStatistics();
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
                          "Fordeling per kategori, person og duplikater",
                          "Breakdown by category, person, and duplicates",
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
                <Text style={S.aboutTitle}>{tr("Konto", "Account")}</Text>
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
                            {providerLabel === "E-post"
                              ? tr("E-post", "Email")
                              : providerLabel === "Konto"
                                ? tr("Konto", "Account")
                                : providerLabel}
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
                              "Vises i menyen og for andre medlemmer i delt økonomisk familie.",
                              "Shown in the menu and to other members in a shared financial family.",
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
                      <View style={S.cloudCardCopy}>
                        <Text style={S.aboutTitle}>
                          {activeWorkspace.kind === "household"
                            ? activeWorkspace.name
                            : tr("Min sky", "My Cloud")}
                        </Text>
                        <Text style={S.aboutText}>
                          {activeWorkspace.kind === "household"
                            ? tr(
                                "Du er aktiv i en delt økonomisk familie. Endringer synkroniseres automatisk med alle medlemmer i familien.",
                                "You are active in a shared financial family. Changes sync automatically with all family members.",
                              )
                            : tr(
                                "Private data synkroniseres automatisk på enheter der du er logget inn med samme Overs-konto.",
                                "Personal data syncs automatically across devices where you are signed in with the same Overs account.",
                              )}
                        </Text>
                      </View>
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
                    <Text style={S.aboutText}>
                      {tr(
                        "Logg inn for sikker sikkerhetskopiering i Min sky og deling med økonomisk familie. Data deles ikke med andre før du oppretter eller blir med i en familie.",
                        "Sign in for automatic cloud backup and sharing with your financial family. Nothing is shared until you create or join a family.",
                      )}
                    </Text>
                    {Platform.OS === "ios" ? (
                      <Pressable
                        onPress={startAppleLogin}
                        disabled={authBusy}
                        accessibilityRole="button"
                        accessibilityLabel={tr(
                          "Fortsett med Apple",
                          "Continue with Apple",
                        )}
                        style={({ pressed }) => [
                          S.authAppleButton,
                          authBusy &&
                            authMethodBusy !== "apple" && { opacity: 0.6 },
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Ionicons name="logo-apple" size={21} color={C.white} />
                        <Text style={S.authAppleButtonText}>
                          {authMethodBusy === "apple"
                            ? tr("Åpner Apple …", "Opening Apple …")
                            : tr("Fortsett med Apple", "Continue with Apple")}
                        </Text>
                      </Pressable>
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
                                "Vi sender en 6-sifret engangskode på e-post. Ingen passord å huske.",
                                "We'll email you a 6-digit one-time code. No password to remember.",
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
                {session && households.length > 0 ? (
                  <View style={S.aboutSection}>
                    <Text style={S.aboutTitle}>
                      {tr("Aktivt budsjett", "Active budget")}
                    </Text>
                    <Text style={S.aboutText}>
                      {tr(
                        "Bytt mellom ditt private budsjett og delt økonomisk familie. Alle i en delt familie ser og redigerer budsjettene per person i sanntid.",
                        "Switch between your personal budget and a shared financial family. Everyone in a shared family views and edits all per-person budgets in real time.",
                      )}
                    </Text>
                    <View style={S.settingsChipRow}>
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
                          {tr("Privat", "Personal")}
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
                  </View>
                ) : null}

                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {editingPersonId
                      ? tr("Rediger person", "Edit person")
                      : tr(
                          "Personer i økonomisk familie",
                          "People in financial family",
                        )}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Legg til samboer, barn eller andre du har en økonomisk forbindelse med. Alle poster markert som Felles vises i hvert enkelt budsjett.",
                      "Add a partner, children, or anyone you share finances with. All items marked as Shared appear in every individual budget.",
                    )}
                  </Text>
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
                    placeholder={tr(
                      "Navn (f.eks. Henrik, Sara eller Marie)",
                      "Name (e.g. Alex, Sara, or Emma)",
                    )}
                    autoCapitalize="words"
                    style={[S.input, { marginTop: 10, marginBottom: 4 }]}
                  />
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
                          : tr("Legg til person", "Add person")}
                      </Text>
                    </Pressable>
                  </View>

                  {localData.people.length === 0 ? (
                    <Text style={[S.aboutText, { marginTop: 12 }]}>
                      {tr(
                        "Ingen personer er lagt til ennå. Alle poster regnes som Felles frem til du knytter dem til én eller flere personer.",
                        "No people added yet. All items count as Shared until you assign them to one or more people.",
                      )}
                    </Text>
                  ) : (
                    <View style={{ marginTop: 12 }}>
                      {localData.people.map((person) => {
                        const itemCount = countItemsForPerson(
                          localData,
                          person.id,
                        );
                        return (
                          <View key={person.id} style={S.personListCard}>
                            <View
                              style={[
                                S.personAvatarDot,
                                { backgroundColor: person.color },
                              ]}
                            >
                              <Text style={S.personAvatarInitial}>
                                {person.name
                                  .slice(0, 1)
                                  .toLocaleUpperCase("nb-NO")}
                              </Text>
                            </View>
                            <View style={S.flex}>
                              <Text style={S.cardTitle}>{person.name}</Text>
                              <Text style={S.cardSub}>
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
                                setPersonColor(person.color);
                                setPersonError("");
                                scrollRef.current?.scrollTo({
                                  y: 0,
                                  animated: true,
                                });
                                setTimeout(() => {
                                  personInputRef.current?.focus();
                                }, 100);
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

                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {tr("Deling og synkronisering", "Sharing & live sync")}
                  </Text>
                  {!session ? (
                    <>
                      <Text style={S.aboutText}>
                        {tr(
                          "Logg inn under «Konto og sky» for å invitere partner eller familie. Da får alle tilgang til alle budsjettene per person på sine egne enheter.",
                          "Sign in under “Account & cloud” to invite your partner or family so everyone gets live access to all budgets per person.",
                        )}
                      </Text>
                      <Pressable
                        onPress={() => navigateSection("account")}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          S.primary,
                          { marginTop: 12 },
                          pressed && S.pressedSoft,
                        ]}
                      >
                        <Text style={S.primaryText}>
                          {tr("Gå til Konto og sky", "Go to Account & cloud")}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <>
                      {households.length > 0 ? (
                        <View style={{ marginTop: 8, gap: 10 }}>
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
                                        ? tr(
                                            "AKTIV ØKONOMISK FAMILIE",
                                            "ACTIVE FINANCIAL FAMILY",
                                          )
                                        : tr(
                                            "ØKONOMISK FAMILIE",
                                            "FINANCIAL FAMILY",
                                          )}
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
                                          "Engangskoden utløper etter 24 timer. Den som blir med får tilgang til alle budsjettene i familien.",
                                          "One-time code expires after 24 hours. Anyone who joins gets access to all budgets in the family.",
                                        )}
                                      </Text>
                                      <Pressable
                                        onPress={() =>
                                          void Share.share({
                                            message: tr(
                                              `Bli med i vår økonomiske familie «${household.name}» i Overs! Bruk koden: ${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}`,
                                              `Join our financial family “${household.name}” in Overs! Use code: ${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}`,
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
                                                    "Medlemmet mister tilgang til familiens budsjetter.",
                                                    "This member will lose access to the family's budgets.",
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
                      ) : (
                        <View style={{ marginTop: 8 }}>
                          <Text style={S.aboutText}>
                            {tr(
                              "Opprett en delt økonomisk familie for å gi samboer eller familiemedlemmer sanntidstilgang til alle budsjettene per person.",
                              "Create a shared financial family to give your partner or family real-time access to all budgets per person.",
                            )}
                          </Text>
                          <TextInput
                            value={householdName}
                            onChangeText={setHouseholdName}
                            onFocus={onInputFocus}
                            returnKeyType="done"
                            onSubmitEditing={createNewHousehold}
                            placeholder={tr(
                              "F.eks. Familien Kjærvik",
                              "e.g. The Smith Family",
                            )}
                            style={[S.input, { marginTop: 10 }]}
                            autoCapitalize="words"
                          />
                          <Pressable
                            onPress={createNewHousehold}
                            disabled={householdBusy || switchingWorkspace}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              S.primary,
                              { marginTop: 4 },
                              pressed && S.pressedSoft,
                            ]}
                          >
                            <Text style={S.primaryText}>
                              {householdBusy
                                ? tr("Oppretter …", "Creating …")
                                : tr(
                                    "Opprett delt familie",
                                    "Create shared family",
                                  )}
                            </Text>
                          </Pressable>
                        </View>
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
              </>
            ) : null}

            {section === "privacy" ? (
              <>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {tr("Personvern og lagring", "Privacy & storage")}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Data lagres lokalt på enheten som mellomlager. Når du er innlogget synkroniseres private data automatisk med Min sky på enhetene dine. Data i en delt økonomisk familie er tilgjengelige for medlemmene i familien og kan redigeres av dem.",
                      "Data is cached locally on your device. When signed in, your personal data syncs automatically to My Cloud across your devices. Data in a shared financial family is accessible to and editable by its members.",
                    )}
                  </Text>
                </View>

                <Pressable
                  onPress={exportMyData}
                  accessibilityRole="button"
                  accessibilityLabel={tr("Eksporter mine data", "Export my data")}
                  style={({ pressed }) => [
                    S.aboutPrivacyNote,
                    pressed && S.pressedSubtle,
                  ]}
                >
                  <Ionicons name="share-outline" size={19} color={C.green} />
                  <View style={S.flex}>
                    <Text style={S.aboutPrivacyNoteText}>
                      {tr("Eksporter mine data", "Export my data")}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={17} color={C.green} />
                </Pressable>

                <Pressable
                  onPress={() =>
                    Linking.openURL(
                      "https://grevelen.github.io/oversiktsapp/privacy-policy.html",
                    )
                  }
                  accessibilityRole="link"
                  accessibilityLabel={tr(
                    "Les personvernerklæringen",
                    "Read the privacy policy",
                  )}
                  style={({ pressed }) => [
                    S.aboutPrivacyNote,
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
                  <Text style={S.aboutTitle}>
                    {tr("Språk", "Language")}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Velg språk i Overs. Eksisterende poster og kategorier beholdes trygt når du bytter språk.",
                      "Choose your language in Overs. Your existing entries and categories stay intact when switching languages.",
                    )}
                  </Text>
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
                  <Text style={S.aboutTitle}>
                    {tr("Valuta", "Currency")}
                  </Text>
                  <Text style={S.aboutText}>
                    {tr(
                      "Velg valuta for visning av beløp i budsjett, sparing og statistikk.",
                      "Choose the currency used to display amounts across budget, savings, and statistics.",
                    )}
                  </Text>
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
                  ? tr("Endre navn på familie", "Rename family")
                  : tr("Bli med i økonomisk familie", "Join financial family")}
              </Text>
              <Text style={S.moneyInfoText}>
                {promptState.kind === "rename-group"
                  ? tr(
                      "Skriv inn nytt navn på den økonomiske familien.",
                      "Enter a new name for the financial family.",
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
                    ? tr("Familienavn", "Family name")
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
