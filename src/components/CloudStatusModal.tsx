import { useEffect, useState } from "react";
import { LayoutAnimation, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ActiveWorkspace, CloudSyncStatus, Icon } from "../domain/types";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { InfoTipButton } from "./InfoTip";

export function CloudStatusModal({
  visible,
  close,
  status,
  enabled,
  signedIn,
  activeWorkspace,
  lastSyncAt,
  syncing,
  onSync,
  openAccount,
  openFamily,
}: {
  visible: boolean;
  close: () => void;
  status: CloudSyncStatus;
  enabled: boolean;
  signedIn: boolean;
  activeWorkspace: ActiveWorkspace;
  lastSyncAt: Date | null;
  syncing: boolean;
  onSync: () => Promise<void>;
  openAccount: () => void;
  openFamily?: () => void;
}) {
  const { tr, locale } = useI18n();
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!visible) setInfoOpen(false);
  }, [visible]);

  const toggleInfo = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setInfoOpen((v) => !v);
  };

  const legendRows: {
    icon: Icon;
    title: string;
    text: string;
    error?: boolean;
  }[] = [
    {
      icon: "phone-portrait-outline",
      title: tr("Lagret lokalt", "Saved locally"),
      text: tr(
        "Dataene lagres lokalt på denne enheten uten konto.",
        "Your data is stored locally on this device without an account.",
      ),
    },
    {
      icon: "cloud-done-outline",
      title: tr("Oppdatert", "Synced"),
      text: tr(
        "Lokal data og skydata er synkronisert.",
        "Local data and cloud backup are in sync.",
      ),
    },
    {
      icon: "sync-outline",
      title: tr("Henter", "Fetching"),
      text: tr(
        "Overs henter nyeste data fra skyen.",
        "Overs is fetching the latest data from the cloud.",
      ),
    },
    {
      icon: "cloud-upload-outline",
      title: tr("Laster opp", "Uploading"),
      text: tr(
        "Nye endringer lagres i skyen.",
        "New changes are being saved to the cloud.",
      ),
    },
    {
      icon: "cloud-offline-outline",
      title: tr("Feil", "Error"),
      text: tr(
        "Synkroniseringen kunne ikke fullføres.",
        "Sync could not be completed.",
      ),
      error: true,
    },
  ];

  const title = !signedIn
    ? tr("Lagret lokalt på enheten", "Saved locally on device")
    : !enabled
      ? tr("Kobler til skyen", "Connecting to cloud")
      : status === "loading"
        ? tr("Henter nyeste data", "Fetching latest data")
        : status === "uploading"
          ? tr("Laster opp endringer", "Uploading changes")
          : status === "error"
            ? tr("Kunne ikke synkronisere", "Could not sync")
            : tr("Alt er oppdatert", "Everything is up to date");

  const icon: Icon = !signedIn
    ? "phone-portrait-outline"
    : !enabled
      ? "cloud-outline"
      : status === "loading"
        ? "sync-outline"
        : status === "uploading"
          ? "cloud-upload-outline"
          : status === "error"
            ? "cloud-offline-outline"
            : "cloud-done-outline";

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={S.cloudInfoRoot}>
        <Pressable style={S.cloudInfoBackdrop} onPress={close} />
        <View style={S.cloudInfoCard}>
          <View style={S.cloudInfoHead}>
            <View
              style={[
                S.cloudInfoCurrentIcon,
                status === "error" && S.cloudInfoCurrentIconError,
              ]}
            >
              <Ionicons
                name={icon}
                size={23}
                color={status === "error" ? C.red : C.green}
              />
            </View>
            <View style={S.flex}>
              <Text style={S.greenKicker}>
                {signedIn
                  ? activeWorkspace.kind === "household"
                    ? tr(
                        `HUSHOLDNING · ${activeWorkspace.name.toUpperCase()}`,
                        `HOUSEHOLD · ${activeWorkspace.name.toUpperCase()}`,
                      )
                    : tr("MIN SKY · PRIVAT", "MY CLOUD · PERSONAL")
                  : tr("LAGRING", "STORAGE")}
              </Text>
              <View style={S.personHeaderLeft}>
                <Text style={S.cloudInfoTitle}>{title}</Text>
                <InfoTipButton
                  open={infoOpen}
                  onPress={toggleInfo}
                  accessibilityLabel={tr(
                    "Informasjon om skylagring og statusikoner",
                    "Information about cloud storage and status icons",
                  )}
                />
              </View>
            </View>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={tr("Lukk", "Close")}
              style={({ pressed }) => [S.closeCircle, pressed && S.pressedSoft]}
            >
              <Ionicons name="close" size={21} color={C.ink} />
            </Pressable>
          </View>
          {signedIn && lastSyncAt ? (
            <Text style={S.cloudInfoLastSync}>
              {tr("Sist oppdatert", "Last synced")}{" "}
              {lastSyncAt.toLocaleTimeString(
                locale === "en" ? "en-US" : "nb-NO",
                {
                  hour: "2-digit",
                  minute: "2-digit",
                },
              )}
            </Text>
          ) : null}
          {infoOpen ? (
            <View style={S.cloudInfoLegend}>
              <Text style={S.personInfoTitle}>
                {signedIn
                  ? tr("Hva som lagres i skyen", "What is stored in the cloud")
                  : tr("Lokal lagring", "Local storage")}
              </Text>
              <Text style={[S.personInfoText, { marginBottom: 10 }]}>
                {signedIn
                  ? activeWorkspace.kind === "household"
                    ? tr(
                        "Inntekter, utgifter, forsikringer, abonnement, sparemål, personer og egne kategorier i denne husholdningen synkroniseres mellom medlemmene. Overs lagrer ingen bankinnlogging eller kortinformasjon.",
                        "Income, expenses, insurance, subscriptions, savings goals, people, and custom categories in this household sync across members. Overs never stores bank logins or card details.",
                      )
                    : tr(
                        "Inntekter, utgifter, forsikringer, abonnement, sparemål, personer og egne kategorier lagres knyttet til kontoen din og synkroniseres mellom enhetene dine. Overs lagrer ingen bankinnlogging eller kortinformasjon.",
                        "Income, expenses, insurance, subscriptions, savings goals, people, and custom categories are stored with your account and synced across your devices. Overs never stores bank logins or card details.",
                      )
                  : tr(
                      "Alt du registrerer lagres kun lokalt på denne enheten. Logger du inn, lagres inntekter, utgifter, forsikringer, abonnement, sparemål og personer i Min sky som sikkerhetskopi.",
                      "Everything you enter is stored locally on this device only. If you sign in, income, expenses, insurance, subscriptions, savings goals, and people are backed up in My Cloud.",
                    )}
              </Text>
              <Text style={S.cloudInfoLegendTitle}>
                {tr("Statusikoner", "Status icons")}
              </Text>
              {legendRows.map((row) => (
                <View key={row.title} style={S.cloudInfoRow}>
                  <View
                    style={[
                      S.cloudInfoRowIcon,
                      row.error && S.cloudInfoRowIconError,
                    ]}
                  >
                    <Ionicons
                      name={row.icon}
                      size={18}
                      color={row.error ? C.red : C.green}
                    />
                  </View>
                  <View style={S.flex}>
                    <Text
                      style={[
                        S.cloudInfoRowTitle,
                        row.error && { color: C.red },
                      ]}
                    >
                      {row.title}
                    </Text>
                    <Text style={S.cloudInfoRowText}>{row.text}</Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
          {enabled ? (
            <Pressable
              onPress={() => void onSync()}
              disabled={
                syncing || status === "loading" || status === "uploading"
              }
              style={({ pressed }) => [
                S.primary,
                { marginTop: 14 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {syncing || status === "loading" || status === "uploading"
                  ? tr("Synkroniserer …", "Syncing …")
                  : tr("Synkroniser nå", "Sync now")}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={openAccount}
              style={({ pressed }) => [
                S.primary,
                { marginTop: 14 },
                pressed && S.pressedSoft,
              ]}
            >
              <Text style={S.primaryText}>
                {signedIn
                  ? tr("Åpne konto og sky", "Open account & cloud")
                  : tr("Logg inn for sikkerhetskopi", "Sign in for cloud backup")}
              </Text>
            </Pressable>
          )}
          {signedIn && openFamily ? (
            <Pressable
              onPress={() => {
                close();
                openFamily();
              }}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.sheetSecondaryAction,
                { marginTop: 8 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Text style={S.sheetSecondaryActionText}>
                {tr(
                  "Administrer husholdning",
                  "Manage household",
                )}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
