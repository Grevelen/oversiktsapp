import { Keyboard, Platform, Pressable, Text, View } from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { dateText, parseDate } from "../../domain/formatters";
import { useI18n } from "../../i18n";
import { C } from "../../theme/colors";
import { S } from "../../theme/styles";

export function FormDateField({
  label,
  value,
  placeholder,
  accessibilityLabel,
  open,
  onOpen,
  onClose,
  onChange,
}: {
  label: string;
  value?: string;
  placeholder: string;
  accessibilityLabel: string;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onChange: (formattedDate: string) => void;
}) {
  const { tr } = useI18n();

  return (
    <>
      <Text style={S.formLabel}>{label}</Text>
      <Pressable
        onPress={() => {
          Keyboard.dismiss();
          onOpen();
        }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          S.datePickerButton,
          pressed && S.pressedSubtle,
        ]}
      >
        <Text style={value ? S.datePickerValue : S.datePickerPlaceholder}>
          {value || placeholder}
        </Text>
        <Ionicons name="calendar-outline" size={21} color={C.green} />
      </Pressable>
      {open ? (
        <>
          {Platform.OS === "ios" ? (
            <View style={S.datePickerDoneRow}>
              <Pressable
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel={tr("Ferdig", "Done")}
                style={({ pressed }) => [
                  S.datePickerDoneBtn,
                  pressed && S.pressedSoft,
                ]}
              >
                <Text style={S.datePickerDoneText}>{tr("Ferdig", "Done")}</Text>
              </Pressable>
            </View>
          ) : null}
          <DateTimePicker
            value={parseDate(value) || new Date()}
            mode="date"
            display={Platform.OS === "ios" ? "spinner" : "default"}
            onValueChange={(_, d) => {
              if (d) onChange(dateText(d));
            }}
            onDismiss={onClose}
          />
        </>
      ) : null}
    </>
  );
}
