import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { CustomCategoryKind } from "../../domain/types";
import { customCategorySaveLabel } from "../../domain/categoryMatcher";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function CustomCategoryBanner({
  kind,
  label,
  canSave,
  hasSuggestions = false,
  onSave,
}: {
  kind: CustomCategoryKind;
  label: string;
  canSave: boolean;
  hasSuggestions?: boolean;
  onSave?: (label: string) => void;
}) {
  const { locale, tr } = useI18n();

  if (hasSuggestions) {
    if (!canSave) return null;
    return (
      <View style={S.customCatQuietRow}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={S.customCatQuietText}>
          {tr("Eller bruk", "Or use")}{" "}
          <Text style={S.customCatQuietLabel}>
            {tr(`«${label}»`, `“${label}”`)}
          </Text>
        </Text>
        {onSave ? (
          <Pressable
            onPress={() => onSave(label)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={customCategorySaveLabel(kind, locale)}
            style={({ pressed }) => [
              S.customCatQuietBtn,
              pressed && S.pressedSubtle,
            ]}
          >
            <Ionicons name="add" size={13} color={C.sub} />
            <Text style={S.customCatQuietBtnText}>
              {tr("Lagre som egen", "Save custom")}
            </Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  return (
    <View style={S.customCatBanner}>
      <View style={S.customCatRow}>
        <Ionicons name="pricetag-outline" size={14} color={C.muted} />
        <Text numberOfLines={1} ellipsizeMode="tail" style={S.customCatText}>
          {tr("Ny kategori:", "New category:")}{" "}
          <Text style={S.customCatLabel}>
            {tr(`«${label}»`, `“${label}”`)}
          </Text>
        </Text>
      </View>
      {canSave && onSave ? (
        <Pressable
          onPress={() => onSave(label)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={customCategorySaveLabel(kind, locale)}
          style={({ pressed }) => [
            S.customCatSaveBtn,
            pressed && S.pressedSoft,
          ]}
        >
          <Ionicons name="add" size={14} color={C.green} />
          <Text style={S.customCatSaveText}>{tr("Lagre", "Save")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
