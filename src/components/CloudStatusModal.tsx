import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CloudSyncStatus, Icon } from "../domain/types";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

const LEGEND_ROWS: {
  icon: Icon;
  title: string;
  text: string;
  error?: boolean;
}[] = [
  {
    icon: "cloud-done-outline",
    title: "Oppdatert",
    text: "Lokal data og skydata er synkronisert.",
  },
  {
    icon: "sync-outline",
    title: "Henter",
    text: "Overs henter nyeste data fra skyen.",
  },
  {
    icon: "cloud-upload-outline",
    title: "Laster opp",
    text: "Nye endringer lagres i skyen.",
  },
  {
    icon: "cloud-offline-outline",
    title: "Feil",
    text: "Synkroniseringen kunne ikke fullføres.",
    error: true,
  },
  {
    icon: "cloud-outline",
    title: "Kobler til",
    text: "Overs kobler kontoen til skylagringen.",
  },
];

export function CloudStatusModal({
  visible,
  close,
  status,
  enabled,
  lastSyncAt,
  syncing,
  onSync,
  openAccount,
}: {
  visible: boolean;
  close: () => void;
  status: CloudSyncStatus;
  enabled: boolean;
  lastSyncAt: Date | null;
  syncing: boolean;
  onSync: () => Promise<void>;
  openAccount: () => void;
}) {
  const title = !enabled
    ? "Kobler til skyen"
    : status === "loading"
      ? "Henter nyeste data"
      : status === "uploading"
        ? "Laster opp endringer"
        : status === "error"
          ? "Kunne ikke synkronisere"
          : "Alt er oppdatert";

  const icon: Icon = !enabled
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
              <Text style={S.greenKicker}>SKYSTATUS</Text>
              <Text style={S.cloudInfoTitle}>{title}</Text>
            </View>
            <Pressable onPress={close} style={S.closeCircle}>
              <Ionicons name="close" size={20} color={C.ink} />
            </Pressable>
          </View>
          {lastSyncAt ? (
            <Text style={S.cloudInfoLastSync}>
              Sist oppdatert{" "}
              {lastSyncAt.toLocaleTimeString("nb-NO", {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
          ) : null}
          <View style={S.cloudInfoLegend}>
            <Text style={S.cloudInfoLegendTitle}>Dette betyr ikonene</Text>
            {LEGEND_ROWS.map((row) => (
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
          {enabled ? (
            <Pressable
              onPress={onSync}
              disabled={syncing || status === "loading" || status === "uploading"}
              style={[S.primary, S.cloudInfoPrimary]}
            >
              <Ionicons name="sync-outline" size={18} color={C.white} />
              <Text style={S.primaryText}>
                {status === "error" ? "Prøv igjen" : "Synkroniser nå"}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={openAccount}
              style={[S.primary, S.cloudInfoPrimary]}
            >
              <Text style={S.primaryText}>Åpne konto</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}
