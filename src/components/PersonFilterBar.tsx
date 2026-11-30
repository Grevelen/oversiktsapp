import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Person, PersonFilter } from "../domain/types";
import { isDepartment } from "../domain/peopleEngine";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";

export function PersonFilterBar({
  people,
  value,
  onChange,
}: {
  people: Person[];
  value: PersonFilter;
  onChange: (next: PersonFilter) => void;
}) {
  const { tr } = useI18n();
  if (people.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={S.personFilterRow}
    >
      <Pressable
        onPress={() => onChange("all")}
        accessibilityRole="button"
        accessibilityState={{ selected: value === "all" }}
        style={({ pressed }) => [
          S.personFilterChip,
          value === "all" && S.personFilterChipOn,
          pressed && S.pressedSubtle,
        ]}
      >
        <Text
          style={[
            S.personFilterText,
            value === "all" && S.personFilterTextOn,
          ]}
        >
          {tr("Felles", "All")}
        </Text>
      </Pressable>

      {people.map((person) => {
        const active = value === person.id;
        const dept = isDepartment(person);
        return (
          <Pressable
            key={person.id}
            onPress={() => onChange(person.id)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              S.personFilterChip,
              active && S.personFilterChipOn,
              pressed && S.pressedSubtle,
            ]}
          >
            {dept ? (
              <Ionicons
                name="briefcase-outline"
                size={12}
                color={active ? C.white : person.color}
              />
            ) : (
              <View
                style={[
                  S.personDot,
                  { backgroundColor: person.color },
                  active && S.personDotActive,
                ]}
              />
            )}
            <Text
              style={[S.personFilterText, active && S.personFilterTextOn]}
            >
              {person.name}
            </Text>
          </Pressable>
        );
      })}

      {value === "shared" ? (
        <Pressable
          onPress={() => onChange("all")}
          accessibilityRole="button"
          accessibilityState={{ selected: true }}
          style={({ pressed }) => [
            S.personFilterChip,
            S.personFilterChipOn,
            pressed && S.pressedSubtle,
          ]}
        >
          <Text style={[S.personFilterText, S.personFilterTextOn]}>
            {tr("Kun fellesposter", "Shared only")}
          </Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}
