import { Pressable, ScrollView, Text, View } from "react-native";
import type { Person, PersonFilter } from "../domain/types";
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
          {tr("Alle", "All")}
        </Text>
      </Pressable>

      <Pressable
        onPress={() => onChange("shared")}
        accessibilityRole="button"
        accessibilityState={{ selected: value === "shared" }}
        style={({ pressed }) => [
          S.personFilterChip,
          value === "shared" && S.personFilterChipOn,
          pressed && S.pressedSubtle,
        ]}
      >
        <Text
          style={[
            S.personFilterText,
            value === "shared" && S.personFilterTextOn,
          ]}
        >
          {tr("Felles", "Shared")}
        </Text>
      </Pressable>

      {people.map((person) => {
        const active = value === person.id;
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
            <View
              style={[
                S.personDot,
                { backgroundColor: person.color },
                active && {
                  borderWidth: 1.5,
                  borderColor: C.white,
                  width: 10,
                  height: 10,
                  borderRadius: 5,
                },
              ]}
            />
            <Text
              style={[S.personFilterText, active && S.personFilterTextOn]}
            >
              {person.name}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
