import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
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
  const { tr } = useI18n();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onContinue}
    >
      <View style={S.celebrationRoot}>
        <View style={S.celebrationCard}>
          <View style={S.celebrationIcon}>
            <Ionicons name="sparkles" size={28} color={C.green} />
          </View>
          <Text style={S.celebrationTitle}>
            {tr("Gratulerer!", "You're all set!")}
          </Text>
          <Text style={S.celebrationText}>
            {tr(
              "Du er nå på vei mot bedre økonomisk oversikt.",
              "You are on your way to a clearer financial overview.",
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
              {tr("Se oversikten min", "View my overview")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
