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
            {tr("Oversikten er klar", "Your overview is ready")}
          </Text>
          <Text style={S.celebrationText}>
            {tr(
              "De første postene er på plass. Du kan endre eller legge til mer når som helst.",
              "Your first entries are in place. You can edit or add more at any time.",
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
              {tr("Gå til oversikten", "Go to overview")}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
