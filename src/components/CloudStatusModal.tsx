import { useEffect, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { ActiveWorkspace, CloudSyncStatus, Icon } from "../domain/types";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import {
  cloudStorageInfoText,
  cloudStorageModeForWorkspace,
} from "../i18n/cloudCopy";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { InfoTipButton } from "./InfoTip";
import { GlassCloseButton } from "./LiquidGlass";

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
  const { dialogRootStyle, dialogCardStyle } = useResponsiveLayout();
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!visible) setInfoOpen(false);
  }, [visible]);

  const toggleInfo = () => {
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

  const deferAfterClose = (fn: () => void) => {
    close();
    if (Platform.OS === "ios") {
      setTimeout(fn, 180);
    } else {
      fn();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={close}
    >
      <View style={[S.cloudInfoRoot, dialogRootStyle]}>
        <Pressable style={S.cloudInfoBackdrop} onPress={close} />
        <View style={[S.cloudInfoCard, dialogCardStyle, { overflow: "hidden" }]}>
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
                        `BUDSJETT · ${activeWorkspace.name.toUpperCase()}`,
                        `BUDGET · ${activeWorkspace.name.toUpperCase()}`,
                      )
                    : tr("SKYLAGRING", "CLOUD STORAGE")
                  : tr("LAGRING", "STORAGE")}
              </Text>
              <View style={[S.personHeaderLeft, { flexShrink: 1 }]}>
                <Text
                  numberOfLines={2}
                  style={[S.cloudInfoTitle, { flexShrink: 1 }]}
                >
                  {title}
                </Text>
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
            <GlassCloseButton
              onPress={close}
              accessibilityLabel={tr("Lukk", "Close")}
            />
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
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
                  {cloudStorageInfoText(
                    locale,
                    cloudStorageModeForWorkspace(signedIn, activeWorkspace),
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
          </ScrollView>
          {enabled ? (
            <Pressable
              onPress={() => void onSync()}
              disabled={
                syncing || status === "loading" || status === "uploading"
              }
              accessibilityRole="button"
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
              onPress={() => deferAfterClose(openAccount)}
              accessibilityRole="button"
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
              onPress={() => deferAfterClose(openFamily)}
              accessibilityRole="button"
              style={({ pressed }) => [
                S.sheetSecondaryAction,
                { marginTop: 8 },
                pressed && S.pressedSubtle,
              ]}
            >
              <Text style={S.sheetSecondaryActionText}>
                {tr("Administrer budsjetter", "Manage budgets")}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
