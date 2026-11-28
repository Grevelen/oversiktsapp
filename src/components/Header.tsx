import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CloudSyncStatus, Icon } from "../domain/types";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function Header({
  title,
  onReset,
  onOpenAbout,
  cloudSyncStatus,
  personalCloudEnabled,
  onCloudPress,
}: {
  title: string;
  onReset: () => void;
  onOpenAbout: () => void;
  cloudSyncStatus: CloudSyncStatus;
  personalCloudEnabled: boolean;
  onCloudPress: () => void;
}) {
  const cloudLabel = !personalCloudEnabled
    ? "Kobler til"
    : cloudSyncStatus === "loading"
      ? "Henter"
      : cloudSyncStatus === "uploading"
        ? "Laster opp"
        : cloudSyncStatus === "error"
          ? "Feil"
          : "Oppdatert";

  const cloudIcon: Icon = !personalCloudEnabled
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
        <Text style={S.title}>{title}</Text>
      </View>
      <View style={S.headerActions}>
        <Pressable
          onPress={onCloudPress}
          accessibilityRole="button"
          accessibilityLabel={`Skystatus: ${cloudLabel}`}
          accessibilityHint="Viser informasjon om synkronisering og skyikoner"
          style={[
            S.headerCloudStatus,
            cloudSyncStatus === "error" && S.headerCloudStatusError,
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
          onLongPress={onReset}
          delayLongPress={7000}
          accessibilityRole="button"
          accessibilityLabel="Mer og innstillinger"
          accessibilityHint="Åpner menyen for konto, personer, grupper og innstillinger. Hold inne i sju sekunder for nullstilling av appdata"
          style={S.avatar}
        >
          <Ionicons name="menu-outline" size={22} color={C.green} />
        </Pressable>
      </View>
    </View>
  );
}
