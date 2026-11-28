import { Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function IntroCelebrationModal({
  visible,
  onContinue,
}: {
  visible: boolean;
  onContinue: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onContinue}
    >
      <View style={S.celebrationRoot}>
        <View style={S.celebrationCard}>
          <View style={S.celebrationIcon}>
            <Ionicons name="sparkles" size={28} color={C.green} />
          </View>
          <Text style={S.celebrationTitle}>Gratulerer!</Text>
          <Text style={S.celebrationText}>
            Du er nå på vei mot bedre økonomisk oversikt.
          </Text>
          <Pressable
            onPress={onContinue}
            accessibilityRole="button"
            style={[S.primary, S.celebrationButton]}
          >
            <Text style={S.primaryText}>Se oversikten min</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
