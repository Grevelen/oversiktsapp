import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CloudSyncStatus, Icon, Tab } from "../domain/types";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function Header({
  title,
  onOpenAbout,
  cloudSyncStatus,
  personalCloudEnabled,
  signedIn,
  onCloudPress,
}: {
  title: Tab;
  onOpenAbout: () => void;
  cloudSyncStatus: CloudSyncStatus;
  personalCloudEnabled: boolean;
  signedIn: boolean;
  onCloudPress: () => void;
}) {
  const { tr, trTab } = useI18n();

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

  return (
    <View style={S.header}>
      <View style={S.brandTitle}>
        <Text style={S.title}>{trTab(title)}</Text>
      </View>
      <View style={S.headerActions}>
        <Pressable
          onPress={onCloudPress}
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
            size={19}
            color={cloudSyncStatus === "error" ? C.red : C.green}
          />
        </Pressable>
        <Pressable
          onPress={onOpenAbout}
          accessibilityRole="button"
          accessibilityLabel={tr("Meny og innstillinger", "Menu and settings")}
          accessibilityHint={tr(
            "Åpner menyen for statistikk, konto, personer, språk og innstillinger",
            "Opens the menu for statistics, account, people, language, and settings",
          )}
          style={({ pressed }) => [S.avatar, pressed && S.pressedSoft]}
        >
          <Ionicons name="menu-outline" size={22} color={C.green} />
        </Pressable>
      </View>
    </View>
  );
}
