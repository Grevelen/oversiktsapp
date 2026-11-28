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
  AppData,
  AppLocale,
  CloudSyncStatus,
  CurrencyCode,
  Icon,
  Person,
} from "../domain/types";
import { seed } from "../domain/migrations";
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
  acceptGroupInviteCode,
  createGroupInviteCode,
  createHousehold,
  deleteGroup,
  getGroupMembers,
  getMyHouseholds,
  loadHouseholdData,
  removeGroupMember,
  renameGroup,
  saveHouseholdData,
  type GroupMember,
  type HouseholdMembership,
} from "../services/householdService";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const GOOGLE_G_LOGO = require("../../assets/images/google-g.png");

export type MoreMenuSection =
  | "menu"
  | "account"
  | "people"
  | "groups"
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
  const [households, setHouseholds] = useState<HouseholdMembership[]>([]);
  const [householdError, setHouseholdError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [inviteCode, setInviteCode] = useState("");
  const [promptState, setPromptState] = useState<TextPromptState>(null);
  const [promptValue, setPromptValue] = useState("");

  // People editor state
  const [personName, setPersonName] = useState("");
  const [personColor, setPersonColor] = useState<string>(PERSON_COLORS[0]);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [personError, setPersonError] = useState("");

  const appVersion = Constants.expoConfig?.version || "Ukjent";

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

  const refreshHouseholds = useCallback(async () => {
    if (!sessionUserId) {
      setHouseholds([]);
      return;
    }
    setHouseholdBusy(true);
    setHouseholdError("");
    try {
      const result = await getMyHouseholds();
      setHouseholds(Array.isArray(result) ? result : []);
    } catch (error) {
      setHouseholdError(
        error instanceof Error ? error.message : "Kunne ikke hente gruppen.",
      );
    } finally {
      setHouseholdBusy(false);
    }
  }, [sessionUserId]);

  useEffect(() => {
    if (visible && sessionUserId) {
      void refreshHouseholds();
    }
    if (!sessionUserId) {
      setHouseholds([]);
      setHouseholdName("");
      setGroupMembers([]);
      setInviteCode("");
      setSyncMessage("");
    }
  }, [visible, sessionUserId, refreshHouseholds]);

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
          : "Utloggingen kunne ikke fullføres.",
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const confirmLogOut = () => {
    Alert.alert(
      "Logg ut?",
      "Du blir logget ut av Overs-kontoen på denne enheten. Lokale data beholdes på enheten.",
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Logg ut",
          onPress: () => void logOut(),
        },
      ],
    );
  };

  const confirmAccountDeletion = () => {
    Alert.alert(
      "Slett konto permanent?",
      "Private skydata, profil og gruppemedlemskap slettes permanent. Hvis du eier en gruppe med andre medlemmer, må medlemmene fjernes først. Lokale data på andre enheter slettes ikke automatisk.",
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Slett konto",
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
                  : "Kontoen kunne ikke slettes.",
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
      setAuthError("Skriv inn et navn.");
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
      setAuthNotice("Visningsnavn lagret.");
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Visningsnavnet kunne ikke lagres.",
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
          : "Kunne ikke aktivere skylagring.",
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const generateGroupCode = async (householdId: string) => {
    setHouseholdBusy(true);
    setHouseholdError("");
    try {
      setInviteCode(await createGroupInviteCode(householdId));
    } catch (error) {
      setHouseholdError(
        error instanceof Error ? error.message : "Kunne ikke lage gruppekode.",
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const refreshGroupMembers = async (householdId: string) => {
    try {
      setGroupMembers(await getGroupMembers(householdId));
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : "Kunne ikke hente gruppemedlemmer.",
      );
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
        await renameGroup(promptState.householdId, name);
        await refreshHouseholds();
      } catch (error) {
        setHouseholdError(
          error instanceof Error
            ? error.message
            : "Gruppenavnet kunne ikke endres.",
        );
      } finally {
        setHouseholdBusy(false);
      }
      return;
    }

    const code = promptValue.replace(/\D/g, "").slice(0, 8);
    if (code.length !== 8) {
      setHouseholdError("Gruppekoden må bestå av 8 sifre.");
      setPromptState(null);
      return;
    }
    setPromptState(null);
    Alert.alert(
      "Bli med i gruppe?",
      "Hvis koden er gyldig får du tilgang til gruppens delte økonomidata og kan redigere dem.",
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Bli med",
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await acceptGroupInviteCode(code);
              await refreshHouseholds();
              Alert.alert("Du er med", "Du har nå tilgang til gruppen.");
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : "Gruppekoden er ugyldig eller utløpt.",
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
      "Slett gruppe?",
      `Gruppen «${name}» og alle skylagrede gruppedata blir permanent slettet. Lokale appdata slettes ikke.`,
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Slett gruppe",
          style: "destructive",
          onPress: async () => {
            setHouseholdBusy(true);
            try {
              await deleteGroup(householdId);
              setGroupMembers([]);
              setInviteCode("");
              await refreshHouseholds();
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : "Gruppen kunne ikke slettes.",
              );
            } finally {
              setHouseholdBusy(false);
            }
          },
        },
      ],
    );
  };

  const syncGroupData = async (householdId: string) => {
    setHouseholdBusy(true);
    setHouseholdError("");
    setSyncMessage("");
    try {
      const current = await loadHouseholdData(householdId);
      await saveHouseholdData(householdId, localData, current.revision);
      setSyncMessage("Lokale data er lastet opp til gruppen.");
    } catch (error) {
      setHouseholdError(
        error instanceof Error
          ? error.message
          : "Dataene kunne ikke synkroniseres.",
      );
    } finally {
      setHouseholdBusy(false);
    }
  };

  const createNewHousehold = () => {
    const name = householdName.trim();
    if (!name) {
      setHouseholdError("Skriv inn et navn på gruppen.");
      return;
    }
    Alert.alert(
      "Opprett gruppe",
      "Vil du laste opp dataene som ligger lokalt i denne appen til den nye gruppen nå?",
      [
        {
          text: "Ikke nå",
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await createHousehold(name, seed);
              setHouseholdName("");
              await refreshHouseholds();
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : "Gruppen kunne ikke opprettes.",
              );
              setHouseholdBusy(false);
            }
          },
        },
        {
          text: "Last opp nå",
          onPress: async () => {
            setHouseholdBusy(true);
            setHouseholdError("");
            try {
              await createHousehold(name, localData);
              setHouseholdName("");
              await refreshHouseholds();
            } catch (error) {
              setHouseholdError(
                error instanceof Error
                  ? error.message
                  : "Gruppen kunne ikke opprettes.",
              );
              setHouseholdBusy(false);
            }
          },
        },
        { text: "Avbryt", style: "cancel" },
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
          : "Innloggingen kunne ikke fullføres.",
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
          : "Google-innloggingen kunne ikke fullføres.",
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
      setAuthNotice(
        `Engangskode sendt til ${emailInput.trim().toLowerCase()}.`,
      );
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Kunne ikke sende engangskode.",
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
          : "Koden er ugyldig eller utløpt.",
      );
    } finally {
      setAuthBusy(false);
      setAuthMethodBusy(null);
    }
  };

  const exportMyData = async () => {
    try {
      await Share.share({
        title: "Mine data fra Overs",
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
          : "Dataene kunne ikke eksporteres.",
      );
    }
  };

  const savePerson = () => {
    const trimmed = personName.trim();
    if (!trimmed) {
      setPersonError("Skriv inn et navn.");
      return;
    }
    const duplicate = localData.people.find(
      (p) =>
        p.id !== editingPersonId &&
        p.name.toLocaleLowerCase("nb-NO") === trimmed.toLocaleLowerCase("nb-NO"),
    );
    if (duplicate) {
      setPersonError("Det finnes allerede en person med dette navnet.");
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
        ? `${countText(count, "post er", "poster er")} knyttet til ${person.name}. Poster som bare tilhører ${person.name} blir satt til Felles, og delte poster fordeles automatisk på gjenværende personer.`
        : `${person.name} fjernes fra husholdningen.`;
    Alert.alert(`Fjern ${person.name}?`, detail, [
      { text: "Avbryt", style: "cancel" },
      {
        text: "Fjern",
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

  const firstGroupName = (() => {
    if (!households.length) return "";
    const first = households[0];
    const h = Array.isArray(first.households)
      ? first.households[0]
      : first.households;
    return h?.name || "";
  })();

  const sectionTitle: Record<MoreMenuSection, string> = {
    menu: "Overs",
    account: tr("Konto og sky", "Account & cloud"),
    people: tr("Personer", "People"),
    groups: tr("Grupper og deling", "Groups & sharing"),
    preferences: tr("Språk og valuta", "Language & currency"),
    privacy: tr("Data og personvern", "Data & privacy"),
    about: tr("Om Overs", "About Overs"),
  };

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
        ? `${userDisplayName} • ${personalCloudEnabled ? tr("Min sky aktiv", "My Cloud active") : tr("Kobler til", "Connecting")}`
        : tr(
            "Logg inn med Apple, Google eller e-post",
            "Sign in with Apple, Google, or email",
          ),
    },
    {
      id: "people",
      icon: "people-outline",
      title: tr("Personer", "People"),
      subtitle: localData.people.length
        ? countText(
            localData.people.length,
            tr("person for budsjettfordeling", "person for budget splits"),
            tr("personer for budsjettfordeling", "people for budget splits"),
          )
        : tr(
            "Fordel poster mellom personer i budsjettet",
            "Split budget items across people",
          ),
    },
    {
      id: "groups",
      icon: "share-social-outline",
      title: tr("Grupper og deling", "Groups & sharing"),
      subtitle:
        firstGroupName ||
        tr(
          "Del sikkerhetskopi med partner eller familie",
          "Share backup with partner or family",
        ),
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
                  accessibilityLabel="Tilbake til meny"
                  style={[S.menuBackRow, { flexShrink: 1 }]}
                >
                  <Ionicons name="chevron-back" size={20} color={C.green} />
                  <Text numberOfLines={1} style={[S.modalTitle, { flexShrink: 1 }]}>
                    {sectionTitle[section]}
                  </Text>
                </Pressable>
              )}
              <View style={S.modalHeadActions}>
                {keyboardVisible ? (
                  <Pressable
                    onPress={() => Keyboard.dismiss()}
                    accessibilityRole="button"
                    accessibilityLabel="Skjul tastatur"
                    style={S.keyboardDoneChip}
                  >
                    <Text style={S.keyboardDoneText}>Ferdig</Text>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={handleClose}
                  accessibilityRole="button"
                  accessibilityLabel="Lukk"
                  style={S.closeCircle}
                >
                  <Ionicons name="close" size={22} color={C.ink} />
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
                    style={S.menuRow}
                  >
                    <View style={S.menuRowIcon}>
                      <Ionicons
                        name="bar-chart-outline"
                        size={21}
                        color={C.green}
                      />
                    </View>
                    <View style={S.flex}>
                      <Text style={S.menuRowTitle}>Statistikk</Text>
                      <Text style={S.menuRowSub}>
                        Fordeling per kategori, person og duplikater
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
                      style={S.menuRow}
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
                <Text style={S.aboutTitle}>Konto</Text>
                {!authReady ? (
                  <Text style={S.aboutText}>Kontrollerer innlogging …</Text>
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
                              ? session.user.email || "Innlogget konto"
                              : "Ingen visningsnavn satt ennå"}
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
                          <Text style={S.profileEditorLabel}>Visningsnavn</Text>
                          <Text style={S.profileEditorHint}>
                            Vises i menyen og for andre medlemmer i delte grupper.
                          </Text>
                          <TextInput
                            value={profileNameInput}
                            onChangeText={(v) => {
                              setProfileNameInput(v);
                              if (authError) setAuthError("");
                            }}
                            onFocus={onInputFocus}
                            placeholder="F.eks. Ola Nordmann"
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
                              style={[S.skipConfirmSecondary, { flex: 1 }]}
                            >
                              <Text style={S.skipConfirmSecondaryText}>
                                Avbryt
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
                              style={[
                                S.primary,
                                { flex: 1, marginTop: 0 },
                                (authBusy ||
                                  !profileNameInput.trim() ||
                                  profileNameInput.trim() ===
                                    editableDisplayName) && { opacity: 0.6 },
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "profile"
                                  ? "Lagrer …"
                                  : "Lagre"}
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
                          style={S.profileEditToggle}
                        >
                          <View style={S.profileEditToggleLeft}>
                            <Ionicons
                              name="pencil-outline"
                              size={15}
                              color={C.green}
                            />
                            <Text style={S.profileEditToggleText}>
                              {editableDisplayName
                                ? "Endre visningsnavn"
                                : "Legg til visningsnavn"}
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
                        <Text
                          style={{
                            color: C.green,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {authNotice}
                        </Text>
                      ) : null}
                      {authError ? (
                        <Text style={{ color: C.red, fontSize: 12 }}>
                          {authError}
                        </Text>
                      ) : null}
                    </View>

                    <View style={S.cloudCard}>
                      <View style={S.cloudCardCopy}>
                        <Text style={S.aboutTitle}>Min sky</Text>
                        <Text style={S.aboutText}>
                          Private data synkroniseres automatisk på enheter der
                          du er logget inn med samme Overs-konto.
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
                                  "Synkronisering fullført",
                                  `${result.itemCount} registreringer er oppdatert fra skyen.`,
                                  [{ text: "OK" }],
                                );
                              }
                            } catch (error) {
                              setHouseholdError(
                                error instanceof Error
                                  ? error.message
                                  : "Kunne ikke hente nyeste data.",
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
                          style={S.cloudActionButton}
                        >
                          <Ionicons
                            name="sync-outline"
                            size={17}
                            color={C.green}
                          />
                          <Text style={S.reviewedButtonText}>
                            Synkroniser nå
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
                          style={S.cloudActionButton}
                        >
                          <Ionicons
                            name="refresh-outline"
                            size={17}
                            color={C.green}
                          />
                          <Text style={S.reviewedButtonText}>Prøv igjen</Text>
                        </Pressable>
                      )}
                      <Text style={S.cloudStatusText}>
                        {cloudSyncStatus === "loading" ||
                        cloudSyncStatus === "uploading"
                          ? "Synkroniserer …"
                          : cloudSyncStatus === "synced"
                            ? "Oppdatert nå"
                            : cloudSyncStatus === "error"
                              ? "Kunne ikke synkronisere"
                              : "Ikke aktivert"}
                      </Text>
                    </View>

                    <View style={S.accountActionsStack}>
                      <Pressable
                        onPress={confirmLogOut}
                        disabled={authBusy}
                        accessibilityRole="button"
                        style={[
                          S.accountLogoutButton,
                          authBusy &&
                            authMethodBusy !== "logout" && { opacity: 0.6 },
                        ]}
                      >
                        <Ionicons
                          name="log-out-outline"
                          size={18}
                          color={C.ink}
                        />
                        <Text style={S.accountLogoutButtonText}>
                          {authMethodBusy === "logout"
                            ? "Logger ut …"
                            : "Logg ut"}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={confirmAccountDeletion}
                        disabled={authBusy}
                        accessibilityRole="button"
                        style={[
                          S.aboutReset,
                          { marginTop: 0 },
                          authBusy &&
                            authMethodBusy !== "delete" && { opacity: 0.6 },
                        ]}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={C.red}
                        />
                        <Text style={S.aboutResetText}>
                          {authMethodBusy === "delete"
                            ? "Sletter konto …"
                            : "Slett konto"}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={S.aboutText}>
                      Logg inn for sikker sikkerhetskopiering i Min sky og
                      deling i gruppe. Data deles ikke med andre før du
                      oppretter eller blir med i en gruppe.
                    </Text>
                    {Platform.OS === "ios" ? (
                      <Pressable
                        onPress={startAppleLogin}
                        disabled={authBusy}
                        accessibilityRole="button"
                        accessibilityLabel="Fortsett med Apple"
                        style={{
                          minHeight: 48,
                          borderRadius: 14,
                          backgroundColor: "#000000",
                          alignItems: "center",
                          justifyContent: "center",
                          flexDirection: "row",
                          gap: 9,
                          marginTop: 12,
                          paddingHorizontal: 18,
                          opacity: authBusy && authMethodBusy !== "apple" ? 0.6 : 1,
                        }}
                      >
                        <Ionicons name="logo-apple" size={21} color="#FFFFFF" />
                        <Text
                          style={{
                            color: "#FFFFFF",
                            fontSize: 15,
                            fontWeight: "800",
                          }}
                        >
                          {authMethodBusy === "apple"
                            ? "Åpner Apple …"
                            : "Fortsett med Apple"}
                        </Text>
                      </Pressable>
                    ) : null}

                    <Pressable
                      onPress={startGoogleLogin}
                      disabled={authBusy}
                      accessibilityRole="button"
                      accessibilityLabel="Fortsett med Google"
                      style={[
                        S.authGoogleButton,
                        Platform.OS !== "ios" && { marginTop: 12 },
                        authBusy &&
                          authMethodBusy !== "google" && { opacity: 0.6 },
                      ]}
                    >
                      <Image
                        source={GOOGLE_G_LOGO}
                        style={S.googleLogoIcon}
                        resizeMode="contain"
                      />
                      <Text style={S.authGoogleButtonText}>
                        {authMethodBusy === "google"
                          ? "Åpner Google …"
                          : "Fortsett med Google"}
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
                      accessibilityLabel="Fortsett med e-post"
                      style={[
                        S.authEmailToggle,
                        authBusy &&
                          authMethodBusy !== "email" && { opacity: 0.6 },
                      ]}
                    >
                      <Ionicons name="mail-outline" size={19} color={C.green} />
                      <Text style={S.authEmailToggleText}>
                        Fortsett med e-post
                      </Text>
                    </Pressable>

                    {emailAuthOpen ? (
                      <View style={S.authEmailCard}>
                        {!otpSent ? (
                          <>
                            <Text style={S.aboutText}>
                              Vi sender en 6-sifret engangskode på e-post. Ingen
                              passord å huske.
                            </Text>
                            <TextInput
                              value={emailInput}
                              onChangeText={(v) => {
                                setEmailInput(v);
                                if (authError) setAuthError("");
                              }}
                              onFocus={onInputFocus}
                              placeholder="navn@eksempel.no"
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
                              style={[S.primary, { marginTop: 4 }]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "email"
                                  ? "Sender kode …"
                                  : "Send engangskode"}
                              </Text>
                            </Pressable>
                          </>
                        ) : (
                          <>
                            <Text style={S.aboutText}>
                              Skriv inn den 6-sifrede koden vi sendte til{" "}
                              {emailInput.trim().toLowerCase()}.
                            </Text>
                            <TextInput
                              value={otpCode}
                              onChangeText={(v) => {
                                setOtpCode(v.replace(/\D/g, "").slice(0, 6));
                                if (authError) setAuthError("");
                              }}
                              onFocus={onInputFocus}
                              placeholder="6-sifret kode"
                              keyboardType="number-pad"
                              textContentType="oneTimeCode"
                              autoComplete="one-time-code"
                              maxLength={6}
                              returnKeyType="done"
                              onSubmitEditing={() => void handleVerifyEmailOtp()}
                              style={[
                                S.input,
                                {
                                  marginTop: 4,
                                  marginBottom: 4,
                                  letterSpacing: 6,
                                  textAlign: "center",
                                  fontWeight: "800",
                                },
                              ]}
                            />
                            <Pressable
                              onPress={() => void handleVerifyEmailOtp()}
                              disabled={authBusy || otpCode.length < 6}
                              accessibilityRole="button"
                              style={[
                                S.primary,
                                { marginTop: 4 },
                                otpCode.length < 6 && { opacity: 0.6 },
                              ]}
                            >
                              <Text style={S.primaryText}>
                                {authMethodBusy === "email"
                                  ? "Bekrefter …"
                                  : "Bekreft kode"}
                              </Text>
                            </Pressable>
                            <View
                              style={{
                                flexDirection: "row",
                                justifyContent: "space-between",
                                marginTop: 6,
                              }}
                            >
                              <Pressable
                                onPress={() => void handleSendEmailOtp()}
                                disabled={authBusy}
                              >
                                <Text style={S.link}>Send ny kode</Text>
                              </Pressable>
                              <Pressable
                                onPress={() => {
                                  setOtpSent(false);
                                  setOtpCode("");
                                  setAuthError("");
                                  setAuthNotice("");
                                }}
                                disabled={authBusy}
                              >
                                <Text style={S.link}>Endre e-post</Text>
                              </Pressable>
                            </View>
                          </>
                        )}
                      </View>
                    ) : null}
                  </>
                )}
                {!session && authNotice ? (
                  <Text
                    style={{
                      color: C.green,
                      fontSize: 12,
                      fontWeight: "700",
                      marginTop: 10,
                    }}
                  >
                    {authNotice}
                  </Text>
                ) : null}
                {!session && authError ? (
                  <Text style={{ color: C.red, fontSize: 12, marginTop: 10 }}>
                    {authError}
                  </Text>
                ) : null}
                {householdError ? (
                  <Text style={{ color: C.red, fontSize: 12, marginTop: 10 }}>
                    {householdError}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {section === "people" ? (
              <>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>
                    {editingPersonId ? "Rediger person" : "Legg til person"}
                  </Text>
                  <Text style={S.aboutText}>
                    Legg til personer i husholdningen (f.eks. deg selv, partner
                    eller barn) for å knytte og fordele poster per person.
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
                    placeholder="Navn (f.eks. Ola eller Kari)"
                    autoCapitalize="words"
                    style={[S.input, { marginTop: 10, marginBottom: 4 }]}
                  />
                  <View style={S.personColorRow}>
                    {PERSON_COLORS.map((color) => (
                      <Pressable
                        key={color}
                        onPress={() => setPersonColor(color)}
                        accessibilityRole="button"
                        accessibilityLabel={`Velg farge ${color}`}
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
                    <Text
                      style={{ color: C.red, fontSize: 12, marginBottom: 8 }}
                    >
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
                        style={[S.skipConfirmSecondary, { flex: 1 }]}
                      >
                        <Text style={S.skipConfirmSecondaryText}>Avbryt</Text>
                      </Pressable>
                    ) : null}
                    <Pressable
                      onPress={savePerson}
                      accessibilityRole="button"
                      style={[S.primary, { flex: 1, marginTop: 0 }]}
                    >
                      <Text style={S.primaryText}>
                        {editingPersonId ? "Lagre endring" : "Legg til person"}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>Personer i husholdningen</Text>
                  {localData.people.length === 0 ? (
                    <Text style={S.aboutText}>
                      Ingen personer er lagt til ennå. Alle poster regnes som
                      Felles frem til du knytter dem til én eller flere
                      personer.
                    </Text>
                  ) : (
                    localData.people.map((person) => {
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
                              {person.name.slice(0, 1).toLocaleUpperCase("nb-NO")}
                            </Text>
                          </View>
                          <View style={S.flex}>
                            <Text style={S.cardTitle}>{person.name}</Text>
                            <Text style={S.cardSub}>
                              {countText(itemCount, "tilknyttet post", "tilknyttede poster")}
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
                            accessibilityLabel={`Rediger ${person.name}`}
                            style={S.editMini}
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
                            accessibilityLabel={`Fjern ${person.name}`}
                            style={S.insDeleteAction}
                          >
                            <Ionicons
                              name="trash-outline"
                              size={17}
                              color={C.red}
                            />
                          </Pressable>
                        </View>
                      );
                    })
                  )}
                </View>
              </>
            ) : null}

            {section === "groups" ? (
              <View style={S.aboutSection}>
                <Text style={S.aboutTitle}>Grupper og deling</Text>
                {!session ? (
                  <>
                    <Text style={S.aboutText}>
                      Logg inn under «Konto og sky» for å opprette eller bli med
                      i en delt gruppe.
                    </Text>
                    <Pressable
                      onPress={() => setSection("account")}
                      style={[S.primary, { marginTop: 12 }]}
                    >
                      <Text style={S.primaryText}>Gå til Konto og sky</Text>
                    </Pressable>
                  </>
                ) : (
                  <>
                    {households.length ? (
                      <View style={{ marginTop: 8, gap: 6 }}>
                        {households.map((membership, index) => {
                          const household = Array.isArray(membership.households)
                            ? membership.households[0]
                            : membership.households;
                          if (!household) return null;
                          return (
                            <View
                              key={household.id || index}
                              style={{
                                borderWidth: 1,
                                borderColor: C.line,
                                borderRadius: 12,
                                padding: 12,
                              }}
                            >
                              <Text style={S.groupCardKicker}>GRUPPE</Text>
                              <Text style={S.cardTitle}>
                                {household.name || "Gruppe"}
                              </Text>
                              <Text style={S.cardSub}>
                                {membership.role === "owner" ? "Eier" : "Medlem"}
                              </Text>
                              {membership.role === "owner" ? (
                                <View style={{ marginTop: 10, gap: 8 }}>
                                  <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={S.groupActionRow}
                                  >
                                    <Pressable
                                      onPress={() =>
                                        openRenamePrompt(
                                          household.id,
                                          household.name,
                                        )
                                      }
                                      style={[
                                        S.groupActionButton,
                                        S.editButtonBorder,
                                      ]}
                                    >
                                      <Ionicons
                                        name="pencil-outline"
                                        size={15}
                                        color={C.green}
                                      />
                                      <Text style={S.groupActionText}>
                                        Rediger
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() =>
                                        generateGroupCode(household.id)
                                      }
                                      style={S.groupActionButton}
                                    >
                                      <Ionicons
                                        name="person-add-outline"
                                        size={15}
                                        color={C.green}
                                      />
                                      <Text style={S.groupActionText}>
                                        Inviter
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() =>
                                        refreshGroupMembers(household.id)
                                      }
                                      style={S.groupActionButton}
                                    >
                                      <Ionicons
                                        name="people-outline"
                                        size={15}
                                        color={C.green}
                                      />
                                      <Text style={S.groupActionText}>
                                        Medlemmer
                                      </Text>
                                    </Pressable>
                                    <Pressable
                                      onPress={() =>
                                        confirmDeleteGroup(
                                          household.id,
                                          household.name,
                                        )
                                      }
                                      style={[
                                        S.groupActionButton,
                                        S.groupActionDelete,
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
                                        Slett
                                      </Text>
                                    </Pressable>
                                  </ScrollView>
                                  {inviteCode ? (
                                    <View style={S.inviteCodeCard}>
                                      <Text style={S.inviteCodeLabel}>
                                        GRUPPEKODE
                                      </Text>
                                      <Text selectable style={S.inviteCodeValue}>
                                        {`${inviteCode.slice(0, 4)} ${inviteCode.slice(4)}`}
                                      </Text>
                                      <Text style={S.aboutText}>
                                        Engangskoden utløper etter 24 timer.
                                      </Text>
                                    </View>
                                  ) : null}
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
                                            "Medlem"}
                                        </Text>
                                        <Text style={S.cardSub}>
                                          {member.role === "owner"
                                            ? "Eier"
                                            : "Medlem"}
                                        </Text>
                                      </View>
                                      {member.role !== "owner" ? (
                                        <Pressable
                                          onPress={() =>
                                            Alert.alert(
                                              "Fjern medlem?",
                                              "Medlemmet mister tilgang til gruppens data.",
                                              [
                                                {
                                                  text: "Avbryt",
                                                  style: "cancel",
                                                },
                                                {
                                                  text: "Fjern",
                                                  style: "destructive",
                                                  onPress: async () => {
                                                    await removeGroupMember(
                                                      household.id,
                                                      member.user_id,
                                                    );
                                                    await refreshGroupMembers(
                                                      household.id,
                                                    );
                                                  },
                                                },
                                              ],
                                            )
                                          }
                                          accessibilityLabel="Fjern medlem"
                                          style={S.insDeleteAction}
                                        >
                                          <Ionicons
                                            name="trash-outline"
                                            size={18}
                                            color={C.red}
                                          />
                                        </Pressable>
                                      ) : null}
                                    </View>
                                  ))}
                                </View>
                              ) : null}
                              <Pressable
                                onPress={() =>
                                  Alert.alert(
                                    "Last opp til gruppe?",
                                    "Dette erstatter gruppens lagrede data med dataene som ligger i appen din nå.",
                                    [
                                      { text: "Avbryt", style: "cancel" },
                                      {
                                        text: "Last opp",
                                        onPress: () =>
                                          void syncGroupData(household.id),
                                      },
                                    ],
                                  )
                                }
                                disabled={householdBusy}
                                style={[S.groupSyncButton, { marginTop: 9 }]}
                              >
                                <Ionicons
                                  name="cloud-upload-outline"
                                  size={15}
                                  color={C.green}
                                />
                                <Text style={S.groupActionText}>
                                  Last opp til gruppe
                                </Text>
                              </Pressable>
                            </View>
                          );
                        })}
                      </View>
                    ) : (
                      <View style={{ marginTop: 8 }}>
                        <Text style={S.aboutText}>
                          Gruppen blir grunnlaget for sikker deling med personer
                          du inviterer.
                        </Text>
                        <TextInput
                          value={householdName}
                          onChangeText={setHouseholdName}
                          onFocus={onInputFocus}
                          returnKeyType="done"
                          onSubmitEditing={createNewHousehold}
                          placeholder="F.eks. Familien Olsen"
                          style={[S.input, { marginTop: 10 }]}
                          autoCapitalize="words"
                        />
                        <Pressable
                          onPress={createNewHousehold}
                          disabled={householdBusy}
                          accessibilityRole="button"
                          style={[S.primary, { marginTop: 4 }]}
                        >
                          <Text style={S.primaryText}>
                            {householdBusy ? "Oppretter …" : "Opprett gruppe"}
                          </Text>
                        </Pressable>
                      </View>
                    )}

                    <Pressable
                      onPress={openJoinPrompt}
                      style={S.joinGroupCompactButton}
                    >
                      <Ionicons
                        name="keypad-outline"
                        size={17}
                        color={C.green}
                      />
                      <Text style={S.reviewedButtonText}>
                        Bli med i en gruppe
                      </Text>
                      <Ionicons
                        name="chevron-forward"
                        size={16}
                        color={C.green}
                      />
                    </Pressable>
                    {syncMessage ? (
                      <Text
                        style={{ color: C.green, fontSize: 12, marginTop: 8 }}
                      >
                        {syncMessage}
                      </Text>
                    ) : null}
                    {householdError ? (
                      <Text
                        style={{ color: C.red, fontSize: 12, marginTop: 10 }}
                      >
                        {householdError}
                      </Text>
                    ) : null}
                  </>
                )}
              </View>
            ) : null}

            {section === "privacy" ? (
              <>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>Personvern og lagring</Text>
                  <Text style={S.aboutText}>
                    Data lagres lokalt på enheten som cache. Når du er innlogget
                    synkroniseres private data automatisk med Min sky på
                    enhetene dine. Data du laster opp til en gruppe er
                    tilgjengelige for gruppemedlemmene og kan redigeres av dem.
                  </Text>
                </View>

                <Pressable
                  onPress={exportMyData}
                  accessibilityRole="button"
                  accessibilityLabel="Eksporter mine data"
                  style={S.aboutPrivacyNote}
                >
                  <Ionicons name="share-outline" size={19} color={C.green} />
                  <View style={S.flex}>
                    <Text style={S.aboutPrivacyNoteText}>
                      Eksporter mine data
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
                  accessibilityLabel="Les personvernerklæringen"
                  style={S.aboutPrivacyNote}
                >
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={19}
                    color={C.green}
                  />
                  <View style={S.flex}>
                    <Text style={S.aboutPrivacyNoteText}>
                      Les personvernerklæringen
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
                  style={S.aboutReset}
                >
                  <Ionicons name="trash-outline" size={18} color={C.red} />
                  <Text style={S.aboutResetText}>Nullstill appdata</Text>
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
                  <Text style={S.aboutTitle}>Om Overs</Text>
                  <Text style={S.aboutText}>
                    Overs hjelper deg å samle og strukturere opplysninger om
                    inntekter, utgifter, sparing, forsikringer og abonnement.
                    Overs gir økonomisk oversikt, ikke økonomiske anbefalinger.
                  </Text>
                </View>
                <View style={S.aboutSection}>
                  <Text style={S.aboutTitle}>Appversjon</Text>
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
                  ? "Endre gruppenavn"
                  : "Bli med i en gruppe"}
              </Text>
              <Text style={S.moneyInfoText}>
                {promptState.kind === "rename-group"
                  ? "Skriv inn nytt navn på gruppen."
                  : "Skriv inn den 8-sifrede gruppekoden."}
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
                  promptState.kind === "rename-group" ? "Gruppenavn" : "8 sifre"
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
                  style={[S.skipConfirmSecondary, { flex: 1 }]}
                >
                  <Text style={S.skipConfirmSecondaryText}>Avbryt</Text>
                </Pressable>
                <Pressable
                  onPress={() => void submitPrompt()}
                  style={[S.primary, { flex: 1, marginTop: 0 }]}
                >
                  <Text style={S.primaryText}>
                    {promptState.kind === "rename-group" ? "Lagre" : "Fortsett"}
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
