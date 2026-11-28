import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Image,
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
} from "react-native";
import Constants from "expo-constants";
import { Ionicons } from "@expo/vector-icons";
import type { Session } from "@supabase/supabase-js";
import type { AppData, CloudSyncStatus } from "../domain/types";
import { seed } from "../domain/migrations";
import {
  deleteCurrentAccount,
  signInWithApple,
  signOut,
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

type TextPromptState =
  | {
      kind: "rename";
      householdId: string;
      initialValue: string;
    }
  | {
      kind: "join";
      initialValue: string;
    }
  | null;

export function AccountSheet({
  visible,
  close,
  onReset,
  onAccountDeleted,
  session,
  authReady,
  localData,
  personalCloudEnabled,
  cloudSyncStatus,
  onEnablePersonalCloud,
  onRefreshPersonalCloud,
}: {
  visible: boolean;
  close: () => void;
  onReset: () => void;
  onAccountDeleted: () => Promise<void>;
  session: Session | null;
  authReady: boolean;
  localData: AppData;
  personalCloudEnabled: boolean;
  cloudSyncStatus: CloudSyncStatus;
  onEnablePersonalCloud: () => Promise<void>;
  onRefreshPersonalCloud: () => Promise<{
    itemCount: number;
    revision: number;
  } | null>;
}) {
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");
  const [householdBusy, setHouseholdBusy] = useState(false);
  const [householdName, setHouseholdName] = useState("");
  const [households, setHouseholds] = useState<HouseholdMembership[]>([]);
  const [householdError, setHouseholdError] = useState("");
  const [syncMessage, setSyncMessage] = useState("");
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [inviteCode, setInviteCode] = useState("");
  const [promptState, setPromptState] = useState<TextPromptState>(null);
  const [promptValue, setPromptValue] = useState("");

  const appVersion = Constants.expoConfig?.version || "Ukjent";

  const appleDisplayName = (() => {
    const metadata = session?.user.user_metadata || {};
    const combinedName = [metadata.given_name, metadata.family_name]
      .filter(Boolean)
      .join(" ")
      .trim();
    return metadata.full_name || metadata.name || combinedName || "Apple-bruker";
  })();

  const refreshHouseholds = useCallback(async () => {
    if (!session) {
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
  }, [session]);

  useEffect(() => {
    if (visible && session) {
      void refreshHouseholds();
    }
    if (!session) {
      setHouseholds([]);
      setHouseholdName("");
      setGroupMembers([]);
      setInviteCode("");
      setSyncMessage("");
    }
  }, [visible, session?.user.id, refreshHouseholds]);

  const logOut = async () => {
    setAuthBusy(true);
    setAuthError("");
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
    }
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
            setAuthError("");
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
            }
          },
        },
      ],
    );
  };

  const showAccountDetails = () => {
    if (!session) return;
    const provider =
      session.user.app_metadata?.provider === "apple" ? "Apple" : "Konto";
    Alert.alert(
      appleDisplayName,
      `Innloggingsmetode: ${provider}\nE-post: ${session.user.email || "Ikke tilgjengelig"}`,
      [
        { text: "Lukk", style: "cancel" },
        { text: "Logg ut", onPress: () => void logOut() },
        {
          text: "Slett konto",
          style: "destructive",
          onPress: confirmAccountDeletion,
        },
      ],
    );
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
    setPromptState({ kind: "rename", householdId, initialValue: currentName });
  };

  const openJoinPrompt = () => {
    setPromptValue("");
    setPromptState({ kind: "join", initialValue: "" });
  };

  const submitPrompt = async () => {
    if (!promptState) return;
    if (promptState.kind === "rename") {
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
    setAuthError("");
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
                  name: appleDisplayName,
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

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <View style={S.aboutRoot}>
        <Pressable style={S.backdrop} onPress={close} />
        <View style={S.aboutSheet}>
          <View style={S.modalHead}>
            <View style={S.aboutBrand}>
              <Image
                source={require("../../assets/images/icon.png")}
                style={S.aboutBrandLogo}
              />
              <Text style={S.aboutBrandTitle}>Overs</Text>
            </View>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Lukk"
              style={S.closeCircle}
            >
              <Ionicons name="close" size={22} color={C.ink} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            <View style={S.aboutSection}>
              <Text style={S.aboutTitle}>Konto</Text>
              {!authReady ? (
                <Text style={S.aboutText}>Kontrollerer innlogging …</Text>
              ) : session ? (
                <>
                  <Pressable
                    onPress={showAccountDetails}
                    accessibilityRole="button"
                    accessibilityLabel={`Logget inn som ${appleDisplayName}. Vis kontoinformasjon`}
                    style={S.accountIdentity}
                  >
                    <View style={S.accountIdentityText}>
                      <Text style={S.accountIdentityLabel}>Logget inn som</Text>
                      <Text style={S.accountIdentityName}>
                        {appleDisplayName}
                      </Text>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={17}
                      color={C.green}
                    />
                  </Pressable>
                  <View style={S.cloudCard}>
                    <View style={S.cloudCardCopy}>
                      <Text style={S.aboutTitle}>Min sky</Text>
                      <Text style={S.aboutText}>
                        Private data synkroniseres automatisk på enheter der du
                        er logget inn med samme Overs-konto.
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
                        <Text style={S.reviewedButtonText}>Synkroniser nå</Text>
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

                  {households.length ? (
                    <View style={{ marginTop: 14, gap: 6 }}>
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
                    <View style={{ marginTop: 14 }}>
                      <Text style={S.aboutTitle}>Opprett gruppe</Text>
                      <Text style={S.aboutText}>
                        Gruppen blir grunnlaget for sikker deling med personer
                        du inviterer.
                      </Text>
                      <TextInput
                        value={householdName}
                        onChangeText={setHouseholdName}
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
                    <Ionicons name="keypad-outline" size={17} color={C.green} />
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
                    <Text style={{ color: C.green, fontSize: 12, marginTop: 8 }}>
                      {syncMessage}
                    </Text>
                  ) : null}
                  {householdError ? (
                    <Text style={{ color: C.red, fontSize: 12, marginTop: 10 }}>
                      {householdError}
                    </Text>
                  ) : null}
                </>
              ) : (
                <>
                  <Text style={S.aboutText}>
                    Logg inn for sikker sikkerhetskopiering i Min sky og deling
                    i gruppe. Data deles ikke med andre før du oppretter eller
                    blir med i en gruppe.
                  </Text>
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
                      {authBusy ? "Åpner Apple …" : "Fortsett med Apple"}
                    </Text>
                  </Pressable>
                </>
              )}
              {authError ? (
                <Text style={{ color: C.red, fontSize: 12, marginTop: 10 }}>
                  {authError}
                </Text>
              ) : null}
            </View>

            <View style={S.aboutSection}>
              <Text style={S.aboutTitle}>Om Overs</Text>
              <Text style={S.aboutText}>
                Overs hjelper deg å samle og strukturere opplysninger om
                inntekter, utgifter, sparing, forsikringer og abonnement. Overs
                gir økonomisk oversikt, ikke økonomiske anbefalinger.
              </Text>
            </View>

            <View style={S.aboutSection}>
              <Text style={S.aboutTitle}>Personvern og lagring</Text>
              <Text style={S.aboutText}>
                Data lagres lokalt på enheten som cache. Når du er innlogget
                synkroniseres private data automatisk med Min sky på enhetene
                dine. Data du laster opp til en gruppe er tilgjengelige for
                gruppemedlemmene og kan redigeres av dem.
              </Text>
            </View>

            <View style={S.aboutSection}>
              <Text style={S.aboutTitle}>Appversjon</Text>
              <Text style={S.aboutText}>Overs {appVersion}</Text>
            </View>

            <Pressable
              onPress={exportMyData}
              accessibilityRole="button"
              accessibilityLabel="Eksporter mine data"
              style={S.aboutPrivacyNote}
            >
              <Ionicons name="share-outline" size={19} color={C.green} />
              <View style={S.flex}>
                <Text style={S.aboutPrivacyNoteText}>Eksporter mine data</Text>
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
                close();
                onReset();
              }}
              accessibilityRole="button"
              style={S.aboutReset}
            >
              <Ionicons name="trash-outline" size={18} color={C.red} />
              <Text style={S.aboutResetText}>Nullstill appdata</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>

      <Modal
        visible={promptState !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPromptState(null)}
      >
        <KeyboardAvoidingView
          style={S.moneyInfoRoot}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <Pressable
            style={S.moneyInfoBackdrop}
            onPress={() => setPromptState(null)}
          />
          <View style={S.moneyInfoCard}>
            <Text style={S.moneyInfoTitle}>
              {promptState?.kind === "rename"
                ? "Endre gruppenavn"
                : "Bli med i en gruppe"}
            </Text>
            <Text style={S.moneyInfoText}>
              {promptState?.kind === "rename"
                ? "Skriv inn nytt navn på gruppen."
                : "Skriv inn den 8-sifrede gruppekoden."}
            </Text>
            <TextInput
              value={promptValue}
              onChangeText={(value) =>
                setPromptValue(
                  promptState?.kind === "join"
                    ? value.replace(/\D/g, "").slice(0, 8)
                    : value,
                )
              }
              placeholder={
                promptState?.kind === "rename" ? "Gruppenavn" : "8 sifre"
              }
              keyboardType={
                promptState?.kind === "join" ? "number-pad" : "default"
              }
              autoFocus
              style={[S.input, { marginTop: 4 }]}
            />
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Pressable
                onPress={() => setPromptState(null)}
                style={[S.skipConfirmSecondary, { flex: 1 }]}
              >
                <Text style={S.skipConfirmSecondaryText}>Avbryt</Text>
              </Pressable>
              <Pressable
                onPress={() => void submitPrompt()}
                style={[S.primary, { flex: 1, marginTop: 0 }]}
              >
                <Text style={S.primaryText}>
                  {promptState?.kind === "rename" ? "Lagre" : "Fortsett"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </Modal>
  );
}
