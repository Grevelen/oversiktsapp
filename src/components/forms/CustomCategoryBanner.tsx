import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CustomCategoryKind } from "../../domain/types";
import { customCategorySaveLabel } from "../../domain/categoryMatcher";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function CustomCategoryBanner({
  kind,
  label,
  canSave,
  onSave,
}: {
  kind: CustomCategoryKind;
  label: string;
  canSave: boolean;
  onSave?: (label: string) => void;
}) {
  return (
    <View style={S.customCatBanner}>
      <View style={S.customCatRow}>
        <Ionicons name="checkmark-circle" size={18} color={C.green} />
        <Text style={S.customCatText}>
          Valgt kategori: <Text style={S.customCatLabel}>«{label}»</Text>
        </Text>
      </View>
      {canSave && onSave ? (
        <Pressable
          onPress={() => onSave(label)}
          accessibilityRole="button"
          style={S.customCatSaveBtn}
        >
          <Ionicons name="bookmark-outline" size={15} color={C.green} />
          <Text style={S.customCatSaveText}>
            {customCategorySaveLabel(kind)}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
