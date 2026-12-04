import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  MODAL_SUPPORTED_ORIENTATIONS,
  useResponsiveLayout,
} from "../hooks/useResponsiveLayout";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function IntroCelebrationModal({
  visible,
  onContinue,
}: {
  visible: boolean;
  onContinue: () => void;
}) {
  const { tr, isBusiness } = useI18n();
  const { dialogRootStyle, dialogCardStyle } = useResponsiveLayout();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      supportedOrientations={MODAL_SUPPORTED_ORIENTATIONS}
      onRequestClose={onContinue}
    >
      <View style={[S.celebrationRoot, dialogRootStyle]}>
        <View style={[S.celebrationCard, dialogCardStyle]}>
          <View style={S.celebrationIcon}>
            <Ionicons
              name={isBusiness ? "briefcase-outline" : "sparkles"}
              size={28}
              color={C.green}
            />
          </View>
          <Text style={S.celebrationTitle}>
            {isBusiness
              ? tr("Bedriftsbudsjettet er klart", "Your business budget is ready")
              : tr("Oversikten er klar", "Your overview is ready")}
          </Text>
          <Text style={S.celebrationText}>
            {isBusiness
              ? tr(
                  "Grunntallene for omsetning, drift, avtaler og likviditet er på plass. Du kan legge til, fjerne eller endre alle poster når som helst.",
                  "Your baseline for revenue, costs, agreements, and liquidity is ready. You can add, remove, or edit any entry at any time.",
                )
              : tr(
                  "De første postene er på plass, og du er nå på vei til bedre økonomisk oversikt.",
                  "Your first entries are in place, and you're on your way to a clearer financial overview.",
                )}
          </Text>
          <Pressable
            onPress={onContinue}
            accessibilityRole="button"
            style={({ pressed }) => [
              S.primary,
              S.celebrationButton,
              pressed && S.pressedSoft,
            ]}
          >
            <Text style={S.primaryText}>
              {isBusiness
                ? tr("Gå til oversikten", "Go to overview")
                : tr("Åpne Overs", "Open Overs")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
