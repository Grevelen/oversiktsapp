import { Pressable, ScrollView, Text, View } from "react-native";
import type { Person, PersonFilter } from "../domain/types";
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
        style={[S.personFilterChip, value === "all" && S.personFilterChipOn]}
      >
        <Text
          style={[
            S.personFilterText,
            value === "all" && S.personFilterTextOn,
          ]}
        >
          Alle
        </Text>
      </Pressable>

      <Pressable
        onPress={() => onChange("shared")}
        accessibilityRole="button"
        accessibilityState={{ selected: value === "shared" }}
        style={[
          S.personFilterChip,
          value === "shared" && S.personFilterChipOn,
        ]}
      >
        <Text
          style={[
            S.personFilterText,
            value === "shared" && S.personFilterTextOn,
          ]}
        >
          Felles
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
            style={[S.personFilterChip, active && S.personFilterChipOn]}
          >
            <View
              style={[
                S.personDot,
                { backgroundColor: active ? C.white : person.color },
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
